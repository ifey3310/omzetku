import { db } from "./db";
import { calcOrder } from "./fees";
import { getFeeConfig, getIntegration } from "./seed";
import {
  mapShopeeStatus,
  shopeeGetOrders,
  shopeeRefreshToken,
  type ShopeeCredentials,
} from "./shopee";
import {
  mapTikTokStatus,
  tiktokGetAuthorizedShops,
  tiktokOrderDetail,
  tiktokRefreshToken,
  tiktokSearchOrders,
  type TikTokCredentials,
} from "./tiktok";
import { sendTelegramMessage } from "./telegram";

interface SyncOutcome {
  platform: "SHOPEE" | "TIKTOK";
  newOrders: number;
  error?: string;
}

/**
 * Mode live: menarik pesanan asli dari Shopee Open Platform & TikTok Shop API
 * untuk 24 jam terakhir, lalu menyimpan yang baru ke database.
 * Dipakai oleh /api/sync/run ketika kredensial tersedia.
 */
export async function runLiveSync(): Promise<{
  newOrders: number;
  platforms: string[];
  errors: string[];
}> {
  const integration = await getIntegration();
  const feeConfig = await getFeeConfig();
  const outcomes: SyncOutcome[] = [];
  const now = Math.floor(Date.now() / 1000);
  const from = now - 24 * 3600;

  // ---------- Shopee ----------
  if (
    integration.shopeeStatus === "connected" &&
    integration.shopeeAccessToken &&
    integration.shopeePartnerId &&
    integration.shopeePartnerKey
  ) {
    try {
      const cred: ShopeeCredentials = {
        partnerId: integration.shopeePartnerId,
        partnerKey: integration.shopeePartnerKey,
        shopId: integration.shopeeShopId,
        accessToken: integration.shopeeAccessToken,
        env: integration.shopeeEnv === "live" ? "live" : "sandbox",
      };
      let orders;
      try {
        orders = await shopeeGetOrders(cred, { from, to: now });
      } catch {
        // Access token Shopee kedaluwarsa tiap 4 jam → coba refresh sekali
        const refreshed = await shopeeRefreshToken(
          cred,
          integration.shopeeRefreshToken ?? ""
        );
        await db.integration.update({
          where: { id: "main" },
          data: {
            shopeeAccessToken: refreshed.accessToken,
            shopeeRefreshToken: refreshed.refreshToken,
          },
        });
        cred.accessToken = refreshed.accessToken;
        orders = await shopeeGetOrders(cred, { from, to: now });
      }

      let created = 0;
      for (const o of orders) {
        const exists = await db.order.findUnique({ where: { orderRef: o.order_sn } });
        if (exists) continue;
        const items = o.items ?? [];
        const subtotal = items.reduce(
          (s, it) => s + (it.model_original_price ?? 0) * (it.model_quantity_purchased ?? 1),
          0
        );
        const status = mapShopeeStatus(o.order_status);
        const calc = calcOrder({
          platform: "SHOPEE",
          subtotal,
          cogs: 0, // modal diisi dari katalog lokal di bawah
          feeConfig,
        });
        const order = await db.order.create({
          data: {
            platform: "SHOPEE",
            orderRef: o.order_sn,
            customerName: "Pembeli Shopee",
            city: "-",
            status,
            orderDate: new Date(o.create_time * 1000),
            subtotal: calc.subtotal,
            shippingFee: calc.shippingFee,
            shippingCost: calc.shippingCost,
            adminFee: calc.adminFee,
            payout: calc.payout,
            cogs: 0,
            profit: calc.profit,
            items: {
              create: items.map((it) => ({
                name: it.item_name ?? "Produk",
                qty: it.model_quantity_purchased ?? 1,
                unitPrice: it.model_original_price ?? 0,
                unitCogs: 0,
              })),
            },
          },
        });
        // Perkaya modal & profit dari produk lokal yang cocok namanya
        for (const it of items) {
          const local = await db.product.findFirst({
            where: { name: it.item_name ?? "__none__" },
          });
          if (local) {
            const qty = it.model_quantity_purchased ?? 1;
            const cogs = local.cogs * qty;
            await db.order.update({
              where: { id: order.id },
              data: {
                cogs: { increment: cogs },
                profit: { decrement: cogs },
                items: {
                  updateMany: {
                    where: { name: it.item_name ?? "__none__" },
                    data: { productId: local.id, unitCogs: local.cogs },
                  },
                },
              },
            });
            await db.product.update({
              where: { id: local.id },
              data: { stock: { decrement: qty } },
            });
          }
        }
        created++;
        await db.notification.create({
          data: {
            type: "NEW_ORDER",
            title: "Pesanan baru dari Shopee",
            message: `${o.order_sn} senilai Rp ${subtotal.toLocaleString("id-ID")}.`,
            platform: "SHOPEE",
            orderId: order.id,
          },
        });
        if (integration.telegramEnabled && integration.telegramBotToken && integration.telegramChatId) {
          await sendTelegramMessage(
            integration.telegramBotToken,
            integration.telegramChatId,
            `Pesanan baru Shopee: ${o.order_sn} — Rp ${subtotal.toLocaleString("id-ID")}`
          ).catch(() => undefined);
        }
      }
      outcomes.push({ platform: "SHOPEE", newOrders: created });
    } catch (err) {
      outcomes.push({
        platform: "SHOPEE",
        newOrders: 0,
        error: err instanceof Error ? err.message : "Gagal sinkron Shopee",
      });
    }
  }

  // ---------- TikTok Shop ----------
  if (
    integration.tiktokStatus === "connected" &&
    integration.tiktokAccessToken &&
    integration.tiktokAppKey &&
    integration.tiktokAppSecret
  ) {
    try {
      const cred: TikTokCredentials = {
        appKey: integration.tiktokAppKey,
        appSecret: integration.tiktokAppSecret,
        accessToken: integration.tiktokAccessToken,
        shopCipher: integration.tiktokShopCipher,
      };

      // Info toko (shop cipher) belum tersimpan → ambil otomatis. Ini
      // menyembuhkan koneksi yang otorisasinya berhasil tapi data tokonya
      // belum sempat terbaca (izin TikTok kadang butuh beberapa menit
      // untuk aktif penuh setelah app disetujui).
      if (!cred.shopCipher) {
        const shops = await tiktokGetAuthorizedShops(cred);
        const shop = shops.find((s) => s.shop_cipher) ?? shops[0];
        if (!shop?.shop_cipher) {
          throw new Error(
            "Daftar toko dari TikTok masih kosong — izin app biasanya aktif penuh beberapa menit setelah otorisasi; tunggu lalu buka lagi"
          );
        }
        cred.shopCipher = shop.shop_cipher;
        await db.integration.update({
          where: { id: "main" },
          data: {
            tiktokShopCipher: shop.shop_cipher,
            tiktokShopId: shop.id ?? integration.tiktokShopId,
          },
        });
      }

      let orders;
      try {
        const found = await tiktokSearchOrders(cred, { from, to: now });
        const ids = found.map((o) => o.id).slice(0, 20);
        orders = ids.length ? await tiktokOrderDetail(cred, ids) : [];
      } catch {
        const refreshed = await tiktokRefreshToken(
          cred,
          integration.tiktokRefreshToken ?? ""
        );
        await db.integration.update({
          where: { id: "main" },
          data: {
            tiktokAccessToken: refreshed.accessToken,
            tiktokRefreshToken: refreshed.refreshToken,
          },
        });
        cred.accessToken = refreshed.accessToken;
        const found = await tiktokSearchOrders(cred, { from, to: now });
        const ids = found.map((o) => o.id).slice(0, 20);
        orders = ids.length ? await tiktokOrderDetail(cred, ids) : [];
      }

      let created = 0;
      for (const o of orders) {
        const exists = await db.order.findUnique({ where: { orderRef: o.id } });
        if (exists) continue;
        const items = o.line_items ?? [];
        const subtotal = items.reduce(
          (s, it) => s + (it.sale_price?.amount ?? 0) * (it.quantity ?? 1),
          0
        );
        const status = mapTikTokStatus(o.status);
        const calc = calcOrder({ platform: "TIKTOK", subtotal, cogs: 0, feeConfig });
        const order = await db.order.create({
          data: {
            platform: "TIKTOK",
            orderRef: o.id,
            customerName: o.buyer_info?.name ?? "Pembeli TikTok",
            city: o.recipient_address?.city ?? o.recipient_address?.region ?? "-",
            status,
            orderDate: new Date(o.create_time * 1000),
            subtotal: calc.subtotal,
            shippingFee: calc.shippingFee,
            shippingCost: calc.shippingCost,
            adminFee: calc.adminFee,
            payout: calc.payout,
            cogs: 0,
            profit: calc.profit,
            items: {
              create: items.map((it) => ({
                name: it.product_name ?? "Produk",
                qty: it.quantity ?? 1,
                unitPrice: it.sale_price?.amount ?? 0,
                unitCogs: 0,
              })),
            },
          },
        });
        for (const it of items) {
          const local = await db.product.findFirst({
            where: { name: it.product_name ?? "__none__" },
          });
          if (local) {
            const qty = it.quantity ?? 1;
            const cogs = local.cogs * qty;
            await db.order.update({
              where: { id: order.id },
              data: {
                cogs: { increment: cogs },
                profit: { decrement: cogs },
                items: {
                  updateMany: {
                    where: { name: it.product_name ?? "__none__" },
                    data: { productId: local.id, unitCogs: local.cogs },
                  },
                },
              },
            });
            await db.product.update({
              where: { id: local.id },
              data: { stock: { decrement: qty } },
            });
          }
        }
        created++;
        await db.notification.create({
          data: {
            type: "NEW_ORDER",
            title: "Pesanan baru dari TikTok Shop",
            message: `${o.id} senilai Rp ${subtotal.toLocaleString("id-ID")}.`,
            platform: "TIKTOK",
            orderId: order.id,
          },
        });
        if (integration.telegramEnabled && integration.telegramBotToken && integration.telegramChatId) {
          await sendTelegramMessage(
            integration.telegramBotToken,
            integration.telegramChatId,
            `Pesanan baru TikTok Shop: ${o.id} — Rp ${subtotal.toLocaleString("id-ID")}`
          ).catch(() => undefined);
        }
      }
      outcomes.push({ platform: "TIKTOK", newOrders: created });
    } catch (err) {
      outcomes.push({
        platform: "TIKTOK",
        newOrders: 0,
        error: err instanceof Error ? err.message : "Gagal sinkron TikTok",
      });
    }
  }

  const errors = outcomes.filter((o) => o.error).map((o) => `${o.platform}: ${o.error}`);
  if (errors.length > 0) {
    const msg = errors.join(" | ").slice(0, 300);
    // Hindari notifikasi beruntun yang sama: lewati bila galat identik
    // sebelumnya masih belum dibaca.
    const last = await db.notification.findFirst({
      where: { type: "SYNC_ERROR" },
      orderBy: { createdAt: "desc" },
    });
    if (!last || last.message !== msg || last.isRead) {
      await db.notification.create({
        data: {
          type: "SYNC_ERROR",
          title: "Galat sinkronisasi",
          message: msg,
        },
      });
    }
  }

  await db.integration.update({
    where: { id: "main" },
    data: { lastSyncAt: new Date() },
  });

  return {
    newOrders: outcomes.reduce((s, o) => s + o.newOrders, 0),
    platforms: outcomes.filter((o) => o.newOrders > 0).map((o) => o.platform),
    errors,
  };
}

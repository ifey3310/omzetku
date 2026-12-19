import { db } from "./db";
import { calcOrder } from "./fees";
import { generateCustomer, generateOrderRef, getFeeConfig } from "./seed";
import { sendTelegramMessage } from "./telegram";
import type { Platform } from "./types";

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Mode demo: mensimulasikan pesanan baru "masuk otomatis" dari marketplace.
 * Dipanggil oleh /api/sync/run setiap interval sinkronisasi.
 * Persentase stok akan berkurang otomatis — persis perilaku sinkron stok nyata.
 */
export async function runDemoSync(): Promise<{
  newOrders: number;
  platforms: string[];
}> {
  const feeConfig = await getFeeConfig();
  const integration = await db.integration.findUnique({
    where: { id: "main" },
  });

  // 55% peluang ada pesanan baru tiap siklus, kadang 2 sekaligus (flash sale)
  let howMany = 0;
  const roll = Math.random();
  if (roll < 0.35) howMany = 1;
  else if (roll < 0.45) howMany = 2;

  const platforms: string[] = [];

  for (let i = 0; i < howMany; i++) {
    const platform: Platform = Math.random() < 0.58 ? "SHOPEE" : "TIKTOK";
    const products = await db.product.findMany({ where: { isActive: true } });
    if (products.length === 0) break;
    const product = pick(products);

    // Jangan buat order jika stok habis
    if (product.stock <= 0) continue;

    const qty = Math.random() < 0.8 ? 1 : randInt(2, 3);
    const unitPrice =
      platform === "SHOPEE" ? product.priceShopee : product.priceTiktok;
    const subtotal = unitPrice * qty;
    const cogs = product.cogs * qty;
    const calc = calcOrder({ platform, subtotal, cogs, feeConfig });
    const { name, city } = generateCustomer();
    const orderDate = new Date();

    const order = await db.order.create({
      data: {
        platform,
        orderRef: generateOrderRef(platform, orderDate),
        customerName: name,
        city,
        status: Math.random() < 0.7 ? "READY_TO_SHIP" : "UNPAID",
        orderDate,
        isDemo: true,
        subtotal: calc.subtotal,
        shippingFee: calc.shippingFee,
        shippingCost: calc.shippingCost,
        adminFee: calc.adminFee,
        payout: calc.payout,
        cogs: calc.cogs,
        profit: calc.profit,
        items: {
          create: {
            productId: product.id,
            name: product.name,
            qty,
            unitPrice,
            unitCogs: product.cogs,
          },
        },
      },
    });

    platforms.push(platform);

    // Notifikasi in-app
    await db.notification.create({
      data: {
        type: "NEW_ORDER",
        title: `Pesanan baru dari ${platform === "SHOPEE" ? "Shopee" : "TikTok Shop"}`,
        message: `${name} membeli ${product.name}${qty > 1 ? ` x${qty}` : ""} senilai Rp ${subtotal.toLocaleString("id-ID")}.`,
        platform,
        orderId: order.id,
      },
    });

    // Sinkron stok: berkurang otomatis
    const updated = await db.product.update({
      where: { id: product.id },
      data: { stock: { decrement: qty } },
    });
    if (updated.stock <= updated.lowStockThreshold) {
      await db.notification.create({
        data: {
          type: "LOW_STOCK",
          title: "Stok menipis",
          message: `${updated.name} tersisa ${updated.stock} unit. Segera restock.`,
        },
      });
    }

    // Kirim ke Telegram bila diaktifkan
    if (integration?.telegramEnabled && integration.telegramBotToken && integration.telegramChatId) {
      await sendTelegramMessage(
        integration.telegramBotToken,
        integration.telegramChatId,
        `Pesanan baru ${platform === "SHOPEE" ? "Shopee" : "TikTok Shop"}: ${product.name}${qty > 1 ? ` x${qty}` : ""} — Rp ${subtotal.toLocaleString("id-ID")} (${name}, ${city})`
      ).catch(() => undefined);
    }
  }

  await db.integration.update({
    where: { id: "main" },
    data: { lastSyncAt: new Date() },
  });

  return { newOrders: howMany === 0 ? 0 : platforms.length, platforms };
}

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getIntegration } from "@/lib/seed";
import { tiktokGetTokenByCode, tiktokGetAuthorizedShops } from "@/lib/tiktok";

export const dynamic = "force-dynamic";

/**
 * Callback otorisasi TikTok Shop (alur baru).
 * TikTok mengarahkan seller ke sini dengan ?code=... setelah menyetujui akses.
 * Catatan: URL callback ini harus didaftarkan di TikTok Shop Partner Center
 * dan aplikasi harus online dengan domain publik.
 */
export async function GET(req: NextRequest) {
  // Alur baru memakai ?code=... (ada juga yang mengirim auth_code — terima keduanya)
  const code =
    req.nextUrl.searchParams.get("code") ??
    req.nextUrl.searchParams.get("auth_code");
  const origin = req.headers.get("origin") ?? req.nextUrl.origin;
  const back = (msg: string, ok: boolean) =>
    NextResponse.redirect(
      `${origin}/?tab=integration&tiktok=${ok ? "ok" : "fail"}&msg=${encodeURIComponent(msg)}`
    );

  if (!code) return back("Tidak ada kode otorisasi dari TikTok", false);

  const integ = await getIntegration();
  if (!integ.tiktokAppKey || !integ.tiktokAppSecret) {
    return back("Kredensial TikTok Shop belum tersimpan", false);
  }

  try {
    const cred = { appKey: integ.tiktokAppKey, appSecret: integ.tiktokAppSecret };
    const token = await tiktokGetTokenByCode(cred, code);

    // Simpan token dulu, lalu coba ambil info toko (id + shop cipher).
    const fullCred = { ...cred, accessToken: token.accessToken };
    let shopId = integ.tiktokShopId;
    let shopCipher: string | null = null;
    let shopName: string | null = null;
    try {
      const shops = await tiktokGetAuthorizedShops(fullCred);
      if (shops.length > 0) {
        shopId = shops[0].id ?? shopId;
        shopCipher = shops[0].shop_cipher ?? null;
        shopName = shops[0].name ?? null;
      }
    } catch {
      // Gagal mengambil daftar toko bukan fatal — token tetap valid.
      // Sinkronisasi nanti yang akan melaporkan galat bila cipher belum ada.
    }

    await db.integration.update({
      where: { id: "main" },
      data: {
        tiktokCode: code,
        tiktokAccessToken: token.accessToken,
        tiktokRefreshToken: token.refreshToken,
        tiktokShopId: shopId,
        tiktokShopCipher: shopCipher,
        tiktokStatus: "connected",
        tiktokConnectedAt: new Date(),
        demoMode: false,
      },
    });

    await db.notification.create({
      data: {
        type: "SYNC_INFO",
        title: "Toko TikTok Shop terhubung",
        message: shopName
          ? `Toko "${shopName}" tersambung. Sinkronisasi pesanan aktif otomatis.`
          : "Sinkronisasi pesanan TikTok Shop kini aktif otomatis.",
        platform: "TIKTOK",
      },
    });

    return back("Toko TikTok Shop berhasil terhubung", true);
  } catch (err) {
    return back(
      err instanceof Error ? err.message : "Gagal menukar kode otorisasi",
      false
    );
  }
}

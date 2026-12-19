import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getIntegration } from "@/lib/seed";
import { shopeeGetTokenByCode } from "@/lib/shopee";

export const dynamic = "force-dynamic";

/**
 * Callback otorisasi Shopee (Nyata).
 * Shopee mengarahkan seller ke sini membawa ?code=... setelah menyetujui akses.
 * Kode ditukar menjadi access_token dan status menjadi "connected".
 * Catatan: callback hanya berfungsi bila aplikasi sudah online dengan domain publik.
 */
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const origin = req.headers.get("origin") ?? req.nextUrl.origin;
  const back = (msg: string, ok: boolean) =>
    NextResponse.redirect(
      `${origin}/?tab=integration&shopee=${ok ? "ok" : "fail"}&msg=${encodeURIComponent(msg)}`
    );

  if (!code) return back("Tidak ada kode otorisasi dari Shopee", false);

  const integ = await getIntegration();
  if (!integ.shopeePartnerId || !integ.shopeePartnerKey) {
    return back("Kredensial Shopee belum tersimpan", false);
  }

  try {
    const token = await shopeeGetTokenByCode(
      {
        partnerId: integ.shopeePartnerId,
        partnerKey: integ.shopeePartnerKey,
        shopId: integ.shopeeShopId,
        env: integ.shopeeEnv === "live" ? "live" : "sandbox",
      },
      code
    );

    await db.integration.update({
      where: { id: "main" },
      data: {
        shopeeCode: code,
        shopeeAccessToken: token.accessToken,
        shopeeRefreshToken: token.refreshToken,
        shopeeShopId: token.shopId,
        shopeeStatus: "connected",
        shopeeConnectedAt: new Date(),
        demoMode: false,
      },
    });

    await db.notification.create({
      data: {
        type: "SYNC_INFO",
        title: "Toko Shopee terhubung",
        message: "Sinkronisasi pesanan Shopee kini aktif otomatis.",
        platform: "SHOPEE",
      },
    });

    return back("Toko Shopee berhasil terhubung", true);
  } catch (err) {
    return back(
      err instanceof Error ? err.message : "Gagal menukar kode otorisasi",
      false
    );
  }
}

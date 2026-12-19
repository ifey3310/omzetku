import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getIntegration } from "@/lib/seed";
import { buildTikTokAuthUrl } from "@/lib/tiktok";

export const dynamic = "force-dynamic";

/**
 * Buat tautan otorisasi TikTok Shop (alur baru: /open/authorize?service_id).
 * Seller membuka tautan, login dengan akun UTAMA Seller Center, menyetujui
 * akses, lalu TikTok mengembalikan auth_code ke callback URL yang
 * didaftarkan di Partner Center.
 */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    appKey?: string;
    appSecret?: string;
    serviceId?: string;
  } | null;

  const current = await getIntegration();
  const appKey = body?.appKey?.trim() || current.tiktokAppKey;
  const appSecret = body?.appSecret?.trim() || current.tiktokAppSecret;
  const serviceId = body?.serviceId?.trim() || current.tiktokServiceId;

  if (!appKey || !appSecret) {
    return NextResponse.json(
      { error: "Isi App Key dan App Secret terlebih dahulu" },
      { status: 400 }
    );
  }
  if (!serviceId) {
    return NextResponse.json(
      { error: "Isi Service ID (angka panjang di halaman app Partner Center)" },
      { status: 400 }
    );
  }

  await db.integration.update({
    where: { id: "main" },
    data: { tiktokAppKey: appKey, tiktokAppSecret: appSecret, tiktokServiceId: serviceId },
  });

  const url = buildTikTokAuthUrl({ serviceId });
  return NextResponse.json({ url });
}

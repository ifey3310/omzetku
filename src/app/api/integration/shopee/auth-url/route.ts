import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getIntegration } from "@/lib/seed";
import { buildShopeeAuthUrl } from "@/lib/shopee";

export const dynamic = "force-dynamic";

/**
 * Buat tautan otorisasi Shopee (Nyata).
 * Seller membuka tautan ini, login ke akun Shopee-nya, dan menyetujui akses
 * aplikasi — setelah itu Shopee mengembalikan auth_code ke callback URL.
 */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    partnerId?: string;
    partnerKey?: string;
    shopId?: string;
    env?: "live" | "sandbox";
  } | null;

  const current = await getIntegration();
  const partnerId = body?.partnerId?.trim() || current.shopeePartnerId;
  const partnerKey = body?.partnerKey?.trim() || current.shopeePartnerKey;
  const shopId = body?.shopId?.trim() || current.shopeeShopId || undefined;
  const env = body?.env ?? (current.shopeeEnv === "live" ? "live" : "sandbox");

  if (!partnerId || !partnerKey) {
    return NextResponse.json(
      { error: "Isi Partner ID dan Partner Key terlebih dahulu" },
      { status: 400 }
    );
  }

  // Simpan kredensial agar callback bisa menukar kode
  await db.integration.update({
    where: { id: "main" },
    data: {
      shopeePartnerId: partnerId,
      shopeePartnerKey: partnerKey,
      shopeeShopId: shopId ?? null,
      shopeeEnv: env,
    },
  });

  const origin = req.headers.get("origin") ?? req.nextUrl.origin;
  const redirect = `${origin}/api/integration/shopee/callback`;
  const url = buildShopeeAuthUrl({ partnerId, partnerKey, shopId, env }, redirect);

  return NextResponse.json({ url, redirect });
}

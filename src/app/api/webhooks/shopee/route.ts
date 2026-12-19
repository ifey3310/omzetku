import { NextRequest, NextResponse } from "next/server";
import { getIntegration } from "@/lib/seed";
import { verifyShopeeWebhook } from "@/lib/shopee";
import { runLiveSync } from "@/lib/live-sync";

export const dynamic = "force-dynamic";

/**
 * Webhook Shopee (Nyata) — push realtime saat ada order baru.
 * Signature: HMAC-SHA256(partner_key, full_url + raw_body) pada header "Authorization".
 * Daftarkan URL publik ini di Shopee Open Platform Console > Push Mechanism.
 */
export async function POST(req: NextRequest) {
  const integ = await getIntegration();
  if (!integ.shopeePartnerKey) {
    return NextResponse.json({ error: "Belum terpasang kredensial Shopee" }, { status: 400 });
  }

  const raw = await req.text();
  const signature =
    req.headers.get("authorization")?.replace(/^sha256=/, "") ?? "";
  const url = req.url;

  if (!verifyShopeeWebhook(integ.shopeePartnerKey, url, raw, signature)) {
    return NextResponse.json({ error: "Signature tidak valid" }, { status: 401 });
  }

  // Pesanan baru ditarik penuh lewat API resmi (aman & lengkap)
  await runLiveSync().catch(() => undefined);
  return NextResponse.json({ ok: true });
}

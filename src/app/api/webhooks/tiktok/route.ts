import { NextRequest, NextResponse } from "next/server";
import { getIntegration } from "@/lib/seed";
import { verifyTikTokWebhook } from "@/lib/tiktok";
import { runLiveSync } from "@/lib/live-sync";

export const dynamic = "force-dynamic";

/**
 * Webhook TikTok Shop (Nyata) — push realtime saat ada order baru.
 * Signature: HMAC-SHA256(app_secret, raw_body) pada header "x-tts-signature".
 * Daftarkan URL publik ini di TikTok Shop Partner Center > Webhooks.
 */
export async function POST(req: NextRequest) {
  const integ = await getIntegration();
  if (!integ.tiktokAppSecret) {
    return NextResponse.json({ error: "Belum terpasang kredensial TikTok" }, { status: 400 });
  }

  const raw = await req.text();
  const signature = req.headers.get("x-tts-signature") ?? "";

  if (!verifyTikTokWebhook(integ.tiktokAppSecret, raw, signature)) {
    return NextResponse.json({ error: "Signature tidak valid" }, { status: 401 });
  }

  await runLiveSync().catch(() => undefined);
  return NextResponse.json({ ok: true });
}

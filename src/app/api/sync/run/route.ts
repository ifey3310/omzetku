import { NextResponse } from "next/server";
import { getIntegration } from "@/lib/seed";
import { runDemoSync } from "@/lib/demo-sync";
import { runLiveSync } from "@/lib/live-sync";
import type { SyncResult } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Jalankan sinkronisasi.
 * - Mode demo: mensimulasikan pesanan baru masuk otomatis.
 * - Mode live: menarik pesanan asli dari Shopee & TikTok Shop API
 *   (hanya berjalan bila toko sudah terhubung).
 *
 * POST → dipanggil aplikasi (tombol Sync / auto-sync dari browser).
 * GET  → dipanggil cron hosting (mis. Vercel Cron setiap hari).
 */
export async function POST() {
  return runSync();
}

export async function GET() {
  return runSync();
}

async function runSync() {
  const integ = await getIntegration();

  if (integ.demoMode) {
    const result = await runDemoSync();
    const payload: SyncResult = {
      ok: true,
      mode: "demo",
      newOrders: result.newOrders,
      platforms: result.platforms,
      message:
        result.newOrders === 0
          ? "Tidak ada pesanan baru pada siklus ini"
          : `${result.newOrders} pesanan baru masuk dari ${result.platforms.join(" & ")}`,
    };
    return NextResponse.json(payload);
  }

  const result = await runLiveSync();
  const connected =
    integ.shopeeStatus === "connected" || integ.tiktokStatus === "connected";
  const payload: SyncResult = {
    ok: result.errors.length === 0,
    mode: "live",
    newOrders: result.newOrders,
    platforms: result.platforms,
    message: connected
      ? result.errors.length > 0
        ? `Sinkron selesai dengan galat: ${result.errors[0]}`
        : `${result.newOrders} pesanan baru tersinkron`
      : "Belum ada toko yang terhubung. Hubungkan di menu Integrasi.",
  };
  return NextResponse.json(payload);
}

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSchema } from "@/lib/bootstrap";
import { isCloudDb } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Unduh file database SQLite utuh (hanya untuk mode lokal).
 * Backup lengkap termasuk kredensial & pengaturan — simpan di tempat aman.
 * Untuk mode cloud (Turso), gunakan tombol "Backup JSON" saja.
 */
export async function GET() {
  if (isCloudDb) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "Mode cloud aktif — file .db tidak tersedia. Gunakan backup JSON (tombol Backup Data).",
      },
      { status: 400 }
    );
  }

  await ensureSchema();

  const { promises: fs } = await import("fs");
  const path = await import("path");
  const os = await import("os");

  const stamp = Date.now();
  const tmpPath = path.join(os.tmpdir(), `omzetku-snapshot-${stamp}.db`);

  try {
    // VACUUM INTO membuat salinan konsisten walau database sedang dipakai
    await db.$executeRawUnsafe(`VACUUM INTO '${tmpPath.replace(/'/g, "''")}'`);
    const buffer = await fs.readFile(tmpPath);
    await fs.unlink(tmpPath).catch(() => undefined);

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="omzetku-${new Date()
          .toISOString()
          .slice(0, 10)}.db"`,
      },
    });
  } catch (err) {
    await fs.unlink(tmpPath).catch(() => undefined);
    return NextResponse.json(
      {
        ok: false,
        message: `Gagal membuat snapshot: ${err instanceof Error ? err.message : "kesalahan tidak diketahui"}`,
      },
      { status: 500 }
    );
  }
}

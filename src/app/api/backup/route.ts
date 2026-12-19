import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSchema } from "@/lib/bootstrap";
import type { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

/**
 * Backup & restore data penjualan.
 *
 * GET  → unduh seluruh data (produk, pesanan, item, notifikasi)
 *        sebagai satu file JSON — bisa dipakai di mode lokal maupun cloud.
 * POST → pulihkan (restore) dari file JSON backup.
 *
 * Konfigurasi integrasi (kredensial toko & Telegram) tidak ikut
 * dibackup demi keamanan — silakan isi ulang di menu Integrasi.
 */

interface BackupFile {
  app: string;
  version: number;
  exportedAt: string;
  data: {
    products: unknown[];
    orders: unknown[];
    orderItems: unknown[];
    notifications: unknown[];
  };
}

export async function GET() {
  await ensureSchema();
  const [products, orders, orderItems, notifications] = await Promise.all([
    db.product.findMany(),
    db.order.findMany(),
    db.orderItem.findMany(),
    db.notification.findMany({ orderBy: { createdAt: "desc" }, take: 500 }),
  ]);

  const payload: BackupFile = {
    app: "omzetku",
    version: 1,
    exportedAt: new Date().toISOString(),
    data: { products, orders, orderItems, notifications },
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="omzetku-backup-${new Date()
        .toISOString()
        .slice(0, 10)}.json"`,
    },
  });
}

/**
 * DELETE → "Mulai dari Awal": hapus SEMUA produk, pesanan, item pesanan,
 * dan notifikasi (mis. untuk membersihkan data demo setelah pertama kali
 * online). Pengaturan fee & kredensial toko TIDAK ikut terhapus, dan data
 * demo tidak akan diisi ulang secara otomatis.
 */
export async function DELETE() {
  await ensureSchema();
  try {
    const wiped = await db.$transaction(async (tx) => {
      const orderItems = await tx.orderItem.deleteMany({});
      const notifications = await tx.notification.deleteMany({});
      const orders = await tx.order.deleteMany({});
      const products = await tx.product.deleteMany({});

      // Tandai "demo sudah dibersihkan" agar data demo tidak diisi ulang.
      await tx.appState.upsert({
        where: { id: "demoCleared" },
        update: { updatedAt: new Date() },
        create: { id: "demoCleared" },
      });

      return {
        products: products.count,
        orders: orders.count,
        orderItems: orderItems.count,
        notifications: notifications.count,
      };
    });

    return NextResponse.json({
      ok: true,
      message: `Berhasil! ${wiped.products} produk & ${wiped.orders} pesanan dihapus. Aplikasi siap diisi data toko aslimu.`,
      wiped,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        message: `Gagal menghapus data: ${err instanceof Error ? err.message : "kesalahan tidak diketahui"}`,
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  await ensureSchema();
  let body: BackupFile;
  try {
    body = (await request.json()) as BackupFile;
  } catch {
    return NextResponse.json(
      { ok: false, message: "File backup tidak valid (bukan JSON)." },
      { status: 400 }
    );
  }

  if (body?.app !== "omzetku" || !body?.data) {
    return NextResponse.json(
      { ok: false, message: "File bukan backup OmzetKu yang valid." },
      { status: 400 }
    );
  }

  const { products, orders, orderItems, notifications } = body.data;
  if (!Array.isArray(products) || !Array.isArray(orders) || !Array.isArray(orderItems)) {
    return NextResponse.json(
      { ok: false, message: "Struktur data backup tidak dikenali." },
      { status: 400 }
    );
  }

  try {
    const restored = await db.$transaction(async (tx) => {
      // Hapus data lama (anak dulu, orang tua kemudian)
      await tx.orderItem.deleteMany({});
      await tx.notification.deleteMany({});
      await tx.order.deleteMany({});
      await tx.product.deleteMany({});

      // Pulihkan (orang tua dulu)
      if (products.length > 0) {
        await tx.product.createMany({
          data: products as Prisma.ProductCreateManyInput[],
        });
      }
      if (orders.length > 0) {
        await tx.order.createMany({ data: orders as Prisma.OrderCreateManyInput[] });
      }
      if (orderItems.length > 0) {
        await tx.orderItem.createMany({
          data: orderItems as Prisma.OrderItemCreateManyInput[],
        });
      }
      if (Array.isArray(notifications) && notifications.length > 0) {
        await tx.notification.createMany({
          data: notifications.slice(0, 500) as Prisma.NotificationCreateManyInput[],
        });
      }

      return {
        products: products.length,
        orders: orders.length,
        orderItems: orderItems.length,
        notifications: Array.isArray(notifications) ? notifications.length : 0,
      };
    });

    return NextResponse.json({
      ok: true,
      message: `Restore berhasil: ${restored.products} produk, ${restored.orders} pesanan, ${restored.orderItems} item pesanan.`,
      restored,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        message: `Restore gagal: ${err instanceof Error ? err.message : "kesalahan tidak diketahui"}`,
      },
      { status: 500 }
    );
  }
}

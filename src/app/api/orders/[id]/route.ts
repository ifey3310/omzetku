import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import type { OrderDTO, Platform } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Ubah status pesanan (aksi seller: kirim, selesaikan, batalkan). */
export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => null)) as {
    status?: string;
    note?: string;
  } | null;
  if (!body?.status) {
    return NextResponse.json({ error: "Status wajib diisi" }, { status: 400 });
  }

  const allowed = ["UNPAID", "READY_TO_SHIP", "SHIPPED", "COMPLETED", "CANCELLED"];
  if (!allowed.includes(body.status)) {
    return NextResponse.json({ error: "Status tidak valid" }, { status: 400 });
  }

  const order = await db.order.findUnique({ where: { id }, include: { items: true } });
  if (!order) {
    return NextResponse.json({ error: "Pesanan tidak ditemukan" }, { status: 404 });
  }

  const wasCancelled = order.status === "CANCELLED";
  const willBeCancelled = body.status === "CANCELLED";

  // Sinkron stok: batalkan -> kembalikan stok; aktif kembali -> kurangi lagi
  if (!wasCancelled && willBeCancelled) {
    for (const it of order.items) {
      if (it.productId) {
        await db.product.update({
          where: { id: it.productId },
          data: { stock: { increment: it.qty } },
        });
      }
    }
  } else if (wasCancelled && !willBeCancelled) {
    for (const it of order.items) {
      if (it.productId) {
        await db.product.update({
          where: { id: it.productId },
          data: { stock: { decrement: it.qty } },
        });
      }
    }
  }

  const updated = await db.order.update({
    where: { id },
    data: {
      status: body.status,
      note: body.note ?? order.note,
      ...(willBeCancelled && !wasCancelled ? { profit: 0 } : {}),
    },
    include: { items: true },
  });

  if (willBeCancelled && !wasCancelled) {
    await db.notification.create({
      data: {
        type: "SYSTEM",
        title: "Pesanan dibatalkan",
        message: `${order.orderRef} dibatalkan. Stok produk sudah dikembalikan.`,
      },
    });
  }

  const dto: OrderDTO = {
    id: updated.id,
    platform: updated.platform as Platform,
    orderRef: updated.orderRef,
    customerName: updated.customerName,
    city: updated.city,
    subtotal: updated.subtotal,
    shippingFee: updated.shippingFee,
    shippingCost: updated.shippingCost,
    adminFee: updated.adminFee,
    payout: updated.payout,
    cogs: updated.cogs,
    profit: updated.profit,
    status: updated.status as OrderDTO["status"],
    note: updated.note,
    orderDate: updated.orderDate.toISOString(),
    items: updated.items.map((it) => ({
      id: it.id,
      productId: it.productId,
      name: it.name,
      qty: it.qty,
      unitPrice: it.unitPrice,
      unitCogs: it.unitCogs,
    })),
  };

  return NextResponse.json(dto);
}

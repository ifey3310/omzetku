import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Perbarui produk: stok, harga, batas stok minimum, status. */
export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => null)) as {
    stock?: number;
    priceShopee?: number;
    priceTiktok?: number;
    cogs?: number;
    lowStockThreshold?: number;
    isActive?: boolean;
  } | null;

  if (!body) {
    return NextResponse.json({ error: "Data tidak valid" }, { status: 400 });
  }

  const product = await db.product.findUnique({ where: { id } });
  if (!product) {
    return NextResponse.json({ error: "Produk tidak ditemukan" }, { status: 404 });
  }

  const updated = await db.product.update({
    where: { id },
    data: {
      ...(typeof body.stock === "number" ? { stock: Math.max(0, Math.round(body.stock)) } : {}),
      ...(typeof body.priceShopee === "number" ? { priceShopee: body.priceShopee } : {}),
      ...(typeof body.priceTiktok === "number" ? { priceTiktok: body.priceTiktok } : {}),
      ...(typeof body.cogs === "number" ? { cogs: body.cogs } : {}),
      ...(typeof body.lowStockThreshold === "number" ? { lowStockThreshold: body.lowStockThreshold } : {}),
      ...(typeof body.isActive === "boolean" ? { isActive: body.isActive } : {}),
    },
  });

  if (
    typeof body.stock === "number" &&
    updated.stock <= updated.lowStockThreshold
  ) {
    await db.notification.create({
      data: {
        type: "LOW_STOCK",
        title: "Stok menipis",
        message: `${updated.name} tersisa ${updated.stock} unit. Segera restock.`,
      },
    });
  }

  return NextResponse.json(updated);
}

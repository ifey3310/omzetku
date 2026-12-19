import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/seed";
import type { ProductDTO } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeeded();

  const since = new Date();
  since.setDate(since.getDate() - 30);

  const [products, recentItems] = await Promise.all([
    db.product.findMany({ orderBy: { name: "asc" } }),
    db.orderItem.findMany({
      where: { order: { orderDate: { gte: since }, status: { not: "CANCELLED" } } },
      select: { productId: true, qty: true },
    }),
  ]);

  const soldMap = new Map<string, number>();
  for (const it of recentItems) {
    if (it.productId) soldMap.set(it.productId, (soldMap.get(it.productId) ?? 0) + it.qty);
  }

  const dto: ProductDTO[] = products.map((p) => ({
    id: p.id,
    sku: p.sku,
    name: p.name,
    category: p.category,
    cogs: p.cogs,
    priceShopee: p.priceShopee,
    priceTiktok: p.priceTiktok,
    stock: p.stock,
    lowStockThreshold: p.lowStockThreshold,
    isActive: p.isActive,
    sold30d: soldMap.get(p.id) ?? 0,
  }));

  return NextResponse.json(dto);
}

/** Tambah produk baru ke katalog. */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as Partial<ProductDTO> | null;
  if (!body?.name || !body.sku) {
    return NextResponse.json(
      { error: "Nama produk dan SKU wajib diisi" },
      { status: 400 }
    );
  }

  const exists = await db.product.findUnique({ where: { sku: body.sku } });
  if (exists) {
    return NextResponse.json({ error: "SKU sudah dipakai produk lain" }, { status: 400 });
  }

  const product = await db.product.create({
    data: {
      sku: body.sku,
      name: body.name,
      category: body.category ?? "Lainnya",
      cogs: body.cogs ?? 0,
      priceShopee: body.priceShopee ?? 0,
      priceTiktok: body.priceTiktok ?? body.priceShopee ?? 0,
      stock: body.stock ?? 0,
      lowStockThreshold: body.lowStockThreshold ?? 5,
    },
  });

  return NextResponse.json(product, { status: 201 });
}

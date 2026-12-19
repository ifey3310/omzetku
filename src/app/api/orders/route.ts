import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/seed";
import type { OrderDTO, Platform } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  await ensureSeeded();

  const sp = req.nextUrl.searchParams;
  const platform = sp.get("platform"); // SHOPEE | TIKTOK | null
  const status = sp.get("status");
  const q = sp.get("q")?.trim();
  const from = sp.get("from");
  const to = sp.get("to");
  const page = Math.max(1, Number(sp.get("page") ?? "1"));
  const pageSize = 15;

  const where: Record<string, unknown> = {};
  if (platform === "SHOPEE" || platform === "TIKTOK") where.platform = platform;
  if (status && status !== "ALL") where.status = status;
  if (q) {
    where.OR = [
      { orderRef: { contains: q } },
      { customerName: { contains: q } },
      { city: { contains: q } },
    ];
  }
  if (from || to) {
    where.orderDate = {};
    if (from) where.orderDate.gte = new Date(`${from}T00:00:00`);
    if (to) where.orderDate.lte = new Date(`${to}T23:59:59`);
  }

  const [total, orders] = await Promise.all([
    db.order.count({ where }),
    db.order.findMany({
      where,
      include: { items: true },
      orderBy: { orderDate: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  const dto: OrderDTO[] = orders.map((o) => ({
    id: o.id,
    platform: o.platform as Platform,
    orderRef: o.orderRef,
    customerName: o.customerName,
    city: o.city,
    subtotal: o.subtotal,
    shippingFee: o.shippingFee,
    shippingCost: o.shippingCost,
    adminFee: o.adminFee,
    payout: o.payout,
    cogs: o.cogs,
    profit: o.profit,
    status: o.status as OrderDTO["status"],
    note: o.note,
    orderDate: o.orderDate.toISOString(),
    items: o.items.map((it) => ({
      id: it.id,
      productId: it.productId,
      name: it.name,
      qty: it.qty,
      unitPrice: it.unitPrice,
      unitCogs: it.unitCogs,
    })),
  }));

  return NextResponse.json({
    orders: dto,
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  });
}

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/seed";
import type { Platform, ProfitResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

function parsePeriod(period: string): number {
  if (period === "7d") return 7;
  if (period === "90d") return 90;
  return 30;
}

export async function GET(req: NextRequest) {
  await ensureSeeded();

  const period = req.nextUrl.searchParams.get("period") ?? "30d";
  const days = parsePeriod(period);

  const start = new Date();
  start.setDate(start.getDate() - (days - 1));
  start.setHours(0, 0, 0, 0);

  const orders = await db.order.findMany({
    where: { orderDate: { gte: start } },
    include: { items: true },
  });
  const valid = orders.filter((o) => o.status !== "CANCELLED");
  const cancelled = orders.length - valid.length;

  const totals = valid.reduce(
    (a, o) => ({
      revenue: a.revenue + o.subtotal,
      adminFee: a.adminFee + o.adminFee,
      cogs: a.cogs + o.cogs,
      shippingCost: a.shippingCost + o.shippingCost,
      shippingFee: a.shippingFee + o.shippingFee,
      profit: a.profit + o.profit,
    }),
    { revenue: 0, adminFee: 0, cogs: 0, shippingCost: 0, shippingFee: 0, profit: 0 }
  );

  // Per platform
  const platforms: Platform[] = ["SHOPEE", "TIKTOK"];
  const byPlatform = platforms.map((p) => {
    const list = valid.filter((o) => o.platform === p);
    return {
      platform: p,
      orders: list.length,
      revenue: list.reduce((s, o) => s + o.subtotal, 0),
      adminFee: list.reduce((s, o) => s + o.adminFee, 0),
      profit: list.reduce((s, o) => s + o.profit, 0),
    };
  });

  // Per produk
  const prodAgg = new Map<
    string,
    { name: string; qty: number; revenue: number; adminFee: number; cogs: number; shippingCost: number; profit: number }
  >();
  const feePctByPlatform: Record<string, number> = {
    SHOPEE: totals.revenue > 0 ? (totals.adminFee / totals.revenue) * 100 : 0,
    TIKTOK: totals.revenue > 0 ? (totals.adminFee / totals.revenue) * 100 : 0,
  };
  for (const o of valid) {
    for (const it of o.items) {
      const cur =
        prodAgg.get(it.name) ??
        { name: it.name, qty: 0, revenue: 0, adminFee: 0, cogs: 0, shippingCost: 0, profit: 0 };
      const itemRevenue = it.unitPrice * it.qty;
      cur.qty += it.qty;
      cur.revenue += itemRevenue;
      cur.adminFee += (itemRevenue * (feePctByPlatform[o.platform] ?? 0)) / 100;
      cur.cogs += it.unitCogs * it.qty;
      cur.shippingCost += o.shippingCost / Math.max(1, o.items.length);
      cur.profit += (it.unitPrice - it.unitCogs) * it.qty;
      prodAgg.set(it.name, cur);
    }
  }
  const byProduct = [...prodAgg.values()]
    .map((p) => ({
      name: p.name,
      qty: p.qty,
      revenue: Math.round(p.revenue),
      adminFee: Math.round(p.adminFee),
      cogs: Math.round(p.cogs),
      shippingCost: Math.round(p.shippingCost),
      profit: Math.round(p.revenue - p.adminFee - p.cogs - p.shippingCost),
      marginPct: p.revenue > 0 ? ((p.revenue - p.adminFee - p.cogs - p.shippingCost) / p.revenue) * 100 : 0,
    }))
    .sort((a, b) => b.profit - a.profit);

  // Profit harian
  const dailyMap = new Map<string, number>();
  for (let i = 0; i < days; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    dailyMap.set(d.toISOString().slice(0, 10), 0);
  }
  for (const o of valid) {
    const key = o.orderDate.toISOString().slice(0, 10);
    if (dailyMap.has(key)) dailyMap.set(key, (dailyMap.get(key) ?? 0) + o.profit);
  }

  const payload: ProfitResponse = {
    period,
    totals: {
      revenue: totals.revenue,
      adminFee: totals.adminFee,
      cogs: totals.cogs,
      shippingCost: totals.shippingCost,
      shippingFee: totals.shippingFee,
      profit: totals.profit,
      marginPct: totals.revenue > 0 ? (totals.profit / totals.revenue) * 100 : 0,
      orders: valid.length,
      cancelledOrders: cancelled,
    },
    byPlatform,
    byProduct,
    dailyProfit: [...dailyMap.entries()].map(([date, profit]) => ({ date, profit })),
  };

  return NextResponse.json(payload);
}

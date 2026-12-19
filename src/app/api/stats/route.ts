import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded, getIntegration } from "@/lib/seed";
import type { DailySeriesPoint, OrderDTO, Platform } from "@/lib/types";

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

  const now = new Date();
  const start = new Date(now);
  start.setDate(now.getDate() - (days - 1));
  start.setHours(0, 0, 0, 0);

  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const yesterdayStart = new Date(todayStart);
  yesterdayStart.setDate(yesterdayStart.getDate() - 1);

  const orders = await db.order.findMany({
    where: { orderDate: { gte: start } },
    include: { items: true },
    orderBy: { orderDate: "desc" },
  });

  const valid = orders.filter((o) => o.status !== "CANCELLED");
  const revenue = (list: typeof orders) =>
    list.reduce((s, o) => s + o.subtotal, 0);

  const todayOrders = valid.filter((o) => o.orderDate >= todayStart);
  const yesterdayOrders = valid.filter(
    (o) => o.orderDate >= yesterdayStart && o.orderDate < todayStart
  );

  const revenueToday = revenue(todayOrders);
  const revenueYesterday = revenue(yesterdayOrders);
  const delta =
    revenueYesterday === 0
      ? revenueToday > 0
        ? 100
        : 0
      : ((revenueToday - revenueYesterday) / revenueYesterday) * 100;

  // Deret harian per platform
  const dailyMap = new Map<string, DailySeriesPoint>();
  for (let i = 0; i < days; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const key = d.toISOString().slice(0, 10);
    dailyMap.set(key, { date: key, shopee: 0, tiktok: 0, orders: 0 });
  }
  for (const o of valid) {
    const key = o.orderDate.toISOString().slice(0, 10);
    const point = dailyMap.get(key);
    if (!point) continue;
    if (o.platform === "SHOPEE") point.shopee += o.subtotal;
    else point.tiktok += o.subtotal;
    point.orders += 1;
  }

  // Top produk (berdasarkan qty)
  const productAgg = new Map<string, { name: string; qty: number; revenue: number; profit: number }>();
  for (const o of valid) {
    for (const it of o.items) {
      const key = it.name;
      const cur = productAgg.get(key) ?? { name: it.name, qty: 0, revenue: 0, profit: 0 };
      cur.qty += it.qty;
      cur.revenue += it.unitPrice * it.qty;
      cur.profit += (it.unitPrice - it.unitCogs) * it.qty;
      productAgg.set(key, cur);
    }
  }
  const topProducts = [...productAgg.values()]
    .sort((a, b) => b.qty - a.qty)
    .slice(0, 5);

  const recentOrders: OrderDTO[] = orders.slice(0, 6).map((o) => ({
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

  const unreadNotifications = await db.notification.count({
    where: { isRead: false },
  });
  const integration = await getIntegration();

  const revenuePeriod = revenue(valid);
  const profitPeriod = valid.reduce((s, o) => s + o.profit, 0);
  const itemsSold = valid.reduce(
    (s, o) => s + o.items.reduce((x, it) => x + it.qty, 0),
    0
  );

  return NextResponse.json({
    period,
    kpi: {
      revenueToday,
      revenueTodayDelta: Math.round(delta * 10) / 10,
      ordersToday: todayOrders.length,
      revenuePeriod,
      ordersPeriod: valid.length,
      profitPeriod,
      marginPct: revenuePeriod > 0 ? (profitPeriod / revenuePeriod) * 100 : 0,
      itemsSoldPeriod: itemsSold,
    },
    daily: [...dailyMap.values()],
    platformSplit: {
      shopee: valid.filter((o) => o.platform === "SHOPEE").reduce((s, o) => s + o.subtotal, 0),
      tiktok: valid.filter((o) => o.platform === "TIKTOK").reduce((s, o) => s + o.subtotal, 0),
    },
    topProducts,
    recentOrders,
    unreadNotifications,
    lastSyncAt: integration.lastSyncAt?.toISOString() ?? null,
    demoMode: integration.demoMode,
  });
}

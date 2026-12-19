"use client";

import { useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { id as localeId } from "date-fns/locale";
import {
  Boxes,
  CircleDollarSign,
  PackageCheck,
  ShoppingBag,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  LoadingRows,
  PlatformBadge,
  SectionCard,
  SHOPEE_COLOR,
  StatCard,
  StatusBadge,
  TIKTOK_COLOR,
} from "@/components/shared";
import { formatIDR, formatIDRCompact, formatNumber, formatTimeAgo } from "@/lib/format";
import type { StatsResponse } from "@/lib/types";

const PERIODS = [
  { value: "7d", label: "7 Hari" },
  { value: "30d", label: "30 Hari" },
  { value: "90d", label: "90 Hari" },
];

export function DashboardView({ onOpenOrder }: { onOpenOrder?: () => void }) {
  const [period, setPeriod] = useState("30d");

  const { data, isLoading } = useQuery<StatsResponse>({
    queryKey: ["stats", period],
    queryFn: async () => {
      const res = await fetch(`/api/stats?period=${period}`);
      if (!res.ok) throw new Error("Gagal memuat statistik");
      return res.json();
    },
    refetchInterval: 15000,
  });

  if (isLoading || !data) {
    return (
      <div className="space-y-4">
        <LoadingRows rows={6} />
      </div>
    );
  }

  const { kpi, daily, platformSplit, topProducts, recentOrders } = data;

  const chartData = daily.map((d) => ({
    ...d,
    label: new Date(d.date).toLocaleDateString("id-ID", { day: "numeric", month: "short" }),
    total: d.shopee + d.tiktok,
  }));

  const pieData = [
    { name: "Shopee", value: platformSplit.shopee, color: SHOPEE_COLOR },
    { name: "TikTok Shop", value: platformSplit.tiktok, color: TIKTOK_COLOR },
  ];
  const platformTotal = platformSplit.shopee + platformSplit.tiktok || 1;

  const maxProductQty = Math.max(...topProducts.map((p) => p.qty), 1);

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* KPI */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <StatCard
          title="Omzet Hari Ini"
          value={formatIDR(kpi.revenueToday)}
          icon={CircleDollarSign}
          delta={kpi.revenueTodayDelta}
        />
        <StatCard
          title="Pesanan Hari Ini"
          value={`${formatNumber(kpi.ordersToday)} pesanan`}
          icon={ShoppingBag}
        />
        <StatCard
          title={`Profit Periode Ini`}
          value={formatIDR(kpi.profitPeriod)}
          sub={`Margin bersih ${(kpi.marginPct ?? 0).toFixed(1)}%`}
          icon={Wallet}
          tone="positive"
        />
        <StatCard
          title="Produk Terjual"
          value={`${formatNumber(kpi.itemsSoldPeriod)} unit`}
          sub={`${formatNumber(kpi.ordersPeriod)} pesanan valid`}
          icon={PackageCheck}
        />
      </div>

      {/* Grafik omzet + donut platform */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <SectionCard
          title="Tren Omzet Penjualan"
          description="Shopee vs TikTok Shop per hari"
          className="lg:col-span-2"
          action={
            <Tabs value={period} onValueChange={setPeriod}>
              <TabsList className="h-8">
                {PERIODS.map((p) => (
                  <TabsTrigger key={p.value} value={p.value} className="px-2 text-xs sm:px-3">
                    {p.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          }
        >
          <div className="h-64 sm:h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="gShopee" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={SHOPEE_COLOR} stopOpacity={0.35} />
                    <stop offset="100%" stopColor={SHOPEE_COLOR} stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="gTiktok" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={TIKTOK_COLOR} stopOpacity={0.35} />
                    <stop offset="100%" stopColor={TIKTOK_COLOR} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11 }}
                  interval="preserveStartEnd"
                  minTickGap={24}
                  stroke="hsl(var(--muted-foreground))"
                />
                <YAxis
                  tick={{ fontSize: 11 }}
                  tickFormatter={(v: number) => formatIDRCompact(v)}
                  width={64}
                  stroke="hsl(var(--muted-foreground))"
                />
                <Tooltip
                  formatter={(value: number | string, name: string) => [
                    formatIDR(Number(value)),
                    name === "shopee" ? "Shopee" : "TikTok Shop",
                  ]}
                  labelStyle={{ fontWeight: 600 }}
                  contentStyle={{
                    borderRadius: 12,
                    border: "1px solid hsl(var(--border))",
                    fontSize: 13,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="shopee"
                  name="shopee"
                  stackId="1"
                  stroke={SHOPEE_COLOR}
                  strokeWidth={2}
                  fill="url(#gShopee)"
                />
                <Area
                  type="monotone"
                  dataKey="tiktok"
                  name="tiktok"
                  stackId="1"
                  stroke={TIKTOK_COLOR}
                  strokeWidth={2}
                  fill="url(#gTiktok)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard title="Perbandingan Platform" description="Porsi omzet per marketplace">
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={56}
                  outerRadius={84}
                  paddingAngle={3}
                  strokeWidth={0}
                >
                  {pieData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: number | string) => formatIDR(Number(value))}
                  contentStyle={{
                    borderRadius: 12,
                    border: "1px solid hsl(var(--border))",
                    fontSize: 13,
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 space-y-2">
            {pieData.map((p) => (
              <div key={p.name} className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: p.color }}
                    aria-hidden
                  />
                  {p.name}
                </span>
                <span className="font-semibold tabular-nums">
                  {((p.value / platformTotal) * 100).toFixed(1)}%
                </span>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>

      {/* Top produk + pesanan terbaru */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SectionCard
          title="Produk Terlaris"
          description="5 besar berdasarkan jumlah terjual"
        >
          <div className="space-y-3">
            {topProducts.map((p) => (
              <div key={p.name}>
                <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                  <span className="truncate font-medium">{p.name}</span>
                  <span className="whitespace-nowrap text-xs text-muted-foreground">
                    {formatNumber(p.qty)} terjual · {formatIDRCompact(p.revenue)}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{ width: `${(p.qty / maxProductQty) * 100}%` }}
                  />
                </div>
              </div>
            ))}
            {topProducts.length === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Belum ada penjualan pada periode ini
              </p>
            )}
          </div>
        </SectionCard>

        <SectionCard
          title="Pesanan Terbaru"
          description="Masuk otomatis dari Shopee & TikTok Shop"
          action={
            onOpenOrder ? (
              <Button variant="outline" size="sm" onClick={onOpenOrder}>
                Lihat Semua
              </Button>
            ) : undefined
          }
        >
          <div className="space-y-3">
            {recentOrders.map((o) => (
              <div
                key={o.id}
                className="flex items-center justify-between gap-3 rounded-xl border p-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <PlatformBadge platform={o.platform} />
                    <StatusBadge status={o.status} />
                    <span className="text-xs text-muted-foreground">
                      {formatDistanceToNow(new Date(o.orderDate), {
                        locale: localeId,
                        addSuffix: true,
                      })}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-sm font-medium">
                    {o.items.map((it) => it.name).join(", ")}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {o.customerName} · {o.city}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold tabular-nums">{formatIDR(o.subtotal)}</p>
                  <p
                    className={
                      o.profit >= 0
                        ? "text-xs font-medium text-emerald-600 dark:text-emerald-400"
                        : "text-xs font-medium text-red-600 dark:text-red-400"
                    }
                  >
                    profit {formatIDR(o.profit)}
                  </p>
                </div>
              </div>
            ))}
            {recentOrders.length === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Belum ada pesanan — tunggu sinkronisasi berikutnya
              </p>
            )}
          </div>
        </SectionCard>
      </div>

      <div className="flex items-center justify-center gap-2 pb-2 text-xs text-muted-foreground">
        <TrendingUp className="h-3.5 w-3.5" aria-hidden />
        Data diperbarui otomatis tiap 15 detik · Sinkron terakhir{" "}
        {data.lastSyncAt ? formatTimeAgo(data.lastSyncAt) : "belum pernah"}
      </div>
    </div>
  );
}

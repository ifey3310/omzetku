"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { LoadingRows, PlatformBadge, SectionCard, SHOPEE_COLOR, TIKTOK_COLOR } from "@/components/shared";
import { formatIDR, formatIDRCompact, formatPct } from "@/lib/format";
import type { ProfitResponse } from "@/lib/types";

export function ProfitView() {
  const [period, setPeriod] = useState("30d");

  const { data, isLoading } = useQuery<ProfitResponse>({
    queryKey: ["profit", period],
    queryFn: async () => {
      const res = await fetch(`/api/profit?period=${period}`);
      if (!res.ok) throw new Error("Gagal memuat analisa profit");
      return res.json();
    },
    refetchInterval: 30000,
  });

  if (isLoading || !data) return <LoadingRows rows={8} />;

  const { totals, byPlatform, byProduct, dailyProfit } = data;

  const funnel = [
    { label: "Omzet penjualan", value: totals.revenue, color: "bg-emerald-500", negative: false },
    { label: "Fee marketplace", value: -totals.adminFee, color: "bg-rose-400", negative: true },
    { label: "Ongkir ditanggung", value: -totals.shippingCost, color: "bg-rose-400", negative: true },
    { label: "Modal produk (HPP)", value: -totals.cogs, color: "bg-rose-400", negative: true },
    { label: "Profit bersih", value: totals.profit, color: totals.profit >= 0 ? "bg-emerald-600" : "bg-red-600", negative: false },
  ];

  const chartData = dailyProfit.map((d) => ({
    ...d,
    label: new Date(d.date).toLocaleDateString("id-ID", { day: "numeric", month: "short" }),
  }));

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border p-4">
          <p className="text-xs text-muted-foreground">Profit Bersih</p>
          <p
            className={`mt-1 text-2xl font-bold tabular-nums ${
              totals.profit >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600"
            }`}
          >
            {formatIDR(totals.profit)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            dari {totals.orders} pesanan valid ({totals.cancelledOrders} dibatalkan)
          </p>
        </div>
        <div className="rounded-xl border p-4">
          <p className="text-xs text-muted-foreground">Margin Profit</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{formatPct(totals.marginPct)}</p>
          <p className="mt-1 text-xs text-muted-foreground">profit dibagi total omzet</p>
        </div>
        <div className="rounded-xl border p-4">
          <p className="text-xs text-muted-foreground">Total Fee Marketplace</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
            {formatIDR(totals.adminFee)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">potongan Shopee + TikTok Shop</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SectionCard
          title="Rincian Perhitungan"
          description="Dari omzet sampai uang masuk ke rekening"
        >
          <div className="space-y-3">
            {funnel.map((f) => (
              <div key={f.label}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="font-medium">{f.label}</span>
                  <span
                    className={`font-semibold tabular-nums ${
                      f.negative ? "text-rose-600 dark:text-rose-400" : ""
                    }`}
                  >
                    {formatIDR(f.value)}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className={`h-full rounded-full ${f.color}`}
                    style={{
                      width: `${Math.min(100, (Math.abs(f.value) / (totals.revenue || 1)) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard
          title="Profit Harian"
          description="Angka hijau berarti hari itu untung"
          action={
            <Tabs value={period} onValueChange={setPeriod}>
              <TabsList className="h-8">
                <TabsTrigger value="7d" className="px-2 text-xs">7 Hari</TabsTrigger>
                <TabsTrigger value="30d" className="px-2 text-xs">30 Hari</TabsTrigger>
                <TabsTrigger value="90d" className="px-2 text-xs">90 Hari</TabsTrigger>
              </TabsList>
            </Tabs>
          }
        >
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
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
                  formatter={(value: number | string) => formatIDR(Number(value))}
                  contentStyle={{
                    borderRadius: 12,
                    border: "1px solid hsl(var(--border))",
                    fontSize: 13,
                  }}
                />
                <Bar dataKey="profit" radius={[4, 4, 0, 0]} fill="#10B981" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <SectionCard title="Per Platform" description="Bandingkan performa kedua marketplace">
          <div className="space-y-3">
            {byPlatform.map((p) => (
              <div key={p.platform} className="rounded-xl border p-3">
                <div className="flex items-center justify-between">
                  <PlatformBadge platform={p.platform} />
                  <span className="text-xs text-muted-foreground">{p.orders} pesanan</span>
                </div>
                <div className="mt-2 space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Omzet</span>
                    <span className="font-semibold tabular-nums">{formatIDR(p.revenue)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Fee</span>
                    <span className="tabular-nums text-rose-600 dark:text-rose-400">
                      -{formatIDR(p.adminFee)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t pt-1">
                    <span className="font-medium">Profit</span>
                    <span
                      className={`font-bold tabular-nums ${
                        p.profit >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600"
                      }`}
                    >
                      {formatIDR(p.profit)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard
          title="Produk Paling Menguntungkan"
          description="Diurutkan dari profit tertinggi"
          className="lg:col-span-2"
        >
          <div className="max-h-96 overflow-y-auto rounded-xl border">
            <Table>
              <TableHeader className="sticky top-0 bg-background">
                <TableRow>
                  <TableHead>Produk</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">Omzet</TableHead>
                  <TableHead className="text-right">Modal</TableHead>
                  <TableHead className="text-right">Fee</TableHead>
                  <TableHead className="text-right">Profit</TableHead>
                  <TableHead className="text-right">Margin</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {byProduct.slice(0, 12).map((p) => (
                  <TableRow key={p.name}>
                    <TableCell className="max-w-48">
                      <span className="block truncate text-sm font-medium">{p.name}</span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{p.qty}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatIDR(p.revenue)}</TableCell>
                    <TableCell className="text-right tabular-nums text-rose-600 dark:text-rose-400">
                      -{formatIDR(p.cogs)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-rose-600 dark:text-rose-400">
                      -{formatIDR(p.adminFee)}
                    </TableCell>
                    <TableCell
                      className={`text-right font-semibold tabular-nums ${
                        p.profit >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600"
                      }`}
                    >
                      {formatIDR(p.profit)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{formatPct(p.marginPct)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Warna oranye mewakili Shopee, merah muda mewakili TikTok Shop pada grafik lainnya.
            Fee per produk dihitung proporsional dari pengaturan fee rata-rata.
          </p>
        </SectionCard>
      </div>
    </div>
  );
}

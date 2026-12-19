import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/seed";
import { ORDER_STATUS_LABEL } from "@/lib/types";

export const dynamic = "force-dynamic";

function csvCell(v: string | number): string {
  const s = String(v ?? "");
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Ekspor daftar pesanan ke CSV (dibuka langsung oleh Excel Indonesia,
 * delimiter titik-koma + BOM UTF-8 agar karakter tampil benar).
 */
export async function GET(req: NextRequest) {
  await ensureSeeded();

  const sp = req.nextUrl.searchParams;
  const platform = sp.get("platform");
  const from = sp.get("from");
  const to = sp.get("to");

  const where: Record<string, unknown> = {};
  if (platform === "SHOPEE" || platform === "TIKTOK") where.platform = platform;
  if (from || to) {
    where.orderDate = {};
    if (from) where.orderDate.gte = new Date(`${from}T00:00:00`);
    if (to) where.orderDate.lte = new Date(`${to}T23:59:59`);
  }

  const orders = await db.order.findMany({
    where,
    include: { items: true },
    orderBy: { orderDate: "desc" },
  });

  const header = [
    "No. Order",
    "Platform",
    "Tanggal",
    "Pembeli",
    "Kota",
    "Produk",
    "Qty",
    "Omzet (Rp)",
    "Ongkir Pembeli (Rp)",
    "Ongkir Ditanggung (Rp)",
    "Fee Marketplace (Rp)",
    "Uang Masuk (Rp)",
    "Modal (Rp)",
    "Profit (Rp)",
    "Status",
  ];

  const rows = orders.map((o) =>
    [
      o.orderRef,
      o.platform === "SHOPEE" ? "Shopee" : "TikTok Shop",
      o.orderDate.toISOString().slice(0, 16).replace("T", " "),
      o.customerName,
      o.city,
      o.items.map((it) => `${it.name} x${it.qty}`).join(", "),
      o.items.reduce((s, it) => s + it.qty, 0),
      o.subtotal,
      o.shippingFee,
      o.shippingCost,
      o.adminFee,
      o.payout,
      o.cogs,
      o.profit,
      ORDER_STATUS_LABEL[o.status as keyof typeof ORDER_STATUS_LABEL] ?? o.status,
    ]
      .map(csvCell)
      .join(";")
  );

  const totals = orders.reduce(
    (acc, o) => {
      if (o.status !== "CANCELLED") {
        acc.subtotal += o.subtotal;
        acc.adminFee += o.adminFee;
        acc.payout += o.payout;
        acc.cogs += o.cogs;
        acc.profit += o.profit;
      }
      return acc;
    },
    { subtotal: 0, adminFee: 0, payout: 0, cogs: 0, profit: 0 }
  );

  rows.push("");
  rows.push(
    ["TOTAL", "", "", "", "", "", "", totals.subtotal, "", "", totals.adminFee, totals.payout, totals.cogs, totals.profit, ""]
      .map(csvCell)
      .join(";")
  );

  const csv = `\uFEFF${[header.join(";"), ...rows].join("\r\n")}`;
  const filename = `laporan-penjualan-${new Date().toISOString().slice(0, 10)}.csv`;

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}

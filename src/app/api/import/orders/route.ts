import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSchema } from "@/lib/bootstrap";
import { getFeeConfig } from "@/lib/seed";
import { calcOrder } from "@/lib/fees";
import {
  MAX_FILE_BYTES,
  parseSpreadsheet,
  detectColumns,
  buildRawOrders,
  kolomHuruf,
  type ColumnMap,
  type ImportRole,
  type ParsedSheet,
} from "@/lib/importer";
import type { Platform } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Impor pesanan dari file ekspor Seller Center (xlsx/csv), TANPA API/partner:
 *
 * POST ?mode=preview → baca file, deteksi kolom, kembalikan ringkasan.
 * POST ?mode=commit  → buat pesanan sesuai pemetaan; duplikat dilewati.
 *
 * File TIDAK disimpan di mana pun — hanya dibaca sekali di memori.
 */

const ROLES: Array<{ role: ImportRole; label: string; wajib?: boolean }> = [
  { role: "orderId", label: "No. Pesanan (ID)", wajib: true },
  { role: "date", label: "Tanggal Pesanan" },
  { role: "product", label: "Nama Produk" },
  { role: "sku", label: "SKU" },
  { role: "qty", label: "Jumlah (Qty)" },
  { role: "unitPrice", label: "Harga Satuan" },
  { role: "rowTotal", label: "Total Bayar / Pendapatan" },
  { role: "status", label: "Status" },
  { role: "customer", label: "Nama Pembeli" },
  { role: "city", label: "Kota" },
];

async function readForm(req: NextRequest): Promise<{
  file: File;
  buf: Buffer;
  mode: "preview" | "commit";
  map?: ColumnMap;
  platform: Platform;
} | { error: string }> {
  const form = await req.formData().catch(() => null);
  if (!form) return { error: "Data formulir tidak valid." };

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Pilih file dulu (xlsx atau csv dari Seller Center)." };
  }
  if (file.size > MAX_FILE_BYTES) {
    return { error: "File terlalu besar (maksimal 10 MB)." };
  }

  const mode = req.nextUrl.searchParams.get("mode") === "commit" ? "commit" : "preview";
  const platform = String(form.get("platform") ?? "TIKTOK") === "SHOPEE" ? "SHOPEE" : "TIKTOK";

  let map: ColumnMap | undefined;
  if (mode === "commit") {
    try {
      const raw = JSON.parse(String(form.get("mapping") ?? "{}")) as ColumnMap;
      map = {};
      for (const { role } of ROLES) {
        const v = raw[role];
        if (typeof v === "number" && v >= 0) map[role] = v;
      }
    } catch {
      return { error: "Pemetaan kolom tidak valid." };
    }
  }

  const buf = Buffer.from(await file.arrayBuffer());
  return { file, buf, mode, map, platform };
}

function safeParse(buf: Buffer, filename: string): ParsedSheet | { error: string } {
  try {
    const sheet = parseSpreadsheet(buf, filename);
    if (sheet.totalRows === 0) {
      return { error: "File terbaca tetapi tidak ada baris data. Pastikan ini file ekspor pesanan." };
    }
    return sheet;
  } catch (err) {
    return {
      error: `File tidak bisa dibaca: ${err instanceof Error ? err.message : "format tidak dikenal"}`,
    };
  }
}

export async function POST(req: NextRequest) {
  await ensureSchema();

  const parsed = await readForm(req);
  if ("error" in parsed) {
    return NextResponse.json({ ok: false, message: parsed.error }, { status: 400 });
  }

  const sheet = safeParse(parsed.buf, parsed.file.name);
  if ("error" in sheet) {
    return NextResponse.json({ ok: false, message: sheet.error }, { status: 400 });
  }

  // ------------------------------------------------------------------ PREVIEW
  if (parsed.mode === "preview") {
    const detected = detectColumns(sheet.headers);
    const { orders, skippedNoAmount } = buildRawOrders(sheet, detected, parsed.platform);

    const previewOrders = orders.slice(0, 6).map((o) => ({
      orderId: o.orderId,
      date: o.orderDate.toISOString(),
      status: o.status,
      customer: o.customerName,
      itemCount: o.items.length,
      subtotal: o.items.reduce((s, it) => s + it.unitPrice * it.qty, 0),
      items: o.items.slice(0, 3).map((it) => ({
        name: it.product,
        qty: it.qty,
        unitPrice: it.unitPrice,
      })),
    }));

    const warnings: string[] = [];
    if (detected.orderId === undefined) {
      warnings.push("Kolom No. Pesanan belum terdeteksi — setiap baris akan jadi pesanan terpisah.");
    }
    if (detected.unitPrice === undefined && detected.rowTotal === undefined) {
      warnings.push("Kolom harga belum terdeteksi — pilih manual di 'Sesuaikan Kolom' agar nilai omzet benar.");
    }
    if (detected.date === undefined) {
      warnings.push("Kolom tanggal belum terdeteksi — semua pesanan akan memakai tanggal hari ini.");
    }
    if (skippedNoAmount > 0) {
      warnings.push(`${skippedNoAmount} baris tanpa nilai harga akan dilewati.`);
    }

    return NextResponse.json({
      ok: true,
      filename: parsed.file.name,
      platform: parsed.platform,
      totalRows: sheet.totalRows,
      totalOrders: orders.length,
      detected,
      headers: sheet.headers.map((h, i) => ({ label: h, letter: kolomHuruf(i) })),
      previewOrders,
      warnings,
    });
  }

  // ------------------------------------------------------------------- COMMIT
  const provided = parsed.map ?? {};
  const map = Object.keys(provided).length > 0 ? provided : detectColumns(sheet.headers);
  const { orders } = buildRawOrders(sheet, map, parsed.platform);
  if (orders.length === 0) {
    return NextResponse.json(
      { ok: false, message: "Tidak ada baris yang bisa diimpor dari file ini." },
      { status: 400 }
    );
  }

  const refs = orders.map((o) => o.orderId);
  const existing = await db.order.findMany({
    where: { orderRef: { in: refs } },
    select: { orderRef: true },
  });
  const existingRefs = new Set(existing.map((o) => o.orderRef));

  // Cocokkan produk: SKU dulu, lalu nama persis.
  const products = await db.product.findMany();
  const bySku = new Map(products.map((p) => [p.sku.trim().toLowerCase(), p]));
  const byName = new Map(products.map((p) => [p.name.trim().toLowerCase(), p]));

  const feeConfig = await getFeeConfig();
  let created = 0;
  let skippedDuplicate = 0;
  let importedItems = 0;
  let unmatchedItems = 0;
  let revenueTotal = 0;

  for (const raw of orders) {
    if (existingRefs.has(raw.orderId)) {
      skippedDuplicate++;
      continue;
    }

    // Gabungkan item dengan produk yang sama dalam satu pesanan
    const merged = new Map<
      string,
      { productId: string | null; name: string; qty: number; unitPrice: number; unitCogs: number }
    >();
    let cogsTotal = 0;
    for (const it of raw.items) {
      const p =
        (it.sku && bySku.get(it.sku.trim().toLowerCase())) ||
        byName.get(it.product.trim().toLowerCase()) ||
        null;
      if (!p) unmatchedItems++;
      const key = p?.id ?? `name:${it.product.toLowerCase()}`;
      const prev = merged.get(key);
      const qty = it.qty;
      cogsTotal += (p?.cogs ?? 0) * qty;
      if (prev) {
        prev.qty += qty;
      } else {
        merged.set(key, {
          productId: p?.id ?? null,
          name: p?.name ?? it.product,
          qty,
          unitPrice: it.unitPrice,
          unitCogs: p?.cogs ?? 0,
        });
      }
    }
    const items = [...merged.values()];
    const subtotal = items.reduce((s, it) => s + it.unitPrice * it.qty, 0);
    revenueTotal += subtotal;

    const calc = calcOrder({
      platform: parsed.platform,
      subtotal,
      cogs: cogsTotal,
      feeConfig,
    });

    const order = await db.order.create({
      data: {
        platform: parsed.platform,
        orderRef: raw.orderId,
        customerName: raw.customerName,
        city: raw.city,
        status: raw.status,
        orderDate: raw.orderDate,
        note: "Diimpor dari file Seller Center",
        isDemo: false,
        subtotal: calc.subtotal,
        shippingFee: calc.shippingFee,
        shippingCost: calc.shippingCost,
        adminFee: calc.adminFee,
        payout: calc.payout,
        cogs: calc.cogs,
        profit: raw.status === "CANCELLED" ? 0 : calc.profit,
        items: { create: items.map((it) => ({ ...it })) },
      },
    });
    created++;
    importedItems += items.length;

    // Stok berkurang untuk pesanan aktif (kecuali yang dibatalkan)
    if (raw.status !== "CANCELLED") {
      for (const it of items) {
        if (!it.productId) continue;
        const updated = await db.product.update({
          where: { id: it.productId },
          data: { stock: { decrement: it.qty } },
        });
        if (updated.stock <= updated.lowStockThreshold) {
          await db.notification.create({
            data: {
              type: "LOW_STOCK",
              title: "Stok menipis",
              message: `${updated.name} tersisa ${updated.stock} unit. Segera restock.`,
            },
          });
        }
      }
    }
  }

  if (created > 0) {
    await db.notification.create({
      data: {
        type: "SYNC_INFO",
        title: "Impor pesanan selesai",
        message: `${created} pesanan ${
          parsed.platform === "SHOPEE" ? "Shopee" : "TikTok Shop"
        } ditambahkan dari file${skippedDuplicate ? `, ${skippedDuplicate} duplikat dilewati` : ""}.`,
        platform: parsed.platform,
      },
    });
  }

  return NextResponse.json({
    ok: true,
    created,
    skippedDuplicate,
    importedItems,
    unmatchedItems,
    revenueTotal: Math.round(revenueTotal),
    message:
      created === 0
        ? "Tidak ada pesanan baru — semua nomor pesanan di file ini sudah ada di aplikasi (duplikat otomatis dilewati)."
        : `${created} pesanan berhasil diimpor${skippedDuplicate ? `, ${skippedDuplicate} duplikat dilewati` : ""}.`,
  });
}

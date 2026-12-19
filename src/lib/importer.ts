import * as XLSX from "xlsx";

/**
 * Impor pesanan dari file ekspor Seller Center (TikTok Shop / Shopee).
 *
 * Alur: file (xlsx/csv) dibaca → baris header dicari otomatis → kolom
 * dideteksi otomatis (bisa diubah manual di UI) → baris dikelompokkan per
 * nomor pesanan → dibuat sebagai pesanan OmzetKu (duplikat otomatis dilewati).
 */

export const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_ROWS = 5000;

export type ImportRole =
  | "orderId"
  | "date"
  | "status"
  | "customer"
  | "city"
  | "product"
  | "sku"
  | "qty"
  | "unitPrice"
  | "rowTotal";

export type ColumnMap = Partial<Record<ImportRole, number>>;

export interface ParsedSheet {
  headers: string[];
  rows: CellValue[][];
  totalRows: number;
}

export type CellValue = string | number | boolean | Date | null;

export interface PreviewRow {
  orderId: string;
  date: string; // ISO
  qty: number;
  unitPrice: number;
  rowTotal: number;
  product: string;
  sku: string;
  status: string;
  customer: string;
  city: string;
  valid: boolean;
}

// ---------------------------------------------------------------------------
// 1) Baca file → tabel mentah
// ---------------------------------------------------------------------------

function isCsvLike(filename: string, buf: Buffer): boolean {
  if (/\.csv$|\.tsv$|\.txt$/i.test(filename)) return true;
  // XLSX = "PK\x03\x04" (zip); kalau bukan, perlakukan sebagai teks CSV.
  return !(buf.length > 3 && buf[0] === 0x50 && buf[1] === 0x4b);
}

function detectDelimiter(text: string): string {
  const sample = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 8).join("\n");
  let best = ",";
  let bestCount = 0;
  for (const d of [",", ";", "\t", "|"]) {
    let count = 0;
    let inQuotes = false;
    for (const ch of sample) {
      if (ch === '"') inQuotes = !inQuotes;
      else if (ch === d && !inQuotes) count++;
    }
    if (count > bestCount) {
      best = d;
      bestCount = count;
    }
  }
  return best;
}

function parseCsv(text: string): string[][] {
  const delim = detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

const HEADER_KEYWORDS =
  /order|pesanan|id|sku|product|produk|item|barang|qty|quantity|jumlah|price|harga|amount|total|date|tanggal|time|waktu|status|buyer|pembeli|customer|pelanggan|city|kota|shipping|ongkir|fee|revenue|pendapatan|create|placed|recipient|penerima|variation|varian|name|nama|no\b|sn/i;

/** Cari baris header: baris dengan paling banyak teks yang mirip nama kolom. */
function findHeaderRow(rows: CellValue[][]): number {
  let bestIdx = 0;
  let bestScore = 0;
  const limit = Math.min(rows.length, 25);
  for (let i = 0; i < limit; i++) {
    const cells = rows[i] ?? [];
    let kwHits = 0;
    let textCells = 0;
    let numericCells = 0;
    for (const c of cells) {
      const s = String(c ?? "").trim();
      if (!s) continue;
      if (typeof c === "number") numericCells++;
      else textCells++;
      if (HEADER_KEYWORDS.test(s) && s.length < 60) kwHits++;
    }
    // Header bagian: banyak teks, banyak kata kunci, sedikit angka.
    const score = kwHits * 2 + textCells - numericCells * 2;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function parseSpreadsheet(buf: Buffer, filename: string): ParsedSheet {
  let matrix: CellValue[][];

  if (isCsvLike(filename, buf)) {
    const text = buf.toString("utf8").replace(/^\uFEFF/, "");
    matrix = parseCsv(text).map((r) => r.map((c) => (c === "" ? null : c)));
  } else {
    const wb = XLSX.read(buf, { type: "buffer", cellDates: true });
    const sheetName = wb.SheetNames[0];
    if (!sheetName) throw new Error("File tidak memiliki sheet data.");
    const sheet = wb.Sheets[sheetName];
    matrix = XLSX.utils.sheet_to_json<CellValue[]>(sheet, {
      header: 1,
      raw: true,
      defval: null,
    });
  }

  if (matrix.length === 0) throw new Error("File kosong / tidak terbaca.");

  const headerIdx = findHeaderRow(matrix);
  const rawHeaders = (matrix[headerIdx] ?? []).map((h, i) =>
    String(h ?? "").trim() || `Kolom ${kolomHuruf(i)}`
  );

  // Data = baris setelah header (baris judul di atasnya dibuang)
  const dataRows = matrix.slice(headerIdx + 1).filter((r) =>
    (r ?? []).some((c) => String(c ?? "").trim() !== "")
  );

  return {
    headers: rawHeaders,
    rows: dataRows,
    totalRows: dataRows.length,
  };
}

export function kolomHuruf(i: number): string {
  let s = "";
  let n = i;
  while (n >= 0) {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  }
  return s;
}

// ---------------------------------------------------------------------------
// 2) Deteksi kolom otomatis
// ---------------------------------------------------------------------------

interface RoleDef {
  role: ImportRole;
  patterns: Array<{ re: RegExp; not?: RegExp }>;
}

const ROLE_DEFS: RoleDef[] = [
  {
    role: "orderId",
    patterns: [
      { re: /(tiktok\s*)?order\s*(id|no|number|sn)/i, not: /item|sku|product|package/i },
      { re: /(no\.?|nomor|id|kode)\s*(pesanan|order)/i },
      { re: /^sn$/i, not: /sku/i },
    ],
  },
  {
    role: "date",
    patterns: [
      { re: /(create|created|creation)\s*(time|date)/i, not: /update/i },
      { re: /place(d)?\s*(time|date|at)/i },
      { re: /(tanggal|waktu)\s*(pesan|dibuat|buat|pesanan)?/i },
      { re: /(^|_)date(_|$)|tanggal/i, not: /update|birth/i },
      { re: /(order\s*)?time$|waktu/i, not: /update/i },
    ],
  },
  {
    role: "status",
    patterns: [
      { re: /order\s*status|status\s*(pesanan|order)?/i },
    ],
  },
  {
    role: "product",
    patterns: [
      { re: /(sku|product|item)\s*name/i },
      { re: /nama\s*(produk|barang|item|sku)/i },
      { re: /^(product|item)$/i },
    ],
  },
  {
    role: "sku",
    patterns: [
      { re: /^(sku(\s*id)?|seller\s*sku|sku\s*seller)$/i },
      { re: /sku\s*id/i },
    ],
  },
  {
    role: "qty",
    patterns: [
      { re: /qty|quantity|jumlah/i, not: /price|harga|amount|discount|berat/i },
    ],
  },
  {
    role: "unitPrice",
    patterns: [
      { re: /(unit|original|list|deal|discounted|selling)\s*price/i },
      { re: /harga\s*satuan/i },
      { re: /(^|_)price(_|$)|harga/i, not: /total|amount|paid|revenue|settle|fee|shipping|ongkir|discount|sku|item|product/i },
    ],
  },
  {
    role: "rowTotal",
    patterns: [
      { re: /(original\s*)?order\s*amount|total\s*order\s*amount/i },
      { re: /(item|line)\s*amount/i },
      { re: /total\s*(harga|price|amount|bayar)?/i },
      { re: /amount\s*(paid|due)|paid\s*amount|dibayar/i },
      { re: /estimated\s*(revenue|settlement|payout|income)/i },
      { re: /(revenue|settlement|pendapatan|payout)/i },
      { re: /^total$/i },
    ],
  },
  {
    role: "customer",
    patterns: [
      { re: /(buyer|customer|pelanggan|pembeli|recipient|penerima)\s*name/i },
      { re: /buyer|pembeli|pelanggan|customer|penerima/i },
      { re: /user\s*name|nama\s*pembeli/i },
    ],
  },
  {
    role: "city",
    patterns: [
      { re: /city|kota|kabupaten/i, not: /country|negara|province|provinsi|zip|postal/i },
    ],
  },
];

export function detectColumns(headers: string[]): ColumnMap {
  const claimed = new Set<number>();
  const map: ColumnMap = {};
  for (const def of ROLE_DEFS) {
    outer: for (const { re, not } of def.patterns) {
      for (let i = 0; i < headers.length; i++) {
        if (claimed.has(i)) continue;
        const h = headers[i];
        if (re.test(h) && !(not && not.test(h))) {
          map[def.role] = i;
          claimed.add(i);
          break outer;
        }
      }
    }
  }
  return map;
}

// ---------------------------------------------------------------------------
// 3) Konversi nilai sel
// ---------------------------------------------------------------------------

/** "Rp 123.456,78" / "123,456.78" / "12.345" / 123 → number. */
export function parseAmount(v: CellValue): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (v == null) return 0;
  let s = String(v).trim();
  if (!s) return 0;
  s = s
    .replace(/rp/gi, "")
    .replace(/[^\d.,-]/g, "");
  if (!s || s === "-") return 0;

  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma >= 0 && lastDot >= 0) {
    if (lastComma > lastDot) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(/,/g, "");
  } else if (lastComma >= 0) {
    const dec = s.length - lastComma - 1;
    s = dec >= 1 && dec <= 2 ? s.replace(",", ".") : s.replace(/,/g, "");
  } else if (lastDot >= 0) {
    const dec = s.length - lastDot - 1;
    if (dec === 3) s = s.replace(/\./g, "");
    else if (dec > 3) s = s.replace(/\./g, "");
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

export function parseDateCell(v: CellValue): Date {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v;
  if (typeof v === "number" && Number.isFinite(v)) {
    if (v > 1e12) return new Date(v); // epoch ms
    if (v > 1e9) return new Date(v * 1000); // epoch detik
    if (v > 20000 && v < 60000) return new Date(Math.round((v - 25569) * 86400000)); // serial Excel
    return new Date();
  }
  const s = String(v ?? "").trim();
  if (!s) return new Date();

  // 2024-05-12 / 2024-05-12 10:30[:00] / 2024/05/12
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})([ T](\d{1,2}):(\d{2})(:(\d{2}))?)?/);
  if (m) {
    return new Date(
      Number(m[1]), Number(m[2]) - 1, Number(m[3]),
      Number(m[5] ?? 0), Number(m[6] ?? 0), Number(m[8] ?? 0)
    );
  }
  // 12/05/2024 atau 12-05-2024 (format Indonesia: hari dulu)
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})([ T](\d{1,2}):(\d{2})(:(\d{2}))?)?/);
  if (m) {
    let day = Number(m[1]);
    let month = Number(m[2]);
    if (day > 12 && month > 12) return new Date(); // tidak wajar → pakai sekarang
    if (month > 12) {
      // ternyata mm/dd
      const t = day; day = month; month = t;
    }
    const year = Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3]);
    return new Date(year, month - 1, day, Number(m[5] ?? 0), Number(m[6] ?? 0), Number(m[8] ?? 0));
  }
  // Epoch sebagai teks
  if (/^\d{10,13}$/.test(s)) {
    const n = Number(s);
    return new Date(s.length >= 13 ? n : n * 1000);
  }
  // Fallback: "12 Mei 2024", Date.parse, dll.
  const parsed = new Date(s);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

export type OrderStatusLite = "UNPAID" | "READY_TO_SHIP" | "SHIPPED" | "COMPLETED" | "CANCELLED";

export function mapStatus(v: CellValue): OrderStatusLite {
  const s = String(v ?? "").toLowerCase();
  if (!s) return "COMPLETED";
  if (/cancel|batal|refund|retur|failed|gagal|expired|kedalu/.test(s)) return "CANCELLED";
  if (/unpaid|belum\s*(di)?bayar|awaiting\s*payment|pending\s*payment/.test(s)) return "UNPAID";
  if (/deliver|selesai|complete|finish|done|success|sele/.test(s)) return "COMPLETED";
  if (/ship|kirim|transit|packed|collected|collect|received/.test(s)) return "SHIPPED";
  if (/ready|siap|to\s*ship|arrange|process|packing|menunggu\s*pengiriman|awaiting\s*ship/.test(s)) return "READY_TO_SHIP";
  return "COMPLETED";
}

function cell(v: CellValue): string {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString();
  return String(v).trim();
}

// ---------------------------------------------------------------------------
// 4) Bangun "pesanan mentah" dari tabel + pemetaan kolom
// ---------------------------------------------------------------------------

export interface RawItem {
  orderId: string;
  product: string;
  sku: string;
  qty: number;
  unitPrice: number;
  rowTotal: number;
}

export interface RawOrder {
  orderId: string;
  orderDate: Date;
  status: OrderStatusLite;
  customerName: string;
  city: string;
  items: RawItem[];
}

export function buildRawOrders(
  sheet: ParsedSheet,
  map: ColumnMap,
  platform: "SHOPEE" | "TIKTOK"
): { orders: RawOrder[]; skippedNoAmount: number; skippedRows: number } {
  const byRef = new Map<string, RawOrder>();
  const orders: RawOrder[] = [];
  let skippedNoAmount = 0;
  let skippedRows = 0;
  let seq = 0;

  for (const row of sheet.rows.slice(0, MAX_ROWS)) {
    const get = (role: ImportRole): CellValue =>
      map[role] !== undefined ? row[map[role] as number] ?? null : null;

    let orderId = cell(get("orderId"));
    if (!orderId) orderId = `IMP-${platform}-${Date.now()}-${seq}`;
    seq++;

    const product = cell(get("product"));
    const sku = cell(get("sku"));
    let qty = Math.max(1, Math.round(parseAmount(get("qty")) || 1));
    const unitPrice = parseAmount(get("unitPrice"));
    const rowTotal = parseAmount(get("rowTotal"));

    // Harga satuan: prioritas kolom harga; kalau kosong pakai total/qty; kalau
    // kolom harga ternyata berisi total (harga = total & qty > 1), bagi qty.
    let effUnit = unitPrice;
    if (!effUnit && rowTotal) effUnit = rowTotal / qty;
    if (effUnit && rowTotal && Math.abs(effUnit - rowTotal) < 0.01 && qty > 1) {
      effUnit = rowTotal / qty;
    }
    if (!effUnit && !rowTotal) {
      skippedNoAmount++;
      continue;
    }

    const item: RawItem = {
      orderId,
      product: product || sku || "(tanpa nama)",
      sku,
      qty,
      unitPrice: Math.round(effUnit),
      rowTotal: Math.round(rowTotal || effUnit * qty),
    };

    let order = byRef.get(orderId);
    if (!order) {
      order = {
        orderId,
        orderDate: parseDateCell(get("date")),
        status: mapStatus(get("status")),
        customerName: cell(get("customer")) || (platform === "SHOPEE" ? "Pembeli Shopee" : "Pembeli TikTok"),
        city: cell(get("city")) || "—",
        items: [],
      };
      byRef.set(orderId, order);
      orders.push(order);
    }
    order.items.push(item);
  }

  return { orders, skippedNoAmount, skippedRows };
}

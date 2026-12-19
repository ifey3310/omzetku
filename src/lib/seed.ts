import { db } from "./db";
import { ensureSchema } from "./bootstrap";
import { calcOrder, type FeeConfig } from "./fees";
import type { OrderStatus, Platform } from "./types";

// ---------- Data dasar demo (khas toko fashion & lifestyle Indonesia) ----------

const DEMO_PRODUCTS = [
  { sku: "KP-001", name: "Kaos Polos Premium Cotton Combed 30s", category: "Pakaian", cogs: 32000, priceShopee: 59000, priceTiktok: 55000, stock: 42 },
  { sku: "HO-002", name: "Hoodie Oversize Unisex Fleece Tebal", category: "Pakaian", cogs: 87000, priceShopee: 149000, priceTiktok: 139000, stock: 18 },
  { sku: "CG-003", name: "Celana Cargo Jogger Ripstop Waterproof", category: "Pakaian", cogs: 72000, priceShopee: 129000, priceTiktok: 125000, stock: 24 },
  { sku: "TP-004", name: "Topi Baseball Snapback Polos", category: "Aksesoris", cogs: 18000, priceShopee: 39000, priceTiktok: 35000, stock: 4 },
  { sku: "TS-005", name: "Tas Sling Bag Canvas Anti Air", category: "Aksesoris", cogs: 45000, priceShopee: 85000, priceTiktok: 79000, stock: 15 },
  { sku: "JT-006", name: "Jam Tangan Minimalis Kulit Original", category: "Aksesoris", cogs: 95000, priceShopee: 189000, priceTiktok: 179000, stock: 8 },
  { sku: "KK-007", name: "Kacamata Anti Radiasi Blue Light Filter", category: "Aksesoris", cogs: 27000, priceShopee: 59000, priceTiktok: 55000, stock: 30 },
  { sku: "SD-008", name: "Sandal Slide Pria Wanita Nyaman", category: "Sepatu", cogs: 26000, priceShopee: 45000, priceTiktok: 43000, stock: 2 },
  { sku: "TB-009", name: "Tumbler Stainless 500ml Anti Bocor", category: "Rumah Tangga", cogs: 38000, priceShopee: 72000, priceTiktok: 69000, stock: 21 },
  { sku: "CH-010", name: "Case HP Anti Crack Transparan", category: "Gadget", cogs: 8000, priceShopee: 19000, priceTiktok: 17000, stock: 65 },
  { sku: "LG-011", name: "Lanyard Satuan Custom Dengan Hook", category: "Aksesoris", cogs: 6000, priceShopee: 15000, priceTiktok: 14000, stock: 3 },
  { sku: "SK-012", name: "Sarung Tangan Gym Anti Slip", category: "Olahraga", cogs: 15000, priceShopee: 32000, priceTiktok: 29000, stock: 12 },
];

const DEMO_NAMES = [
  "Dewi Lestari", "Rizky Pratama", "Siti Rahmawati", "Budi Santoso",
  "Ani Wijaya", "Rina Marlina", "Agus Setiawan", "Fitri Handayani",
  "Joko Susilo", "Maya Anggraini", "Andi Saputra", "Lestari Ningsih",
  "Doni Kurniawan", "Ayu Kartika", "Hendra Gunawan", "Nur Aisyah",
  "Bayu Firmansyah", "Indah Permata", "Yoga Prasetyo", "Melati Sari",
  "Fajar Ramadhan", "Putri Amelia", "Rangga Wijaya", "Salsabila Zahra",
  "Ilham Maulana", "Novita Sari", "Galih Permana", "Tri Utami",
];

const DEMO_CITIES = [
  "Jakarta Pusat", "Jakarta Barat", "Tangerang", "Bekasi", "Bogor",
  "Bandung", "Cimahi", "Semarang", "Solo", "Yogyakarta",
  "Surabaya", "Malang", "Sidoarjo", "Medan", "Palembang",
  "Lampung", "Denpasar", "Makassar", "Balikpapan", "Pontianak",
];

// Weighted: Shopee sedikit lebih ramai
function randomPlatform(): Platform {
  return Math.random() < 0.58 ? "SHOPEE" : "TIKTOK";
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function shopeeRef(d: Date): string {
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const rnd = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `SP${ymd}${rnd}`;
}

function tiktokRef(d: Date): string {
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  return `TT${ymd}${randInt(100000000, 999999999)}`;
}

export function generateOrderRef(platform: Platform, d: Date): string {
  return platform === "SHOPEE" ? shopeeRef(d) : tiktokRef(d);
}

export function generateCustomer(): { name: string; city: string } {
  return { name: pick(DEMO_NAMES), city: pick(DEMO_CITIES) };
}

// ---------- Pastikan tabel dasar terisi ----------

export async function getFeeConfig(): Promise<FeeConfig> {
  await ensureSchema();
  let fee = await db.feeSetting.findUnique({ where: { id: "main" } });
  if (!fee) {
    fee = await db.feeSetting.create({ data: { id: "main" } });
  }
  return {
    shopeeFeePct: fee.shopeeFeePct,
    tiktokFeePct: fee.tiktokFeePct,
    shippingCost: fee.shippingCost,
  };
}

export async function getIntegration() {
  await ensureSchema();
  let integ = await db.integration.findUnique({ where: { id: "main" } });
  if (!integ) {
    integ = await db.integration.create({ data: { id: "main" } });
  }
  return integ;
}

/** Seed idempotent: hanya mengisi jika database masih kosong. */
export async function ensureSeeded(): Promise<void> {
  await ensureSchema();
  const count = await db.product.count();
  if (count > 0) return;

  // Pernah dihapus manual lewat tombol "Mulai dari Awal"?
  // → jangan isi ulang data demo, biarkan pemilik toko mengisi data asli.
  const cleared = await db.appState.findUnique({ where: { id: "demoCleared" } });
  if (cleared) return;

  await db.product.createMany({
    data: DEMO_PRODUCTS.map((p) => ({ ...p, lowStockThreshold: 5 })),
  });

  const products = await db.product.findMany();
  const feeConfig = await getFeeConfig();
  await getIntegration();

  // Riwayat 30 hari, ~3-7 pesanan/hari (skala toko yang baru berkembang)
  const now = new Date();
  for (let dayOffset = 29; dayOffset >= 0; dayOffset--) {
    const day = new Date(now);
    day.setDate(day.getDate() - dayOffset);
    const isWeekend = day.getDay() === 0 || day.getDay() === 6;
    const orderCount = isWeekend ? randInt(4, 7) : randInt(2, 5);
    for (let i = 0; i < orderCount; i++) {
      const platform = randomPlatform();
      const product = pick(products);
      const qty = Math.random() < 0.75 ? 1 : randInt(2, 3);
      const unitPrice = platform === "SHOPEE" ? product.priceShopee : product.priceTiktok;
      const subtotal = unitPrice * qty;
      const cogs = product.cogs * qty;
      const calc = calcOrder({ platform, subtotal, cogs, feeConfig });

      const orderDate = new Date(day);
      orderDate.setHours(randInt(8, 21), randInt(0, 59), randInt(0, 59), 0);

      // Status masuk akal: makin lama makin banyak yang selesai
      let status: OrderStatus;
      const r = Math.random();
      if (dayOffset > 7) {
        status = r < 0.88 ? "COMPLETED" : "CANCELLED";
      } else if (dayOffset > 2) {
        status = r < 0.5 ? "COMPLETED" : r < 0.85 ? "SHIPPED" : "CANCELLED";
      } else if (dayOffset > 0) {
        status = r < 0.4 ? "SHIPPED" : "READY_TO_SHIP";
      } else {
        status = r < 0.3 ? "READY_TO_SHIP" : "UNPAID";
      }

      const { name, city } = generateCustomer();

      await db.order.create({
        data: {
          platform,
          orderRef: generateOrderRef(platform, orderDate),
          customerName: name,
          city,
          status,
          orderDate,
          isDemo: true,
          subtotal: calc.subtotal,
          shippingFee: calc.shippingFee,
          shippingCost: calc.shippingCost,
          adminFee: calc.adminFee,
          payout: calc.payout,
          cogs: calc.cogs,
          profit: status === "CANCELLED" ? 0 : calc.profit,
          items: {
            create: {
              productId: product.id,
              name: product.name,
              qty,
              unitPrice,
              unitCogs: product.cogs,
            },
          },
        },
      });
    }
  }

  // Notifikasi pembuka
  await db.notification.createMany({
    data: [
      {
        type: "SYSTEM",
        title: "Selamat datang di OmzetKu",
        message:
          "Aplikasi berjalan dalam Mode Demo dengan data contoh. Hubungkan toko aslimu di menu Integrasi kapan saja.",
      },
      {
        type: "LOW_STOCK",
        title: "Stok menipis",
        message: "Sandal Slide Pria Wanita Nyaman tersisa 2 unit. Segera restock.",
      },
      {
        type: "SYNC_INFO",
        title: "Sinkronisasi aktif",
        message:
          "Mode demo mensimulasikan pesanan baru masuk otomatis setiap beberapa detik.",
      },
    ],
  });
}

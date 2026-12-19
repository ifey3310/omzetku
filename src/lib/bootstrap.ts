import { db } from "./db";

/**
 * Membuat tabel database secara otomatis dan idempotent (IF NOT EXISTS),
 * dihasilkan dari `prisma migrate diff --from-empty --to-schema-datamodel`.
 *
 * Dengan ini database cloud (Turso/libSQL) maupun lokal siap dipakai
 * tanpa perlu menjalankan `prisma db push` terlebih dahulu —
 * tabel terbentuk otomatis saat aplikasi pertama kali dijalankan.
 */
const DDL_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS "Product" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "cogs" REAL NOT NULL,
    "priceShopee" REAL NOT NULL,
    "priceTiktok" REAL NOT NULL,
    "stock" INTEGER NOT NULL,
    "lowStockThreshold" INTEGER NOT NULL DEFAULT 5,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "Order" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "platform" TEXT NOT NULL,
    "orderRef" TEXT NOT NULL,
    "customerName" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "subtotal" REAL NOT NULL,
    "shippingFee" REAL NOT NULL,
    "shippingCost" REAL NOT NULL,
    "adminFee" REAL NOT NULL,
    "payout" REAL NOT NULL,
    "cogs" REAL NOT NULL,
    "profit" REAL NOT NULL,
    "status" TEXT NOT NULL,
    "note" TEXT,
    "orderDate" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isDemo" BOOLEAN NOT NULL DEFAULT false
  )`,
  `CREATE TABLE IF NOT EXISTS "OrderItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "orderId" TEXT NOT NULL,
    "productId" TEXT,
    "name" TEXT NOT NULL,
    "qty" INTEGER NOT NULL,
    "unitPrice" REAL NOT NULL,
    "unitCogs" REAL NOT NULL,
    CONSTRAINT "OrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "OrderItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product" ("id") ON DELETE SET NULL ON UPDATE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS "Notification" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "platform" TEXT,
    "orderId" TEXT,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS "Integration" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'main',
    "demoMode" BOOLEAN NOT NULL DEFAULT true,
    "shopeePartnerId" TEXT,
    "shopeePartnerKey" TEXT,
    "shopeeShopId" TEXT,
    "shopeeCode" TEXT,
    "shopeeAccessToken" TEXT,
    "shopeeRefreshToken" TEXT,
    "shopeeEnv" TEXT NOT NULL DEFAULT 'sandbox',
    "shopeeStatus" TEXT NOT NULL DEFAULT 'disconnected',
    "shopeeConnectedAt" DATETIME,
    "tiktokAppKey" TEXT,
    "tiktokAppSecret" TEXT,
    "tiktokServiceId" TEXT,
    "tiktokCode" TEXT,
    "tiktokAccessToken" TEXT,
    "tiktokRefreshToken" TEXT,
    "tiktokShopId" TEXT,
    "tiktokShopCipher" TEXT,
    "tiktokStatus" TEXT NOT NULL DEFAULT 'disconnected',
    "tiktokConnectedAt" DATETIME,
    "telegramBotToken" TEXT,
    "telegramChatId" TEXT,
    "telegramEnabled" BOOLEAN NOT NULL DEFAULT false,
    "autoSync" BOOLEAN NOT NULL DEFAULT true,
    "syncIntervalSec" INTEGER NOT NULL DEFAULT 30,
    "lastSyncAt" DATETIME,
    "updatedAt" DATETIME NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "FeeSetting" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'main',
    "shopeeFeePct" REAL NOT NULL DEFAULT 8.0,
    "tiktokFeePct" REAL NOT NULL DEFAULT 6.5,
    "shippingCost" REAL NOT NULL DEFAULT 12000,
    "updatedAt" DATETIME NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "AppState" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "updatedAt" DATETIME NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Product_sku_key" ON "Product"("sku")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Order_orderRef_key" ON "Order"("orderRef")`,
];

let schemaReady: Promise<void> | null = null;

/**
 * Kolom yang ditambahkan setelah rilis awal. Di database LAMA kolom ini
 * belum ada, jadi tambahkan lewat ALTER TABLE — idempotent: kalau kolom
 * sudah ada, error-nya diabaikan.
 */
const NEW_COLUMNS: Array<{ table: string; col: string; type: string }> = [
  { table: "Integration", col: "tiktokServiceId", type: "TEXT" },
  { table: "Integration", col: "tiktokShopCipher", type: "TEXT" },
];

async function ensureNewColumns(): Promise<void> {
  for (const { table, col, type } of NEW_COLUMNS) {
    try {
      await db.$executeRawUnsafe(
        `ALTER TABLE "${table}" ADD COLUMN "${col}" ${type}`
      );
    } catch {
      // kolom sudah ada → tidak perlu apa-apa
    }
  }
}

async function runEnsureSchema(): Promise<void> {
  // Cek cepat: bila tabel terbaru (AppState) sudah ada, tabel-tabel lain
  // pasti sudah dibuat sebelumnya. Mengecek tabel TERBARU memastikan
  // database lama juga mendapat tabel yang baru ditambahkan.
  try {
    const rows = await db.$queryRawUnsafe(
      `SELECT name FROM sqlite_master WHERE type='table' AND name='AppState'`
    );
    if (Array.isArray(rows) && rows.length > 0) {
      await ensureNewColumns(); // patch kolom baru di database lama
      return;
    }
  } catch {
    // Tabel belum ada / belum bisa dicek → lanjut membuat tabel.
  }
  for (const sql of DDL_STATEMENTS) {
    await db.$executeRawUnsafe(sql);
  }
  await ensureNewColumns();
}

/** Pastikan tabel sudah terbentuk (aman dipanggil berkali-kali, di-cache per proses). */
export function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = runEnsureSchema().catch((err) => {
      schemaReady = null; // gagal → boleh dicoba ulang pada request berikutnya
      throw err;
    });
  }
  return schemaReady;
}

# OmzetKu — Aplikasi Dashboard Penjualan Shopee & TikTok Shop

Aplikasi dashboard penjualan untuk seller Shopee dan TikTok Shop.
Fitur: Dashboard, Pesanan, Stok, Profit, Notifikasi, dan Integrasi API.

> Panduan ini untuk **komputer**. Kalau kamu hanya punya HP, baca
> **CARA-HP-SAJA.md** — semua bisa dikerjakan dari browser HP.

---

## Cara Menjalankan di Komputer Sendiri (Pemula)

### Langkah 1 — Install Node.js
1. Buka https://nodejs.org
2. Download versi **LTS** (tombol hijau besar)
3. Install seperti biasa (next → next → finish)

Cek berhasil atau tidak: buka **Command Prompt** (Windows) atau **Terminal** (Mac), ketik:
```
node -v
```
Kalau muncul angka seperti `v22.x.x` berarti berhasil.

### Langkah 2 — Ekstrak File ZIP
Ekstrak file `omzetku.zip` ini ke sebuah folder, misalnya `D:\omzetku` (Windows)
atau `Documents/omzetku` (Mac).

### Langkah 3 — Buka Terminal di Folder Tersebut
- **Windows**: buka folder tersebut di File Explorer, klik alamat bar di atas,
  ketik `cmd`, tekan Enter.
- **Mac**: buka Terminal, ketik `cd ` lalu seret folder tersebut ke Terminal,
  tekan Enter.

### Langkah 4 — Install Library Aplikasi (hanya sekali di awal)
```
npm install
```
Tunggu sampai selesai (butuh beberapa menit, tergantung internet).

### Langkah 5 — Jalankan Aplikasi
```
npm run dev
```
Tunggu sampai muncul tulisan `Ready`, lalu buka browser dan akses:

**http://localhost:3000**

Selesai! Aplikasi terbuka dengan data demo (12 produk + ±120 pesanan).
File database `db/custom.db` beserta semua tabelnya **dibuat otomatis** —
tidak perlu perintah apa pun lagi.

Untuk menghentikan aplikasi: tekan `Ctrl + C` di terminal.

---

## Menghubungkan Toko Asli (Shopee & TikTok Shop)

1. Buka menu **Integrasi** di dalam aplikasi.
2. Isi kredensial API:
   - **Shopee**: daftar developer di https://open.shopee.com
     (syarat Indonesia: minimal 30 pesanan dalam 30 hari terakhir),
     lalu dapatkan **Partner ID** dan **Partner Key**.
   - **TikTok Shop**: daftar di https://partner.tiktokshop.com,
     lalu dapatkan **App Key** dan **App Secret**.
3. Klik tombol **Authorize** untuk mengarahkan ke halaman login toko Anda.
4. Setelah izin diberikan, data toko mulai tersinkron otomatis.

Catatan penting: callback/webhook dari Shopee & TikTok hanya bisa diterima
kalau aplikasi berjalan di alamat internet publik (misalnya dengan Vercel +
Ngrok/Cloudflare Tunnel saat development lokal). Untuk pakai sendiri di
komputer pribadi, sinkronisasi tetap jalan lewat tombol **Sync Now** dan
auto-sync berkala.

---

## Struktur Folder Penting

| Folder / File | Isinya |
| --- | --- |
| `src/app/page.tsx` | Halaman utama (semua modul dashboard) |
| `src/app/api/` | API backend (orders, products, stats, sync, dll.) |
| `src/lib/shopee.ts` | Klien API Shopee OpenAPI v2 |
| `src/lib/tiktok.ts` | Klien API TikTok Shop v2 |
| `prisma/schema.prisma` | Struktur database |
| `db/custom.db` | File database SQLite (dibuat otomatis saat aplikasi pertama kali jalan) |
| `.env` | Konfigurasi opsional (mode cloud Turso) — lihat `.env.example` |

---

## Teknologi yang Dipakai
- Next.js 16 + TypeScript (kerangka aplikasi web)
- Tailwind CSS + shadcn/ui (tampilan)
- Prisma + SQLite (database)
- TanStack Query + Recharts (grafik)

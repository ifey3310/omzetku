# Panduan: Aplikasi Online 24 Jam + Database Aman — GRATIS

Masalahnya: kalau aplikasi di-upload ke hosting gratis (Vercel), file database
lokal ikut ter-reset setiap kali. Solusinya: **Turso** — database cloud gratis
yang khusus kompatibel dengan SQLite (basis data aplikasi ini).

Total biaya: **Rp 0**, tanpa kartu kredit.

> **Punya HP saja, tanpa komputer?** Semua langkah di panduan ini bisa
> dikerjakan langsung dari browser HP — buka panduan **CARA-HP-SAJA.md**.

---

## Gambaran Besar

| Komponen | Layanan | Biaya |
| --- | --- | --- |
| Hosting aplikasi (online 24 jam) | Vercel (vercel.com) | Gratis |
| Database permanen (tidak ter-reset) | Turso (turso.tech) | Gratis |
| Kode sumber | GitHub (sudah di-upload) | Gratis |

Kuota gratis Turso: total 5 GB penyimpanan, 500 juta baris dibaca, dan
10 juta baris ditulis per bulan. Untuk toko dengan kurang dari 1.000
pesanan/hari, kuota ini cukup bertahun-tahun.

---

## Langkah 1 — Buat Database Turso (± 5 menit)

1. Buka https://turso.tech → klik **Sign Up** → pilih **Login with GitHub**
   (otomatis terhubung dengan akun GitHub yang sudah dibuat).
2. Setelah masuk, klik tombol **+ Create Database**.
3. Isi:
   - **Name**: `omzetku`
   - Biarkan pengaturan lain apa adanya → klik **Create**.
4. Klik database `omzetku` yang baru jadi → cari bagian **URL** → salin.
   Bentuknya seperti: `libsql://omzetku-namakamu.turso.io`
5. Cari bagian **Tokens** (atau ikon kunci) → **Create Token** → beri nama
   `omzetku-app` → klik **Create** → salin token panjangnya (diawali `eyJ...`).

Simpan dua nilai ini di Notepad dulu:
- `DATABASE_URL` = `libsql://omzetku-namakamu.turso.io`
- `DATABASE_AUTH_TOKEN` = `eyJ...`

## Langkah 2 — Deploy ke Vercel (± 10 menit)

1. Buka https://vercel.com → klik **Sign Up** → pilih **Continue with GitHub**.
2. Klik **Add New... → Project** → cari repo `omzetku` → klik **Import**.
3. SEBELUM klik Deploy, buka bagian **Environment Variables** dan tambah dua baris:

   | Name | Value |
   | --- | --- |
   | `DATABASE_URL` | `libsql://omzetku-namakamu.turso.io` (punyamu) |
   | `DATABASE_AUTH_TOKEN` | `eyJ...` (token dari Langkah 1) |

4. Klik **Deploy** → tunggu 2-3 menit sampai muncul confetti.
5. Klik **Visit** → aplikasi OmzetKu sekarang online!

Link aplikasimu: **`omzetku.vercel.app`** (bisa dilihat dari HP juga).

> Catatan: pada deploy pertama, tabel database dan data demo dibuat OTOMATIS
> saat aplikasi pertama kali dibuka — tidak perlu menjalankan perintah apa
> pun, di Turso maupun di Vercel.

## Langkah 3 — Setelah Online

- Buka menu **Integrasi** di aplikasi online-mu → isi kredensial API Shopee /
  TikTok Shop seperti biasa. Karena aplikasi sekarang punya domain publik,
  **callback/webhook dari marketplace sudah berfungsi penuh** — pesanan baru
  masuk tanpa menunggu kamu membuka aplikasi.
- Vercel menjalankan sinkronisasi otomatis **1x sehari** (fitur gratis).
  Saat kamu membuka aplikasi, sinkronisasi juga berjalan setiap interval
  yang diatur di menu Integrasi.
- Data tersimpan permanen di Turso — aman walau aplikasi di-deploy ulang.
- Saat siap pakai data asli: buka menu **Pengaturan** → aktifkan **Mode Live**, lalu
  di bagian **Backup & Restore** tekan **Mulai dari Awal** untuk membersihkan
  semua data demo. Setelah itu tambahkan produkmu sendiri di menu **Stok**.

## Pemakaian Sehari-hari: Campuran Lokal + Cloud

Aplikasi yang sama bisa dipakai di dua tempat sekaligus:

| Di komputer (rumah) | Di HP / mana saja |
| --- | --- |
| Buka `localhost:3000` (offline juga bisa) | Buka `omzetku.vercel.app` |

Kalau ingin keduanya memakai **database yang sama** (cloud Turso), edit file
`.env` di komputermu jadi:

```
DATABASE_URL="libsql://omzetku-namakamu.turso.io"
DATABASE_AUTH_TOKEN="eyJ...token-yang-sama..."
```

lalu jalankan ulang `npm run dev`. Selesai — data komputer dan online selalu sinkron.

## Cadangan Tambahan (Very Recommended)

Di menu **Pengaturan → Backup & Restore** ada tombol **Unduh Backup JSON**.
Kebiasaan baik: unduh backup sekali seminggu dan simpan di Google Drive.
Begitu ada apa-apa (akun terkunci, salah hapus data, dsb.), tinggal klik
**Pilih File Backup** untuk memulihkan semua data dalam hitungan detik.

---

## Ringkasan Perbandingan Solusi Gratis

| Solusi | Data aman? | Online 24 jam? | Perlu daftar akun |
| --- | --- | --- | --- |
| Komputer sendiri + backup rutin | Ya (selama backup diunduh) | Tidak | Tidak |
| Vercel + Turso | Ya, permanen | Ya | Ya (2 akun, login GitHub) |
| Vercel tanpa Turso | Tidak — data ter-reset | Ya | Ya |

## Batasan Paket Gratis (jujur-jujur saja)

- **Vercel gratis**: 1 kali sinkronisasi otomatis per hari; sinkronisasi
  tambahan berjalan saat aplikasi dibuka. Cukup untuk toko kecil-menengah.
- **Turso gratis**: 5 GB total. Jika suatu hari tokomu sangat besar
  (ratusan ribu pesanan), baru perlu berbayar (~US$5/bulan) — untuk skala
  toko kecil tidak akan tersentuh.
- **Jaga kerahasiaan** `DATABASE_AUTH_TOKEN` — itu "kunci" database-mu.
  Jangan dibagikan ke siapa pun (dan sudah otomatis tidak ikut ke GitHub).
- Link `omzetku.vercel.app` bisa diakses orang lain yang tahu alamatnya.
  Untuk privasi lebih, minta saya tambahkan fitur **password login**.

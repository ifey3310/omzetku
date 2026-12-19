# Panduan: Bikin OmzetKu Online — 100% dari HP, Tanpa Komputer

Punya HP saja? Tenang — **semua bisa dikerjakan dari browser HP**, total biaya
**Rp 0**. Tidak perlu install Node.js, tidak perlu terminal, tidak perlu
mengekstrak file ZIP. Yang kamu perlukan cuma:

- HP + koneksi internet stabil (pakai **Chrome**, bukan aplikasi GitHub)
- File **`omzetku.zip`** — unduh **versi terbaru** dari chat ini ke HP-mu
  (kalau dulu sudah pernah mengunduh, unduh ulang — versi baru punya tombol
  "Mulai dari Awal" untuk membersihkan data demo)
- ± 30–45 menit waktu santai

> Selama ini kamu mencoba aplikasi lewat link preview dari saya — itu hanya
> sementara. Dengan panduan ini, kamu akan punya **aplikasi milikmu sendiri**
> dengan alamat permanen, misalnya `omzetku-xxxx.vercel.app`.

---

## Database-mu Itu Sebenarnya di Mana?

Ini bagian paling penting untuk dipahami dulu. OmzetKu punya **2 mode
database**:

| Mode | Data disimpan di | Dipakai kapan |
| --- | --- | --- |
| Lokal | File `custom.db` di komputer (SQLite) | Saat menjalankan `npm run dev` di komputer |
| Cloud | **Turso** (server database gratis) | Saat aplikasi online di Vercel ← **yang ini punyamu** |

Kenapa tidak simpan data di HP? Karena aplikasi online **tidak jalan di HP-mu**
— dia jalan di server Vercel, dan Vercel itu seperti kamar kos: barang yang
ditinggal di dalamnya bisa dibersihkan setiap kali kamar di-restart. Makanya
data penjualanmu disimpan terpisah di Turso, seperti uang di bank:

| Bagian | Jalan di mana | Analogi |
| --- | --- | --- |
| Aplikasi OmzetKu | Server **Vercel** (gratis) | Kios — tempat aplikasi bekerja |
| Database penjualan | **Turso** cloud (gratis) | Brankas bank — data tersimpan permanen |
| HP-mu | Chrome | Remote control — cuma pintu masuk |

Konsekuensinya bagus untuk kamu:

- HP hilang / rusak / beli HP baru → buka link yang saja dari HP baru,
  **semua data tetap ada** (seperti m-banking: ganti HP, saldo tetap aman).
- Vercel restart / update aplikasi sebanyak apa pun → data tidak pernah hilang.
- Mau buka dari komputer suatu hari nanti? Link-nya sama, data-nya sama.

---

## LANGKAH 1 — Buat Akun GitHub (± 3 menit)

GitHub = tempat menyimpan kode sumber aplikasimu (gratis).

1. Buka **github.com** di Chrome → **Sign up** → daftar pakai email.
2. Verifikasi email kalau diminta. Selesai — sampai sini belum ada yang sulit.

---

## LANGKAH 2 — Upload Kode ke GitHub dari HP (± 10 menit)

Triknya: HP tidak bisa mengekstrak ZIP ke banyak folder, jadi kita upload
1 file ZIP saja, lalu minta "robot" GitHub (Actions) yang membongkarnya.

**A. Upload file ZIP**

1. Unduh `omzetku.zip` dari chat ini ke HP. **Jangan diekstrak** — biarkan zip.
   > Pastikan namanya persis `omzetku.zip` (huruf kecil semua). Kalau HP
   > menyimpannya jadi `omzetku (1).zip`, rename dulu lewat aplikasi File
   > Manager bawaan HP.
2. Buka **github.com** → login → klik ikon **+** di kanan atas → **New repository**.
3. Isi: **Repository name**: `omzetku` → pilih **Private** → klik
   **Create repository** (tidak perlu mencentang apa pun).
4. Di halaman berikutnya ada tulisan *"...or upload an existing file"* →
   klik **uploading an existing file**.
   (Kalau tidak terlihat: buka repo → tombol **Add file → Upload files**.)
5. Klik **choose your files** → pilih `omzetku.zip` dari folder Download →
   tunggu upload selesai (file hanya ±140 KB, sebentar).
6. Klik **Commit changes**.

**B. Buat "robot pembongkar" (sekali saja)**

7. Klik **Add file → Create new file**.
8. Di kotak nama file, ketik **persis** seperti ini:
   ```
   .github/workflows/unzip.yml
   ```
   (Mengetik `/` otomatis membentuk folder — itu memang bagian dari namanya.
   File ini juga tersedia sebagai `unzip-workflow.yml` di chat agar tinggal
   copy-paste.)
9. Di kotak besar, tempel isi berikut — **persis sama, jangan diubah**:

```yaml
name: Bongkar OmzetKu

on:
  push:
  workflow_dispatch:

permissions:
  contents: write

jobs:
  unzip:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Bongkar omzetku.zip
        run: |
          if [ ! -f omzetku.zip ]; then
            echo "omzetku.zip tidak ada - tidak ada yang perlu dibongkar."
            exit 0
          fi
          unzip -q omzetku.zip
          rm omzetku.zip
          shopt -s dotglob
          mv omzetku/* .
          rmdir omzetku

      - name: Simpan hasilnya ke repo
        run: |
          if git diff --quiet && [ -z "$(git ls-files --others --exclude-standard)" ]; then
            echo "Tidak ada perubahan."
            exit 0
          fi
          git config user.name "omzetku-bot"
          git config user.email "omzetku-bot@users.noreply.github.com"
          git add -A
          git commit -m "Bongkar kode sumber OmzetKu"
          git push origin "HEAD:${GITHUB_REF_NAME}"
```

10. Klik **Commit changes**.

**C. Jalankan robotnya**

11. Buka tab **Actions** (menu atas repo). Kalau muncul tulisan *"Workflows
    aren't being run on this repository"* → klik tombol hijau
    **I understand my workflows, go ahead and enable them**.
12. Biasanya robot langsung jalan otomatis (muncul nama **Bongkar OmzetKu**
    dengan lingkaran kuning berkedip). Kalau tidak jalan: klik
    **Bongkar OmzetKu** di daftar kiri → tombol **Run workflow** →
    **Run workflow**.
13. Tunggu ± 1 menit sampai lingkaran berubah jadi centang hijau.
14. Kembali ke tab **Code** → tarik layar ke bawah untuk refresh →
    semua folder (`src`, `prisma`, `public`, dll) sudah tertata rapi
    dan file ZIP otomatis terhapus. ✅

> **Rencana B** (jarang perlu): kalau langkah di atas bermasalah, buka repo →
> tombol hijau **Code** → tab **Codespaces** → *Create codespace on main* —
> ini "komputer virtual" di browser HP-mu. Buka menu ☰ → Terminal → ketik:
> `unzip -o omzetku.zip && rm omzetku.zip && cp -r omzetku/. . && rm -rf omzetku`
> lalu di panel Source Control (ikon cabang) tulis pesan singkat → **Commit & Push**.

---

## LANGKAH 3 — Buat Database Turso dari HP (± 5 menit)

Turso = brankas bank-nya. Semua diklik dari browser, tanpa install apa pun.

1. Buka **https://turso.tech/app** → **Sign Up** → pilih **Login with GitHub**
   (pakai akun GitHub dari Langkah 1 → klik Authorize).
2. Masuk dashboard → klik **+ Create Database** (atau **New Database**).
3. Isi **Name**: `omzetku` → lokasi biarkan default / pilih yang terdekat
   (mis. Singapore) → **Create**.
4. Klik database `omzetku` → cari bagian **URL** → salin.
   Bentuknya seperti: `libsql://omzetku-nama-kamu.turso.io`
5. Buat kunci akses: cari menu **Tokens** (ikon kunci) → **Create Token** →
   beri nama `omzetku-app` → **Create** → salin token panjangnya
   (diawali `eyJ...`).
   > **Penting:** token hanya ditampilkan SEKALI. Langsung salin sekarang.
6. Simpan 2 baris ini di aplikasi catatan (Notes / Google Keep) HP-mu:

```
DATABASE_URL = libsql://omzetku-nama-kamu.turso.io
DATABASE_AUTH_TOKEN = eyJ...token-panjang...
```

---

## LANGKAH 4 — Pasang Aplikasi ke Vercel dari HP (± 10 menit)

Vercel = kios-nya. Dia yang menjalankan aplikasimu 24 jam, gratis.

1. Buka **https://vercel.com** → **Sign Up** → **Continue with GitHub**.
2. Kalau ditanya paket, pilih **Hobby** (personal — gratis selamanya).
   Kalau diminta verifikasi lewat SMS/kode, ikuti saja (sekali saja).
3. Klik **Add New… → Project**.
4. Cari repo **omzetku** → klik **Import**.
   (Kalau repo tidak muncul di daftar: klik **Adjust GitHub App Permissions** →
   beri akses → kembali.)
5. **Jangan buru-buru klik Deploy!** Gulir ke bagian **Environment Variables**
   dan tambahkan dua baris (Name dan Value persis, tanpa spasi):

   | Name | Value |
   | --- | --- |
   | `DATABASE_URL` | `libsql://omzetku-nama-kamu.turso.io` |
   | `DATABASE_AUTH_TOKEN` | `eyJ...token-panjang...` |

6. Baru klik **Deploy** → tunggu 2–4 menit sampai muncul "Congratulations 🎉".
7. Klik **Visit** — atau salin alamatnya (bentuknya
   `https://omzetku-xxxx.vercel.app`). **Ini alamat aplikasimu selamanya.**

Saat pertama dibuka, tunggu 10–20 detik — tabel database dan data demo
dibuat otomatis. Tidak ada perintah apa pun yang perlu dijalankan. ✅

---

## LANGKAH 5 — Pasang di Layar Utama + Mulai Pakai Data Asli (± 5 menit)

1. Buka alamat aplikasimu di Chrome → menu **⋮** kanan atas →
   **Add to Home screen / Tambahkan ke layar utama** → beri nama **OmzetKu**.
   Sekarang ada ikon aplikasi di layar HP-mu — dibuka seperti aplikasi biasa,
   tanpa address bar. 📱
2. Berhenti dari data demo:
   - Buka menu **Integrasi** → di bagian **Mode Aplikasi**, nyalakan saklar hingga berubah jadi **Mode Live aktif** (mensimulasikan pesanan
     berhenti otomatis).
   - Masih di menu **Integrasi** → gulir ke bagian **Backup & Restore** →
     tekan **Mulai dari Awal** → tekan tombol merahnya sekali lagi untuk
     konfirmasi → semua data demo terhapus bersih dan **tidak akan kembali**.
3. Isi produk aslimu: menu **Stok → + Tambah Produk** (SKU, nama, modal,
   harga jual, stok).
4. Pesanan baru bisa masuk otomatis lewat integrasi Shopee / TikTok Shop
   (menu **Integrasi** — panduan kredensial API ada di chat sebelumnya),
   atau dicatat manual di menu **Pesanan**.

---

## Cara Catat Pesanan Tanpa API: Ekspor–Impor dari Seller Center

Fitur **Impor File** memungkinkan OmzetKu membaca file pesanan yang diekspor
langsung dari Seller Center — tanpa daftar developer, tanpa API key, tanpa
review. Alurnya dua langkah:

**A. Ekspor dari Seller Center (sekali per beberapa hari)**

1. Buka Seller Center lewat **Chrome** (bukan aplikasinya) → aktifkan
   **"Situs desktop"** dari menu ⋮.
2. Menu **Orders / Pesanan** → pilih rentang tanggal → klik **Export**.
3. File (xlsx/csv) terunduh ke folder Download HP.

**B. Impor ke OmzetKu (± 30 detik)**

1. Buka OmzetKu → menu **Pesanan** → tombol **Impor File**.
2. Pilih marketplacenya (TikTok / Shopee) → **Pilih File Excel/CSV**.
3. Pratinjau muncul: kolom terdeteksi otomatis. Kalau ada peringatan kuning,
   buka **Sesuaikan Kolom** dan pilih kolom yang benar.
4. **Impor Sekarang** → selesai. Pesanan lama yang sudah pernah diimpor
   otomatis dilewati — jadi kamu boleh ekspor "7 hari terakhir" berkali-kali.

Catatan:

- Stok produk otomatis berkurang bila SKU di file cocok dengan produk di
  menu Stok. Samakan SKU-nya agar profit akurat.
- Pesanan yang cocok dengan produk dihitung lengkap: omzet, fee marketplace,
  modal, dan profit.
- Sisa di antara waktu impor: kalau ada pesanan baru masuk sementara, catat
  manual saja lewat tombol tambah pesanan (kalau ada) atau tunggu impor
  berikutnya — duplikat tidak akan terjadi.

## Cara Update Aplikasi Ke Versi Baru

Kalau saya memberi versi baru `omzetku.zip` (fitur/improvement baru), kamu
tidak perlu mengulang semua langkah — cukup 3 ketukan:

1. Unduh `omzetku.zip` versi baru dari chat → di GitHub, buka repo →
   **Add file → Upload files** → pilih zip-nya → **Commit changes**.
2. Robot "Bongkar OmzetKu" jalan otomatis (tab Actions → tunggu centang hijau).
   File lama tertimpa yang baru; database & pengaturanmu tidak tersentuh.
3. Vercel otomatis memasang versi baru 2–3 menit kemudian. Selesai — buka
   link aplikasimu seperti biasa.

> Database ada di Turso — jadi update kode TIDAK PERNAH menghapus datamu.

## Seberapa Aman Database-mu? (Ringkasan)

1. **Data tidak di HP** — tersimpan di server Turso, perusahaan database
   cloud yang dipakai jutaan aplikasi. HP hilang/rusak → data tetap utuh.
2. **Kuota gratis vs pemakaianmu** (untuk toko < 10 pesanan/hari):

   | | Kuota gratis Turso | Pemakaian tokomu |
   | --- | --- | --- |
   | Penyimpanan | 5 GB | ± 0,001 GB |
   | Baris dibaca | 500 juta / bulan | ± ratusan ribu |
   | Baris ditulis | 10 juta / bulan | ± ribuan |

   Singkatnya: kuotamu cukup untuk bertahun-tahun. Database gratis Turso juga
   **tidak tidur / tidak dihapus** karena jarang dipakai.
3. **Cadangan manual (sangat disarankan):** seminggu sekali buka
   **Pengaturan → Backup & Restore → Unduh Backup JSON** → simpan ke
   Google Drive. Kalau terjadi apa-apa, **Pilih File Backup** mengembalikan
   semuanya dalam hitungan detik.
4. **Token = kunci rumahmu.** `DATABASE_AUTH_TOKEN` jangan dibagikan atau
   di-screenshot ke siapa pun. Kalau sampai bocor: buat token baru di Turso →
   perbarui di Vercel (Settings → Environment Variables) → **Redeploy** —
   token lama otomatis mati.
5. **Vercel** menjalankan sinkronisasi otomatis 1x sehari (fitur gratis);
   saat aplikasi sedang kamu buka, sinkronisasi juga jalan sesuai interval
   di menu Integrasi.

---

## Masalah Umum & Solusinya

| Gejala | Penyebab & solusi |
| --- | --- |
| Langkah C macet / silang merah di Actions | Pastikan nama file persis `omzetku.zip` dan berada di halaman utama repo (bukan di dalam folder). Perbaiki nama → ulangi **Run workflow**. |
| Vercel gagal build "No package.json found" | Robot pembongkar belum jalan — selesaikan Langkah 2 dulu; `package.json` harus terlihat di halaman utama repo. |
| Deploy sukses, tapi aplikasi error saat dibuka | Cek Environment Variables: `DATABASE_URL` harus diawali `libsql://` dan token tidak terpotong spasi. Perbaiki di Vercel → Deployments → **Redeploy**. |
| Vercel minta verifikasi SMS/kartu | Normal untuk akun baru — ikuti verifikasinya, tetap gratis (Hobby). |
| Token Turso hilang | Token tidak bisa dilihat lagi — buat token baru (Turso → Tokens), perbarui di Vercel, Redeploy. |
| Lupa link aplikasi | Login vercel.com → Dashboard → klik project → ada tombol **Visit**. |

## FAQ Singkat

- **Bisa ganti HP?** Bisa — buka linknya dari HP mana pun, datanya sama.
- **Butuh internet?** Ya, mode online selalu butuh koneksi (beda dengan mode
  komputer yang bisa offline).
- **Mau edit kode nanti?** Bisa tetap dari HP: buka file di github.com →
  ikon pensil → edit → Commit. Vercel otomatis memasang versi baru.
- **Sesekali pakai komputer?** Boleh — buka link yang sama di browser
  komputer, atau ikuti `README-CARA-MENJALANKAN.md` untuk mode offline.

# Cara Upload OmzetKu ke GitHub (Panduan Pemula)

> Panduan ini memakai **GitHub Desktop (komputer)**. Hanya punya HP?
> Baca **CARA-HP-SAJA.md** — upload bisa langsung dari browser HP.

## Sebelum Mulai — Pahami Dulu Ini

**GitHub itu untuk menyimpan KODE, bukan menjalankan aplikasi.**

Artinya setelah di-upload, link GitHub Anda (misalnya
`github.com/namakamu/omzetku`) hanya menampilkan kode sumbernya —
bukan aplikasinya yang bisa di-klik-klik.

- Untuk **menyimpan kode + link simpel untuk didownload orang lain** → GitHub (panduan ini)
- Untuk **aplikasi yang bisa diakses online 24 jam** → perlu deploy ke
  Vercel/Railway (lihat bagian terakhir)

---

## Langkah A — Buat Akun GitHub (gratis)

1. Buka https://github.com
2. Klik **Sign up**, isi email + password, verifikasi email.

## Langkah B — Upload Proyek (Pilih Salah Satu)

### Cara 1: Lewat Browser — TANPA INSTALL APA PUN (cocok untuk komputer pinjaman/warnet)

1. Ekstrak `omzetku.zip` ke sebuah folder, misalnya `D:\omzetku`.
2. Buka https://github.com/login di browser → login dengan akun Anda.
3. Klik tombol **+** di kanan atas → **New repository**.
4. Isi **Repository name**: `omzetku` → pilih **Private** (kode tidak
   dilihat orang lain — disarankan) → klik **Create repository**.
5. Di halaman berikutnya, klik link **uploading an existing file**.
6. Buka folder hasil ekstrak → masuk ke folder `omzetku` → seleksi SEMUA
   isi di dalamnya (Ctrl+A) → **seret semuanya** ke area upload GitHub.
7. Tunggu semua file ter-upload (±1 menit, 84 file) → klik **Commit changes**.
8. Selesai! Link Anda: **github.com/namakamu/omzetku**

> Catatan: seleksi **isi folder** `omzetku` (bukan foldernya), supaya
> `package.json` berada di akar repo, bukan di dalam folder lagi.

### Cara 2: GitHub Desktop (kalau komputernya milik sendiri)

1. Install GitHub Desktop dari https://desktop.github.com → login.
2. **File → Add local repository...** → pilih folder hasil ekstrak →
   **create a repository** → **Publish repository** (centang
   *Keep this code private*).

## Langkah C — Selesai

> Tenang soal keamanan: file ZIP versi terbaru TIDAK berisi file `.env`
> maupun database — semuanya dibuat otomatis oleh aplikasi. Jadi apa pun
> yang Anda seret ke GitHub tidak mengandung data sensitif.

## Langkah D — Kalau Kode Berubah Nanti (misal saya bantu update)

Setiap kali isi folder berubah dan ingin di-update ke GitHub:

1. Buka GitHub Desktop → pilih repo `omzetku`
2. Kotak kiri bawah: isi **Summary** singkat, misal `update fitur`
3. Klik **Commit to main**
4. Klik **Push origin**

---

## Bonus: Mau Aplikasinya Online 24 Jam?

Aplikasi bisa dijalankan gratis di **Vercel** (vercel.com) dengan cara
"Import" repo GitHub tadi — langsung dapat link seperti
`omzetku.vercel.app`.

Dan kabar baik: aplikasi versi terbaru sudah mendukung **database cloud
gratis Turso** — data aman permanen tanpa biaya. Panduan lengkap step-by-step
(Turso + Vercel, termasuk jalur khusus yang hanya punya HP): buka file
**`CARA-ONLINE-GRATIS.md`**.

| Kebutuhan | Solusi |
| --- | --- |
| Coba-coba / demo online | Vercel + Turso (gratis, data demo) |
| Pemakaian harian toko Anda | Komputer sendiri atau online 24 jam — dua-duanya gratis |
| Cadangan ekstra | Menu Integrasi → Backup & Restore (unduh rutin ke Google Drive) |

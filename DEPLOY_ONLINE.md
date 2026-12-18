# Panduan Deploy Online Gratis (Neon PostgreSQL + Vercel — Tanpa Kartu Kredit)

Aplikasi sudah dilengkapi sistem login (`ADMIN` & `CASHIER`), rate-limit login, keamanan header HTTP, serta dukungan PostgreSQL Neon + Vercel Serverless.

---

## Status Saat Ini
- Database PostgreSQL **Neon.tech** (`winter-hill-19633173`) sudah dibuat & tabel sudah tersinkron.
- Source code sudah siap di GitHub (`Dhimasajisurya86/Kasir-ShoesClean`) lengkap dengan `vercel.json` dan `api/index.ts`.

---

## Deploy ke Vercel (Gratis Permanen, Tanpa Kartu Kredit)

1. Buka **https://vercel.com/new** → login menggunakan akun GitHub **`Dhimasajisurya86`**.
2. Pilih repository **`Kasir-ShoesClean`** → klik **Import**.
3. Di bagian **Configure Project**:
   - **Framework Preset**: pilih **Other** (atau biarkan terdeteksi dari `vercel.json`).
   - Buka bagian **Environment Variables**, lalu tambahkan 3 variabel berikut:
     1. `DATABASE_URL` → paste Connection String PostgreSQL dari **Neon Console** (project `winter-hill-19633173` → tombol **Connect**), atau copy nilai `DATABASE_URL` dari file `.env.local` di komputer Anda.
     2. `JWT_SECRET` → isi string acak panjang minimal 32 karakter (contoh: `kickvibe_rahasia_super_aman_2026_987654321`).
     3. `ADMIN_DEFAULT_PASSWORD` → isi password pilihan Anda untuk login pertama kali (username: `admin`).
4. Klik **Deploy** dan tunggu ~1–2 menit sampai selesai.
5. Setelah muncul URL `https://kasir-shoes-clean.vercel.app` (atau domain Vercel yang dibuat), buka dari HP maupun laptop mana saja!

---

## Login Pertama Kali
- **Username:** `admin`
- **Password:** sesuai `ADMIN_DEFAULT_PASSWORD` yang Anda isi di Vercel.
- Masuk ke menu **Pengaturan & Keamanan → Akun & Keamanan** untuk mengganti password atau membuat akun kasir untuk karyawan.

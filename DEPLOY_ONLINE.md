# Panduan Deploy Online Gratis (Neon PostgreSQL + Render)

Aplikasi sudah dilengkapi sistem login (`ADMIN` & `CASHIER`), rate-limit login, keamanan header HTTP, serta dukungan PostgreSQL untuk cloud.
Karena Render menyediakan **1 Web Service Node.js** yang langsung melayani API (`/api/*`) sekaligus tampilan React (`client/dist`), Anda cukup deploy **1 tempat** tanpa ribet setting CORS!

---

## Langkah 1: Buat Database PostgreSQL Gratis di Neon.tech
1. Daftar / login gratis di **https://neon.tech** (bisa pakai akun GitHub/Google).
2. Klik **Create Project** → pilih region terdekat (misal Singapore `ap-southeast-1`).
3. Copy **Connection String** PostgreSQL-nya (contoh: `postgresql://neondb_owner:...@ep-xxx.aws.neon.tech/neondb?sslmode=require`).

## Langkah 2: Upload Proyek ke GitHub (Private Repository)
1. Buat repository baru di **https://github.com** (pilih **Private** agar kode usaha Anda aman).
2. Di folder utama `f:\Aplikasi Kasir cuci sepatu`, jalankan:
   ```powershell
   git init
   git add .
   git commit -m "Initial commit kasir cuci sepatu with auth"
   git branch -M main
   git remote add origin https://github.com/USERNAME_KAMU/NAMA_REPO.git
   git push -u origin main
   ```
   *(File `.gitignore` sudah otomatis mengecualikan `.env`, `node_modules`, dan `dev.db` lokal).*

## Langkah 3: Deploy ke Render.com (Gratis)
1. Daftar / login di **https://render.com** menggunakan akun GitHub.
2. Klik **New +** → **Blueprint** (atau **Web Service** dan hubungkan repo GitHub Anda — file `render.yaml` otomatis terbaca!).
3. Isi Environment Variables yang diminta:
   - `DATABASE_URL`: paste Connection String dari **Neon.tech** pada Langkah 1.
   - `ADMIN_DEFAULT_PASSWORD`: isi password kuat pilihan Anda untuk login pertama kali (username: `admin`).
   - `JWT_SECRET`: otomatis terisi acak oleh `render.yaml` (atau isi string acak panjang).
4. Klik **Apply / Create Web Service** dan tunggu proses build ~2–4 menit.
5. Setelah status **Live**, buka URL `https://....onrender.com` dari HP atau laptop mana saja!

## Langkah 4: Login Pertama Kali & Tambah Akun Kasir
1. Login menggunakan username `admin` dan `ADMIN_DEFAULT_PASSWORD` yang Anda isi tadi.
2. Masuk ke menu **Pengaturan & Keamanan** → **Akun & Keamanan** untuk menambah akun khusus karyawan kasir (role `Kasir`).
3. **Tips Free Tier Render:** Paket gratis Render akan *sleep* jika tidak ada aktivitas selama ~15 menit (loading pertama saat dibuka lagi butuh ~20–30 detik). Database di Neon tetap aman dan tidak pernah hilang.

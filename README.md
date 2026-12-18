# Aplikasi Kasir & Buku Kas Cuci Sepatu (Ala BukuWarung)

Aplikasi web kasir dan pembukuan khusus usaha jasa cuci & perawatan sepatu.

## Tech Stack
- **Frontend (`client/`)**: React + TypeScript + Material UI (MUI) + Vite
- **Backend (`server/`)**: Node.js + Express + Prisma ORM + SQLite

## Fitur Utama
- **Dashboard**: Ringkasan pemasukan, pengeluaran, laba/selisih bersih, total piutang, pipeline status sepatu, dan grafik arus kas 7 hari.
- **Kasir / Order Baru (POS)**: Pilih layanan (Fast Clean, Deep Clean, Suede/Leather, Unyellowing, Repaint, dll.), catat merek/bahan/warna/kondisi sepatu, hitung diskon, bayar Lunas / DP / Bayar Nanti, cetak struk & kirim nota WhatsApp.
- **Antrean & Status Cuci**: Pantau progress (`Antrean` → `Dicuci` → `Pengeringan` → `Siap Diambil` → `Selesai`), tombol kirim WA *"Sepatu Siap Diambil"*, dan pelunasan cepat.
- **Buku Kas (Ala BukuWarung)**: Pemasukan dari kasir tercatat otomatis, tambah pengeluaran/pemasukan manual, filter tanggal/jenis, dan export CSV.
- **Catatan Piutang**: Daftar order DP / belum lunas dengan tombol tagih via WA & pelunasan.
- **Layanan, Pelanggan & Pengaturan Toko**: Kelola harga layanan, data pelanggan tetap, serta info toko untuk struk.

## Cara Menjalankan

Buka 2 terminal di folder proyek ini:

### 1. Jalankan Backend (port 4000)
```powershell
cd server
npm run dev
```

### 2. Jalankan Frontend (port 5173)
```powershell
cd client
npm run dev
```

Lalu buka browser ke `http://localhost:5173`.

# EduCloud Storage — Simulasi Cloud Bucket Storage Institusi Pendidikan

Aplikasi web manajemen penyimpanan dokumen akademik berbasis cloud (**EduCloud Storage**) untuk memenuhi tugas **Ujian Akhir Semester (UAS)** mata kuliah **Cloud Computing**, Program Studi Sistem Informasi S-1, Fakultas Ilmu Komputer, **Universitas Pamulang**.

---

## Ringkasan Teknologi

| Komponen | Teknologi | Fungsi |
| :--- | :--- | :--- |
| Frontend Framework | React 19 + TypeScript | Antarmuka dashboard interaktif dan modular |
| Styling & Ikon | Tailwind CSS v4 + Lucide React | Desain *Dark Tech Modern* responsif |
| Penyimpanan Lokal (Demo) | IndexedDB + `localStorage` | Penyimpanan biner file asli dan metadata offline-ready |
| Penyimpanan Cloud (Produksi) | Cloud Firestore + Firebase Storage | Basis data metadata real-time & object storage cloud |
| Autentikasi & Keamanan | Firebase Authentication + Firestore Rules | Pembatasan akses tulis kepada administrator terverifikasi |
| Build Tooling | Vite + TypeScript | Kompilasi aset produksi yang cepat dan siap deploy |

---

## Fitur Utama

1. **5 Bucket Penyimpanan Wajib & Pembuatan Bucket Baru**:
   - `bucket-akademik` (Data_Mahasiswa, Data_Nilai, Kartu_Rencana_Studi, Transkrip_Nilai)
   - `bucket-dosen` (Data_Dosen, RPS, Materi_Pengajaran)
   - `bucket-materi` (Materi_Kuliah, Modul_Pembelajaran, Presentasi, Tugas_Kuliah)
   - `bucket-administrasi` (Surat_Menyurat, Dokumen_Keuangan, Dokumen_Kampus, Laporan)
   - `bucket-arsip` (Arsip_Akademik, Arsip_Mahasiswa, Arsip_Dosen, Arsip_Lainnya)
   - Administrator dapat membuat bucket kustom dan menghapus bucket beserta seluruh isinya dengan konfirmasi aman.

2. **Manajemen Folder Hierarkis**:
   - Struktur folder bawaan lengkap di setiap bucket.
   - Pembuatan folder baru dan subfolder secara mandiri dengan navigasi breadcrumb.

3. **Upload, Validasi, Pratinjau, dan Unduh File Nyata**:
   - Mendukung format **PDF, DOCX, XLSX, dan JPG** (maksimal 50 MB per file).
   - Mendukung **Drag & Drop** serta tombol **Unggah File** dengan indikator progres upload.
   - Tersedia **17 file demonstrasi valid** (minimal 3 file di setiap bucket) yang dapat dipratinjau dan diunduh langsung.
   - Pratinjau PDF dan JPG langsung di browser, panel detail metadata lengkap, sorting (nama, ukuran, tanggal), dan penghapusan file dengan konfirmasi.

4. **Pencarian Global Real-Time**:
   - Pencarian berdasarkan nama file di seluruh bucket secara real-time.
   - Filter berdasarkan bucket dan tipe file (`PDF`, `DOCX`, `XLSX`, `JPG`).
   - Klik hasil pencarian langsung membuka bucket dan folder lokasi file tersebut.

5. **Pemisahan Jelas Mode Lokal vs Mode Cloud**:
   - **Mode Demonstrasi Lokal**: Langsung aktif saat pertama kali dibuka menggunakan `IndexedDB` + `localStorage`.
   - **Mode Cloud Nyata**: Menggunakan Google Sign-In Administrator, Cloud Firestore (`firestore.rules` tervalidasi), dan Firebase Storage.

---

## Struktur Proyek

```text
educloud-storage/
├── public/
│   └── _redirects                # Konfigurasi routing SPA untuk Cloudflare Pages
├── src/
│   ├── components/
│   │   ├── BucketDetailView.tsx  # Tampilan isi bucket, folder, drag-drop upload, tabel file
│   │   ├── BucketsListView.tsx   # Daftar seluruh bucket & manajemen kuota
│   │   ├── DashboardView.tsx     # 4 KPI utama, grafik penggunaan storage, aktivitas terbaru
│   │   ├── ErrorBoundary.tsx     # Penanganan error runtime React
│   │   ├── Modals.tsx            # Modal buat bucket, buat folder, konfirmasi hapus, preview PDF/JPG
│   │   ├── SearchView.tsx        # Halaman pencarian global lintas bucket
│   │   ├── SettingsView.tsx      # Pengaturan Mode Lokal vs Mode Cloud & uji koneksi
│   │   ├── Sidebar.tsx           # Navigasi minimalis & status autentikasi
│   │   ├── ToastContainer.tsx    # Notifikasi sukses & gagal
│   │   └── TopHeader.tsx         # Breadcrumb & aksi cepat
│   ├── lib/
│   │   ├── defaultData.ts        # 5 bucket wajib, 19 folder, dan 17 file demonstrasi biner
│   │   ├── fileGenerators.ts     # Validasi format, formatter ukuran, generator PDF/DOCX/XLSX/JPG
│   │   ├── firebase.ts           # Inisialisasi Firebase SDK & error handler Firestore
│   │   └── indexedDb.ts          # Penyimpanan biner file asli di browser IndexedDB
│   ├── services/
│   │   └── storageService.ts     # Abstraksi operasi Local Mode & Firebase Cloud Mode
│   ├── types/
│   │   └── storage.ts            # Definisi tipe TypeScript
│   ├── App.tsx                   # Orkestrasi state & routing aplikasi
│   ├── index.css                 # Konfigurasi tema Dark Tech & tipografi
│   └── main.tsx                  # Entry point React
├── .env.example                  # Template environment variables
├── .firebaserc                   # Target proyek Firebase
├── firebase.json                 # Konfigurasi Firebase Hosting & Firestore Rules
├── firebase-blueprint.json       # Skema entitas dan koleksi Firestore
├── firestore.rules               # Aturan keamanan Firestore (Admin-only write)
├── vercel.json                   # Konfigurasi deployment Vercel
├── package.json
└── README.md
```

---

## Menjalankan Aplikasi di VS Code (Lokal)

1. **Prasyarat**: Pastikan **Node.js v20+** dan **npm** sudah terpasang di komputer Anda.
2. **Buka proyek di VS Code**, lalu buka terminal (`Ctrl + \``).
3. **Instal seluruh dependensi**:
   ```bash
   npm install
   ```
4. **(Opsional) Siapkan `.env`** jika ingin memakai proyek Firebase pribadi:
   Salin `.env.example` menjadi `.env` lalu isi nilai `VITE_FIREBASE_*` dari Firebase Console Anda. (Jika tidak diisi, aplikasi tetap memakai `firebase-applet-config.json` atau Mode Demonstrasi Lokal).
5. **Jalankan server pengembangan**:
   ```bash
   npm run dev
   ```
6. Buka browser dan akses **`http://localhost:3000`**.
7. **Uji build produksi**:
   ```bash
   npm run build
   ```
   Hasil build produksi akan tersimpan di folder `dist/`.

---

## Panduan Deployment ke Cloud Server (Langkah demi Langkah)

Pilih salah satu dari tiga platform cloud gratis dan populer di bawah ini agar aplikasi dapat diakses secara publik melalui URL HTTPS.

### Opsi 1: Deploy ke Vercel (Paling Cepat untuk Pemula)

1. Push seluruh kode proyek ke repository **GitHub** Anda.
2. Buka [https://vercel.com](https://vercel.com) dan login menggunakan akun GitHub.
3. Klik **Add New Project**, lalu pilih repository proyek **EduCloud Storage**.
4. Vercel otomatis membaca `vercel.json` (Framework: **Vite**, Build Command: `npm run build`, Output Directory: `dist`).
5. (Opsional) Jika menggunakan Firebase proyek sendiri, tambahkan variable `VITE_FIREBASE_*` pada bagian **Environment Variables**.
6. Klik **Deploy**. Setelah ~1 menit, Vercel memberikan URL publik seperti `https://educloud-storage.vercel.app`.

### Opsi 2: Deploy ke Firebase Hosting

1. Instal Firebase CLI secara global di terminal VS Code:
   ```bash
   npm install -g firebase-tools
   ```
2. Login ke akun Google Firebase Anda:
   ```bash
   firebase login
   ```
3. Pastikan proyek build terbaru sudah dibuat:
   ```bash
   npm run build
   ```
4. Deploy aplikasi web dan aturan keamanan Firestore sekaligus (menggunakan `firebase.json` yang sudah tersedia):
   ```bash
   firebase deploy
   ```
5. Terminal akan menampilkan **Hosting URL** publik (misalnya `https://electric-oath-h6vp2.web.app`).
6. Jangan lupa menambahkan domain Hosting Anda ke **Authorized Domains** di **Firebase Console → Authentication → Settings** agar login Google berfungsi di domain publik.

### Opsi 3: Deploy ke Cloudflare Pages

1. Push kode proyek ke **GitHub** atau jalankan build lokal (`npm run build`).
2. Buka [https://dash.cloudflare.com](https://dash.cloudflare.com) → menu **Workers & Pages** → **Create** → **Pages**.
3. Hubungkan repository GitHub Anda, lalu atur:
   - **Framework preset**: `Vite`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
4. Berkas `public/_redirects` sudah disertakan untuk menangani routing SPA di Cloudflare Pages.
5. Klik **Save and Deploy**. Setelah selesai, aplikasi dapat diakses publik melalui URL `*.pages.dev`.

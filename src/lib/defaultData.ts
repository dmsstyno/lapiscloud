import type { ActivityLogRecord, BucketRecord, FileFormat, FileRecord, FolderRecord } from '../types/storage';
import {
  generateValidDocxBlob,
  generateValidJpgBlob,
  generateValidPdfBlob,
  generateValidXlsxBlob,
  getMimeType,
} from './fileGenerators';
import { saveFileBlob } from './indexedDb';

const BASE_TIME = new Date('2026-12-01T08:30:00.000Z').getTime();
const DEFAULT_QUOTA_BYTES = 5 * 1024 * 1024 * 1024; // 5 GB per bucket

export interface DefaultBucketSeed {
  id: string;
  name: string;
  description: string;
  folders: { id: string; name: string }[];
}

export const DEFAULT_BUCKETS_CONFIG: DefaultBucketSeed[] = [
  {
    id: 'bucket-akademik',
    name: 'bucket-akademik',
    description: 'Penyimpanan terpusat data mahasiswa, nilai perkuliahan, KRS, dan transkrip akademik.',
    folders: [
      { id: 'fld-akademik-data-mhs', name: 'Data_Mahasiswa' },
      { id: 'fld-akademik-data-nilai', name: 'Data_Nilai' },
      { id: 'fld-akademik-krs', name: 'Kartu_Rencana_Studi' },
      { id: 'fld-akademik-transkrip', name: 'Transkrip_Nilai' },
    ],
  },
  {
    id: 'bucket-dosen',
    name: 'bucket-dosen',
    description: 'Penyimpanan data induk dosen, Rencana Pembelajaran Semester (RPS), dan materi pengajaran.',
    folders: [
      { id: 'fld-dosen-data', name: 'Data_Dosen' },
      { id: 'fld-dosen-rps', name: 'RPS' },
      { id: 'fld-dosen-materi', name: 'Materi_Pengajaran' },
    ],
  },
  {
    id: 'bucket-materi',
    name: 'bucket-materi',
    description: 'Repositori materi perkuliahan, modul pembelajaran, slide presentasi, dan tugas kuliah.',
    folders: [
      { id: 'fld-materi-kuliah', name: 'Materi_Kuliah' },
      { id: 'fld-materi-modul', name: 'Modul_Pembelajaran' },
      { id: 'fld-materi-presentasi', name: 'Presentasi' },
      { id: 'fld-materi-tugas', name: 'Tugas_Kuliah' },
    ],
  },
  {
    id: 'bucket-administrasi',
    name: 'bucket-administrasi',
    description: 'Dokumen administrasi kampus, surat-menyurat resmi, laporan keuangan, dan tata kelola.',
    folders: [
      { id: 'fld-admin-surat', name: 'Surat_Menyurat' },
      { id: 'fld-admin-keuangan', name: 'Dokumen_Keuangan' },
      { id: 'fld-admin-kampus', name: 'Dokumen_Kampus' },
      { id: 'fld-admin-laporan', name: 'Laporan' },
    ],
  },
  {
    id: 'bucket-arsip',
    name: 'bucket-arsip',
    description: 'Penyimpanan arsip akademik jangka panjang untuk mahasiswa, dosen, dan dokumen institusi.',
    folders: [
      { id: 'fld-arsip-akademik', name: 'Arsip_Akademik' },
      { id: 'fld-arsip-mahasiswa', name: 'Arsip_Mahasiswa' },
      { id: 'fld-arsip-dosen', name: 'Arsip_Dosen' },
      { id: 'fld-arsip-lainnya', name: 'Arsip_Lainnya' },
    ],
  },
];

interface DemoFileSpec {
  id: string;
  name: string;
  format: FileFormat;
  bucketId: string;
  folderId: string;
  folderName: string;
  minutesOffset: number;
  buildBlob: () => Promise<Blob> | Blob;
}

const DEMO_FILE_SPECS: DemoFileSpec[] = [
  // 1. bucket-akademik (4 files covering XLSX, PDF, DOCX, JPG)
  {
    id: 'file-akd-1',
    name: 'Rekap_Data_Mahasiswa_SI_2026.xlsx',
    format: 'XLSX',
    bucketId: 'bucket-akademik',
    folderId: 'fld-akademik-data-mhs',
    folderName: 'Data_Mahasiswa',
    minutesOffset: 10,
    buildBlob: () =>
      generateValidXlsxBlob('Data_Mahasiswa', [
        ['NIM', 'Nama Lengkap', 'Program Studi', 'Semester', 'Status'],
        ['241011700101', 'Ahmad Fauzan Pratama', 'Sistem Informasi S-1', '5', 'Aktif'],
        ['241011700102', 'Siti Nurhaliza Rahma', 'Sistem Informasi S-1', '5', 'Aktif'],
        ['241011700103', 'Budi Santoso Wijaya', 'Sistem Informasi S-1', '5', 'Aktif'],
      ]),
  },
  {
    id: 'file-akd-2',
    name: 'Daftar_Nilai_UAS_Cloud_Computing.xlsx',
    format: 'XLSX',
    bucketId: 'bucket-akademik',
    folderId: 'fld-akademik-data-nilai',
    folderName: 'Data_Nilai',
    minutesOffset: 25,
    buildBlob: () =>
      generateValidXlsxBlob('Nilai_UAS', [
        ['NIM', 'Mata Kuliah', 'Tugas', 'UTS', 'UAS', 'Grade'],
        ['241011700101', 'Cloud Computing', '90', '88', '92', 'A'],
        ['241011700102', 'Cloud Computing', '85', '84', '89', 'A'],
        ['241011700103', 'Cloud Computing', '80', '78', '83', 'B+'],
      ]),
  },
  {
    id: 'file-akd-3',
    name: 'KRS_Semester_Gasal_2026_2027.pdf',
    format: 'PDF',
    bucketId: 'bucket-akademik',
    folderId: 'fld-akademik-krs',
    folderName: 'Kartu_Rencana_Studi',
    minutesOffset: 40,
    buildBlob: () =>
      generateValidPdfBlob('Kartu Rencana Studi (KRS) - Semester Gasal 2026/2027', [
        'Program Studi : Sistem Informasi S-1 - Fakultas Ilmu Komputer',
        '1. Cloud Computing (3 SKS) - Subarkah Abdullah, S.Kom., M.Kom.',
        '2. Rekayasa Perangkat Lunak (3 SKS)',
        '3. Keamanan Sistem Informasi (3 SKS)',
        'Total SKS Ditempuh: 20 SKS | Status: Disetujui Dosen PA',
      ]),
  },
  {
    id: 'file-akd-4',
    name: 'Transkrip_Nilai_Sementara_SI.pdf',
    format: 'PDF',
    bucketId: 'bucket-akademik',
    folderId: 'fld-akademik-transkrip',
    folderName: 'Transkrip_Nilai',
    minutesOffset: 55,
    buildBlob: () =>
      generateValidPdfBlob('Transkrip Nilai Akademik Sementara', [
        'Institusi : Universitas Pamulang',
        'Total SKS Lulus : 104 SKS',
        'Indeks Prestasi Kumulatif (IPK) : 3.82',
        'Dokumen terverifikasi oleh Bagian Administrasi Akademik.',
      ]),
  },

  // 2. bucket-dosen (3 files)
  {
    id: 'file-dsn-1',
    name: 'Direktori_Dosen_Tetap_Fasilkom_2026.xlsx',
    format: 'XLSX',
    bucketId: 'bucket-dosen',
    folderId: 'fld-dosen-data',
    folderName: 'Data_Dosen',
    minutesOffset: 70,
    buildBlob: () =>
      generateValidXlsxBlob('Data_Dosen', [
        ['NIDN', 'Nama Dosen', 'Bidang Keahlian', 'Jabatan'],
        ['0418089103', 'Subarkah Abdullah, S.Kom., M.Kom.', 'Cloud Computing', 'Dosen Pengampu'],
        ['0430028306', 'Heri Haerudin, S.Kom., M.Kom.', 'Sistem Informasi', 'Ketua Program Studi'],
        ['0415048802', 'Gusmayeni, S.Kom., M.Kom.', 'Rekayasa Sistem', 'Tim Pendidikan'],
      ]),
  },
  {
    id: 'file-dsn-2',
    name: 'RPS_Cloud_Computing_Semester_5.docx',
    format: 'DOCX',
    bucketId: 'bucket-dosen',
    folderId: 'fld-dosen-rps',
    folderName: 'RPS',
    minutesOffset: 85,
    buildBlob: () =>
      generateValidDocxBlob('Rencana Pembelajaran Semester (RPS) - Cloud Computing', [
        'Kode Mata Kuliah: SI-504 | Bobot: 3 SKS | Semester: 5',
        'Dosen Pengampu: Subarkah Abdullah, S.Kom., M.Kom.',
        'Capaian Pembelajaran: Mahasiswa mampu merancang arsitektur Cloud Bucket Storage dan melakukan deployment ke cloud server publik.',
      ]),
  },
  {
    id: 'file-dsn-3',
    name: 'Panduan_Praktikum_Object_Storage_Dosen.pdf',
    format: 'PDF',
    bucketId: 'bucket-dosen',
    folderId: 'fld-dosen-materi',
    folderName: 'Materi_Pengajaran',
    minutesOffset: 100,
    buildBlob: () =>
      generateValidPdfBlob('Panduan Praktikum Cloud Object Storage', [
        'Topik: Implementasi Bucket, Folder Hierarkis, dan Akses Publik',
        'Pertemuan 12-14: Simulasi Layanan Penyimpanan Berbasis Cloud',
        'Evaluasi Akhir: Pembangunan LapisCloud Storage & Deployment Publik.',
      ]),
  },

  // 3. bucket-materi (4 files)
  {
    id: 'file-mtr-1',
    name: 'Pertemuan_01_Pengantar_Cloud_Computing.pdf',
    format: 'PDF',
    bucketId: 'bucket-materi',
    folderId: 'fld-materi-kuliah',
    folderName: 'Materi_Kuliah',
    minutesOffset: 115,
    buildBlob: () =>
      generateValidPdfBlob('Materi Kuliah 01: Pengantar Cloud Computing', [
        'Model Layanan: IaaS, PaaS, SaaS, dan Cloud Object Storage',
        'Karakteristik: On-demand self-service, Broad network access, Resource pooling.',
        'Studi Kasus: Digitalisasi Repositori Dokumen Perguruan Tinggi.',
      ]),
  },
  {
    id: 'file-mtr-2',
    name: 'Modul_Arsitektur_Bucket_Storage.docx',
    format: 'DOCX',
    bucketId: 'bucket-materi',
    folderId: 'fld-materi-modul',
    folderName: 'Modul_Pembelajaran',
    minutesOffset: 130,
    buildBlob: () =>
      generateValidDocxBlob('Modul Pembelajaran: Arsitektur Cloud Bucket Storage', [
        '1. Konsep Bucket sebagai logical container objek data.',
        '2. Prefix folder, metadata indexing, dan access control list (ACL).',
        '3. Strategi backup, versioning, dan pencarian dokumen skala institusi.',
      ]),
  },
  {
    id: 'file-mtr-3',
    name: 'Diagram_Arsitektur_LapisCloud_Storage.jpg',
    format: 'JPG',
    bucketId: 'bucket-materi',
    folderId: 'fld-materi-presentasi',
    folderName: 'Presentasi',
    minutesOffset: 145,
    buildBlob: () =>
      generateValidJpgBlob(
        'Arsitektur Sistem LapisCloud Storage',
        'Diagram Alir Penyimpanan Bucket & Metadata Cloud Firestore',
        '#2563EB'
      ),
  },
  {
    id: 'file-mtr-4',
    name: 'Soal_Tugas_Praktikum_Cloud_Deployment.pdf',
    format: 'PDF',
    bucketId: 'bucket-materi',
    folderId: 'fld-materi-tugas',
    folderName: 'Tugas_Kuliah',
    minutesOffset: 160,
    buildBlob: () =>
      generateValidPdfBlob('Tugas Praktikum: Deployment Aplikasi ke Cloud', [
        'Instruksi: Siapkan build produksi dan deploy ke Vercel / Firebase Hosting.',
        'Lampirkan URL publik dan dokumentasi pengujian fitur unggah & cari.',
      ]),
  },

  // 4. bucket-administrasi (3 files)
  {
    id: 'file-adm-1',
    name: 'SK_Kalender_Akademik_2026_2027.pdf',
    format: 'PDF',
    bucketId: 'bucket-administrasi',
    folderId: 'fld-admin-surat',
    folderName: 'Surat_Menyurat',
    minutesOffset: 175,
    buildBlob: () =>
      generateValidPdfBlob('Surat Keputusan Kalender Akademik 2026/2027', [
        'Nomor: 114/UNPAM/SK-AKD/XI/2026',
        'Menetapkan jadwal perkuliahan Semester Gasal, UTS, dan UAS.',
        'Tangerang Selatan, 17 November 2026.',
      ]),
  },
  {
    id: 'file-adm-2',
    name: 'Anggaran_Infrastruktur_Cloud_Kampus.xlsx',
    format: 'XLSX',
    bucketId: 'bucket-administrasi',
    folderId: 'fld-admin-keuangan',
    folderName: 'Dokumen_Keuangan',
    minutesOffset: 190,
    buildBlob: () =>
      generateValidXlsxBlob('Anggaran_Cloud', [
        ['Komponen', 'Kapasitas', 'Estimasi Biaya/Bulan', 'Keterangan'],
        ['Cloud Object Storage', '500 GB', 'Rp 450.000', 'Dokumen Akademik'],
        ['NoSQL Metadata DB', '50K Reads/Hari', 'Rp 0 (Spark/Free)', 'Firestore Index'],
        ['CDN & Hosting', '100 GB Transfer', 'Rp 0 (Edge Free)', 'Publik Web App'],
      ]),
  },
  {
    id: 'file-adm-3',
    name: 'SOP_Keamanan_Data_Institusi.docx',
    format: 'DOCX',
    bucketId: 'bucket-administrasi',
    folderId: 'fld-admin-kampus',
    folderName: 'Dokumen_Kampus',
    minutesOffset: 205,
    buildBlob: () =>
      generateValidDocxBlob('SOP Keamanan Data & Hak Akses Cloud Storage', [
        '1. Hak akses pengelolaan bucket dibatasi hanya untuk Administrator terverifikasi.',
        '2. Seluruh dokumen diindeks dengan validasi format (PDF, DOCX, XLSX, JPG).',
        '3. Setiap aktivitas unggah dan penghapusan tercatat pada log audit.',
      ]),
  },

  // 5. bucket-arsip (3 files)
  {
    id: 'file-ars-1',
    name: 'Arsip_Kurikulum_Sistem_Informasi_2025.pdf',
    format: 'PDF',
    bucketId: 'bucket-arsip',
    folderId: 'fld-arsip-akademik',
    folderName: 'Arsip_Akademik',
    minutesOffset: 220,
    buildBlob: () =>
      generateValidPdfBlob('Arsip Kurikulum Program Studi Sistem Informasi', [
        'Dokumen arsip resmi struktur kurikulum berbasis OBE.',
        'Disimpan pada bucket-arsip/Arsip_Akademik untuk retensi jangka panjang.',
      ]),
  },
  {
    id: 'file-ars-2',
    name: 'Arsip_Yudisium_Mahasiswa_Angkatan_2022.xlsx',
    format: 'XLSX',
    bucketId: 'bucket-arsip',
    folderId: 'fld-arsip-mahasiswa',
    folderName: 'Arsip_Mahasiswa',
    minutesOffset: 235,
    buildBlob: () =>
      generateValidXlsxBlob('Arsip_Yudisium', [
        ['No', 'NIM', 'Nama Alumni', 'IPK', 'Predikat'],
        ['1', '221011700011', 'Rizky Ramadhan', '3.89', 'Cum Laude'],
        ['2', '221011700045', 'Dewi Anggraini', '3.74', 'Sangat Memuaskan'],
      ]),
  },
  {
    id: 'file-ars-3',
    name: 'Sertifikat_Akreditasi_Program_Studi.jpg',
    format: 'JPG',
    bucketId: 'bucket-arsip',
    folderId: 'fld-arsip-lainnya',
    folderName: 'Arsip_Lainnya',
    minutesOffset: 250,
    buildBlob: () =>
      generateValidJpgBlob(
        'Arsip Sertifikat & Dokumen Legalitas',
        'Digitalisasi Dokumen Institusi — Bucket Arsip Terenkripsi',
        '#0EA5E9'
      ),
  },
];

export interface SeededDataset {
  buckets: BucketRecord[];
  folders: FolderRecord[];
  files: FileRecord[];
  activityLogs: ActivityLogRecord[];
}

export async function generateDefaultDataset(
  ownerId = 'local-admin',
  ownerName = 'Administrator Kampus',
  saveBlobsToIndexedDb = true
): Promise<SeededDataset> {
  const buckets: BucketRecord[] = [];
  const folders: FolderRecord[] = [];
  const files: FileRecord[] = [];

  DEFAULT_BUCKETS_CONFIG.forEach((b, idx) => {
    const createdAt = new Date(BASE_TIME + idx * 60_000).toISOString();
    buckets.push({
      id: b.id,
      name: b.name,
      description: b.description,
      ownerId,
      isDefault: true,
      quotaBytes: DEFAULT_QUOTA_BYTES,
      createdAt,
      updatedAt: createdAt,
    });

    b.folders.forEach((f, fIdx) => {
      folders.push({
        id: f.id,
        bucketId: b.id,
        name: f.name,
        parentFolderId: '',
        ownerId,
        createdAt: new Date(BASE_TIME + idx * 60_000 + fIdx * 10_000).toISOString(),
      });
    });
  });

  for (const spec of DEMO_FILE_SPECS) {
    const blob = await spec.buildBlob();
    const storagePath = `${spec.bucketId}/${spec.folderName}/${spec.name}`;
    if (saveBlobsToIndexedDb) {
      await saveFileBlob(storagePath, blob);
    }
    const uploadedAt = new Date(BASE_TIME + spec.minutesOffset * 60_000).toISOString();
    files.push({
      id: spec.id,
      name: spec.name,
      format: spec.format,
      mimeType: getMimeType(spec.format),
      sizeBytes: blob.size,
      bucketId: spec.bucketId,
      folderId: spec.folderId,
      folderName: spec.folderName,
      storageProvider: 'local-demo',
      storagePath,
      downloadUrl: '',
      ownerId,
      uploadedByName: ownerName,
      uploadedAt,
    });
  }

  const activityLogs: ActivityLogRecord[] = [
    {
      id: 'log-init-1',
      action: 'SEED_CLOUD',
      targetName: '5 Bucket Akademik Default',
      bucketId: 'bucket-akademik',
      detail: 'Inisialisasi 5 bucket wajib, 19 folder struktur, dan 17 dokumen demonstrasi.',
      actorId: ownerId,
      actorName: ownerName,
      createdAt: new Date(BASE_TIME + 260 * 60_000).toISOString(),
    },
    {
      id: 'log-init-2',
      action: 'UPLOAD_FILE',
      targetName: 'Diagram_Arsitektur_LapisCloud_Storage.jpg',
      bucketId: 'bucket-materi',
      detail: 'Unggah aset diagram arsitektur ke folder Presentasi.',
      actorId: ownerId,
      actorName: ownerName,
      createdAt: new Date(BASE_TIME + 145 * 60_000).toISOString(),
    },
    {
      id: 'log-init-3',
      action: 'UPLOAD_FILE',
      targetName: 'KRS_Semester_Gasal_2026_2027.pdf',
      bucketId: 'bucket-akademik',
      detail: 'Unggah dokumen KRS mahasiswa ke folder Kartu_Rencana_Studi.',
      actorId: ownerId,
      actorName: ownerName,
      createdAt: new Date(BASE_TIME + 40 * 60_000).toISOString(),
    },
  ];

  return { buckets, folders, files, activityLogs };
}

export async function generateDemoBlobForSpec(fileName: string): Promise<Blob | null> {
  const normalizedName =
    fileName === 'Diagram_Arsitektur_EduCloud_Storage.jpg'
      ? 'Diagram_Arsitektur_LapisCloud_Storage.jpg'
      : fileName;
  const spec = DEMO_FILE_SPECS.find((s) => s.name === normalizedName);
  if (!spec) return null;
  return await spec.buildBlob();
}

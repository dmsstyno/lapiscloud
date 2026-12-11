import React, { useState } from 'react';
import {
  Archive,
  ArrowRight,
  BookOpen,
  Cloud,
  Database,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Folder,
  GraduationCap,
  Image as ImageIcon,
  Lock,
  Search,
  Users,
} from 'lucide-react';
import { KueLapis3DStorage } from './KueLapis3DStorage';
import { formatBytes, formatDateId } from '../lib/fileGenerators';
import type {
  ActiveView,
  BucketRecord,
  FileFormat,
  FileRecord,
  FolderRecord,
} from '../types/storage';

interface UserPortalViewProps {
  mode: 'home' | 'buckets';
  buckets: BucketRecord[];
  folders: FolderRecord[];
  files: FileRecord[];
  isCloudAdmin: boolean;
  onNavigate: (view: ActiveView) => void;
  onQuickSearch: (query: string) => void;
  onPreviewFile: (file: FileRecord) => void;
  onDownloadFile: (file: FileRecord) => void;
  onSignIn: () => void;
  onReturnToAdmin: () => void;
}

const LAYER_COLORS = [
  'bg-[#1D7A56]',
  'bg-[#C84B68]',
  'bg-[#D4891C]',
  'bg-[#6B3B22]',
  'bg-[#2C8F69]',
];

function getBucketIcon(bucketId: string) {
  switch (bucketId) {
    case 'bucket-akademik':
      return GraduationCap;
    case 'bucket-dosen':
      return Users;
    case 'bucket-materi':
      return BookOpen;
    case 'bucket-administrasi':
      return FileText;
    case 'bucket-arsip':
      return Archive;
    default:
      return Database;
  }
}

function getFileIcon(format: FileFormat) {
  switch (format) {
    case 'XLSX':
      return { Icon: FileSpreadsheet, color: 'text-[#D4891C]' };
    case 'JPG':
    case 'PNG':
      return { Icon: ImageIcon, color: 'text-[#6B3B22]' };
    case 'DOCX':
      return { Icon: FileText, color: 'text-[#1D7A56]' };
    default:
      return { Icon: FileText, color: 'text-[#C84B68]' };
  }
}

export function UserPortalView({
  mode,
  buckets,
  folders,
  files,
  isCloudAdmin,
  onNavigate,
  onQuickSearch,
  onPreviewFile,
  onDownloadFile,
  onSignIn,
  onReturnToAdmin,
}: UserPortalViewProps) {
  const [quickQuery, setQuickQuery] = useState('');
  const [bucketFilter, setBucketFilter] = useState('');

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    onQuickSearch(quickQuery.trim());
  };

  const filteredBuckets = buckets.filter((b) => {
    const q = bucketFilter.trim().toLowerCase();
    if (!q) return true;
    return (
      b.name.toLowerCase().includes(q) ||
      b.description.toLowerCase().includes(q)
    );
  });

  if (mode === 'buckets') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#2A1810]">
              Direktori Bucket Akademik
            </h1>
            <p className="text-sm text-[#6E5240] mt-1">
              Pilih kategori bucket untuk menelusuri folder perkuliahan, pratinjau berkas, dan mengunduh dokumen resmi.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-[#6E5240] shrink-0">
            <Lock className="w-3.5 h-3.5 text-[#1D7A56]" />
            <span>Akses Baca Saja</span>
          </div>
        </div>

        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[#8B6D59] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={bucketFilter}
            onChange={(e) => setBucketFilter(e.target.value)}
            placeholder="Cari direktori bucket..."
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-[#E4D3BE] rounded-lg text-[#2A1810] placeholder-[#9B7E68] focus:outline-none focus:border-[#1D7A56] transition-colors"
          />
        </div>

        {filteredBuckets.length === 0 ? (
          <div className="bg-white border border-[#E4D3BE] rounded-xl p-10 text-center space-y-3">
            <Database className="w-10 h-10 text-[#9B7E68] mx-auto" />
            <h2 className="font-display text-base font-semibold text-[#2A1810]">
              {buckets.length === 0 ? 'Repositori Cloud Belum Diisi' : 'Direktori Tidak Ditemukan'}
            </h2>
            <p className="text-xs text-[#6E5240] max-w-md mx-auto leading-relaxed">
              {buckets.length === 0
                ? 'Administrator belum menambahkan atau menginisialisasi data bucket ke Cloud Firestore.'
                : 'Coba ubah kata kunci pencarian untuk melihat direktori bucket yang tersedia.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredBuckets.map((bucket, idx) => {
              const Icon = getBucketIcon(bucket.id);
              const bFolders = folders.filter((f) => f.bucketId === bucket.id);
              const bFiles = files.filter((f) => f.bucketId === bucket.id);
              const usedBytes = bFiles.reduce((s, f) => s + f.sizeBytes, 0);
              const barClass = LAYER_COLORS[idx % LAYER_COLORS.length];

              return (
                <button
                  key={bucket.id}
                  type="button"
                  onClick={() => onNavigate({ page: 'bucket-detail', bucketId: bucket.id })}
                  className="text-left bg-white border border-[#E4D3BE] hover:border-[#1D7A56] rounded-xl overflow-hidden flex flex-col justify-between transition-colors group"
                >
                  <div className={`h-1.5 w-full ${barClass}`} />
                  <div className="p-5 flex-1 flex flex-col justify-between w-full">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4 text-[#1D7A56] shrink-0" />
                        <h2 className="font-mono-tabular text-base font-semibold text-[#2A1810] group-hover:text-[#1D7A56] transition-colors truncate">
                          {bucket.name}
                        </h2>
                      </div>
                      <p className="text-xs text-[#6E5240] mt-2.5 leading-relaxed line-clamp-2">
                        {bucket.description}
                      </p>
                    </div>

                    <div className="mt-5 pt-4 border-t border-[#EFE3D3] flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 text-[#4D3426] font-mono-tabular">
                        <Folder className="w-3.5 h-3.5 text-[#D4891C]" />
                        {bFolders.length} folder · {bFiles.length} dokumen · {formatBytes(usedBytes)}
                      </span>
                      <span className="font-semibold text-[#1D7A56] inline-flex items-center gap-1 shrink-0">
                        <span>Buka</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Academic Portal Hero */}
      <section className="bg-white border border-[#E4D3BE] rounded-2xl overflow-hidden">
        <div className="h-2 w-full kue-lapis-ribbon" />
        <div className="p-4 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-center">
          <div className="lg:col-span-7 min-w-0 space-y-5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#1D7A56] font-medium">
              <Cloud className="w-4 h-4 shrink-0" />
              <span>Portal Arsip Akademik</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#6E5240]">Akses Publik Baca Saja</span>
            </div>

            <div className="space-y-2.5">
              <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-[#2A1810]">
                Portal Dokumen &amp; Arsip Akademik
              </h1>
              <p className="text-sm sm:text-base text-[#6E5240] max-w-2xl leading-relaxed">
                Temukan jadwal perkuliahan, modul materi dosen, panduan akademik, dan arsip administrasi kampus. Lihat langsung isi dokumen dan gambar tanpa perlu mengunduh terlebih dahulu.
              </p>
            </div>

            <form onSubmit={handleHeroSearch} className="flex flex-col sm:flex-row gap-2.5 max-w-xl">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-[#8B6D59] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={quickQuery}
                  onChange={(e) => setQuickQuery(e.target.value)}
                  placeholder="Cari nama file, KRS, RPS, modul, atau folder..."
                  className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#FBF6EE] border border-[#DFCBB3] rounded-lg text-[#2A1810] placeholder-[#9B7E68] focus:outline-none focus:border-[#1D7A56] transition-colors"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 text-xs font-semibold text-white bg-[#1D7A56] hover:bg-[#166244] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Cari Dokumen
              </button>
            </form>
          </div>

          {/* Quiet Typographic Summary Strip */}
          <div className="lg:col-span-5 min-w-0 grid grid-cols-3 gap-3 sm:gap-4 border-t lg:border-t-0 lg:border-l border-[#EFE3D3] pt-5 lg:pt-0 lg:pl-8">
            <div className="min-w-0">
              <p className="text-xs text-[#6E5240]">Bucket</p>
              <p className="mt-1.5 text-2xl sm:text-3xl font-bold text-[#2A1810] font-mono-tabular">
                {buckets.length}
              </p>
              <p className="text-[11px] text-[#8B6D59] mt-0.5">Kategori arsip</p>
            </div>
            <div className="min-w-0">
              <p className="text-xs text-[#6E5240]">Folder</p>
              <p className="mt-1.5 text-2xl sm:text-3xl font-bold text-[#2A1810] font-mono-tabular">
                {folders.length}
              </p>
              <p className="text-[11px] text-[#8B6D59] mt-0.5">Subdirektori</p>
            </div>
            <div className="min-w-0">
              <p className="text-xs text-[#6E5240]">Dokumen</p>
              <p className="mt-1.5 text-2xl sm:text-3xl font-bold text-[#2A1810] font-mono-tabular">
                {files.length}
              </p>
              <p className="text-[11px] text-[#8B6D59] mt-0.5">Siap dilihat</p>
            </div>
          </div>
        </div>
      </section>

      {/* Empty Cloud State */}
      {buckets.length === 0 ? (
        <section className="bg-white border border-[#E4D3BE] rounded-xl p-10 text-center space-y-4">
          <Database className="w-10 h-10 text-[#9B7E68] mx-auto" />
          <div className="space-y-1.5">
            <h2 className="font-display text-lg font-semibold text-[#2A1810]">
              Repositori Cloud Masih Kosong
            </h2>
            <p className="text-xs sm:text-sm text-[#6E5240] max-w-lg mx-auto leading-relaxed">
              Belum ada bucket dokumen yang dipublikasikan oleh administrator. Pengunjung tidak dapat mengunggah atau mengubah data di portal publik.
            </p>
          </div>
          {isCloudAdmin ? (
            <button
              type="button"
              onClick={onReturnToAdmin}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#1D7A56] hover:bg-[#166244] rounded-lg transition-colors"
            >
              <span>Kembali ke Konsol Admin untuk Inisialisasi Data</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#24140D] hover:bg-[#3B2318] rounded-lg transition-colors"
            >
              <span>Masuk sebagai Administrator</span>
            </button>
          )}
        </section>
      ) : (
        <>
          {/* Interactive 3D Kue Lapis Storage Explorer */}
          <KueLapis3DStorage
            buckets={buckets}
            folders={folders}
            files={files}
            onOpenBucket={(bucketId) =>
              onNavigate({ page: 'bucket-detail', bucketId })
            }
          />

          {/* Bucket Directory Grid */}
          <section aria-label="Direktori Bucket" className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#2A1810]">
                  Direktori Bucket Akademik
                </h2>
                <p className="text-xs text-[#6E5240] mt-0.5">
                  Klik salah satu bucket untuk membuka folder dan mengunduh dokumen di dalamnya
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'buckets' })}
                className="text-xs font-semibold text-[#1D7A56] hover:text-[#166244] inline-flex items-center gap-1 whitespace-nowrap"
              >
                <span>Lihat Semua</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {buckets.map((bucket, idx) => {
                const Icon = getBucketIcon(bucket.id);
                const bFolders = folders.filter((f) => f.bucketId === bucket.id);
                const bFiles = files.filter((f) => f.bucketId === bucket.id);
                const barClass = LAYER_COLORS[idx % LAYER_COLORS.length];

                return (
                  <button
                    key={bucket.id}
                    type="button"
                    onClick={() =>
                      onNavigate({ page: 'bucket-detail', bucketId: bucket.id })
                    }
                    className="text-left bg-white border border-[#E4D3BE] hover:border-[#1D7A56] rounded-xl overflow-hidden flex flex-col justify-between transition-colors group"
                  >
                    <div className={`h-1.5 w-full ${barClass}`} />
                    <div className="p-5 w-full space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Icon className="w-4 h-4 text-[#1D7A56] shrink-0" />
                          <h3 className="font-mono-tabular text-sm sm:text-base font-semibold text-[#2A1810] group-hover:text-[#1D7A56] transition-colors truncate">
                            {bucket.name}
                          </h3>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#8B6D59] group-hover:text-[#1D7A56] shrink-0 transition-colors" />
                      </div>
                      <p className="text-xs text-[#6E5240] line-clamp-2 leading-relaxed">
                        {bucket.description}
                      </p>
                      <div className="pt-3 border-t border-[#EFE3D3] flex items-center justify-between text-xs text-[#6E5240] font-mono-tabular">
                        <span>{bFolders.length} folder</span>
                        <span>{bFiles.length} dokumen</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Latest Documents Section */}
          <section
            aria-label="Dokumen Terbaru"
            className="bg-white border border-[#E4D3BE] rounded-xl overflow-hidden"
          >
            <div className="px-4 sm:px-6 py-4 border-b border-[#EFE3D3] flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h2 className="font-display text-base font-semibold text-[#2A1810]">
                  Dokumen Terbaru Dipublikasikan
                </h2>
                <p className="text-xs text-[#6E5240] mt-0.5">
                  Klik Lihat untuk membaca dokumen atau pratinjau gambar langsung, atau Unduh salinannya
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'search' })}
                className="text-xs font-semibold text-[#1D7A56] hover:text-[#166244] whitespace-nowrap shrink-0"
              >
                Cari Lebih Banyak
              </button>
            </div>

            {files.length === 0 ? (
              <p className="p-6 text-xs text-[#6E5240]">
                Belum ada dokumen yang tersedia saat ini.
              </p>
            ) : (
              <>
                {/* Mobile Card List */}
                <div className="md:hidden divide-y divide-[#F2E7D8]">
                  {files.slice(0, 6).map((file) => {
                    const { Icon, color } = getFileIcon(file.format);
                    return (
                      <div key={file.id} className="p-4 space-y-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <Icon className={`w-5 h-5 ${color} shrink-0 mt-0.5`} />
                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => onPreviewFile(file)}
                              className="text-left text-sm font-semibold text-[#2A1810] hover:text-[#1D7A56] transition-colors break-words leading-snug"
                            >
                              {file.name}
                            </button>
                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#6E5240]">
                              <button
                                type="button"
                                onClick={() =>
                                  onNavigate({
                                    page: 'bucket-detail',
                                    bucketId: file.bucketId,
                                    folderId: file.folderId,
                                  })
                                }
                                className="font-mono-tabular text-[#1D7A56] hover:underline truncate max-w-full"
                              >
                                {file.bucketId}/{file.folderName}
                              </button>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-tabular font-medium text-[#4D3426]">
                                {file.format}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-tabular">{formatBytes(file.sizeBytes)}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onPreviewFile(file)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#1D7A56] bg-[#1D7A56]/10 hover:bg-[#1D7A56]/15 rounded-lg transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Lihat</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDownloadFile(file)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#2A1810] bg-[#F5ECE0] hover:bg-[#EBDEC9] rounded-lg transition-colors"
                          >
                            <Download className="w-3.5 h-3.5 text-[#D4891C]" />
                            <span>Unduh</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#EFE3D3] text-xs text-[#6E5240] font-medium bg-[#FAF4EB]">
                        <th className="py-3 px-6">Nama Dokumen</th>
                        <th className="py-3 px-4">Lokasi Bucket / Folder</th>
                        <th className="py-3 px-4">Format</th>
                        <th className="py-3 px-4 text-right">Ukuran</th>
                        <th className="py-3 px-4">Diperbarui</th>
                        <th className="py-3 px-6 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2E7D8] text-sm">
                      {files.slice(0, 6).map((file) => {
                        const { Icon, color } = getFileIcon(file.format);
                        return (
                          <tr key={file.id} className="hover:bg-[#FBF6EE] transition-colors">
                            <td className="py-3.5 px-6">
                              <div className="flex items-center gap-3 min-w-0">
                                <Icon className={`w-4 h-4 ${color} shrink-0`} />
                                <button
                                  type="button"
                                  onClick={() => onPreviewFile(file)}
                                  className="text-left font-medium text-[#2A1810] hover:text-[#1D7A56] transition-colors truncate max-w-[260px]"
                                >
                                  {file.name}
                                </button>
                              </div>
                            </td>
                            <td className="py-3.5 px-4">
                              <button
                                type="button"
                                onClick={() =>
                                  onNavigate({
                                    page: 'bucket-detail',
                                    bucketId: file.bucketId,
                                    folderId: file.folderId,
                                  })
                                }
                                className="text-xs font-mono-tabular text-[#1D7A56] hover:underline"
                              >
                                {file.bucketId}/{file.folderName}
                              </button>
                            </td>
                            <td className="py-3.5 px-4 font-mono-tabular text-xs font-medium text-[#4D3426]">
                              {file.format}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono-tabular text-xs text-[#4D3426] whitespace-nowrap">
                              {formatBytes(file.sizeBytes)}
                            </td>
                            <td className="py-3.5 px-4 font-mono-tabular text-xs text-[#8B6D59] whitespace-nowrap">
                              {formatDateId(file.uploadedAt)}
                            </td>
                            <td className="py-3.5 px-6">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => onPreviewFile(file)}
                                  title="Lihat Dokumen"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#1D7A56] bg-[#1D7A56]/10 hover:bg-[#1D7A56]/15 rounded-md transition-colors whitespace-nowrap"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Lihat</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDownloadFile(file)}
                                  title="Unduh Dokumen"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#4D3426] hover:text-[#2A1810] bg-[#F5ECE0] hover:bg-[#EBDEC9] rounded-md transition-colors whitespace-nowrap"
                                >
                                  <Download className="w-3.5 h-3.5 text-[#D4891C]" />
                                  <span>Unduh</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}

import {
  Activity,
  ArrowRight,
  Database,
  File as FileIcon,
  Folder,
  HardDrive,
  Plus,
} from 'lucide-react';
import { KueLapis3DStorage } from './KueLapis3DStorage';
import { formatBytes, formatDateId } from '../lib/fileGenerators';
import type {
  ActiveView,
  ActivityLogRecord,
  BucketRecord,
  FileFormat,
  FileRecord,
  FolderRecord,
} from '../types/storage';

interface DashboardViewProps {
  buckets: BucketRecord[];
  folders: FolderRecord[];
  files: FileRecord[];
  activityLogs: ActivityLogRecord[];
  canMutate: boolean;
  onNavigate: (view: ActiveView) => void;
  onOpenCreateBucket: () => void;
}

const FORMAT_BAR_COLORS: Record<FileFormat, string> = {
  PDF: 'bg-[#C84B68]',
  DOCX: 'bg-[#1D7A56]',
  XLSX: 'bg-[#D4891C]',
  JPG: 'bg-[#6B3B22]',
  PNG: 'bg-[#2C8F69]',
};

const BUCKET_BAR_PALETTE = [
  'bg-[#1D7A56] group-hover:bg-[#166244]',
  'bg-[#C84B68] group-hover:bg-[#B23956]',
  'bg-[#D4891C] group-hover:bg-[#B97413]',
  'bg-[#6B3B22] group-hover:bg-[#542D19]',
  'bg-[#2C8F69] group-hover:bg-[#217454]',
];

const ACTION_LABELS: Record<string, string> = {
  CREATE_BUCKET: 'Buat Bucket',
  DELETE_BUCKET: 'Hapus Bucket',
  CREATE_FOLDER: 'Buat Folder',
  DELETE_FOLDER: 'Hapus Folder',
  UPLOAD_FILE: 'Unggah File',
  DELETE_FILE: 'Hapus File',
  DOWNLOAD_FILE: 'Unduh File',
  SEED_CLOUD: 'Inisialisasi Data',
};

export function DashboardView({
  buckets,
  folders,
  files,
  activityLogs,
  canMutate,
  onNavigate,
  onOpenCreateBucket,
}: DashboardViewProps) {
  const totalBytes = files.reduce((sum, f) => sum + f.sizeBytes, 0);
  const totalQuota = buckets.reduce((sum, b) => sum + b.quotaBytes, 0);
  const maxBucketBytes = Math.max(
    1,
    ...buckets.map((b) =>
      files.filter((f) => f.bucketId === b.id).reduce((s, f) => s + f.sizeBytes, 0)
    )
  );

  const formatStats: { format: FileFormat; count: number; bytes: number }[] = (
    ['PDF', 'DOCX', 'XLSX', 'JPG', 'PNG'] as FileFormat[]
  ).map((fmt) => {
    const matched = files.filter((f) => f.format === fmt);
    return {
      format: fmt,
      count: matched.length,
      bytes: matched.reduce((s, f) => s + f.sizeBytes, 0),
    };
  });

  return (
    <div className="space-y-8">
      {/* Page Intro */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#2A1810]">
            Ringkasan Infrastruktur Cloud Storage
          </h1>
          <p className="text-sm text-[#6E5240] mt-1">
            Pemantauan kapasitas bucket, distribusi dokumen akademik, dan aktivitas administrator secara terpusat.
          </p>
        </div>
        {canMutate && (
          <button
            type="button"
            onClick={onOpenCreateBucket}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D7A56] hover:bg-[#166244] rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Bucket Baru</span>
          </button>
        )}
      </div>

      {/* 4 KPI Strip */}
      <section aria-label="Metrik Penyimpanan" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E4D3BE] rounded-xl p-5">
          <div className="flex items-center justify-between text-[#6E5240] text-xs font-medium">
            <span>Total Bucket</span>
            <Database className="w-4 h-4 text-[#1D7A56]" />
          </div>
          <p className="mt-3 text-3xl font-bold text-[#2A1810] font-mono-tabular">
            {buckets.length}
          </p>
          <p className="mt-1 text-xs text-[#8B6D59]">
            Kontainer penyimpanan aktif
          </p>
        </div>

        <div className="bg-white border border-[#E4D3BE] rounded-xl p-5">
          <div className="flex items-center justify-between text-[#6E5240] text-xs font-medium">
            <span>Total File</span>
            <FileIcon className="w-4 h-4 text-[#C84B68]" />
          </div>
          <p className="mt-3 text-3xl font-bold text-[#2A1810] font-mono-tabular">
            {files.length}
          </p>
          <p className="mt-1 text-xs text-[#8B6D59]">
            Dokumen PDF, DOCX, XLSX, JPG, PNG
          </p>
        </div>

        <div className="bg-white border border-[#E4D3BE] rounded-xl p-5">
          <div className="flex items-center justify-between text-[#6E5240] text-xs font-medium">
            <span>Total Folder</span>
            <Folder className="w-4 h-4 text-[#D4891C]" />
          </div>
          <p className="mt-3 text-3xl font-bold text-[#2A1810] font-mono-tabular">
            {folders.length}
          </p>
          <p className="mt-1 text-xs text-[#8B6D59]">
            Direktori terstruktur lintas bucket
          </p>
        </div>

        <div className="bg-white border border-[#E4D3BE] rounded-xl p-5">
          <div className="flex items-center justify-between text-[#6E5240] text-xs font-medium">
            <span>Total Penyimpanan</span>
            <HardDrive className="w-4 h-4 text-[#6B3B22]" />
          </div>
          <p className="mt-3 text-3xl font-bold text-[#2A1810] font-mono-tabular">
            {formatBytes(totalBytes)}
          </p>
          <p className="mt-1 text-xs text-[#8B6D59] font-mono-tabular">
            Kapasitas alokasi {formatBytes(totalQuota)}
          </p>
        </div>
      </section>

      {/* Interactive 3D Kue Lapis Storage Showcase */}
      <KueLapis3DStorage
        buckets={buckets}
        folders={folders}
        files={files}
        onOpenBucket={(bucketId) =>
          onNavigate({ page: 'bucket-detail', bucketId })
        }
      />

      {/* Storage Usage Chart & Format Breakdown */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        {/* Bucket Storage Usage Chart */}
        <div className="lg:col-span-2 min-w-0 bg-white border border-[#E4D3BE] rounded-xl p-4 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <h2 className="font-display text-base font-semibold text-[#2A1810]">
                  Grafik Penggunaan Storage per Bucket
                </h2>
                <p className="text-xs text-[#6E5240] mt-0.5">
                  Perbandingan volume penyimpanan aktual dan jumlah objek di setiap bucket
                </p>
              </div>
              <span className="text-xs text-[#6E5240] font-mono-tabular whitespace-nowrap">
                Total: {formatBytes(totalBytes)}
              </span>
            </div>

            <div className="space-y-4">
              {buckets.map((bucket, idx) => {
                const bucketFiles = files.filter((f) => f.bucketId === bucket.id);
                const bucketBytes = bucketFiles.reduce((s, f) => s + f.sizeBytes, 0);
                const barPercent =
                  bucketBytes === 0 ? 0 : Math.max(4, Math.round((bucketBytes / maxBucketBytes) * 100));
                const barColor = BUCKET_BAR_PALETTE[idx % BUCKET_BAR_PALETTE.length];

                return (
                  <button
                    key={bucket.id}
                    type="button"
                    onClick={() => onNavigate({ page: 'bucket-detail', bucketId: bucket.id })}
                    className="w-full text-left group focus:outline-none"
                  >
                    <div className="flex items-center justify-between text-xs mb-1.5 gap-2">
                      <span className="font-medium text-[#2A1810] group-hover:text-[#1D7A56] transition-colors truncate">
                        {bucket.name}
                      </span>
                      <span className="text-[#6E5240] font-mono-tabular whitespace-nowrap shrink-0">
                        {bucketFiles.length} file · {formatBytes(bucketBytes)}
                      </span>
                    </div>
                    <div className="h-3 w-full bg-[#F5ECE0] rounded-full overflow-hidden border border-[#E8D9C6]">
                      <div
                        className={`h-full ${barColor} transition-all duration-300 rounded-full`}
                        style={{ width: `${barPercent}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* File Format Distribution */}
        <div className="bg-white border border-[#E4D3BE] rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-[#2A1810]">
              Distribusi Tipe Dokumen
            </h2>
            <p className="text-xs text-[#6E5240] mt-0.5 mb-5">
              Proporsi lapisan penyimpanan berdasarkan format file
            </p>

            {/* Stacked Kue Lapis distribution bar */}
            <div className="h-3.5 w-full bg-[#F5ECE0] rounded-full overflow-hidden flex mb-6 border border-[#E8D9C6]">
              {formatStats.map((item) => {
                const pct = totalBytes > 0 ? (item.bytes / totalBytes) * 100 : 0;
                if (pct <= 0) return null;
                return (
                  <div
                    key={item.format}
                    className={`${FORMAT_BAR_COLORS[item.format]} h-full transition-all duration-300`}
                    style={{ width: `${pct}%` }}
                    title={`${item.format}: ${formatBytes(item.bytes)}`}
                  />
                );
              })}
            </div>

            <div className="divide-y divide-[#EFE3D3]">
              {formatStats.map((item) => {
                const pct = totalBytes > 0 ? Math.round((item.bytes / totalBytes) * 100) : 0;
                return (
                  <div key={item.format} className="py-3 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`w-2.5 h-2.5 rounded-sm ${FORMAT_BAR_COLORS[item.format]}`}
                        aria-hidden="true"
                      />
                      <span className="font-mono-tabular font-semibold text-[#2A1810]">
                        {item.format}
                      </span>
                    </div>
                    <div className="text-[#6E5240] font-mono-tabular">
                      {item.count} file · {formatBytes(item.bytes)} · {pct}%
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Bucket List & Recent Activity */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Bucket Table */}
        <div className="lg:col-span-2 min-w-0 bg-white border border-[#E4D3BE] rounded-xl overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-[#EFE3D3] flex items-center justify-between gap-4">
            <h2 className="font-display text-base font-semibold text-[#2A1810]">
              Daftar Bucket Penyimpanan
            </h2>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'buckets' })}
              className="text-xs font-medium text-[#1D7A56] hover:text-[#166244] inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>Kelola Semua</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EFE3D3] text-xs text-[#6E5240] font-medium bg-[#FAF4EB]">
                  <th className="py-3 px-6">Nama Bucket</th>
                  <th className="py-3 px-4 text-right">Folder</th>
                  <th className="py-3 px-4 text-right">File</th>
                  <th className="py-3 px-4 text-right">Ukuran</th>
                  <th className="py-3 px-6 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2E7D8] text-sm">
                {buckets.map((bucket) => {
                  const fCount = folders.filter((f) => f.bucketId === bucket.id).length;
                  const bFiles = files.filter((f) => f.bucketId === bucket.id);
                  const bBytes = bFiles.reduce((s, f) => s + f.sizeBytes, 0);

                  return (
                    <tr
                      key={bucket.id}
                      className="hover:bg-[#FBF6EE] transition-colors"
                    >
                      <td className="py-3.5 px-6">
                        <p className="font-medium text-[#2A1810] font-mono-tabular text-xs sm:text-sm">
                          {bucket.name}
                        </p>
                        <p className="text-xs text-[#6E5240] line-clamp-1 mt-0.5">
                          {bucket.description}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-tabular text-xs text-[#4D3426]">
                        {fCount}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-tabular text-xs text-[#4D3426]">
                        {bFiles.length}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-tabular text-xs text-[#2A1810] font-medium whitespace-nowrap">
                        {formatBytes(bBytes)}
                      </td>
                      <td className="py-3.5 px-6 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate({ page: 'bucket-detail', bucketId: bucket.id })
                          }
                          className="text-xs font-semibold text-[#1D7A56] hover:text-[#166244] whitespace-nowrap"
                        >
                          Buka Bucket
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent Activity */}
        <div className="bg-white border border-[#E4D3BE] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#EFE3D3] flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#2A1810]">
              Aktivitas Terbaru
            </h2>
            <Activity className="w-4 h-4 text-[#8B6D59]" />
          </div>

          <div className="divide-y divide-[#F2E7D8] max-h-[380px] overflow-y-auto">
            {activityLogs.length === 0 ? (
              <p className="p-6 text-xs text-[#6E5240]">
                Belum ada riwayat aktivitas tercatat.
              </p>
            ) : (
              activityLogs.slice(0, 10).map((log) => (
                <div key={log.id} className="px-6 py-3.5 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#C84B68]">
                      {ACTION_LABELS[log.action] || log.action}
                    </span>
                    <span className="text-[#8B6D59] font-mono-tabular whitespace-nowrap">
                      {formatDateId(log.createdAt)}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-[#2A1810] truncate">
                    {log.targetName}
                  </p>
                  <p className="text-xs text-[#6E5240] line-clamp-2">
                    {log.detail}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

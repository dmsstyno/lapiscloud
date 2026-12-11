import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Search,
  X,
} from 'lucide-react';
import { formatBytes, formatDateId } from '../lib/fileGenerators';
import type { ActiveView, BucketRecord, FileFormat, FileRecord } from '../types/storage';

interface SearchViewProps {
  buckets: BucketRecord[];
  files: FileRecord[];
  initialQuery?: string;
  onNavigate: (view: ActiveView) => void;
  onPreviewFile: (file: FileRecord) => void;
  onDownloadFile: (file: FileRecord) => void;
}

const FORMAT_FILTERS: ('ALL' | FileFormat)[] = ['ALL', 'PDF', 'DOCX', 'XLSX', 'JPG', 'PNG'];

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

export function SearchView({
  buckets,
  files,
  initialQuery = '',
  onNavigate,
  onPreviewFile,
  onDownloadFile,
}: SearchViewProps) {
  const [queryText, setQueryText] = useState(initialQuery);
  const [bucketFilter, setBucketFilter] = useState<string>('ALL');
  const [formatFilter, setFormatFilter] = useState<'ALL' | FileFormat>('ALL');

  useEffect(() => {
    setQueryText(initialQuery);
  }, [initialQuery]);

  const results = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return files.filter((file) => {
      if (bucketFilter !== 'ALL' && file.bucketId !== bucketFilter) return false;
      if (formatFilter !== 'ALL' && file.format !== formatFilter) return false;
      if (!q) return true;
      return (
        file.name.toLowerCase().includes(q) ||
        file.folderName.toLowerCase().includes(q) ||
        file.bucketId.toLowerCase().includes(q)
      );
    });
  }, [files, queryText, bucketFilter, formatFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#2A1810]">
          Pencarian Global Dokumen
        </h1>
        <p className="text-sm text-[#6E5240] mt-1">
          Temukan file berdasarkan nama secara real-time di seluruh bucket dan folder penyimpanan.
        </p>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="bg-white border border-[#E4D3BE] rounded-xl p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 relative min-w-0">
            <Search className="w-4 h-4 text-[#8B6D59] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Ketik nama dokumen (misal: KRS, RPS, Nilai, Kurikulum, Diagram)..."
              autoFocus
              className="w-full pl-10 pr-10 py-2.5 text-sm bg-[#FBF6EE] border border-[#DFCBB3] rounded-lg text-[#2A1810] placeholder-[#9B7E68] focus:outline-none focus:border-[#1D7A56] transition-colors"
            />
            {queryText && (
              <button
                type="button"
                onClick={() => setQueryText('')}
                aria-label="Bersihkan kata kunci"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8B6D59] hover:text-[#2A1810] p-1"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="lg:col-span-5 flex flex-col sm:flex-row gap-3 min-w-0">
            <select
              aria-label="Filter berdasarkan bucket"
              value={bucketFilter}
              onChange={(e) => setBucketFilter(e.target.value)}
              className="w-full flex-1 px-3.5 py-2.5 text-sm bg-[#FBF6EE] border border-[#DFCBB3] rounded-lg text-[#2A1810] focus:outline-none focus:border-[#1D7A56]"
            >
              <option value="ALL">Semua Bucket ({buckets.length})</option>
              {buckets.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Interactive File Format Segmented Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F5ECE0] border border-[#E4D3BE] rounded-lg max-w-full">
            {FORMAT_FILTERS.map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setFormatFilter(fmt)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  formatFilter === fmt
                    ? 'bg-[#1D7A56] text-white'
                    : 'text-[#6E5240] hover:text-[#2A1810]'
                }`}
              >
                {fmt === 'ALL' ? 'Semua Tipe' : fmt}
              </button>
            ))}
          </div>

          <p className="text-xs text-[#6E5240] font-mono-tabular">
            Menampilkan {results.length} dari {files.length} dokumen
          </p>
        </div>
      </div>

      {/* Results Table */}
      <div className="bg-white border border-[#E4D3BE] rounded-xl overflow-hidden">
        {results.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <FolderOpen className="w-10 h-10 text-[#9B7E68] mx-auto" />
            <h2 className="font-display text-base font-semibold text-[#2A1810]">
              Dokumen tidak ditemukan
            </h2>
            <p className="text-xs text-[#6E5240] max-w-md mx-auto">
              Tidak ada file yang sesuai dengan kata kunci{' '}
              {queryText ? `"${queryText}"` : 'dan filter yang dipilih'}. Coba kata kunci lain atau ubah filter bucket/tipe file.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Result Cards */}
            <div className="md:hidden divide-y divide-[#F2E7D8]">
              {results.map((file) => {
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
                            className="font-mono-tabular text-[#1D7A56] hover:underline break-all text-left"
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

                    <div className="flex flex-wrap items-center gap-2">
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
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate({
                            page: 'bucket-detail',
                            bucketId: file.bucketId,
                            folderId: file.folderId,
                          })
                        }
                        className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-medium text-[#6E5240] hover:text-[#2A1810] border border-[#E4D3BE] rounded-lg transition-colors"
                      >
                        <span>Folder</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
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
                    <th className="py-3 px-6">Nama File</th>
                    <th className="py-3 px-4">Lokasi Bucket & Folder</th>
                    <th className="py-3 px-4">Format</th>
                    <th className="py-3 px-4 text-right">Ukuran</th>
                    <th className="py-3 px-4">Tanggal Upload</th>
                    <th className="py-3 px-6 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2E7D8] text-sm">
                  {results.map((file) => {
                    const { Icon, color } = getFileIcon(file.format);
                    return (
                      <tr
                        key={file.id}
                        onClick={() => onPreviewFile(file)}
                        className="hover:bg-[#FBF6EE] cursor-pointer transition-colors"
                      >
                        <td className="py-3.5 px-6">
                          <div className="flex items-center gap-3 min-w-0">
                            <Icon className={`w-4 h-4 ${color} shrink-0`} />
                            <span className="font-medium text-[#2A1810] truncate max-w-[260px]">
                              {file.name}
                            </span>
                          </div>
                        </td>
                        <td
                          className="py-3.5 px-4"
                          onClick={(e) => {
                            e.stopPropagation();
                            onNavigate({
                              page: 'bucket-detail',
                              bucketId: file.bucketId,
                              folderId: file.folderId,
                            });
                          }}
                        >
                          <div className="inline-flex items-center gap-1 text-xs font-mono-tabular text-[#1D7A56] hover:underline">
                            <span>{file.bucketId}</span>
                            <span className="text-[#9B7E68]">/</span>
                            <span className="text-[#4D3426]">{file.folderName}</span>
                            <ArrowUpRight className="w-3.5 h-3.5 text-[#8B6D59] ml-0.5" />
                          </div>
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
                        <td
                          className="py-3.5 px-6"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => onPreviewFile(file)}
                              title="Lihat & Pratinjau File"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#1D7A56] bg-[#1D7A56]/10 hover:bg-[#1D7A56]/15 rounded-md transition-colors whitespace-nowrap"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Lihat</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDownloadFile(file)}
                              title="Unduh File"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#4D3426] hover:text-[#2A1810] bg-[#F5ECE0] hover:bg-[#EBDEC9] rounded-md transition-colors whitespace-nowrap"
                            >
                              <Download className="w-3.5 h-3.5 text-[#D4891C]" />
                              <span>Unduh</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onNavigate({
                                  page: 'bucket-detail',
                                  bucketId: file.bucketId,
                                  folderId: file.folderId,
                                })
                              }
                              className="ml-0.5 px-2.5 py-1.5 text-xs font-medium text-[#6E5240] hover:text-[#2A1810] hover:bg-[#F5ECE0] rounded-md transition-colors whitespace-nowrap"
                            >
                              Buka Lokasi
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
      </div>
    </div>
  );
}

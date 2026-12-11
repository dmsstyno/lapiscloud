import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileSpreadsheet,
  FileText,
  FolderPlus,
  Image as ImageIcon,
  Plus,
  X,
} from 'lucide-react';
import { formatBytes, formatDateId } from '../lib/fileGenerators';
import {
  parseDocxPreview,
  parseXlsxPreview,
  type DocxPreviewData,
  type XlsxPreviewData,
} from '../lib/documentPreview';
import { resolveFileBlob, sanitizeBucketSlug, sanitizeFolderName } from '../services/storageService';
import type { BucketRecord, FileRecord, FolderRecord } from '../types/storage';
import { PdfCanvasViewer } from './PdfCanvasViewer';

// 1. Create Bucket Modal
interface CreateBucketModalProps {
  isOpen: boolean;
  existingNames: string[];
  onClose: () => void;
  onSubmit: (slug: string, description: string, quotaGb: number) => Promise<void>;
}

export function CreateBucketModal({
  isOpen,
  existingNames,
  onClose,
  onSubmit,
}: CreateBucketModalProps) {
  const [rawName, setRawName] = useState('');
  const [description, setDescription] = useState('');
  const [quotaGb, setQuotaGb] = useState(5);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setRawName('');
      setDescription('');
      setQuotaGb(5);
      setError('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const slug = sanitizeBucketSlug(rawName);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (slug.length < 3) {
      setError('Nama bucket minimal 3 karakter (huruf kecil, angka, dan tanda hubung).');
      return;
    }
    if (existingNames.includes(slug)) {
      setError(`Bucket "${slug}" sudah ada. Gunakan nama lain.`);
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await onSubmit(slug, description.trim() || `Penyimpanan terpusat ${slug}`, quotaGb);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat bucket.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#24140D]/60 backdrop-blur-xs">
      <div className="bg-white border border-[#E4D3BE] rounded-xl max-w-md w-full overflow-hidden shadow-2xl">
        <div className="h-1.5 w-full kue-lapis-ribbon" />
        <div className="p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#2A1810]">
              Buat Bucket Storage Baru
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup modal"
              className="text-[#8B6D59] hover:text-[#2A1810] p-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#4D3426] mb-1.5">
                Nama Bucket
              </label>
              <input
                type="text"
                value={rawName}
                onChange={(e) => setRawName(e.target.value)}
                placeholder="misal: bucket-penelitian"
                autoFocus
                className="w-full px-3.5 py-2.5 text-sm bg-[#FBF6EE] border border-[#DFCBB3] rounded-lg text-[#2A1810] placeholder-[#9B7E68] focus:outline-none focus:border-[#1D7A56] font-mono-tabular"
              />
              {rawName && (
                <p className="mt-1 text-[11px] text-[#6E5240] font-mono-tabular">
                  ID bucket tersimpan: <span className="text-[#1D7A56] font-semibold">{slug || '-'}</span>
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4D3426] mb-1.5">
                Fungsi / Deskripsi Bucket
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Jelaskan jenis dokumen yang disimpan pada bucket ini..."
                className="w-full px-3.5 py-2.5 text-sm bg-[#FBF6EE] border border-[#DFCBB3] rounded-lg text-[#2A1810] placeholder-[#9B7E68] focus:outline-none focus:border-[#1D7A56]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4D3426] mb-1.5">
                Alokasi Kapasitas Maksimum
              </label>
              <select
                value={quotaGb}
                onChange={(e) => setQuotaGb(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FBF6EE] border border-[#DFCBB3] rounded-lg text-[#2A1810] focus:outline-none focus:border-[#1D7A56]"
              >
                <option value={1}>1 GB</option>
                <option value={5}>5 GB (Standar Akademik)</option>
                <option value={10}>10 GB</option>
                <option value={25}>25 GB</option>
              </select>
            </div>

            {error && <p className="text-xs text-[#C84B68] font-medium">{error}</p>}

            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-[#4D3426] hover:text-[#2A1810] bg-[#F5ECE0] hover:bg-[#EBDEC9] rounded-lg transition-colors"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1D7A56] hover:bg-[#166244] rounded-lg transition-colors disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                <span>{submitting ? 'Menyimpan...' : 'Buat Bucket'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

// 2. Create Folder Modal
interface CreateFolderModalProps {
  isOpen: boolean;
  bucketName: string;
  parentFolderName?: string;
  existingFolderNames: string[];
  onClose: () => void;
  onSubmit: (folderName: string) => Promise<void>;
}

export function CreateFolderModal({
  isOpen,
  bucketName,
  parentFolderName,
  existingFolderNames,
  onClose,
  onSubmit,
}: CreateFolderModalProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setName('');
      setError('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const clean = sanitizeFolderName(name);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clean) {
      setError('Nama folder tidak boleh kosong.');
      return;
    }
    if (existingFolderNames.some((n) => n.toLowerCase() === clean.toLowerCase())) {
      setError(`Folder "${clean}" sudah ada di lokasi ini.`);
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await onSubmit(clean);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat folder.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#24140D]/60 backdrop-blur-xs">
      <div className="bg-white border border-[#E4D3BE] rounded-xl max-w-md w-full overflow-hidden shadow-2xl">
        <div className="h-1.5 w-full kue-lapis-ribbon" />
        <div className="p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#2A1810]">
              Buat Folder Baru
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup modal"
              className="text-[#8B6D59] hover:text-[#2A1810] p-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="text-xs text-[#6E5240] font-mono-tabular">
              Lokasi: <span className="text-[#1D7A56] font-semibold">{bucketName}</span>
              {parentFolderName ? ` / ${parentFolderName}` : ''}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4D3426] mb-1.5">
                Nama Folder
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="misal: Laporan_Praktikum_2026"
                autoFocus
                className="w-full px-3.5 py-2.5 text-sm bg-[#FBF6EE] border border-[#DFCBB3] rounded-lg text-[#2A1810] placeholder-[#9B7E68] focus:outline-none focus:border-[#1D7A56] font-mono-tabular"
              />
            </div>

            {error && <p className="text-xs text-[#C84B68] font-medium">{error}</p>}

            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-[#4D3426] hover:text-[#2A1810] bg-[#F5ECE0] hover:bg-[#EBDEC9] rounded-lg transition-colors"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1D7A56] hover:bg-[#166244] rounded-lg transition-colors disabled:opacity-50"
              >
                <FolderPlus className="w-4 h-4" />
                <span>{submitting ? 'Membuat...' : 'Buat Folder'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

// 3. Confirm Delete Modal
interface ConfirmDeleteModalProps {
  target:
    | { type: 'file'; file: FileRecord }
    | { type: 'folder'; folder: FolderRecord; subfolderCount: number; fileCount: number }
    | { type: 'bucket'; bucket: BucketRecord; folderCount: number; fileCount: number }
    | null;
  isDeleting: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function ConfirmDeleteModal({
  target,
  isDeleting,
  onClose,
  onConfirm,
}: ConfirmDeleteModalProps) {
  if (!target) return null;

  const isBucket = target.type === 'bucket';
  const isFolder = target.type === 'folder';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#24140D]/60 backdrop-blur-xs">
      <div className="bg-white border border-[#E4D3BE] rounded-xl max-w-md w-full overflow-hidden shadow-2xl">
        <div className="h-1.5 w-full bg-[#C84B68]" />
        <div className="p-6 space-y-5">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-[#C84B68]/15 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-[#C84B68]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold text-[#2A1810]">
                {isBucket
                  ? 'Hapus Bucket Storage?'
                  : isFolder
                  ? 'Hapus Folder?'
                  : 'Hapus Dokumen?'}
              </h2>
              <p className="text-xs text-[#6E5240] mt-1.5 leading-relaxed">
                {isBucket ? (
                  <>
                    Bucket <span className="font-mono-tabular text-[#2A1810] font-semibold">{target.bucket.name}</span> beserta{' '}
                    <span className="text-[#2A1810] font-semibold">{target.folderCount} folder</span> dan{' '}
                    <span className="text-[#2A1810] font-semibold">{target.fileCount} file</span> di dalamnya akan dihapus secara permanen.
                  </>
                ) : isFolder ? (
                  <>
                    Folder <span className="font-mono-tabular text-[#2A1810] font-semibold">{target.folder.name}</span> beserta{' '}
                    <span className="text-[#2A1810] font-semibold">{target.subfolderCount} subfolder</span> dan{' '}
                    <span className="text-[#2A1810] font-semibold">{target.fileCount} file</span> di dalamnya akan dihapus secara permanen.
                  </>
                ) : (
                  <>
                    File <span className="font-mono-tabular text-[#2A1810] font-semibold">{target.file.name}</span> ({formatBytes(target.file.sizeBytes)}) akan dihapus permanen dari folder{' '}
                    <span className="font-mono-tabular text-[#2A1810] font-medium">{target.file.folderName}</span>.
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isDeleting}
              className="px-4 py-2 text-xs font-medium text-[#4D3426] hover:text-[#2A1810] bg-[#F5ECE0] hover:bg-[#EBDEC9] rounded-lg transition-colors"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={isDeleting}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#C84B68] hover:bg-[#B03A55] rounded-lg transition-colors disabled:opacity-50"
            >
              {isDeleting
                ? 'Menghapus...'
                : isBucket
                ? 'Ya, Hapus Bucket'
                : isFolder
                ? 'Ya, Hapus Folder'
                : 'Ya, Hapus File'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// 4. File Preview & Details Modal
interface FilePreviewModalProps {
  file: FileRecord | null;
  onClose: () => void;
  onDownload: (file: FileRecord) => void;
}

export function FilePreviewModal({ file, onClose, onDownload }: FilePreviewModalProps) {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [docxData, setDocxData] = useState<DocxPreviewData | null>(null);
  const [xlsxData, setXlsxData] = useState<XlsxPreviewData | null>(null);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    if (!file) {
      setBlob(null);
      setObjectUrl(null);
      setDocxData(null);
      setXlsxData(null);
      setActiveSheetIdx(0);
      setPreviewError(null);
      return;
    }

    setLoading(true);
    setBlob(null);
    setObjectUrl(null);
    setDocxData(null);
    setXlsxData(null);
    setActiveSheetIdx(0);
    setPreviewError(null);

    resolveFileBlob(file)
      .then(async (resolved) => {
        if (!active) return;
        if (!resolved) {
          if (!file.downloadUrl) {
            setPreviewError('Berkas biner tidak ditemukan di penyimpanan.');
          }
          return;
        }
        setBlob(resolved);

        if (file.format === 'PDF' || file.format === 'JPG' || file.format === 'PNG') {
          createdUrl = URL.createObjectURL(resolved);
          setObjectUrl(createdUrl);
        } else if (file.format === 'DOCX') {
          try {
            const parsed = await parseDocxPreview(resolved);
            if (active) setDocxData(parsed);
          } catch (err) {
            if (active) {
              setPreviewError(
                err instanceof Error ? err.message : 'Gagal membaca isi dokumen Word.'
              );
            }
          }
        } else if (file.format === 'XLSX') {
          try {
            const parsed = await parseXlsxPreview(resolved);
            if (active) setXlsxData(parsed);
          } catch (err) {
            if (active) {
              setPreviewError(
                err instanceof Error ? err.message : 'Gagal membaca isi spreadsheet Excel.'
              );
            }
          }
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [file]);

  if (!file) return null;

  const isPdf = file.format === 'PDF';
  const isImage = file.format === 'JPG' || file.format === 'PNG';
  const isDocx = file.format === 'DOCX';
  const isXlsx = file.format === 'XLSX';
  const imageSrc = objectUrl || (isImage && file.downloadUrl ? file.downloadUrl : null);

  const Icon =
    file.format === 'XLSX'
      ? FileSpreadsheet
      : isImage
      ? ImageIcon
      : FileText;

  const activeSheet = xlsxData?.sheets[activeSheetIdx] || xlsxData?.sheets[0] || null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-[#24140D]/65 backdrop-blur-xs">
      <div className="bg-white border border-[#E4D3BE] rounded-xl max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="h-1.5 w-full kue-lapis-ribbon shrink-0" />
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-[#EFE3D3] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <Icon className="w-5 h-5 text-[#1D7A56] shrink-0" />
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-sm sm:text-base font-semibold text-[#2A1810] truncate">
                {file.name}
              </h2>
              <p className="text-[11px] sm:text-xs text-[#6E5240] font-mono-tabular truncate">
                {file.bucketId}/{file.folderName} · {file.format} · {formatBytes(file.sizeBytes)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onDownload(file)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#1D7A56] hover:bg-[#166244] rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>Unduh</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau"
              className="p-2 text-[#8B6D59] hover:text-[#2A1810] hover:bg-[#F5ECE0] rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-3">
          {/* Preview Viewport */}
          <div className="lg:col-span-2 bg-[#F5ECE0] p-3 sm:p-5 flex items-center justify-center min-h-[300px] sm:min-h-[380px] min-w-0">
            {loading ? (
              <p className="text-xs text-[#6E5240]">Memuat pratinjau dokumen...</p>
            ) : isPdf && blob ? (
              <PdfCanvasViewer blob={blob} title={file.name} />
            ) : isPdf && file.downloadUrl ? (
              <iframe
                src={file.downloadUrl}
                title={file.name}
                className="w-full h-[60vh] rounded-lg border border-[#E4D3BE] bg-white"
              />
            ) : isImage && imageSrc ? (
              <div className="w-full flex flex-col items-center justify-center gap-2">
                <img
                  src={imageSrc}
                  alt={file.name}
                  referrerPolicy="no-referrer"
                  className="max-h-[62vh] max-w-full object-contain rounded-lg border border-[#E4D3BE] bg-white"
                />
              </div>
            ) : isDocx && docxData ? (
              <div className="w-full max-h-[62vh] overflow-y-auto bg-white border border-[#E4D3BE] rounded-xl p-5 sm:p-7 space-y-4 text-left shadow-xs">
                {docxData.blocks.length === 0 ? (
                  <p className="text-xs text-[#6E5240]">
                    Dokumen Word tidak memiliki paragraf teks yang dapat ditampilkan.
                  </p>
                ) : (
                  docxData.blocks.map((block, idx) => {
                    if (block.type === 'heading') {
                      return (
                        <h3
                          key={idx}
                          className={`font-display font-bold text-[#2A1810] ${
                            block.level === 1
                              ? 'text-lg sm:text-xl border-b border-[#EFE3D3] pb-2'
                              : block.level === 2
                              ? 'text-base sm:text-lg'
                              : 'text-sm sm:text-base'
                          }`}
                        >
                          {block.text}
                        </h3>
                      );
                    }
                    if (block.type === 'table') {
                      return (
                        <div
                          key={idx}
                          className="overflow-x-auto border border-[#E4D3BE] rounded-lg"
                        >
                          <table className="w-full text-left border-collapse text-xs">
                            <tbody className="divide-y divide-[#EFE3D3]">
                              {block.rows.map((row, rIdx) => (
                                <tr
                                  key={rIdx}
                                  className={rIdx === 0 ? 'bg-[#FAF4EB] font-semibold' : ''}
                                >
                                  {row.map((cell, cIdx) => (
                                    <td
                                      key={cIdx}
                                      className="px-3 py-2 text-[#2A1810] border-r last:border-r-0 border-[#EFE3D3]"
                                    >
                                      {cell}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      );
                    }
                    return (
                      <p
                        key={idx}
                        className={`text-xs sm:text-sm leading-relaxed text-[#2A1810] whitespace-pre-line ${
                          block.isBold ? 'font-semibold text-base' : ''
                        } ${block.isListItem ? 'pl-4 relative before:content-["•"] before:absolute before:left-1 before:text-[#1D7A56]' : ''}`}
                      >
                        {block.text}
                      </p>
                    );
                  })
                )}
              </div>
            ) : isXlsx && xlsxData && activeSheet ? (
              <div className="w-full max-h-[62vh] flex flex-col bg-white border border-[#E4D3BE] rounded-xl overflow-hidden shadow-xs">
                {xlsxData.sheets.length > 1 && (
                  <div className="px-3 py-2 border-b border-[#EFE3D3] bg-[#FAF4EB] flex items-center gap-1.5 overflow-x-auto shrink-0">
                    {xlsxData.sheets.map((sh, sIdx) => (
                      <button
                        key={sh.name}
                        type="button"
                        onClick={() => setActiveSheetIdx(sIdx)}
                        className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                          sIdx === activeSheetIdx
                            ? 'bg-[#1D7A56] text-white'
                            : 'text-[#4D3426] hover:bg-[#EFE3D3]'
                        }`}
                      >
                        {sh.name}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex-1 overflow-auto">
                  {activeSheet.rows.length === 0 ? (
                    <p className="p-6 text-xs text-[#6E5240]">
                      Lembar kerja spreadsheet kosong.
                    </p>
                  ) : (
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#FAF4EB] border-b border-[#E4D3BE] sticky top-0">
                          {activeSheet.rows[0].map((cell, cIdx) => (
                            <th
                              key={cIdx}
                              className="px-3 py-2.5 font-semibold text-[#2A1810] border-r last:border-r-0 border-[#EFE3D3] whitespace-nowrap"
                            >
                              {cell || `Kolom ${cIdx + 1}`}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F2E7D8]">
                        {activeSheet.rows.slice(1).map((row, rIdx) => (
                          <tr key={rIdx} className="hover:bg-[#FBF6EE]">
                            {row.map((cell, cIdx) => (
                              <td
                                key={cIdx}
                                className="px-3 py-2 text-[#4D3426] border-r last:border-r-0 border-[#F2E7D8] whitespace-nowrap font-mono-tabular"
                              >
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                {activeSheet.truncated && (
                  <p className="px-3 py-2 border-t border-[#EFE3D3] bg-[#FAF4EB] text-[11px] text-[#6E5240]">
                    Menampilkan 150 baris pertama. Unduh file untuk melihat seluruh spreadsheet.
                  </p>
                )}
              </div>
            ) : (
              <div className="text-center max-w-sm space-y-3 p-6">
                <Icon className="w-12 h-12 text-[#C84B68] mx-auto" />
                <h3 className="font-display text-base font-semibold text-[#2A1810]">
                  Pratinjau Tidak Tersedia
                </h3>
                <p className="text-xs text-[#6E5240] leading-relaxed">
                  {previewError ||
                    `Tidak dapat memuat pratinjau untuk berkas ${file.format} ini.`}
                </p>
                <button
                  type="button"
                  onClick={() => onDownload(file)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1D7A56] hover:bg-[#166244] rounded-lg transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh {file.name}</span>
                </button>
              </div>
            )}
          </div>

          {/* File Metadata Sidebar */}
          <div className="border-t lg:border-t-0 lg:border-l border-[#EFE3D3] p-4 sm:p-6 space-y-4 text-xs bg-white min-w-0">
            <h3 className="font-display text-sm font-semibold text-[#2A1810]">
              Detail Informasi File
            </h3>

            <dl className="space-y-3 divide-y divide-[#F2E7D8]">
              <div className="pt-2">
                <dt className="text-[#8B6D59]">Nama File</dt>
                <dd className="text-[#2A1810] font-medium mt-0.5 break-all">{file.name}</dd>
              </div>
              <div className="pt-2">
                <dt className="text-[#8B6D59]">Format &amp; MIME Type</dt>
                <dd className="text-[#2A1810] font-mono-tabular mt-0.5 break-all">
                  {file.format} · {file.mimeType}
                </dd>
              </div>
              <div className="pt-2">
                <dt className="text-[#8B6D59]">Ukuran Biner</dt>
                <dd className="text-[#2A1810] font-mono-tabular mt-0.5">
                  {formatBytes(file.sizeBytes)} ({file.sizeBytes.toLocaleString('id-ID')} bytes)
                </dd>
              </div>
              <div className="pt-2">
                <dt className="text-[#8B6D59]">Lokasi Bucket / Folder</dt>
                <dd className="text-[#1D7A56] font-semibold font-mono-tabular mt-0.5 break-all">
                  {file.bucketId}/{file.folderName}
                </dd>
              </div>
              <div className="pt-2">
                <dt className="text-[#8B6D59]">Diunggah Oleh</dt>
                <dd className="text-[#2A1810] mt-0.5">{file.uploadedByName}</dd>
              </div>
              <div className="pt-2">
                <dt className="text-[#8B6D59]">Tanggal Upload</dt>
                <dd className="text-[#2A1810] font-mono-tabular mt-0.5">
                  {formatDateId(file.uploadedAt)}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
}

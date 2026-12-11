import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Image as ImageIcon,
  Trash2,
  Upload,
} from 'lucide-react';
import { formatBytes, formatDateId } from '../lib/fileGenerators';
import type {
  ActiveView,
  BucketRecord,
  FileFormat,
  FileRecord,
  FolderRecord,
  SortDirection,
  SortField,
  UploadProgressItem,
} from '../types/storage';

interface BucketDetailViewProps {
  bucket: BucketRecord;
  allFolders: FolderRecord[];
  allFiles: FileRecord[];
  activeFolderId?: string;
  uploadQueue: UploadProgressItem[];
  canMutate: boolean;
  onNavigate: (view: ActiveView) => void;
  onOpenCreateFolder: (parentFolderId: string) => void;
  onUploadFiles: (files: File[], targetFolder: FolderRecord) => void;
  onPreviewFile: (file: FileRecord) => void;
  onDownloadFile: (file: FileRecord) => void;
  onRequestDeleteFile: (file: FileRecord) => void;
  onRequestDeleteFolder: (folder: FolderRecord) => void;
  onRequestDeleteBucket: (bucket: BucketRecord) => void;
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

export function BucketDetailView({
  bucket,
  allFolders,
  allFiles,
  activeFolderId,
  uploadQueue,
  canMutate,
  onNavigate,
  onOpenCreateFolder,
  onUploadFiles,
  onPreviewFile,
  onDownloadFile,
  onRequestDeleteFile,
  onRequestDeleteFolder,
  onRequestDeleteBucket,
}: BucketDetailViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [sortField, setSortField] = useState<SortField>('uploadedAt');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [selectedUploadFolderId, setSelectedUploadFolderId] = useState<string>('');

  const bucketFolders = useMemo(
    () => allFolders.filter((f) => f.bucketId === bucket.id),
    [allFolders, bucket.id]
  );

  const bucketFiles = useMemo(
    () => allFiles.filter((f) => f.bucketId === bucket.id),
    [allFiles, bucket.id]
  );

  const currentFolder = useMemo(
    () => bucketFolders.find((f) => f.id === activeFolderId) || null,
    [bucketFolders, activeFolderId]
  );

  useEffect(() => {
    if (currentFolder) {
      setSelectedUploadFolderId(currentFolder.id);
    } else if (bucketFolders.length > 0) {
      setSelectedUploadFolderId((prev) =>
        bucketFolders.some((f) => f.id === prev) ? prev : bucketFolders[0].id
      );
    } else {
      setSelectedUploadFolderId('');
    }
  }, [currentFolder, bucketFolders]);

  const folderBreadcrumbs = useMemo(() => {
    const chain: FolderRecord[] = [];
    let cursor = currentFolder;
    while (cursor) {
      chain.unshift(cursor);
      cursor = cursor.parentFolderId
        ? bucketFolders.find((f) => f.id === cursor!.parentFolderId) || null
        : null;
    }
    return chain;
  }, [currentFolder, bucketFolders]);

  const visibleFolders = useMemo(() => {
    const parentId = currentFolder ? currentFolder.id : '';
    return bucketFolders
      .filter((f) => f.parentFolderId === parentId)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [bucketFolders, currentFolder]);

  const visibleFiles = useMemo(() => {
    const base = currentFolder
      ? bucketFiles.filter((f) => f.folderId === currentFolder.id)
      : bucketFiles;

    return [...base].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'name') {
        cmp = a.name.localeCompare(b.name);
      } else if (sortField === 'sizeBytes') {
        cmp = a.sizeBytes - b.sizeBytes;
      } else {
        cmp = new Date(a.uploadedAt).getTime() - new Date(b.uploadedAt).getTime();
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [bucketFiles, currentFolder, sortField, sortDir]);

  const totalBucketBytes = bucketFiles.reduce((s, f) => s + f.sizeBytes, 0);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'name' ? 'asc' : 'desc');
    }
  };

  const targetUploadFolder =
    currentFolder ||
    bucketFolders.find((f) => f.id === selectedUploadFolderId) ||
    bucketFolders[0] ||
    null;

  const handleFilesChosen = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    if (!targetUploadFolder) {
      onOpenCreateFolder('');
      return;
    }
    onUploadFiles(Array.from(fileList), targetUploadFolder);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    handleFilesChosen(e.dataTransfer.files);
  };

  return (
    <div className="space-y-6">
      {/* Bucket Header & Toolbar */}
      <div className="bg-white border border-[#E4D3BE] rounded-xl overflow-hidden">
        <div className="h-1.5 w-full kue-lapis-ribbon" />
        <div className="p-4 sm:p-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-3 flex-wrap">
                <h1 className="font-display text-xl sm:text-2xl font-bold text-[#2A1810] font-mono-tabular break-all">
                  {bucket.name}
                </h1>
                <span className="text-xs text-[#6E5240] font-mono-tabular">
                  {bucketFolders.length} folder · {bucketFiles.length} file ·{' '}
                  {formatBytes(totalBucketBytes)} terpakai
                  {!canMutate && ' · Baca Saja'}
                </span>
              </div>
              <p className="text-sm text-[#6E5240] mt-1.5">{bucket.description}</p>
            </div>

            {canMutate && (
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenCreateFolder(currentFolder ? currentFolder.id : '')}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#2A1810] bg-[#F5ECE0] hover:bg-[#EBDEC9] border border-[#DFCBB3] rounded-lg transition-colors whitespace-nowrap"
                >
                  <FolderPlus className="w-4 h-4 text-[#D4891C]" />
                  <span>Folder Baru</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!targetUploadFolder) {
                      onOpenCreateFolder('');
                      return;
                    }
                    fileInputRef.current?.click();
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1D7A56] hover:bg-[#166244] rounded-lg transition-colors whitespace-nowrap"
                >
                  <Upload className="w-4 h-4" />
                  <span>Unggah File</span>
                </button>

                {currentFolder && (
                  <button
                    type="button"
                    onClick={() => onRequestDeleteFolder(currentFolder)}
                    className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#B8324F] hover:text-[#96233C] bg-[#C84B68]/10 hover:bg-[#C84B68]/15 border border-[#C84B68]/25 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Hapus Folder</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onRequestDeleteBucket(bucket)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#B8324F] hover:text-[#96233C] bg-[#C84B68]/10 hover:bg-[#C84B68]/15 border border-[#C84B68]/25 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Hapus Bucket</span>
                </button>
              </div>
            )}
          </div>

          {/* In-Bucket Breadcrumb Navigation */}
          <nav
            aria-label="Navigasi Folder"
            className="pt-3 border-t border-[#EFE3D3] flex items-center gap-1.5 text-xs flex-wrap"
          >
            <button
              type="button"
              onClick={() => onNavigate({ page: 'buckets' })}
              className="text-[#6E5240] hover:text-[#2A1810] transition-colors"
            >
              {canMutate ? 'Semua Bucket' : 'Direktori Bucket'}
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-[#B99B7D]" />
            <button
              type="button"
              onClick={() => onNavigate({ page: 'bucket-detail', bucketId: bucket.id })}
              className={`font-mono-tabular transition-colors ${
                !currentFolder
                  ? 'text-[#1D7A56] font-semibold'
                  : 'text-[#4D3426] hover:text-[#2A1810]'
              }`}
            >
              {bucket.name}
            </button>
            {folderBreadcrumbs.map((fld, idx) => {
              const isLast = idx === folderBreadcrumbs.length - 1;
              return (
                <div key={fld.id} className="flex items-center gap-1.5">
                  <ChevronRight className="w-3.5 h-3.5 text-[#B99B7D]" />
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({
                        page: 'bucket-detail',
                        bucketId: bucket.id,
                        folderId: fld.id,
                      })
                    }
                    className={`font-mono-tabular transition-colors ${
                      isLast
                        ? 'text-[#1D7A56] font-semibold'
                        : 'text-[#4D3426] hover:text-[#2A1810]'
                    }`}
                  >
                    {fld.name}
                  </button>
                </div>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Hidden File Input & Drag & Drop Upload Zone (Admin / Local Sandbox only) */}
      {canMutate && (
        <>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.docx,.xlsx,.jpg,.jpeg,.png,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,image/jpeg,image/png"
            onChange={(e) => {
              handleFilesChosen(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-xl p-4 sm:p-5 transition-colors ${
              isDragging
                ? 'border-[#1D7A56] bg-[#1D7A56]/10'
                : 'border-[#D5BE9F] bg-[#F5ECE0]/70 hover:border-[#B89A78]'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-[#1D7A56]/15 flex items-center justify-center shrink-0">
                  <Upload className="w-5 h-5 text-[#1D7A56]" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#2A1810]">
                    Seret &amp; lepas file ke sini untuk mengunggah
                  </p>
                  <p className="text-xs text-[#6E5240] mt-0.5">
                    Format didukung: PDF, DOCX, XLSX, JPG, PNG · Maksimum 50 MB per file · Tujuan:{' '}
                    <span className="text-[#1D7A56] font-semibold font-mono-tabular break-all">
                      {targetUploadFolder ? `${bucket.name}/${targetUploadFolder.name}` : 'Buat folder dulu'}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {!currentFolder && bucketFolders.length > 0 && (
                  <select
                    aria-label="Pilih folder tujuan unggah"
                    value={selectedUploadFolderId}
                    onChange={(e) => setSelectedUploadFolderId(e.target.value)}
                    className="px-3 py-2 text-xs bg-white border border-[#D9C4AA] rounded-lg text-[#2A1810] focus:outline-none focus:border-[#1D7A56]"
                  >
                    {bucketFolders.map((f) => (
                      <option key={f.id} value={f.id}>
                        Folder: {f.name}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (!targetUploadFolder) {
                      onOpenCreateFolder('');
                      return;
                    }
                    fileInputRef.current?.click();
                  }}
                  className="px-3.5 py-2 text-xs font-semibold text-[#1D7A56] hover:text-white bg-white hover:bg-[#1D7A56] border border-[#1D7A56]/40 rounded-lg transition-colors whitespace-nowrap"
                >
                  Pilih File
                </button>
              </div>
            </div>

            {/* Active Upload Progress List */}
            {uploadQueue.length > 0 && (
              <div className="mt-4 pt-4 border-t border-[#E4D3BE] space-y-2.5">
                {uploadQueue.map((item) => (
                  <div key={item.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#2A1810] truncate font-medium">
                        {item.fileName}
                      </span>
                      <span className="font-mono-tabular text-[#6E5240] shrink-0 ml-3">
                        {item.status === 'error'
                          ? `Gagal: ${item.errorMessage}`
                          : item.status === 'completed'
                          ? 'Selesai (100%)'
                          : `${item.progress}%`}
                      </span>
                    </div>
                    <div className="h-2 w-full bg-white rounded-full overflow-hidden border border-[#E4D3BE]">
                      <div
                        className={`h-full transition-all duration-200 rounded-full ${
                          item.status === 'error'
                            ? 'bg-[#C84B68]'
                            : item.status === 'completed'
                            ? 'bg-[#1D7A56]'
                            : 'bg-[#D4891C]'
                        }`}
                        style={{ width: `${item.progress}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* Folders Section */}
      {visibleFolders.length > 0 && (
        <section aria-label="Daftar Folder" className="space-y-3">
          <h2 className="text-xs font-semibold text-[#6E5240]">
            Folder ({visibleFolders.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {visibleFolders.map((folder) => {
              const countInFolder = bucketFiles.filter((f) => f.folderId === folder.id).length;
              return (
                <div
                  key={folder.id}
                  className="bg-white border border-[#E4D3BE] hover:border-[#1D7A56] hover:bg-[#FAF4EB] rounded-xl p-3 flex items-center gap-2 transition-colors group"
                >
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({
                        page: 'bucket-detail',
                        bucketId: bucket.id,
                        folderId: folder.id,
                      })
                    }
                    className="flex items-center gap-3 min-w-0 flex-1 text-left p-1"
                  >
                    <Folder className="w-5 h-5 text-[#D4891C] shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-[#2A1810] group-hover:text-[#1D7A56] transition-colors truncate font-mono-tabular">
                        {folder.name}
                      </p>
                      <p className="text-xs text-[#6E5240] font-mono-tabular mt-0.5">
                        {countInFolder} file
                      </p>
                    </div>
                  </button>
                  {canMutate && (
                    <button
                      type="button"
                      onClick={() => onRequestDeleteFolder(folder)}
                      title={`Hapus folder ${folder.name}`}
                      aria-label={`Hapus folder ${folder.name}`}
                      className="p-1.5 text-[#8B6D59] hover:text-[#C84B68] hover:bg-[#C84B68]/10 rounded-lg transition-colors shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Files Section */}
      <section aria-label="Daftar File" className="bg-white border border-[#E4D3BE] rounded-xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-[#EFE3D3] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-base font-semibold text-[#2A1810] break-words">
            {currentFolder
              ? `Dokumen di Folder ${currentFolder.name}`
              : `Seluruh Dokumen di ${bucket.name}`}
          </h2>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs">
            <span className="text-[#6E5240]">Urutkan:</span>
            {(['name', 'sizeBytes', 'uploadedAt'] as SortField[]).map((field) => {
              const active = sortField === field;
              const label =
                field === 'name' ? 'Nama' : field === 'sizeBytes' ? 'Ukuran' : 'Tanggal';
              return (
                <button
                  key={field}
                  type="button"
                  onClick={() => toggleSort(field)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md font-medium transition-colors ${
                    active
                      ? 'bg-[#1D7A56]/15 text-[#1D7A56]'
                      : 'text-[#6E5240] hover:text-[#2A1810] hover:bg-[#F5ECE0]'
                  }`}
                >
                  <span>{label}</span>
                  {active &&
                    (sortDir === 'asc' ? (
                      <ArrowUp className="w-3 h-3" />
                    ) : (
                      <ArrowDown className="w-3 h-3" />
                    ))}
                </button>
              );
            })}
          </div>
        </div>

        {visibleFiles.length === 0 ? (
          <div className="p-8 sm:p-12 text-center space-y-3">
            <FolderOpen className="w-10 h-10 text-[#9B7E68] mx-auto" />
            <h3 className="font-display text-base font-semibold text-[#2A1810]">
              Folder ini masih kosong
            </h3>
            <p className="text-xs text-[#6E5240] max-w-sm mx-auto leading-relaxed">
              {canMutate
                ? 'Unggah file PDF, DOCX, XLSX, JPG, atau PNG ke folder ini atau buat subfolder baru untuk mengorganisasikan dokumen akademik.'
                : 'Belum ada dokumen yang diunggah administrator di lokasi ini.'}
            </p>
            {canMutate && (
              <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (!targetUploadFolder) {
                      onOpenCreateFolder('');
                      return;
                    }
                    fileInputRef.current?.click();
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1D7A56] hover:bg-[#166244] rounded-lg transition-colors"
                >
                  <Upload className="w-4 h-4" />
                  <span>Unggah File Pertama</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenCreateFolder(currentFolder ? currentFolder.id : '')}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#2A1810] bg-[#F5ECE0] hover:bg-[#EBDEC9] rounded-lg transition-colors"
                >
                  <FolderPlus className="w-4 h-4 text-[#D4891C]" />
                  <span>Buat Folder</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-[#F2E7D8]">
              {visibleFiles.map((file) => {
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
                          {!currentFolder && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  onNavigate({
                                    page: 'bucket-detail',
                                    bucketId: bucket.id,
                                    folderId: file.folderId,
                                  })
                                }
                                className="font-mono-tabular text-[#1D7A56] hover:underline"
                              >
                                {file.folderName}
                              </button>
                              <span aria-hidden="true">·</span>
                            </>
                          )}
                          <span className="font-mono-tabular font-medium text-[#4D3426]">
                            {file.format}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">{formatBytes(file.sizeBytes)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular text-[#8B6D59]">
                            {formatDateId(file.uploadedAt)}
                          </span>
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
                      {canMutate && (
                        <button
                          type="button"
                          onClick={() => onRequestDeleteFile(file)}
                          aria-label={`Hapus ${file.name}`}
                          className="p-2 text-[#B8324F] bg-[#C84B68]/10 hover:bg-[#C84B68]/15 rounded-lg transition-colors shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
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
                    {!currentFolder && <th className="py-3 px-4">Folder</th>}
                    <th className="py-3 px-4">Format</th>
                    <th className="py-3 px-4 text-right">Ukuran</th>
                    <th className="py-3 px-4">Tanggal Upload</th>
                    <th className="py-3 px-6 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2E7D8] text-sm">
                  {visibleFiles.map((file) => {
                    const { Icon, color } = getFileIcon(file.format);

                    return (
                      <tr key={file.id} className="hover:bg-[#FBF6EE] transition-colors">
                        <td className="py-3.5 px-6">
                          <div className="flex items-center gap-3 min-w-0">
                            <Icon className={`w-4 h-4 ${color} shrink-0`} />
                            <button
                              type="button"
                              onClick={() => onPreviewFile(file)}
                              className="text-left font-medium text-[#2A1810] hover:text-[#1D7A56] transition-colors truncate max-w-[260px] sm:max-w-xs"
                            >
                              {file.name}
                            </button>
                          </div>
                        </td>
                        {!currentFolder && (
                          <td className="py-3.5 px-4">
                            <button
                              type="button"
                              onClick={() =>
                                onNavigate({
                                  page: 'bucket-detail',
                                  bucketId: bucket.id,
                                  folderId: file.folderId,
                                })
                              }
                              className="text-xs font-mono-tabular text-[#6E5240] hover:text-[#1D7A56] transition-colors"
                            >
                              {file.folderName}
                            </button>
                          </td>
                        )}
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
                              title="Lihat & Pratinjau File"
                              aria-label={`Lihat ${file.name}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#1D7A56] bg-[#1D7A56]/10 hover:bg-[#1D7A56]/15 rounded-md transition-colors whitespace-nowrap"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Lihat</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => onDownloadFile(file)}
                              title="Unduh File"
                              aria-label={`Unduh ${file.name}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#4D3426] hover:text-[#2A1810] bg-[#F5ECE0] hover:bg-[#EBDEC9] rounded-md transition-colors whitespace-nowrap"
                            >
                              <Download className="w-3.5 h-3.5 text-[#D4891C]" />
                              <span>Unduh</span>
                            </button>

                            {canMutate && (
                              <button
                                type="button"
                                onClick={() => onRequestDeleteFile(file)}
                                title="Hapus File"
                                aria-label={`Hapus ${file.name}`}
                                className="p-1.5 text-[#6E5240] hover:text-[#C84B68] hover:bg-[#C84B68]/10 rounded-md transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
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
    </div>
  );
}

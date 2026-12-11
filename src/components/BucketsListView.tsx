import { useState } from 'react';
import { Database, Folder, Plus, Search, Trash2 } from 'lucide-react';
import { formatBytes, formatDateId } from '../lib/fileGenerators';
import type { ActiveView, BucketRecord, FileRecord, FolderRecord } from '../types/storage';

interface BucketsListViewProps {
  buckets: BucketRecord[];
  folders: FolderRecord[];
  files: FileRecord[];
  canMutate: boolean;
  onNavigate: (view: ActiveView) => void;
  onOpenCreateBucket: () => void;
  onRequestDeleteBucket: (bucket: BucketRecord) => void;
}

const LAYER_COLORS = [
  'bg-[#1D7A56]',
  'bg-[#C84B68]',
  'bg-[#D4891C]',
  'bg-[#6B3B22]',
  'bg-[#2C8F69]',
];

export function BucketsListView({
  buckets,
  folders,
  files,
  canMutate,
  onNavigate,
  onOpenCreateBucket,
  onRequestDeleteBucket,
}: BucketsListViewProps) {
  const [filterText, setFilterText] = useState('');

  const filtered = buckets.filter((b) => {
    const q = filterText.trim().toLowerCase();
    if (!q) return true;
    return (
      b.name.toLowerCase().includes(q) ||
      b.description.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#2A1810]">
            Semua Bucket Storage
          </h1>
          <p className="text-sm text-[#6E5240] mt-1">
            Kelola kontainer bucket institusi pendidikan, pantau kuota, atau buat bucket baru.
          </p>
        </div>

        {canMutate && (
          <button
            type="button"
            onClick={onOpenCreateBucket}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D7A56] hover:bg-[#166244] rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Buat Bucket</span>
          </button>
        )}
      </div>

      {/* Filter Bar */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-[#8B6D59] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
          placeholder="Saring nama atau deskripsi bucket..."
          className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-[#E4D3BE] rounded-lg text-[#2A1810] placeholder-[#9B7E68] focus:outline-none focus:border-[#1D7A56] transition-colors"
        />
      </div>

      {/* Buckets Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E4D3BE] rounded-xl p-10 text-center space-y-3">
          <Database className="w-10 h-10 text-[#9B7E68] mx-auto" />
          <h2 className="font-display text-base font-semibold text-[#2A1810]">
            Tidak ada bucket yang cocok
          </h2>
          <p className="text-xs text-[#6E5240] max-w-sm mx-auto">
            Ubah kata kunci pencarian atau buat bucket penyimpanan baru.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((bucket, idx) => {
            const bFolders = folders.filter((f) => f.bucketId === bucket.id);
            const bFiles = files.filter((f) => f.bucketId === bucket.id);
            const usedBytes = bFiles.reduce((s, f) => s + f.sizeBytes, 0);
            const usagePct = Math.min(100, (usedBytes / bucket.quotaBytes) * 100);
            const barClass = LAYER_COLORS[idx % LAYER_COLORS.length];

            return (
              <div
                key={bucket.id}
                className="bg-white border border-[#E4D3BE] hover:border-[#C8B094] rounded-xl overflow-hidden flex flex-col justify-between transition-colors"
              >
                <div className={`h-1.5 w-full ${barClass}`} />
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate({ page: 'bucket-detail', bucketId: bucket.id })
                        }
                        className="text-left group focus:outline-none min-w-0"
                      >
                        <div className="flex items-center gap-2.5">
                          <Database className="w-4 h-4 text-[#1D7A56] shrink-0" />
                          <h2 className="font-mono-tabular text-base font-semibold text-[#2A1810] group-hover:text-[#1D7A56] transition-colors truncate">
                            {bucket.name}
                          </h2>
                        </div>
                      </button>

                      {canMutate && (
                        <button
                          type="button"
                          onClick={() => onRequestDeleteBucket(bucket)}
                          aria-label={`Hapus ${bucket.name}`}
                          title={`Hapus ${bucket.name}`}
                          className="p-1.5 text-[#8B6D59] hover:text-[#C84B68] hover:bg-[#C84B68]/10 rounded-lg transition-colors shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <p className="text-xs text-[#6E5240] mt-2.5 leading-relaxed line-clamp-2">
                      {bucket.description}
                    </p>
                  </div>

                  <div className="mt-5 pt-4 border-t border-[#EFE3D3] space-y-3">
                    <div className="flex items-center justify-between text-xs text-[#4D3426] font-mono-tabular">
                      <span className="inline-flex items-center gap-1.5">
                        <Folder className="w-3.5 h-3.5 text-[#D4891C]" />
                        {bFolders.length} folder · {bFiles.length} file
                      </span>
                      <span className="font-medium text-[#2A1810]">{formatBytes(usedBytes)}</span>
                    </div>

                    <div className="h-2 w-full bg-[#F5ECE0] rounded-full overflow-hidden">
                      <div
                        className={`h-full ${barClass} rounded-full transition-all duration-300`}
                        style={{ width: `${usedBytes > 0 ? Math.max(4, usagePct) : 0}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-[#8B6D59]">
                      <span className="font-mono-tabular">
                        Dibuat {formatDateId(bucket.createdAt)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate({ page: 'bucket-detail', bucketId: bucket.id })
                        }
                        className="text-xs font-semibold text-[#1D7A56] hover:text-[#166244]"
                      >
                        Buka Bucket
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

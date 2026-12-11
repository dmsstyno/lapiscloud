import {
  Archive,
  BookOpen,
  Cloud,
  Database,
  Eye,
  FileText,
  GraduationCap,
  HardDrive,
  LayoutDashboard,
  LogIn,
  LogOut,
  Search,
  Settings,
  Users,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { ActiveView, BucketRecord, StorageMode } from '../types/storage';

interface SidebarProps {
  activeView: ActiveView;
  buckets: BucketRecord[];
  storageMode: StorageMode;
  user: User | null;
  isCloudAdmin: boolean;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  onNavigate: (view: ActiveView) => void;
  onPreviewUserPortal: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

const BUCKET_LABELS: Record<string, string> = {
  'bucket-akademik': 'Bucket Akademik',
  'bucket-dosen': 'Bucket Dosen',
  'bucket-materi': 'Bucket Materi',
  'bucket-administrasi': 'Bucket Administrasi',
  'bucket-arsip': 'Bucket Arsip',
};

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

export function Sidebar({
  activeView,
  buckets,
  storageMode,
  user,
  isCloudAdmin,
  isOpenMobile,
  onCloseMobile,
  onNavigate,
  onPreviewUserPortal,
  onSignIn,
  onSignOut,
}: SidebarProps) {
  const handleSelect = (view: ActiveView) => {
    onNavigate(view);
    onCloseMobile();
  };

  const navContent = (
    <div className="flex flex-col h-full bg-[#24140D] border-r border-[#3B2318] w-[264px] select-none">
      {/* Kue Lapis Layered Top Accent */}
      <div className="h-1.5 w-full kue-lapis-ribbon shrink-0" />

      {/* Brand Header */}
      <div className="h-[62px] px-5 flex items-center justify-between border-b border-[#3B2318] shrink-0">
        <button
          type="button"
          onClick={() => handleSelect({ page: 'dashboard' })}
          className="flex items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F2C97D] rounded-md"
        >
          <div className="w-8 h-8 rounded-lg bg-[#1D7A56] flex items-center justify-center shrink-0">
            <Cloud className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <span className="block font-display text-base font-bold tracking-tight text-[#FDF8F0] whitespace-nowrap">
              LapisCloud Storage
            </span>
            <span className="block text-[10px] text-[#CBB3A0] whitespace-nowrap">
              Konsol Administrator
            </span>
          </div>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Tutup menu navigasi"
          className="lg:hidden p-1.5 text-[#CBB3A0] hover:text-white rounded-md"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Primary Navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <nav aria-label="Menu Utama" className="space-y-1">
          <button
            type="button"
            onClick={() => handleSelect({ page: 'dashboard' })}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
              activeView.page === 'dashboard'
                ? 'bg-[#3D2317] text-[#F6C873]'
                : 'text-[#EADBC9] hover:bg-[#331D13] hover:text-white'
            }`}
          >
            <LayoutDashboard className="w-4 h-4 shrink-0" />
            <span className="truncate">Dashboard</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelect({ page: 'buckets' })}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
              activeView.page === 'buckets'
                ? 'bg-[#3D2317] text-[#F6C873]'
                : 'text-[#EADBC9] hover:bg-[#331D13] hover:text-white'
            }`}
          >
            <Database className="w-4 h-4 shrink-0" />
            <span className="truncate">Semua Bucket</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelect({ page: 'search' })}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
              activeView.page === 'search'
                ? 'bg-[#3D2317] text-[#F6C873]'
                : 'text-[#EADBC9] hover:bg-[#331D13] hover:text-white'
            }`}
          >
            <Search className="w-4 h-4 shrink-0" />
            <span className="truncate">Pencarian Global</span>
          </button>
        </nav>

        {/* Buckets List */}
        <div>
          <p className="px-3 mb-2 text-xs font-medium text-[#B89B84]">
            Daftar Bucket ({buckets.length})
          </p>
          <nav aria-label="Navigasi Bucket" className="space-y-1">
            {buckets.map((bucket) => {
              const Icon = getBucketIcon(bucket.id);
              const isActive =
                activeView.page === 'bucket-detail' && activeView.bucketId === bucket.id;
              const label = BUCKET_LABELS[bucket.id] || bucket.name;
              return (
                <button
                  key={bucket.id}
                  type="button"
                  onClick={() =>
                    handleSelect({ page: 'bucket-detail', bucketId: bucket.id })
                  }
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#3D2317] text-[#F6C873]'
                      : 'text-[#EADBC9] hover:bg-[#331D13] hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Settings */}
        <div className="pt-2 border-t border-[#3B2318]">
          <button
            type="button"
            onClick={() => handleSelect({ page: 'settings' })}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
              activeView.page === 'settings'
                ? 'bg-[#3D2317] text-[#F6C873]'
                : 'text-[#EADBC9] hover:bg-[#331D13] hover:text-white'
            }`}
          >
            <Settings className="w-4 h-4 shrink-0" />
            <span className="truncate">Pengaturan</span>
          </button>
        </div>
      </div>

      {/* Mode & Auth Footer */}
      <div className="p-3.5 border-t border-[#3B2318] bg-[#1C0F0A] space-y-2.5 shrink-0">
        <div className="flex items-center gap-2.5 text-xs">
          {storageMode === 'cloud' ? (
            <Cloud className="w-4 h-4 text-[#7CE0B3] shrink-0" />
          ) : (
            <HardDrive className="w-4 h-4 text-[#F6C873] shrink-0" />
          )}
          <div className="min-w-0 flex-1">
            <p className="font-medium text-[#FDF8F0] truncate">
              {storageMode === 'cloud'
                ? isCloudAdmin
                  ? 'Mode Cloud · Admin'
                  : 'Mode Cloud · Baca Saja'
                : 'Mode Simulasi Lokal'}
            </p>
            <p className="text-[11px] text-[#CBB3A0] truncate">
              {storageMode === 'cloud'
                ? user && isCloudAdmin
                  ? user.displayName || user.email
                  : 'Sinkronisasi Publik Real-Time'
                : 'IndexedDB Browser Storage'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            onPreviewUserPortal();
            onCloseMobile();
          }}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-[#F6C873] hover:text-white bg-[#2E1A11] hover:bg-[#3D2317] border border-[#4A2C1D] rounded-lg transition-colors"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>Lihat Portal Pengguna</span>
        </button>

        {user ? (
          <button
            type="button"
            onClick={onSignOut}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-[#EADBC9] hover:text-white bg-[#331D13] hover:bg-[#44281B] rounded-lg transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar Admin</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onSignIn}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-white bg-[#1D7A56] hover:bg-[#166244] rounded-lg transition-colors"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Masuk Admin Cloud</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Static Sidebar */}
      <aside className="hidden lg:block shrink-0 h-screen sticky top-0">{navContent}</aside>

      {/* Mobile Drawer Overlay */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#24140D]/60 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-50 h-full">{navContent}</aside>
        </div>
      )}
    </>
  );
}

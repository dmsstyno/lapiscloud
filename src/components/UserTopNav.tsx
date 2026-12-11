import { useState } from 'react';
import { Cloud, LogIn, Menu, ShieldCheck, X } from 'lucide-react';
import type { ActiveView } from '../types/storage';

interface UserTopNavProps {
  activeView: ActiveView;
  isCloudAdmin: boolean;
  onNavigate: (view: ActiveView) => void;
  onSignIn: () => void;
  onReturnToAdmin: () => void;
}

export function UserTopNav({
  activeView,
  isCloudAdmin,
  onNavigate,
  onSignIn,
  onReturnToAdmin,
}: UserTopNavProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: { id: 'home' | 'buckets' | 'search'; label: string; view: ActiveView }[] = [
    { id: 'home', label: 'Beranda', view: { page: 'dashboard' } },
    { id: 'buckets', label: 'Direktori Bucket', view: { page: 'buckets' } },
    { id: 'search', label: 'Cari Dokumen', view: { page: 'search' } },
  ];

  const isActive = (id: 'home' | 'buckets' | 'search') => {
    if (id === 'home') return activeView.page === 'dashboard';
    if (id === 'buckets') {
      return activeView.page === 'buckets' || activeView.page === 'bucket-detail';
    }
    return activeView.page === 'search';
  };

  const handleSelect = (view: ActiveView) => {
    onNavigate(view);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-30 bg-[#FBF6EE]/95 backdrop-blur-sm border-b border-[#E4D3BE]">
      <div className="h-1.5 w-full kue-lapis-ribbon" />
      <div className="max-w-[1320px] mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-6 lg:gap-8">
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Tutup menu' : 'Buka menu'}
            className="md:hidden p-2 -ml-1 text-[#6E5240] hover:text-[#2A1810] hover:bg-[#F1E4D3] rounded-lg transition-colors shrink-0"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={() => handleSelect({ page: 'dashboard' })}
            className="inline-flex items-center gap-2 sm:gap-2.5 text-left min-w-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D7A56] rounded-md"
          >
            <span className="w-8 h-8 rounded-lg bg-[#1D7A56] flex items-center justify-center shrink-0">
              <Cloud className="w-4 h-4 text-white" />
            </span>
            <span className="font-display text-base sm:text-lg font-bold tracking-tight text-[#2A1810] truncate">
              LapisCloud Storage
            </span>
          </button>
        </div>

        {/* Zone 2: Clean Single-Line Nav Links */}
        <nav
          aria-label="Navigasi Portal Pengguna"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {navItems.map((item) => {
            const active = isActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.view)}
                className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[#1D7A56] text-[#1D7A56] font-semibold'
                    : 'border-transparent text-[#6E5240] hover:text-[#2A1810] hover:border-[#D4BEA6]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {isCloudAdmin ? (
            <button
              type="button"
              onClick={onReturnToAdmin}
              className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 text-xs font-semibold text-white bg-[#24140D] hover:bg-[#3B2318] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="w-4 h-4 text-[#F6C873]" />
              <span>Konsol Admin</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 text-xs font-semibold text-white bg-[#24140D] hover:bg-[#3B2318] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5 text-[#F6C873]" />
              <span>Masuk Admin</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Nav Drawer */}
      {mobileOpen && (
        <nav
          aria-label="Navigasi Seluler"
          className="md:hidden border-t border-[#E4D3BE] bg-white px-4 py-3 space-y-1"
        >
          {navItems.map((item) => {
            const active = isActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.view)}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#1D7A56]/10 text-[#1D7A56] font-semibold'
                    : 'text-[#4D3426] hover:bg-[#F5ECE0]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}

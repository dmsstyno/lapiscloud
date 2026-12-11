import { ChevronRight, Menu, Plus, Search } from 'lucide-react';
import type { ActiveView } from '../types/storage';

interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
}

interface TopHeaderProps {
  breadcrumbs: BreadcrumbItem[];
  canMutate: boolean;
  onOpenMobileMenu: () => void;
  onNavigate: (view: ActiveView) => void;
  onOpenCreateBucket: () => void;
}

export function TopHeader({
  breadcrumbs,
  canMutate,
  onOpenMobileMenu,
  onNavigate,
  onOpenCreateBucket,
}: TopHeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-[#FBF6EE]/95 backdrop-blur-sm border-b border-[#E4D3BE]">
      <div className="h-1.5 w-full kue-lapis-ribbon" />
      <div className="h-14 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
        {/* Left: Mobile Trigger + Breadcrumb */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Buka navigasi"
            className="lg:hidden p-2 -ml-1 text-[#6E5240] hover:text-[#2A1810] hover:bg-[#F1E4D3] rounded-lg transition-colors shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>

          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm min-w-0 overflow-hidden">
            {breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <div key={`${crumb.label}-${idx}`} className="flex items-center gap-1.5 min-w-0">
                  {idx > 0 && <ChevronRight className="w-4 h-4 text-[#B99B7D] shrink-0" />}
                  {crumb.onClick && !isLast ? (
                    <button
                      type="button"
                      onClick={crumb.onClick}
                      className="text-[#6E5240] hover:text-[#2A1810] transition-colors truncate whitespace-nowrap"
                    >
                      {crumb.label}
                    </button>
                  ) : (
                    <span
                      className={`truncate whitespace-nowrap ${
                        isLast ? 'text-[#2A1810] font-semibold' : 'text-[#6E5240]'
                      }`}
                    >
                      {crumb.label}
                    </span>
                  )}
                </div>
              );
            })}
          </nav>
        </div>

        {/* Right: Quick Search & Primary Action */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate({ page: 'search' })}
            className="hidden sm:inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#4D3426] hover:text-[#2A1810] bg-white border border-[#E4D3BE] hover:border-[#C8B094] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Search className="w-3.5 h-3.5 text-[#8B6D59]" />
            <span>Cari Dokumen</span>
          </button>

          {canMutate && (
            <button
              type="button"
              onClick={onOpenCreateBucket}
              className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 text-xs font-semibold text-white bg-[#1D7A56] hover:bg-[#166244] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Buat Bucket</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

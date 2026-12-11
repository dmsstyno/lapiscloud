import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import type { ToastNotification } from '../types/storage';

interface ToastContainerProps {
  toasts: ToastNotification[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0"
    >
      {toasts.map((toast) => {
        const isSuccess = toast.type === 'success';
        const isError = toast.type === 'error';
        return (
          <div
            key={toast.id}
            className="pointer-events-auto bg-white border border-[#E4D3BE] rounded-lg overflow-hidden shadow-lg transition-all duration-200"
          >
            <div className="h-1 w-full kue-lapis-ribbon" />
            <div className="p-3.5 flex items-start gap-3">
              {isSuccess ? (
                <CheckCircle2 className="w-5 h-5 text-[#1D7A56] shrink-0 mt-0.5" />
              ) : isError ? (
                <XCircle className="w-5 h-5 text-[#C84B68] shrink-0 mt-0.5" />
              ) : (
                <Info className="w-5 h-5 text-[#D4891C] shrink-0 mt-0.5" />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#2A1810]">{toast.title}</p>
                <p className="text-xs text-[#6E5240] mt-0.5 break-words">{toast.message}</p>
              </div>
              <button
                type="button"
                onClick={() => onDismiss(toast.id)}
                aria-label="Tutup notifikasi"
                className="text-[#8B6D59] hover:text-[#2A1810] p-1 rounded transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

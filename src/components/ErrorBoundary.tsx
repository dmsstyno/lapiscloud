import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'Terjadi kesalahan tidak terduga pada aplikasi.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('EduCloud ErrorBoundary:', error, info);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      let friendlyMsg = this.state.errorMessage;
      try {
        const parsed = JSON.parse(this.state.errorMessage);
        if (parsed && parsed.error) {
          friendlyMsg = `Operasi Firestore (${parsed.operationType} pada ${parsed.path || '-'}): ${parsed.error}`;
        }
      } catch {
        // Use raw message
      }

      return (
        <div className="min-h-screen bg-[#FBF6EE] text-[#2A1810] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#E4D3BE] rounded-xl overflow-hidden shadow-sm">
            <div className="h-1.5 w-full kue-lapis-ribbon" />
            <div className="p-6 space-y-4">
              <div className="flex items-center gap-3 text-[#B8324F]">
                <AlertTriangle className="w-6 h-6 shrink-0" />
                <h2 className="text-lg font-semibold text-[#2A1810]">
                  Terjadi Gangguan Sistem
                </h2>
              </div>
              <p className="text-sm text-[#6E5240] leading-relaxed break-words">
                {friendlyMsg}
              </p>
              <div className="pt-2 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D7A56] hover:bg-[#166244] rounded-lg transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Muat Ulang Aplikasi</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

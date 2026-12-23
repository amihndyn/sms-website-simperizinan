import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    let friendly = error.message || 'Terjadi kesalahan pada aplikasi.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed?.error) friendly = `${parsed.error} (${parsed.operationType} ${parsed.path || ''})`;
    } catch {
      // plain error
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F5F0E6] p-6">
          <div className="w-full max-w-md rounded-xl border border-[#E5DFD3] bg-white p-8 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#FDF2F2] text-[#9B2C2C]">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h1 className="mb-2 text-xl font-semibold text-[#243B64]">Terjadi Kendala Sistem</h1>
            <p className="mb-6 text-sm text-[#5C6370]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#243B64] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#1B2D4D] transition-colors"
            >
              <RefreshCw className="h-4 w-4" />
              Muat Ulang Aplikasi
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

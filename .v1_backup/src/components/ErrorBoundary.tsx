import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let readable = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed?.error) {
        readable = `${parsed.error} (${parsed.operationType} on ${parsed.path || 'database'})`;
      }
    } catch {
      // keep raw message
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error) {
    console.error('NorthSync ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F6F6FA] p-6 dark:bg-[#0D0F14]">
          <div className="w-full max-w-md rounded-2xl border border-[#E6E7EF] bg-white p-6 text-center shadow-sm dark:border-[#242938] dark:bg-[#151821]">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h2 className="font-display text-base font-bold text-[#171923] dark:text-[#EEF0F4]">
              Something interrupted this view
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#647087] dark:text-[#9AA3B5]">{this.state.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-[#624CD4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#533FC0] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reload workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

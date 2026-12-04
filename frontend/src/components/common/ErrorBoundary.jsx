import React from 'react';
import { AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
    if (typeof this.props.onReset === 'function') {
      this.props.onReset();
    }
  };

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      const compact = Boolean(this.props.compact);

      return (
        <div
          className={`flex items-center justify-center w-full ${
            compact ? 'min-h-[360px] p-6' : 'min-h-screen p-6 bg-[#f3f8f7]'
          }`}
          style={{ fontFamily: "'DM Sans', sans-serif" }}
        >
          <div className="w-full max-w-md bg-white border border-[#d6e6e4] rounded-2xl shadow-sm p-6 sm:p-8 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#fef2f2] text-[#dc2626]">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-bold text-[#102f2e]">
              {this.props.title || 'Something went wrong'}
            </h2>
            <p className="mt-2 text-sm text-[#5c7876]">
              {this.props.message ||
                'An unexpected error occurred while rendering this section. You can try again or reload the page.'}
            </p>
            {this.state.error?.message && (
              <p className="mt-3 rounded-lg bg-[#f3f8f7] px-3 py-2 text-xs text-[#3f6562] break-words">
                {String(this.state.error.message)}
              </p>
            )}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={this.handleRetry}
                className="inline-flex items-center gap-2 rounded-xl bg-[#1a8a7a] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#157265] transition-colors cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                Try Again
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex items-center gap-2 rounded-xl border border-[#d6e6e4] bg-white px-4 py-2.5 text-sm font-semibold text-[#3f6562] hover:bg-[#f3f8f7] transition-colors cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" />
                Reload Page
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

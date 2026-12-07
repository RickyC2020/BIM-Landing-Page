import { Component, StrictMode, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { Analytics } from '@vercel/analytics/react';
import './index.css';
import App from './App.tsx';

class RootErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; autoResetCount: number }
> {
  state = { hasError: false, autoResetCount: 0 };
  private resetRafId: number | null = null;

  static getDerivedStateFromError(): Partial<{
    hasError: boolean;
    autoResetCount: number;
  }> {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(
      '[BIM ErrorBoundary] Uncaught render error:',
      error?.message || error,
      info,
    );
  }

  componentDidMount() {
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  componentWillUnmount() {
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    if (this.resetRafId !== null) {
      window.cancelAnimationFrame(this.resetRafId);
      this.resetRafId = null;
    }
  }

  private handleVisibilityChange = () => {
    if (
      document.visibilityState === 'visible' &&
      this.state.hasError &&
      this.state.autoResetCount < 1
    ) {
      this.resetRafId = window.requestAnimationFrame(() => {
        this.resetRafId = null;
        this.setState((prev) => ({
          hasError: false,
          autoResetCount: prev.autoResetCount + 1,
        }));
      });
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-dvh items-center justify-center bg-[#F8FAFC] px-4 text-center text-[#0F172A]">
          <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
            <h1 className="text-lg font-bold">Something went wrong</h1>
            <p className="mt-2 text-xs text-[#64748B]">
              We hit an unexpected display error. Refresh the page to continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 inline-flex items-center justify-center rounded-xl bg-[#1C608C] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#164E73] cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootErrorBoundary>
      <App />
    </RootErrorBoundary>
    <Analytics />
  </StrictMode>,
);

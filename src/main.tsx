import { Component, type ReactNode, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: any;
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }

  componentDidCatch(error: any, errorInfo: any) {
    console.error('LeadFlow React Exception:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-midnightOnyx text-white p-8 flex flex-col items-center justify-center font-sans">
          <div className="max-w-lg bg-deepCharcoal border border-red-500/20 p-8 rounded-3xl shadow-2xl space-y-4 text-center">
            <div className="w-12 h-12 mx-auto rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400 font-bold text-lg">
              LY
            </div>
            <h2 className="text-xl font-bold text-softLinen font-serif">LeadYard Workspace Notice</h2>
            <p className="text-xs text-steelGray leading-relaxed">
              {this.state.error?.message || 'A transient error occurred while loading your workspace details.'}
            </p>
            <div className="pt-2">
              <button
                onClick={() => {
                  localStorage.clear();
                  window.location.reload();
                }}
                className="px-5 py-2.5 bg-deepEmerald hover:bg-deepEmerald/90 text-white text-xs font-bold rounded-xl transition-all shadow-md cursor-pointer"
              >
                Reset Session & Return to Login
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);

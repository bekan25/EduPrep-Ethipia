import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    let readable = 'An unexpected error occurred. Please reload the page.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed && typeof parsed.error === 'string') {
        readable = parsed.error.includes('permission')
          ? 'You do not have permission to access this record. Please check your account sign-in.'
          : parsed.error;
      }
    } catch {
      if (error.message && error.message.length < 180) {
        readable = error.message;
      }
    }
    return { hasError: true, message: readable };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('EduPrep UI ErrorBoundary:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="eduprep-canvas min-h-screen flex items-center justify-center p-6">
          <div className="glass-panel max-w-md w-full rounded-3xl p-8 text-center">
            <h1 className="text-xl font-semibold text-slate-900 dark:text-[#F8FAFC]">
              Something went wrong
            </h1>
            <p className="mt-3 text-sm text-slate-600 dark:text-[#94A3B8] leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-neu-primary mt-6 rounded-xl px-6 py-2.5 text-sm"
            >
              Reload application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

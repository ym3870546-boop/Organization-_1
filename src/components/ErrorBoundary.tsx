import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  errorMessage: string;
  parsedFirestoreError: Record<string, unknown> | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      parsedFirestoreError: null,
    };
  }

  static getDerivedStateFromError(error: Error): State {
    let parsed: Record<string, unknown> | null = null;
    try {
      const candidate = JSON.parse(error.message);
      if (candidate && typeof candidate === 'object' && 'operationType' in candidate) {
        parsed = candidate as Record<string, unknown>;
      }
    } catch {
      // Not a structured FirestoreErrorInfo JSON
    }
    return {
      hasError: true,
      errorMessage: error.message || 'Unexpected runtime error',
      parsedFirestoreError: parsed,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Bunyan ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
          <div className="max-w-lg w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 className="text-lg font-semibold">
                {this.state.parsedFirestoreError
                  ? 'Firestore Security / Permission Notice'
                  : 'Application Runtime Recovery'}
              </h2>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {this.state.parsedFirestoreError
                ? `Operation "${String(this.state.parsedFirestoreError.operationType)}" on "${String(this.state.parsedFirestoreError.path)}" was rejected: ${String(this.state.parsedFirestoreError.error)}`
                : this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, errorMessage: '', parsedFirestoreError: null })}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-sm font-medium transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Restore Workspace</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

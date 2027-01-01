import React from 'react';
import {AlertTriangle, RotateCcw} from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<{children: React.ReactNode}, ErrorBoundaryState> {
  state: ErrorBoundaryState = {hasError: false};

  static getDerivedStateFromError(): ErrorBoundaryState {
    return {hasError: true};
  }

  componentDidCatch(error: Error): void {
    console.error('Unhandled UI error:', error);
  }

  render() {
    if (this.state.hasError) {
      let isHi = false;
      try {
        isHi = localStorage.getItem('pdfsmart_lang') === 'hi';
      } catch {
        // Ignore storage restrictions
      }
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#F8F6FF] dark:bg-[#0E0B1A] text-[#17132B] dark:text-[#F5F3FF]">
          <div className="max-w-md w-full rounded-3xl border border-[#EDE8FF] dark:border-[#2C2552] bg-white dark:bg-[#1B1636] p-7 text-center shadow-lavender-lg space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-extrabold">
              {isHi ? 'कुछ गड़बड़ हो गई' : 'Something went wrong'}
            </h1>
            <p className="text-sm text-[#6B638C] dark:text-[#A69DC9] leading-relaxed">
              {isHi
                ? 'ऐप में एक अप्रत्याशित त्रुटि आई है। आपकी स्थानीय फ़ाइलें सुरक्षित हैं—कृपया ऐप को रीलोड करें।'
                : 'An unexpected error occurred in the app. Your local files remain safe on your device—please reload to continue.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[48px] px-5 rounded-full bg-[#5B3DF5] hover:bg-[#4F32E0] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-md shadow-[#5B3DF5]/25"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{isHi ? 'ऐप रीलोड करें' : 'Reload App'}</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

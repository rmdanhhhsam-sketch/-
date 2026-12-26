import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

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
    return {
      hasError: true,
      message: error.message || 'حدث خطأ غير متوقع في الواجهة.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('UI ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'حدث خطأ أثناء تحميل البيانات أو التحقق من الصلاحيات. يرجى إعادة المحاولة.';
      if (this.state.message.includes('Missing or insufficient permissions')) {
        friendly = 'تم رفض العملية لحماية بياناتك. يرجى التأكد من تسجيل الدخول بحساب بريد إلكتروني موثق.';
      } else if (this.state.message.includes('Quota exceeded')) {
        friendly = 'تم بلوغ الحد اليومي لقاعدة البيانات. سيتجدد الحد تلقائياً غداً.';
      }
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6 text-slate-900 dark:text-slate-100"
        >
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-8 text-center">
            <AlertTriangle className="w-10 h-10 text-amber-600 dark:text-amber-400 mx-auto mb-4" />
            <h1 className="font-display text-xl font-bold mb-2">تعذر إتمام العملية</h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-6">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-slate-900 dark:bg-teal-700 text-white text-sm font-medium rounded-lg hover:bg-slate-800 dark:hover:bg-teal-600 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              إعادة تحميل المنصة
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

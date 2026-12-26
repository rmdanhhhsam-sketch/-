import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { useLanguage } from '../lib/i18n';

export function OfflineIndicator() {
  const { dir } = useLanguage();
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      className={`fixed bottom-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 text-white px-3.5 py-2 text-xs font-semibold shadow-xl border border-amber-300/40 ${
        dir === 'rtl' ? 'right-4' : 'left-4'
      }`}
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>
        {dir === 'rtl'
          ? 'أنت غير متصل حالياً — يتم عرض البيانات والملفات المحفوظة.'
          : 'Offline mode — showing cached app data.'}
      </span>
    </div>
  );
}

import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useLanguage } from '../i18n/LanguageContext';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const { tr } = useLanguage();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-[#1A1612] border border-[#E58E26]/60 px-3 py-1.5 text-xs font-medium text-[#F5C57B] shadow-xl"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#E58E26] shrink-0" />
      <span>
        {tr(
          'Modo offline ativo — tudo salvo neste dispositivo.',
          'Offline mode active — saved locally on this device.'
        )}
      </span>
    </div>
  );
};

import React, { useState } from 'react';
import { Download, Share, X, MonitorSmartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useLanguage } from '../i18n/LanguageContext';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { tr } = useLanguage();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className="px-2.5 py-1.5 rounded bg-[#1B1E25] hover:bg-[#232731] border border-[#2C313C] hover:border-[#E58E26]/60 text-xs font-medium text-[#ECEEF2] transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
        title={tr(
          "Instalar AJ_D'ANDRADE STUDIOS no PC ou celular para uso offline",
          "Install AJ_D'ANDRADE STUDIOS on desktop or mobile for offline use"
        )}
      >
        <Download className="w-3.5 h-3.5 text-[#E58E26]" />
        <span>{tr('Instalar App', 'Install App')}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-xl bg-[#16181D] border border-[#2A2F3A] p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#E58E26]/15 border border-[#E58E26]/40 flex items-center justify-center shrink-0">
                  <MonitorSmartphone className="w-4 h-4 text-[#E58E26]" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#ECEEF2]">
                    {tr("Instalar AJ_D'ANDRADE STUDIOS", "Install AJ_D'ANDRADE STUDIOS")}
                  </h3>
                  <p className="text-[11px] text-[#8B929E]">
                    {tr('Funciona 100% offline com ícone próprio', 'Works 100% offline with its own icon')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1 rounded text-[#8B929E] hover:text-[#ECEEF2] hover:bg-[#232731]"
                aria-label={tr('Fechar', 'Close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-xs text-[#CBD5E1] list-decimal list-inside">
                <li>
                  {tr(
                    'Toque no botão Compartilhar na barra do Safari',
                    'Tap the Share button in Safari'
                  )}{' '}
                  <Share className="inline w-3.5 h-3.5 text-[#E58E26] -mt-0.5" />
                </li>
                <li>
                  {tr(
                    'Escolha "Adicionar à Tela de Início".',
                    'Select "Add to Home Screen".'
                  )}
                </li>
                <li>
                  {tr(
                    'Toque em "Adicionar" para instalar como aplicativo.',
                    'Tap "Add" to install it as an app.'
                  )}
                </li>
              </ol>
            ) : (
              <div className="space-y-2.5 text-xs text-[#CBD5E1]">
                <p>
                  <strong className="text-[#ECEEF2]">PC (Chrome / Edge):</strong>{' '}
                  {tr(
                    'Clique no ícone de instalação na barra de endereços (ou menu ⋮ → "Instalar AJ_D\'ANDRADE STUDIOS").',
                    'Click the install icon in the address bar (or menu ⋮ → "Install AJ_D\'ANDRADE STUDIOS").'
                  )}
                </p>
                <p>
                  <strong className="text-[#ECEEF2]">Android (Chrome / Edge):</strong>{' '}
                  {tr(
                    'Abra o menu ⋮ e toque em "Instalar aplicativo" ou "Adicionar à tela inicial".',
                    'Open the ⋮ menu and tap "Install app" or "Add to Home screen".'
                  )}
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2 rounded-lg bg-[#E58E26] hover:bg-[#F09A32] text-[#111214] text-xs font-semibold transition-colors"
            >
              {tr('Entendi', 'Got it')}
            </button>
          </div>
        </div>
      )}
    </>
  );
};

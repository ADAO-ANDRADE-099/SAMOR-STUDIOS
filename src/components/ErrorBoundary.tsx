import React from 'react';
import firebaseConfig from '../../firebase-applet-config.json';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Erro inesperado na aplicação.',
    };
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isQuotaError = this.state.errorMessage.includes('Quota exceeded');
    const isFreeTierUnits = this.state.errorMessage.includes(
      "Quota exceeded for quota metric 'Free daily read units per project (free tier database)'"
    );
    const upgradeUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/data?openUpgradeDialog=true`;

    return (
      <div className="min-h-screen bg-[#111214] text-[#ECEEF2] flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-[#15171A] border border-[#2C313C] rounded-xl p-6 space-y-4 shadow-2xl">
          <h2 className="text-base font-semibold text-[#F87171]">
            {isQuotaError
              ? 'Limite de cota do Firestore atingido / Firestore quota exceeded'
              : 'Ocorreu um erro / Something went wrong'}
          </h2>
          <p className="text-xs text-[#CBD5E1] leading-relaxed break-words">
            {isQuotaError
              ? 'A cota diária gratuita do Firestore foi atingida e será reiniciada amanhã. / Daily Firestore free-tier quota was reached and resets tomorrow.'
              : 'Não foi possível concluir a operação solicitada. Recarregue a página ou tente novamente. / Could not complete the requested operation. Reload or try again.'}
          </p>
          {isFreeTierUnits && (
            <p className="text-xs text-[#E58E26] break-all">
              Console: <span className="underline select-all">{upgradeUrl}</span>
            </p>
          )}
          <div className="p-3 rounded bg-[#0F1013] border border-[#232730] text-[11px] font-mono text-[#8B929E] max-h-36 overflow-auto break-all">
            {this.state.errorMessage}
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-lg bg-[#E58E26] hover:bg-[#F09A32] text-[#111214] text-xs font-semibold transition-colors"
          >
            Recarregar / Reload
          </button>
        </div>
      </div>
    );
  }
}

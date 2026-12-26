import React, { useState } from 'react';
import {
  CloudUpload,
  FolderOpen,
  Trash2,
  Share2,
  MessageSquarePlus,
  Check,
  Copy,
  Loader2,
  LogIn,
  LogOut,
  ShieldCheck,
  CheckCircle2,
  Lock,
} from 'lucide-react';
import type {
  CloudLutPreset,
  CloudProjectSummary,
  CloudReviewSession,
  ProjectState,
} from '../types/studio';
import { formatTimecode } from '../engine/colorEngine';
import { useLanguage } from '../i18n/LanguageContext';
import { useFirebase } from '../contexts/FirebaseContext';
import { AdSenseUnit } from './AdSenseUnit';

interface CloudPanelProps {
  project: ProjectState;
  currentTime: number;
  cloudProjects: CloudProjectSummary[];
  cloudLuts: CloudLutPreset[];
  activeShare: CloudReviewSession | null;
  loadingCloud: boolean;
  onSyncCurrentProject: () => Promise<void>;
  onLoadCloudProject: (summary: CloudProjectSummary) => void;
  onDeleteCloudProject: (id: string) => Promise<void>;
  onDeleteCloudLut: (id: string) => Promise<void>;
  onCreateShareSession: () => Promise<CloudReviewSession | null>;
  onAddReviewComment: (shareId: string, author: string, text: string) => Promise<void>;
  onApproveReviewSession?: (shareId: string) => Promise<void>;
}

export const CloudPanel: React.FC<CloudPanelProps> = ({
  project,
  currentTime,
  cloudProjects,
  cloudLuts,
  activeShare,
  loadingCloud,
  onSyncCurrentProject,
  onLoadCloudProject,
  onDeleteCloudProject,
  onDeleteCloudLut,
  onCreateShareSession,
  onAddReviewComment,
  onApproveReviewSession,
}) => {
  const { tr } = useLanguage();
  const { user, signingIn, authError, signInWithGoogle, signOutUser } = useFirebase();
  const [syncing, setSyncing] = useState(false);
  const [creatingShare, setCreatingShare] = useState(false);
  const [approvingShare, setApprovingShare] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [commentAuthor, setCommentAuthor] = useState('Diretor de Fotografia');
  const [commentText, setCommentText] = useState('');

  const handleSync = async () => {
    setSyncing(true);
    try {
      await onSyncCurrentProject();
    } finally {
      setSyncing(false);
    }
  };

  const handleShare = async () => {
    setCreatingShare(true);
    try {
      await onCreateShareSession();
    } finally {
      setCreatingShare(false);
    }
  };

  const handleCopyLink = () => {
    if (!activeShare) return;
    const shareUrl = `${window.location.origin}/?review=${activeShare.shareId}`;
    navigator.clipboard?.writeText(shareUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShare || !commentText.trim()) return;
    await onAddReviewComment(activeShare.shareId, commentAuthor || 'Revisor', commentText.trim());
    setCommentText('');
  };

  return (
    <div className="space-y-4">
      {/* Firebase Account Connection Card */}
      <div className="bg-[#15171A] border border-[#252830] rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-[#1E222A] border border-[#2C313C] flex items-center justify-center shrink-0 overflow-hidden">
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'User'}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <ShieldCheck className={`w-4 h-4 ${user ? 'text-[#34D399]' : 'text-[#8B929E]'}`} />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#ECEEF2] truncate">
              {user
                ? `${user.displayName || user.email} · Firebase Firestore`
                : tr('Conectar Conta Google (Firebase)', 'Connect Google Account (Firebase)')}
            </div>
            <div className="text-[11px] text-[#8B929E] truncate">
              {user
                ? tr(
                    'Sincronização em tempo real ativa na sua biblioteca privada do Firestore.',
                    'Real-time sync active on your private Firestore library.'
                  )
                : tr(
                    'Entre com sua conta Google para salvar projetos, LUTs e revisões no Firestore.',
                    'Sign in with Google to sync projects, LUTs, and reviews to Firestore.'
                  )}
            </div>
            {authError && <div className="text-[11px] text-[#F87171] mt-0.5">{authError}</div>}
          </div>
        </div>

        {user ? (
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1E222A] hover:bg-[#272C37] border border-[#2F3542] text-xs font-medium text-[#CBD5E1] transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            {tr('Sair', 'Sign out')}
          </button>
        ) : (
          <button
            type="button"
            disabled={signingIn}
            onClick={() => void signInWithGoogle()}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#E58E26] hover:bg-[#F09A32] text-[#111214] text-xs font-semibold transition-colors whitespace-nowrap"
          >
            {signingIn ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <LogIn className="w-3.5 h-3.5" />
            )}
            {tr('Entrar com Google', 'Sign in with Google')}
          </button>
        )}
      </div>

      {/* Cloud Sync Header Card */}
      <div className="bg-[#15171A] border border-[#252830] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-[#ECEEF2]">
            {tr('Sincronização e Revisão na Nuvem', 'Cloud Sync & Review')}
          </h3>
          <p className="text-xs text-[#8B929E] mt-0.5">
            {tr(
              'Salve sua linha do tempo, presets de cor e compartilhe frames com timecode para aprovação.',
              'Save your timeline, color presets, and share timecoded frames for approval.'
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={creatingShare}
            onClick={handleShare}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1E222A] hover:bg-[#272C37] border border-[#2F3542] text-xs font-medium text-[#ECEEF2] transition-colors whitespace-nowrap"
          >
            {creatingShare ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Share2 className="w-3.5 h-3.5 text-[#E58E26]" />
            )}
            {tr('Gerar Link de Revisão', 'Generate Review Link')}
          </button>

          <button
            type="button"
            disabled={syncing}
            onClick={handleSync}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#E58E26] hover:bg-[#F09A32] text-[#111214] text-xs font-semibold transition-colors whitespace-nowrap"
          >
            {syncing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CloudUpload className="w-3.5 h-3.5" />
            )}
            {syncing
              ? tr('Sincronizando...', 'Syncing...')
              : tr('Salvar Projeto na Nuvem', 'Save Project to Cloud')}
          </button>
        </div>
      </div>

      {/* Shareable Review Session with Timecoded Comments */}
      {activeShare && (() => {
        const isApproved = activeShare.status === 'approved';
        const isOwner = !activeShare.ownerId || (user && user.uid === activeShare.ownerId);
        const requiresGoogleLoginToComment = Boolean(activeShare.ownerId) && !user;
        return (
          <div className="bg-[#15171A] border border-[#252830] rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-[#E58E26]">
                  <span>
                    {isApproved
                      ? tr('Revisão Aprovada', 'Approved Review')
                      : tr('Sessão de Revisão Ativa', 'Active Review Session')}{' '}
                    · {activeShare.projectName}
                  </span>
                  {isApproved && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#10261E] border border-[#34D399]/40 text-[10px] text-[#34D399]">
                      <Lock className="w-2.5 h-2.5" />
                      {tr('Aprovado', 'Approved')}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-[#8B929E]">
                  Grade: {activeShare.gradeSummary} · {activeShare.aspectRatio}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {onApproveReviewSession && !isApproved && isOwner && (
                  <button
                    type="button"
                    disabled={approvingShare}
                    onClick={async () => {
                      setApprovingShare(true);
                      try {
                        await onApproveReviewSession(activeShare.shareId);
                      } finally {
                        setApprovingShare(false);
                      }
                    }}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#132921] hover:bg-[#19382D] border border-[#34D399]/50 text-xs text-[#34D399] whitespace-nowrap transition-colors"
                  >
                    {approvingShare ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    {tr('Aprovar Revisão', 'Approve Review')}
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#1E2128] hover:bg-[#262A33] border border-[#2E333D] text-xs text-[#ECEEF2] whitespace-nowrap"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-[#34D399]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedLink
                    ? tr('Link copiado', 'Link copied')
                    : tr('Copiar link de revisão', 'Copy review link')}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <img
                src={activeShare.snapshotDataUrl}
                alt={activeShare.projectName}
                referrerPolicy="no-referrer"
                className="w-full h-44 object-cover rounded border border-[#252830]"
              />

              <div className="flex flex-col justify-between gap-2">
                <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                  {activeShare.comments.length === 0 ? (
                    <p className="text-xs text-[#7B828F]">
                      {tr(
                        'Nenhum comentário ainda. Adicione uma nota no timecode atual',
                        'No comments yet. Add a note at the current timecode'
                      )}{' '}
                      ({formatTimecode(currentTime, project.fps)}).
                    </p>
                  ) : (
                    activeShare.comments.map((c) => (
                      <div
                        key={c.id}
                        className="px-2.5 py-1.5 rounded bg-[#111215] border border-[#232730] text-xs"
                      >
                        <div className="flex items-center justify-between text-[11px] text-[#8B929E]">
                          <span className="font-medium text-[#ECEEF2]">{c.author}</span>
                          <span className="font-mono tabular-nums text-[#E58E26]">{c.timecode}</span>
                        </div>
                        <p className="text-[#CBD5E1] mt-0.5">{c.text}</p>
                      </div>
                    ))
                  )}
                </div>

                {isApproved ? (
                  <div className="px-2.5 py-1.5 rounded bg-[#10261E]/60 border border-[#34D399]/30 text-[11px] text-[#34D399]">
                    {tr(
                      'Esta revisão foi aprovada e encerrada para novos comentários.',
                      'This review has been approved and locked against new comments.'
                    )}
                  </div>
                ) : requiresGoogleLoginToComment ? (
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={() => void signInWithGoogle()}
                    className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-[#1E222A] hover:bg-[#272C37] border border-[#E58E26]/40 text-xs font-medium text-[#ECEEF2] transition-colors"
                  >
                    <LogIn className="w-3.5 h-3.5 text-[#E58E26]" />
                    {tr('Entre com Google para adicionar um comentário', 'Sign in with Google to add a comment')}
                  </button>
                ) : (
                  <form onSubmit={handleSubmitComment} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={commentAuthor}
                      onChange={(e) => setCommentAuthor(e.target.value)}
                      placeholder={tr('Nome', 'Name')}
                      className="w-28 px-2 py-1.5 rounded bg-[#111215] border border-[#2A2E38] text-xs text-[#ECEEF2]"
                    />
                    <input
                      type="text"
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder={tr('Nota neste timecode...', 'Note at this timecode...')}
                      className="flex-1 px-2.5 py-1.5 rounded bg-[#111215] border border-[#2A2E38] text-xs text-[#ECEEF2]"
                    />
                    <button
                      type="submit"
                      className="p-1.5 rounded bg-[#E58E26] text-[#111214] hover:bg-[#F09A32]"
                      title={tr('Enviar comentário', 'Send comment')}
                    >
                      <MessageSquarePlus className="w-4 h-4" />
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Saved Cloud Projects */}
      <div className="bg-[#15171A] border border-[#252830] rounded-lg p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold text-[#ECEEF2]">
            {tr('Projetos Salvos na Nuvem', 'Saved Cloud Projects')}
          </h4>
          {loadingCloud && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E58E26]" />}
        </div>

        {cloudProjects.length === 0 ? (
          <p className="text-xs text-[#7B828F] py-3">
            {tr(
              'Nenhum projeto sincronizado ainda. Clique em "Salvar Projeto na Nuvem" acima para criar seu primeiro backup.',
              'No synced projects yet. Click "Save Project to Cloud" above to create your first backup.'
            )}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {cloudProjects.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-3 p-2.5 rounded bg-[#111215] border border-[#242830]"
              >
                {item.thumbnailDataUrl ? (
                  <img
                    src={item.thumbnailDataUrl}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    className="w-16 h-11 rounded object-cover shrink-0 border border-[#22252C]"
                  />
                ) : (
                  <div className="w-16 h-11 rounded bg-[#181B20] border border-[#22252C] shrink-0" />
                )}

                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-[#ECEEF2] truncate">{item.name}</div>
                  <div className="text-[11px] font-mono tabular-nums text-[#8B929E] truncate">
                    {item.aspectRatio} · {item.clipCount} {tr('clipes', 'clips')} ·{' '}
                    {item.totalDuration.toFixed(1)}s
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onLoadCloudProject(item)}
                    className="p-1.5 rounded bg-[#1E222A] hover:bg-[#E58E26] text-[#CBD5E1] hover:text-[#111214] transition-colors"
                    title={tr('Abrir projeto da nuvem', 'Open cloud project')}
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteCloudProject(item.id)}
                    className="p-1.5 rounded bg-[#1E222A] hover:bg-[#3A1E22] text-[#F87171] transition-colors"
                    title={tr('Excluir projeto', 'Delete project')}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Saved Cloud LUTs */}
      {cloudLuts.length > 0 && (
        <div className="bg-[#15171A] border border-[#252830] rounded-lg p-4 space-y-2.5">
          <h4 className="text-xs font-semibold text-[#ECEEF2]">
            {tr('Looks de Cor na Nuvem', 'Cloud Color Looks')}
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {cloudLuts.map((lut) => (
              <div
                key={lut.id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded bg-[#111215] border border-[#242830]"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[#ECEEF2] truncate">{lut.name}</div>
                  <div className="text-[10px] text-[#8B929E] truncate">
                    {lut.category} · {lut.author}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteCloudLut(lut.id)}
                  className="p-1 rounded text-[#8B929E] hover:text-[#F87171]"
                  title={tr('Remover Look', 'Remove Look')}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <AdSenseUnit placement="cloud" />
    </div>
  );
};

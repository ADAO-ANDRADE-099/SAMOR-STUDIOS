import React, { useRef, useState } from 'react';
import {
  Upload,
  Plus,
  Film,
  Music,
  Ratio,
  Layers,
  Sparkles,
  Loader2,
  CheckCircle2,
  Video,
  Volume2,
  GripVertical,
} from 'lucide-react';
import type {
  AspectRatioPreset,
  AudioPoolTrack,
  MediaAsset,
  SfxCategory,
} from '../types/studio';
import {
  generateMultiCamDemoKit,
  syncMultiCamWithAI,
} from '../engine/multiCamSync';
import {
  auditionSfxPreset,
  PRELOADED_SFX_LIBRARY,
  type SfxPresetItem,
} from '../engine/sfxLibrary';
import { useLanguage } from '../i18n/LanguageContext';
import { AdSenseUnit } from './AdSenseUnit';

interface MediaPoolPanelProps {
  assets: MediaAsset[];
  audioTracks: AudioPoolTrack[];
  aspectRatio: AspectRatioPreset;
  onChangeAspectRatio: (ratio: AspectRatioPreset) => void;
  onAddClipToTimeline: (asset: MediaAsset) => void;
  onUploadFiles: (files: FileList) => void;
  onSelectAudioTrack: (track: AudioPoolTrack) => void;
  onAddSfxToTimeline?: (sfx: SfxPresetItem) => void;
  onRegisterMultiCamAsset: (asset: MediaAsset) => void;
  onRegisterDemoKit: (videoAssets: MediaAsset[], audioTrack: AudioPoolTrack) => void;
}

const ASPECT_OPTIONS: { id: AspectRatioPreset; label: string; hint: string }[] = [
  { id: '16:9', label: '16:9', hint: 'YouTube' },
  { id: '9:16', label: '9:16', hint: 'Reels / TikTok' },
  { id: '4:5', label: '4:5', hint: 'Feed IG' },
  { id: '1:1', label: '1:1', hint: 'Quadrado' },
];

export const MediaPoolPanel: React.FC<MediaPoolPanelProps> = ({
  assets,
  audioTracks,
  aspectRatio,
  onChangeAspectRatio,
  onAddClipToTimeline,
  onUploadFiles,
  onSelectAudioTrack,
  onAddSfxToTimeline,
  onRegisterMultiCamAsset,
  onRegisterDemoKit,
}) => {
  const { lang, tr } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [multiCamMode, setMultiCamMode] = useState(false);
  const [audioTab, setAudioTab] = useState<'music' | 'sfx'>('sfx');
  const [sfxFilter, setSfxFilter] = useState<'all' | SfxCategory>('all');
  const [auditioningSfxId, setAuditioningSfxId] = useState<string | null>(null);
  const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>([]);
  const [selectedAudioId, setSelectedAudioId] = useState<string>(
    audioTracks[0]?.id || ''
  );
  const [syncPhase, setSyncPhase] = useState<'idle' | 'syncing' | 'creating-demo'>('idle');
  const [progressPct, setProgressPct] = useState(0);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAsset, setLastSyncedAsset] = useState<MediaAsset | null>(null);

  const selectedAssets = assets.filter(
    (a) => !a.multiCam && selectedAssetIds.includes(a.id)
  );
  const selectedAudio =
    audioTracks.find((t) => t.id === selectedAudioId) || audioTracks[0] || null;

  const toggleAssetSelection = (id: string) => {
    setSyncError(null);
    setSelectedAssetIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleRunMultiCamSync = async () => {
    if (selectedAssets.length < 2 || !selectedAudio || syncPhase !== 'idle') return;
    setSyncPhase('syncing');
    setSyncError(null);
    setProgressPct(0);
    try {
      const mcAsset = await syncMultiCamWithAI(
        selectedAssets,
        selectedAudio,
        setProgressPct,
        lang
      );
      onRegisterMultiCamAsset(mcAsset);
      setLastSyncedAsset(mcAsset);
    } catch (err: any) {
      setSyncError(err?.message || tr('Erro ao sincronizar clipes Multi-Cam.', 'Error syncing Multi-Cam clips.'));
    } finally {
      setSyncPhase('idle');
    }
  };

  const handleCreateDemoKit = async () => {
    if (syncPhase !== 'idle') return;
    setSyncPhase('creating-demo');
    setSyncError(null);
    setProgressPct(0);
    try {
      const kit = await generateMultiCamDemoKit(setProgressPct);
      onRegisterDemoKit(kit.videoAssets, kit.audioTrack);
      setSelectedAssetIds(kit.videoAssets.map((v) => v.id));
      setSelectedAudioId(kit.audioTrack.id);
      setLastSyncedAsset(null);
    } catch (err: any) {
      setSyncError(err?.message || 'Erro ao gerar kit de demonstração Multi-Cam.');
    } finally {
      setSyncPhase('idle');
    }
  };

  return (
    <div className="bg-[#15171A] border border-[#252830] rounded-lg p-3.5 flex flex-col gap-3.5 h-full">
      {/* Format / Aspect Ratio Quick Switcher */}
      <div>
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#ECEEF2] mb-2">
          <Ratio className="w-3.5 h-3.5 text-[#E58E26]" />
          <span>{tr('Formato do Projeto', 'Project Aspect Ratio')}</span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {ASPECT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeAspectRatio(opt.id)}
              className={`px-2 py-1.5 rounded border text-center transition-colors ${
                aspectRatio === opt.id
                  ? 'bg-[#252830] border-[#E58E26] text-[#ECEEF2]'
                  : 'bg-[#111215] border-[#242830] text-[#9CA3AF] hover:text-white'
              }`}
            >
              <div className="text-xs font-mono font-semibold">{opt.label}</div>
              <div className="text-[10px] text-[#7B828F] truncate">
                {opt.id === '1:1' ? tr('Quadrado', 'Square') : opt.hint}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Media Pool Import + Clips */}
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#ECEEF2] min-w-0">
            <Film className="w-3.5 h-3.5 text-[#E58E26] shrink-0" />
            <span className="truncate">{tr('Biblioteca de Mídia', 'Media Pool')}</span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setMultiCamMode((m) => !m);
                setSyncError(null);
              }}
              className={`flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-medium transition-colors whitespace-nowrap ${
                multiCamMode
                  ? 'bg-[#2C2418] border-[#E58E26] text-[#FDE68A]'
                  : 'bg-[#1C1F26] border-[#2D323E] text-[#CBD5E1] hover:text-white'
              }`}
              title={tr(
                'Selecionar múltiplos clipes e áudio para sincronização Multi-Cam por IA',
                'Select multiple clips and an audio track for AI Multi-Cam sync'
              )}
            >
              <Layers className="w-3 h-3 text-[#E58E26]" />
              Multi-Cam
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="video/*,image/*,audio/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onUploadFiles(e.target.files);
                  e.target.value = '';
                }
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#E58E26] hover:bg-[#F09A32] text-[#111214] text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              {tr('Importar', 'Import')}
            </button>
          </div>
        </div>

        <div className="space-y-2 overflow-y-auto pr-1 max-h-[245px]">
          {assets.map((asset) => {
            const isChecked = selectedAssetIds.includes(asset.id);
            const isMultiCam = Boolean(asset.multiCam);
            return (
              <div
                key={asset.id}
                onClick={() => {
                  if (multiCamMode && !isMultiCam) {
                    toggleAssetSelection(asset.id);
                  }
                }}
                className={`group flex items-center gap-2 p-2 rounded border transition-colors ${
                  isMultiCam
                    ? 'bg-[#121D26] border-[#38BDF8]/60 hover:border-[#38BDF8]'
                    : multiCamMode && isChecked
                    ? 'bg-[#211D15] border-[#E58E26] cursor-pointer'
                    : 'bg-[#111215] border-[#232730] hover:border-[#39404F]'
                }`}
              >
                {multiCamMode && !isMultiCam && (
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => toggleAssetSelection(asset.id)}
                    onClick={(e) => e.stopPropagation()}
                    aria-label={`Selecionar ${asset.name} para Multi-Cam`}
                    className="accent-[#E58E26] cursor-pointer shrink-0"
                  />
                )}

                <div className="w-14 h-9 rounded overflow-hidden bg-[#0A0B0D] shrink-0 border border-[#22252C] relative">
                  {asset.type === 'video' ? (
                    <video
                      src={asset.src}
                      muted
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <img
                      src={asset.src}
                      alt={asset.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  )}
                  {isMultiCam && (
                    <span className="absolute bottom-0.5 right-0.5 bg-[#090A0C]/85 px-1 rounded text-[8px] font-mono text-[#38BDF8]">
                      MC
                    </span>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-[#ECEEF2] truncate">
                    {asset.name}
                  </div>
                  <div className="text-[10px] font-mono tabular-nums text-[#8B929E] truncate">
                    {asset.duration.toFixed(1)}s · {asset.cameraProfile}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onAddClipToTimeline(asset);
                  }}
                  className="p-1.5 rounded bg-[#1E222A] hover:bg-[#E58E26] text-[#CBD5E1] hover:text-[#111214] transition-colors shrink-0"
                  title={tr('Adicionar à linha do tempo', 'Add to timeline')}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Audio & Sound Effects Library (Soundtracks + Preloaded Draggable SFX) */}
      <div className="pt-2.5 border-t border-[#22252C] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#ECEEF2] min-w-0">
            <Music className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
            <span className="truncate">
              {multiCamMode
                ? tr('Áudio de Referência (Sync)', 'Reference Audio (Sync)')
                : tr('Áudio & Efeitos', 'Audio & SFX')}
            </span>
          </div>

          {multiCamMode ? (
            <span className="text-[10px] text-[#8B929E] shrink-0">
              {tr('Escolha 1 faixa', 'Select 1 track')}
            </span>
          ) : (
            <div className="flex items-center bg-[#111215] border border-[#242830] rounded p-0.5 text-[10px] shrink-0">
              <button
                type="button"
                onClick={() => setAudioTab('sfx')}
                className={`px-2 py-0.5 rounded transition-colors whitespace-nowrap ${
                  audioTab === 'sfx'
                    ? 'bg-[#252A34] text-[#FDE68A] font-semibold'
                    : 'text-[#8B929E] hover:text-[#ECEEF2]'
                }`}
              >
                {tr('Efeitos (SFX)', 'SFX')}
              </button>
              <button
                type="button"
                onClick={() => setAudioTab('music')}
                className={`px-2 py-0.5 rounded transition-colors whitespace-nowrap ${
                  audioTab === 'music'
                    ? 'bg-[#142B24] text-[#34D399] font-semibold'
                    : 'text-[#8B929E] hover:text-[#ECEEF2]'
                }`}
              >
                {tr('Trilhas', 'Music')}
              </button>
            </div>
          )}
        </div>

        {!multiCamMode && audioTab === 'sfx' ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-1 bg-[#101216] border border-[#222630] rounded p-0.5 text-[10px]">
              {(
                [
                  { id: 'all', label: tr('Todos', 'All') },
                  { id: 'transitions', label: tr('Transições', 'Transitions') },
                  { id: 'whooshes', label: 'Whooshes' },
                  { id: 'clicks', label: tr('Cliques', 'Clicks') },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSfxFilter(cat.id)}
                  className={`flex-1 py-0.5 px-1 rounded text-center transition-colors truncate ${
                    sfxFilter === cat.id
                      ? 'bg-[#252A34] text-[#ECEEF2] font-medium'
                      : 'text-[#7B828F] hover:text-[#CBD5E1]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="space-y-1.5 max-h-[168px] overflow-y-auto pr-1">
              {PRELOADED_SFX_LIBRARY.filter(
                (item) => sfxFilter === 'all' || item.category === sfxFilter
              ).map((sfx) => {
                const isAuditioning = auditioningSfxId === sfx.id;
                const catAccent =
                  sfx.category === 'transitions'
                    ? 'text-[#E58E26] border-[#E58E26]/30'
                    : sfx.category === 'whooshes'
                    ? 'text-[#38BDF8] border-[#38BDF8]/30'
                    : 'text-[#34D399] border-[#34D399]/30';

                return (
                  <div
                    key={sfx.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('application/x-aja-sfx', sfx.id);
                      e.dataTransfer.setData('text/plain', `aja-sfx:${sfx.id}`);
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    title={tr(
                      'Arraste para a trilha de áudio na linha do tempo ou clique em +',
                      'Drag onto the timeline audio track or click +'
                    )}
                    className="group flex items-center gap-2 px-2 py-1.5 rounded bg-[#111215] hover:bg-[#181B22] border border-[#232730] hover:border-[#E58E26]/60 cursor-grab active:cursor-grabbing transition-colors"
                  >
                    <GripVertical className="w-3 h-3 text-[#555D6D] group-hover:text-[#E58E26] shrink-0" />

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setAuditioningSfxId(sfx.id);
                        void auditionSfxPreset(sfx.id);
                        setTimeout(() => {
                          setAuditioningSfxId((prev) => (prev === sfx.id ? null : prev));
                        }, Math.round(sfx.duration * 1000));
                      }}
                      className={`p-1 rounded border bg-[#171A21] hover:bg-[#222733] transition-colors shrink-0 ${
                        isAuditioning ? 'border-[#E58E26] text-[#E58E26]' : catAccent
                      }`}
                      title={tr('Ouvir efeito sonoro', 'Preview sound effect')}
                    >
                      <Volume2 className="w-3 h-3" />
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[11px] font-medium text-[#ECEEF2] truncate">
                          {lang === 'en' ? sfx.nameEn : sfx.name}
                        </span>
                        <span className="font-mono tabular-nums text-[9px] text-[#8B929E] shrink-0">
                          {sfx.duration.toFixed(1)}s
                        </span>
                      </div>

                      {/* Mini Waveform Envelope Bars */}
                      <div className="mt-1 flex items-end gap-[2px] h-2.5">
                        {sfx.waveformPeaks.map((pk, idx) => (
                          <span
                            key={idx}
                            style={{ height: `${Math.max(18, Math.round(pk * 100))}%` }}
                            className={`flex-1 rounded-[1px] ${
                              sfx.category === 'transitions'
                                ? 'bg-[#E58E26]/65'
                                : sfx.category === 'whooshes'
                                ? 'bg-[#38BDF8]/65'
                                : 'bg-[#34D399]/65'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    {onAddSfxToTimeline && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onAddSfxToTimeline(sfx);
                        }}
                        className="p-1 rounded bg-[#1D212A] hover:bg-[#E58E26] text-[#CBD5E1] hover:text-[#111214] transition-colors shrink-0"
                        title={tr('Inserir no cursor da linha do tempo', 'Insert at playhead')}
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="text-[10px] text-[#7B828F] px-0.5 truncate">
              {tr(
                'Arraste qualquer efeito sonoro para a trilha de áudio abaixo.',
                'Drag any sound effect onto the timeline audio track.'
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-1.5 max-h-[125px] overflow-y-auto pr-1">
            {audioTracks.map((track) => {
              const isRef = multiCamMode && selectedAudio?.id === track.id;
              return (
                <div
                  key={track.id}
                  onClick={() => {
                    if (multiCamMode) {
                      setSelectedAudioId(track.id);
                    } else {
                      onSelectAudioTrack(track);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      if (multiCamMode) setSelectedAudioId(track.id);
                      else onSelectAudioTrack(track);
                    }
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border text-left transition-colors cursor-pointer ${
                    isRef
                      ? 'bg-[#122620] border-[#34D399]'
                      : 'bg-[#111215] hover:bg-[#191C22] border-[#232730]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {multiCamMode && (
                      <input
                        type="radio"
                        name="multicam-master-audio"
                        checked={isRef}
                        onChange={() => setSelectedAudioId(track.id)}
                        onClick={(e) => e.stopPropagation()}
                        className="accent-[#34D399] shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-[#ECEEF2] truncate">
                        {track.name}
                      </div>
                      <div className="text-[10px] text-[#8B929E] truncate">{track.mood}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectAudioTrack(track);
                    }}
                    className="text-[10px] text-[#34D399] hover:underline font-medium shrink-0 whitespace-nowrap"
                  >
                    {tr('Aplicar', 'Apply')}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Multi-Cam AI Waveform Synchronization Panel */}
      {multiCamMode && (
        <div className="pt-2.5 border-t border-[#22252C] space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold text-[#ECEEF2] flex items-center gap-1.5">
              <Video className="w-3.5 h-3.5 text-[#38BDF8]" />
              {tr('Sincronizar Multi-Cam (IA)', 'Sync Multi-Cam (AI)')}
            </span>
            <span className="font-mono tabular-nums text-[#8B929E]">
              {selectedAssets.length}/2+ {tr('clipes', 'clips')}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-1.5">
            <button
              type="button"
              disabled={selectedAssets.length < 2 || !selectedAudio || syncPhase !== 'idle'}
              onClick={handleRunMultiCamSync}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-[#E58E26] hover:bg-[#F09A32] text-[#111214] text-xs font-semibold transition-colors disabled:opacity-45 whitespace-nowrap"
            >
              {syncPhase === 'syncing' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              {syncPhase === 'syncing'
                ? `${tr('Alinhando formas de onda', 'Aligning waveforms')} (${progressPct}%)`
                : tr('Sincronizar por Áudio (IA)', 'Sync by Audio (AI)')}
            </button>

            <button
              type="button"
              disabled={syncPhase !== 'idle'}
              onClick={handleCreateDemoKit}
              className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded bg-[#1B1E25] hover:bg-[#242832] border border-[#2D323E] text-[11px] font-medium text-[#CBD5E1] transition-colors disabled:opacity-45 whitespace-nowrap"
            >
              {syncPhase === 'creating-demo' ? (
                <Loader2 className="w-3 h-3 animate-spin text-[#38BDF8]" />
              ) : (
                <Layers className="w-3 h-3 text-[#38BDF8]" />
              )}
              {syncPhase === 'creating-demo'
                ? `${tr('Gerando kit Multi-Cam', 'Creating Multi-Cam kit')} (${progressPct}%)`
                : tr('Gerar Kit Demo (2 Câmeras + Áudio)', 'Generate Demo Kit (2 Cams + Audio)')}
            </button>
          </div>

          {syncPhase !== 'idle' && (
            <div className="w-full h-1.5 rounded-full bg-[#181B20] overflow-hidden">
              <div
                className="h-full bg-[#E58E26] transition-all duration-150"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          )}

          {syncError && (
            <div className="px-2.5 py-1.5 rounded bg-[#2B1618] border border-[#7F1D1D] text-[11px] text-[#FCA5A5]">
              {syncError}
            </div>
          )}

          {lastSyncedAsset?.multiCam && (
            <div className="p-2 rounded bg-[#10161D] border border-[#38BDF8]/40 space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#34D399]">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {lastSyncedAsset.name} {tr('criado', 'created')}
                </span>
              </div>
              <p className="text-[10px] text-[#CBD5E1] leading-snug">
                {lastSyncedAsset.multiCam.syncSummaryPt}
              </p>

              {/* Aligned Audio & Camera Offsets Summary */}
              <div className="space-y-1">
                {lastSyncedAsset.multiCam.angles.map((ang) => (
                  <div
                    key={ang.id}
                    className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-[#9CA3AF]"
                  >
                    <span className="truncate text-[#ECEEF2]">{ang.label}</span>
                    <span>
                      {ang.syncOffsetSec >= 0 ? '+' : ''}
                      {ang.syncOffsetSec.toFixed(2)}s · {Math.round(ang.confidence * 100)}%
                    </span>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  onAddClipToTimeline(lastSyncedAsset);
                  if (selectedAudio) onSelectAudioTrack(selectedAudio);
                }}
                className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded bg-[#38BDF8] hover:bg-[#60CCF9] text-[#0B1218] text-[11px] font-semibold transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                {tr('Colocar Multi-Cam Source na Timeline', 'Place Multi-Cam Source on Timeline')}
              </button>
            </div>
          )}
        </div>
      )}

      <AdSenseUnit placement="sidebar" className="shrink-0" />
    </div>
  );
};

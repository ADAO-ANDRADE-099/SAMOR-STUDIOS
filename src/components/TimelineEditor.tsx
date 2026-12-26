import React, { useEffect, useRef, useState } from 'react';
import {
  Scissors,
  Trash2,
  Copy,
  Type,
  ZoomIn,
  ZoomOut,
  Volume2,
  ArrowLeftRight,
  Sparkles,
  Play,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Waves,
  Blend,
  ScanEye,
  Gauge,
  Captions,
  AudioLines,
  Diamond,
  Loader2,
  CheckCircle2,
  Layers,
  Shapes,
  VolumeX,
  SlidersHorizontal,
  Undo2,
  X,
} from 'lucide-react';
import type {
  AudioTrackClip,
  CustomTransitionConfig,
  KeyframeProperty,
  ProjectState,
  SubtitleClip,
  TimelineClip,
  TextOverlayClip,
  TransitionDirection,
  TransitionEasing,
  TransitionType,
} from '../types/studio';
import { formatTimecode } from '../engine/colorEngine';
import {
  DEFAULT_CUSTOM_TRANSITION,
  presetToCustomConfig,
  TRANSITION_OPTIONS,
  type TransitionCategory,
} from '../engine/transitionRenderer';
import { evaluateSpeedAt, hasActiveSpeedRamp } from '../engine/speedCurve';
import { AudioSpectrumPanel } from './AudioSpectrumPanel';
import { SceneDetectionPanel } from './SceneDetectionPanel';
import { TransitionHoverPreview } from './TransitionHoverPreview';
import { SpeedRampEditor } from './SpeedRampEditor';
import { SubtitleEditorDrawer } from './SubtitleEditorDrawer';
import { SilenceRemovalPanel } from './SilenceRemovalPanel';
import {
  analyzeClipAudioEnvelope,
  buildQuickSilenceRemovalPlan,
  DEFAULT_SILENCE_THRESHOLD_DB,
  selectBestSilenceTargetClip,
  type SpeechKeepInterval,
} from '../engine/silenceDetection';
import { KeyframePanel } from './KeyframePanel';
import {
  countTotalKeyframes,
  evaluateKeyframeProperty,
  getPropertyKeyframes,
  getPropertyMeta,
  upsertKeyframeAtTime,
} from '../engine/keyframes';
import {
  evaluateFadeShape,
  resolveClipAudioFades,
} from '../engine/audioFades';
import {
  suggestTransitionWithAI,
  type AiTransitionSuggestion,
} from '../engine/aiTransitionSuggest';
import { resolveMultiCamSourceAtTime } from '../engine/multiCamSync';
import {
  resolveEffectiveFooterBorderMode,
  resolveEffectiveFooterRadius,
  resolveEffectiveFooterShape,
  resolveEffectiveOutAnimation,
  SUBTITLE_ANIMATION_OPTIONS,
  SUBTITLE_FOOTER_SHAPES,
  SUBTITLE_OUT_ANIMATION_OPTIONS,
} from '../engine/subtitleRenderer';
import { useLanguage } from '../i18n/LanguageContext';

interface TimelineEditorProps {
  project: ProjectState;
  currentTime: number;
  isPlaying: boolean;
  analyserNode: AnalyserNode | null;
  selectedClipId: string | null;
  onSelectClip: (id: string) => void;
  onSeek: (time: number) => void;
  onPreviewTransition: (clipStartTime: number) => void;
  onSplitAtPlayhead: () => void;
  onDeleteClip: (id: string) => void;
  onDuplicateClip: (id: string) => void;
  onMoveClipOrder: (id: string, dir: -1 | 1) => void;
  onUpdateClip: (id: string, patch: Partial<TimelineClip>) => void;
  onUpdateAllClips?: (nextClips: TimelineClip[], toastMessage?: string) => void;
  onToggleAutoAudioFades?: (enabled: boolean) => void;
  onAddTextOverlay: () => void;
  onDeleteTextOverlay: (id: string) => void;
  onUpdateTextOverlay: (id: string, patch: Partial<TextOverlayClip>) => void;
  onAddSubtitle: (startTime?: number) => string;
  onUpdateSubtitle: (id: string, patch: Partial<SubtitleClip>) => void;
  onDeleteSubtitle: (id: string) => void;
  onUpdateAudioVolume: (id: string, volume: number) => void;
  onDropSfxClip?: (sfxId: string, startTime: number) => void;
  onUpdateAudioClip?: (id: string, patch: Partial<AudioTrackClip>) => void;
  onDeleteAudioClip?: (id: string) => void;
  hasUndoSplits: boolean;
  onApplySceneSplits: (clipId: string, cutOffsetsSec: number[]) => void;
  onApplySilenceAction: (
    clipId: string,
    keepIntervals: SpeechKeepInterval[],
    mode: 'remove' | 'split-only'
  ) => void;
  onUndoLastSplits: () => void;
  onCreateAndSelectDemoVideo: (
    blobUrl: string,
    duration: number,
    name: string,
    toastMessage?: string
  ) => void;
}

const DIP_COLOR_SWATCHES = [
  { hex: '#FFFFFF', label: 'Branco Flash' },
  { hex: '#E58E26', label: 'Âmbar' },
  { hex: '#0F172A', label: 'Azul Meia-Noite' },
  { hex: '#DC2626', label: 'Carmesim' },
];

export const TimelineEditor: React.FC<TimelineEditorProps> = ({
  project,
  currentTime,
  isPlaying,
  analyserNode,
  selectedClipId,
  onSelectClip,
  onSeek,
  onPreviewTransition,
  onSplitAtPlayhead,
  onDeleteClip,
  onDuplicateClip,
  onMoveClipOrder,
  onUpdateClip,
  onUpdateAllClips,
  onToggleAutoAudioFades,
  onAddTextOverlay,
  onDeleteTextOverlay,
  onUpdateTextOverlay,
  onAddSubtitle,
  onUpdateSubtitle,
  onDeleteSubtitle,
  onUpdateAudioVolume,
  onDropSfxClip,
  onUpdateAudioClip,
  onDeleteAudioClip,
  hasUndoSplits,
  onApplySceneSplits,
  onApplySilenceAction,
  onUndoLastSplits,
  onCreateAndSelectDemoVideo,
}) => {
  const { lang, tr } = useLanguage();
  const [pxPerSec, setPxPerSec] = useState(56);
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);
  const [selectedSubtitleId, setSelectedSubtitleId] = useState<string | null>(null);
  const [selectedAudioId, setSelectedAudioId] = useState<string | null>(null);
  const [selectedKeyframeId, setSelectedKeyframeId] = useState<string | null>(null);
  const [keyframeScopeHint, setKeyframeScopeHint] = useState<'clip' | 'all'>('clip');
  const [sfxDropTimeSec, setSfxDropTimeSec] = useState<number | null>(null);
  const [activeDrawer, setActiveDrawer] = useState<'none' | 'transition' | 'audio' | 'scenes' | 'speed' | 'silence' | 'keyframes'>('none');
  const [transitionCategory, setTransitionCategory] = useState<'all' | TransitionCategory>('all');
  const [resizingTransClipId, setResizingTransClipId] = useState<string | null>(null);
  const [hoveredTransition, setHoveredTransition] = useState<{
    clipId: string;
    rect: { left: number; top: number; width: number };
  } | null>(null);
  const [aiSuggestion, setAiSuggestion] = useState<{
    clipId: string;
    data: AiTransitionSuggestion;
  } | null>(null);
  const [aiSuggestLoading, setAiSuggestLoading] = useState(false);
  const [aiSuggestError, setAiSuggestError] = useState<string | null>(null);
  const [quickSilencePhase, setQuickSilencePhase] = useState<'idle' | 'analyzing'>('idle');
  const [quickSilenceProgress, setQuickSilenceProgress] = useState(0);
  const [quickSilenceBanner, setQuickSilenceBanner] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);
  const trackAreaRef = useRef<HTMLDivElement>(null);

  const subtitles = project.subtitles || [];
  const hoveredClipIdx = hoveredTransition
    ? project.clips.findIndex((c) => c.id === hoveredTransition.clipId)
    : -1;
  const hoveredClip = hoveredClipIdx !== -1 ? project.clips[hoveredClipIdx] : null;
  const hoveredPrevClip = hoveredClipIdx > 0 ? project.clips[hoveredClipIdx - 1] : undefined;

  const maxClipEnd = project.clips.reduce((m, c) => Math.max(m, c.startTime + c.duration), 0);
  const maxSubEnd = subtitles.reduce((m, s) => Math.max(m, s.startTime + s.duration), 0);
  const maxSfxEnd = project.audioClips
    .filter((a) => a.kind === 'sfx')
    .reduce((m, a) => Math.max(m, a.startTime + a.duration), 0);
  const totalDuration = Math.max(14, Math.max(maxClipEnd, maxSubEnd, maxSfxEnd) + 3);
  const trackWidth = Math.max(720, Math.round(totalDuration * pxPerSec));

  const selectedClipIdx = selectedClipId
    ? project.clips.findIndex((c) => c.id === selectedClipId)
    : -1;
  const selectedClip = selectedClipIdx !== -1 ? project.clips[selectedClipIdx] : null;
  const prevClipForSelected =
    selectedClipIdx > 0 ? project.clips[selectedClipIdx - 1] : undefined;
  const selectedText = project.textOverlays.find((t) => t.id === selectedTextId) || null;
  const selectedSubtitle = subtitles.find((s) => s.id === selectedSubtitleId) || null;
  const activeTransitionMeta = selectedClip
    ? TRANSITION_OPTIONS.find((t) => t.id === selectedClip.transitionIn) || TRANSITION_OPTIONS[0]
    : TRANSITION_OPTIONS[0];

  useEffect(() => {
    setAiSuggestError(null);
  }, [selectedClipId]);

  useEffect(() => {
    if (!quickSilenceBanner || quickSilenceBanner.type !== 'success') return;
    const timer = window.setTimeout(() => setQuickSilenceBanner(null), 8000);
    return () => window.clearTimeout(timer);
  }, [quickSilenceBanner]);

  const handleQuickSilenceShortcut = async () => {
    if (quickSilencePhase !== 'idle') return;
    setSelectedTextId(null);
    setSelectedSubtitleId(null);
    setQuickSilenceBanner(null);

    const target = selectBestSilenceTargetClip(project.clips, selectedClipId, currentTime);
    if (!target) {
      setQuickSilenceBanner({
        type: 'info',
        text: tr(
          'Adicione um clipe na timeline para detectar e remover pausas e silêncios.',
          'Add a clip to the timeline to detect and remove pauses and silences.'
        ),
      });
      return;
    }

    onSelectClip(target.id);

    if (target.type !== 'video') {
      setActiveDrawer('silence');
      setQuickSilenceBanner({
        type: 'info',
        text: tr(
          `Clipe "${target.name}" é uma imagem. Importe um vídeo com áudio ou clique em "Gerar Vídeo com Pausas (8s)" abaixo.`,
          `Clip "${target.name}" is an image. Import a spoken video or click "Generate Spoken Video (8s)" below.`
        ),
      });
      return;
    }

    setQuickSilencePhase('analyzing');
    setQuickSilenceProgress(0);
    try {
      const envelope = await analyzeClipAudioEnvelope(
        target.src,
        target.inPoint,
        target.duration,
        target.speed,
        target.volume,
        setQuickSilenceProgress
      );
      const plan = buildQuickSilenceRemovalPlan(envelope, target.duration);
      if (plan.canAutoRemove) {
        onApplySilenceAction(target.id, plan.keptIntervals, 'remove');
        setQuickSilenceBanner({
          type: 'success',
          text: tr(
            `${plan.silences.length} ${plan.silences.length === 1 ? 'pausa removida' : 'pausas removidas'} (-${plan.totalRemovedSec.toFixed(1)}s) em "${target.name}".`,
            `Removed ${plan.silences.length} ${plan.silences.length === 1 ? 'pause' : 'pauses'} (-${plan.totalRemovedSec.toFixed(1)}s) from "${target.name}".`
          ),
        });
      } else {
        setActiveDrawer('silence');
        setQuickSilenceBanner({
          type: 'info',
          text: tr(
            `Nenhuma pausa abaixo de ${DEFAULT_SILENCE_THRESHOLD_DB} dBFS detectada — ajuste o limite de silêncio no painel abaixo.`,
            `No pauses below ${DEFAULT_SILENCE_THRESHOLD_DB} dBFS detected — adjust the silence threshold in the panel below.`
          ),
        });
      }
    } catch (err: any) {
      setActiveDrawer('silence');
      setQuickSilenceBanner({
        type: 'error',
        text:
          err?.message ||
          tr(
            'Não foi possível decodificar o áudio deste clipe para corte automático.',
            'Could not decode clip audio for automatic silence cutting.'
          ),
      });
    } finally {
      setQuickSilencePhase('idle');
    }
  };

  const handleToggleSilenceInspector = () => {
    setSelectedTextId(null);
    setSelectedSubtitleId(null);
    if (activeDrawer === 'silence') {
      setActiveDrawer('none');
      return;
    }
    const target = selectBestSilenceTargetClip(project.clips, selectedClipId, currentTime);
    if (!target) {
      setQuickSilenceBanner({
        type: 'info',
        text: tr(
          'Adicione um clipe na timeline para abrir o inspetor de silêncios.',
          'Add a clip to the timeline to open the silence inspector.'
        ),
      });
      return;
    }
    if (!selectedClip || selectedClip.id !== target.id) {
      onSelectClip(target.id);
    }
    setActiveDrawer('silence');
  };

  const isPlayheadInSelected = selectedClip
    ? currentTime >= selectedClip.startTime &&
      currentTime <= selectedClip.startTime + selectedClip.duration
    : false;
  const selectedLocalTime = selectedClip
    ? isPlayheadInSelected
      ? Number(
          Math.max(0, Math.min(selectedClip.duration, currentTime - selectedClip.startTime)).toFixed(2)
        )
      : 0
    : 0;

  const handleToggleQuickKeyframe = (prop: 'opacity' | 'scale') => {
    if (!selectedClip) return;
    const kfs = selectedClip.keyframes || [];
    const hit = kfs.find(
      (k) => k.property === prop && Math.abs(k.timeOffset - selectedLocalTime) <= 0.08
    );
    if (hit) {
      const next = kfs.filter((k) => k.id !== hit.id);
      onUpdateClip(selectedClip.id, { keyframes: next });
      if (selectedKeyframeId === hit.id) {
        setSelectedKeyframeId(next[0]?.id || null);
      }
      return;
    }
    const currentVal = evaluateKeyframeProperty(selectedClip, prop, selectedLocalTime);
    const { nextKeyframes, activeId } = upsertKeyframeAtTime(
      kfs,
      prop,
      selectedLocalTime,
      currentVal,
      'ease-in-out'
    );
    onUpdateClip(selectedClip.id, { keyframes: nextKeyframes });
    setSelectedKeyframeId(activeId);
    if (!isPlayheadInSelected) {
      onSeek(selectedClip.startTime + selectedLocalTime);
    }
  };

  const handleQuickPropertySlider = (prop: 'opacity' | 'scale', value: number) => {
    if (!selectedClip) return;
    const kfs = selectedClip.keyframes || [];
    const propKfs = kfs.filter((k) => k.property === prop);
    const hit = propKfs.find((k) => Math.abs(k.timeOffset - selectedLocalTime) <= 0.08);
    if (propKfs.length > 0 || hit) {
      const { nextKeyframes, activeId } = upsertKeyframeAtTime(
        kfs,
        prop,
        selectedLocalTime,
        value,
        hit?.easing || 'ease-in-out'
      );
      onUpdateClip(selectedClip.id, { keyframes: nextKeyframes });
      setSelectedKeyframeId(activeId);
      if (!isPlayheadInSelected) {
        onSeek(selectedClip.startTime + selectedLocalTime);
      }
      return;
    }
    onUpdateClip(selectedClip.id, prop === 'opacity' ? { opacity: value } : { scale: value });
  };

  const handleJumpQuickKeyframe = (prop: KeyframeProperty, dir: -1 | 1) => {
    if (!selectedClip) return;
    const propKfs = getPropertyKeyframes(selectedClip, prop);
    if (propKfs.length === 0) return;
    const target =
      dir > 0
        ? propKfs.find((k) => k.timeOffset > selectedLocalTime + 0.03) || propKfs[0]
        : [...propKfs].reverse().find((k) => k.timeOffset < selectedLocalTime - 0.03) ||
          propKfs[propKfs.length - 1];
    setSelectedKeyframeId(target.id);
    onSeek(selectedClip.startTime + target.timeOffset);
  };

  const handleAnalyzeTransitionWithAI = async () => {
    if (!selectedClip || !prevClipForSelected || aiSuggestLoading) return;
    setActiveDrawer('transition');
    setAiSuggestError(null);
    setAiSuggestLoading(true);
    try {
      const suggestion = await suggestTransitionWithAI(prevClipForSelected, selectedClip, lang);
      setAiSuggestion({ clipId: selectedClip.id, data: suggestion });
    } catch (err: any) {
      setAiSuggestError(
        err?.message ||
          tr('Não foi possível analisar os clipes adjacentes.', 'Could not analyze adjacent clips.')
      );
    } finally {
      setAiSuggestLoading(false);
    }
  };

  const handleApplyAiSuggestion = () => {
    if (!selectedClip || !aiSuggestion || aiSuggestion.clipId !== selectedClip.id) return;
    const { transition, duration, dipColor } = aiSuggestion.data;
    onUpdateClip(selectedClip.id, {
      transitionIn: transition,
      transitionDuration: transition === 'none' ? 0.4 : duration,
      transitionColor:
        transition === 'dip-color'
          ? dipColor || selectedClip.transitionColor || '#FFFFFF'
          : selectedClip.transitionColor,
    });
  };

  const activeAiSuggestion =
    selectedClip && aiSuggestion?.clipId === selectedClip.id ? aiSuggestion.data : null;
  const activeAiMeta = activeAiSuggestion
    ? TRANSITION_OPTIONS.find((t) => t.id === activeAiSuggestion.transition) || TRANSITION_OPTIONS[0]
    : null;

  const scrubFromPointer = (clientX: number) => {
    const el = trackAreaRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, clientX - rect.left + el.scrollLeft);
    const time = Math.max(0, Math.min(totalDuration, x / pxPerSec));
    onSeek(time);
  };

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    scrubFromPointer(e.clientX);
  };

  const handleRulerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1) return;
    scrubFromPointer(e.clientX);
  };

  const labelStepSec = pxPerSec < 12 ? 15 : pxPerSec < 24 ? 10 : pxPerSec < 40 ? 4 : 2;
  const tickStepSec = pxPerSec < 12 ? 5 : pxPerSec < 24 ? 2 : 1;
  const ticks: number[] = [];
  for (let sec = 0; sec <= Math.ceil(totalDuration); sec += tickStepSec) {
    ticks.push(sec);
  }

  return (
    <div className="bg-[#15171A] border border-[#252830] rounded-lg overflow-hidden flex flex-col">
      {/* Timeline Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-[#22252C] bg-[#181A1F]">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onSplitAtPlayhead}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#22262E] hover:bg-[#2B303A] text-xs font-medium text-[#ECEEF2] transition-colors whitespace-nowrap"
            title={tr('Dividir clipe no cursor (Tecla B)', 'Split clip at playhead (Key B)')}
          >
            <Scissors className="w-3.5 h-3.5 text-[#E58E26]" />
            {tr('Dividir (B)', 'Split (B)')}
          </button>

          <button
            type="button"
            onClick={onAddTextOverlay}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#22262E] hover:bg-[#2B303A] text-xs font-medium text-[#ECEEF2] transition-colors whitespace-nowrap"
          >
            <Type className="w-3.5 h-3.5 text-[#E58E26]" />
            {tr('Adicionar Texto', 'Add Text')}
          </button>

          <button
            type="button"
            onClick={() => {
              const newId = onAddSubtitle(currentTime);
              setSelectedTextId(null);
              setSelectedSubtitleId(newId);
            }}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#14232E] hover:bg-[#192E3D] border border-[#38BDF8]/40 text-xs font-medium text-[#E0F2FE] transition-colors whitespace-nowrap"
            title={tr(
              'Adicionar legenda sincronizada na trilha S1 no cursor atual',
              'Add synced subtitle on S1 track at playhead'
            )}
          >
            <Captions className="w-3.5 h-3.5 text-[#38BDF8]" />
            {tr('+ Legenda (S1)', '+ Subtitle (S1)')}
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedTextId(null);
              if (selectedSubtitle) {
                setSelectedSubtitleId(null);
                return;
              }
              const activeAtCursor = subtitles.find(
                (s) => currentTime >= s.startTime && currentTime <= s.startTime + s.duration
              );
              const target = activeAtCursor || subtitles[0];
              if (target) {
                setSelectedSubtitleId(target.id);
                const settleOffset = Math.min(target.duration * 0.5, (target.animationDuration ?? 0.35) + 0.08);
                onSeek(target.startTime + settleOffset);
              } else {
                const newId = onAddSubtitle(currentTime);
                setSelectedSubtitleId(newId);
              }
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap border ${
              selectedSubtitle
                ? 'bg-[#2A2013] border-[#E58E26] text-[#FDE68A]'
                : 'bg-[#1D1F24] hover:bg-[#262A32] border-[#2E333E] text-[#ECEEF2]'
            }`}
            title={tr(
              'Abrir área de formas para rodapés de legendas',
              'Open subtitle footer shapes area'
            )}
          >
            <Shapes className="w-3.5 h-3.5 text-[#E58E26]" />
            {tr('Rodapés Legenda', 'Subtitle Footers')}
          </button>

          {selectedClip && (
            <button
              type="button"
              onClick={() => {
                setSelectedTextId(null);
                setSelectedSubtitleId(null);
                setActiveDrawer((d) => (d === 'scenes' ? 'none' : 'scenes'));
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-xs font-medium transition-colors whitespace-nowrap ${
                activeDrawer === 'scenes'
                  ? 'bg-[#2C2418] border-[#E58E26] text-[#FDE68A]'
                  : 'bg-[#22262E] hover:bg-[#2B303A] border-transparent text-[#ECEEF2]'
              }`}
              title={tr(
                'Detectar mudanças visuais e dividir cenas automaticamente com IA',
                'Detect visual scene changes and auto-split with AI'
              )}
            >
              <ScanEye className="w-3.5 h-3.5 text-[#E58E26]" />
              {tr('Detectar Cenas (IA)', 'Scene Detect (AI)')}
            </button>
          )}

          <div className="inline-flex items-center rounded overflow-hidden border border-[#E58E26]/45 bg-[#241E14]">
            <button
              type="button"
              disabled={quickSilencePhase !== 'idle'}
              onClick={handleQuickSilenceShortcut}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#FDE68A] hover:bg-[#332717] transition-colors disabled:opacity-60 whitespace-nowrap"
              title={tr(
                'Atalho rápido: detectar e remover pausas e silêncios automaticamente',
                'Quick shortcut: automatically detect and remove pauses and silences'
              )}
            >
              {quickSilencePhase === 'analyzing' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E58E26]" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-[#E58E26]" />
              )}
              {quickSilencePhase === 'analyzing' ? (
                <span className="font-mono tabular-nums">
                  {tr('Cortando...', 'Cutting...')} {quickSilenceProgress}%
                </span>
              ) : (
                tr('Cortar Silêncios', 'Auto Silence Cut')
              )}
            </button>
            <button
              type="button"
              onClick={handleToggleSilenceInspector}
              className={`px-1.5 py-1.5 border-l border-[#E58E26]/30 transition-colors ${
                activeDrawer === 'silence'
                  ? 'bg-[#E58E26] text-[#111214]'
                  : 'text-[#FDE68A]/80 hover:bg-[#332717] hover:text-[#FDE68A]'
              }`}
              title={tr(
                'Abrir ajustes manuais e forma de onda dBFS de silêncios',
                'Open manual silence thresholds & dBFS waveform panel'
              )}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setSelectedTextId(null);
              setSelectedSubtitleId(null);
              if (activeDrawer === 'keyframes') {
                setActiveDrawer('none');
                return;
              }
              setKeyframeScopeHint('all');
              setActiveDrawer('keyframes');
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-xs font-medium transition-colors whitespace-nowrap ${
              activeDrawer === 'keyframes'
                ? 'bg-[#2C2418] border-[#E58E26] text-[#FDE68A]'
                : countTotalKeyframes(project.clips) > 0
                ? 'bg-[#1D2028] hover:bg-[#262B36] border-[#38BDF8]/40 text-[#E0F2FE]'
                : 'bg-[#22262E] hover:bg-[#2B303A] border-transparent text-[#ECEEF2]'
            }`}
            title={tr(
              'Abrir controle avançado de keyframes de opacidade e zoom para todos os clipes da linha do tempo',
              'Open advanced opacity & zoom keyframe controls for all timeline clips'
            )}
          >
            <Diamond className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>{tr('Keyframes (Todos)', 'Keyframes (All)')}</span>
            {countTotalKeyframes(project.clips) > 0 && (
              <span className="font-mono tabular-nums text-[10px] text-[#38BDF8]">
                {countTotalKeyframes(project.clips)}
              </span>
            )}
          </button>

          {onToggleAutoAudioFades && (
            <button
              type="button"
              onClick={() => onToggleAutoAudioFades(!(project.autoAudioFades !== false))}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-xs font-medium transition-colors whitespace-nowrap ${
                project.autoAudioFades !== false
                  ? 'bg-[#122620] hover:bg-[#18332B] border-[#34D399]/50 text-[#A7F3D0]'
                  : 'bg-[#22262E] hover:bg-[#2B303A] border-transparent text-[#9CA3AF]'
              }`}
              title={tr(
                'Ativar ou desativar fade-in e fade-out automáticos de áudio nas transições entre clipes',
                'Toggle automatic audio fade-in and fade-out across clip transitions'
              )}
            >
              <Volume2
                className={`w-3.5 h-3.5 ${
                  project.autoAudioFades !== false ? 'text-[#34D399]' : 'text-[#6B7280]'
                }`}
              />
              <span>
                {project.autoAudioFades !== false
                  ? tr('Fade Áudio Auto', 'Auto Audio Fade')
                  : tr('Fade Áudio Off', 'Audio Fade Off')}
              </span>
            </button>
          )}

          {selectedClip && (
            <>
              <button
                type="button"
                onClick={() => onMoveClipOrder(selectedClip.id, -1)}
                className="flex items-center gap-1 px-2 py-1.5 rounded bg-[#1E2128] hover:bg-[#282C35] text-xs text-[#CBD5E1] transition-colors whitespace-nowrap"
                title={tr('Mover clipe para trás', 'Move clip earlier')}
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                {tr('Mover -', 'Move -')}
              </button>
              <button
                type="button"
                onClick={() => onDuplicateClip(selectedClip.id)}
                className="p-1.5 rounded bg-[#1E2128] hover:bg-[#282C35] text-[#CBD5E1] transition-colors"
                title={tr('Duplicar clipe', 'Duplicate clip')}
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDeleteClip(selectedClip.id)}
                className="p-1.5 rounded bg-[#1E2128] hover:bg-[#3A1E22] text-[#F87171] transition-colors"
                title={tr('Remover clipe', 'Delete clip')}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPxPerSec((p) => Math.max(6, p - 10))}
            className="p-1 rounded text-[#9CA3AF] hover:text-white hover:bg-[#252830]"
            title={tr('Diminuir zoom da timeline', 'Zoom out timeline')}
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] font-mono tabular-nums text-[#8B929E] w-14 text-center">
            {pxPerSec}px/s
          </span>
          <button
            type="button"
            onClick={() => setPxPerSec((p) => Math.min(120, p + 10))}
            className="p-1 rounded text-[#9CA3AF] hover:text-white hover:bg-[#252830]"
            title={tr('Aumentar zoom da timeline', 'Zoom in timeline')}
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Quick Silence Shortcut Status Banner */}
      {quickSilenceBanner && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b text-xs ${
            quickSilenceBanner.type === 'success'
              ? 'bg-[#0F241D] border-[#1F4D3D] text-[#A7F3D0]'
              : quickSilenceBanner.type === 'error'
              ? 'bg-[#261417] border-[#4A2026] text-[#FCA5A5]'
              : 'bg-[#1D1B14] border-[#3F3319] text-[#FDE68A]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <AudioLines className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{quickSilenceBanner.text}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {quickSilenceBanner.type === 'success' && hasUndoSplits && (
              <button
                type="button"
                onClick={() => {
                  onUndoLastSplits();
                  setQuickSilenceBanner(null);
                }}
                className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#15352A] hover:bg-[#1B4537] border border-[#2C6B54] text-[11px] font-medium text-[#D1FAE5] transition-colors whitespace-nowrap"
              >
                <Undo2 className="w-3 h-3" />
                {tr('Desfazer Cortes', 'Undo Splits')}
              </button>
            )}
            <button
              type="button"
              onClick={handleToggleSilenceInspector}
              className="px-2 py-0.5 rounded bg-black/25 hover:bg-black/40 border border-white/10 text-[11px] font-medium transition-colors whitespace-nowrap"
            >
              {activeDrawer === 'silence'
                ? tr('Ocultar Painel', 'Hide Panel')
                : tr('Ajustar Limite', 'Adjust Threshold')}
            </button>
            <button
              type="button"
              onClick={() => setQuickSilenceBanner(null)}
              className="p-0.5 rounded hover:bg-black/30 opacity-80 hover:opacity-100"
              title={tr('Fechar aviso', 'Dismiss notice')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Selected Clip, Text or Subtitle Quick Inspector Strip */}
      {(selectedClip || selectedText || selectedSubtitle || activeDrawer === 'keyframes') && (
        <div className="border-b border-[#22252C] bg-[#131518]">
          {!selectedSubtitle && (selectedClip || selectedText) && (
          <div className="flex flex-wrap items-center gap-4 px-3 py-2 text-xs">
            {selectedClip && !selectedText && (
              <>
                <span className="font-medium text-[#ECEEF2] truncate max-w-[170px]">
                  {selectedClip.name}
                </span>
                <label className="flex items-center gap-2 text-[#9CA3AF]">
                  {tr('Duração (s):', 'Duration (s):')}
                  <input
                    type="number"
                    min={0.5}
                    max={3600}
                    step={0.5}
                    value={Number(selectedClip.duration.toFixed(1))}
                    onChange={(e) =>
                      onUpdateClip(selectedClip.id, {
                        duration: Math.max(0.5, Number(e.target.value) || 1),
                      })
                    }
                    className="w-16 px-2 py-0.5 rounded bg-[#1D2026] border border-[#2C313B] font-mono tabular-nums text-[#ECEEF2]"
                  />
                </label>

                <label className="flex items-center gap-2 text-[#9CA3AF]">
                  {tr('Velocidade:', 'Speed:')}
                  <select
                    value={selectedClip.speed}
                    onChange={(e) =>
                      onUpdateClip(selectedClip.id, {
                        speed: Number(e.target.value),
                        speedCurve: undefined,
                      })
                    }
                    className="px-2 py-0.5 rounded bg-[#1D2026] border border-[#2C313B] text-[#ECEEF2]"
                  >
                    <option value={0.5}>0.5x {tr('Lento', 'Slow')}</option>
                    <option value={1}>1.0x Normal</option>
                    <option value={1.5}>1.5x {tr('Rápido', 'Fast')}</option>
                    <option value={2}>2.0x {tr('Ágil', 'Turbo')}</option>
                  </select>
                </label>

                <button
                  type="button"
                  onClick={() => setActiveDrawer((d) => (d === 'speed' ? 'none' : 'speed'))}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-medium transition-colors whitespace-nowrap ${
                    activeDrawer === 'speed' || hasActiveSpeedRamp(selectedClip)
                      ? 'bg-[#2C2418] border-[#E58E26] text-[#FDE68A]'
                      : 'bg-[#1D2026] border-[#2C313B] text-[#CBD5E1] hover:border-[#424957]'
                  }`}
                  title="Abrir editor de curva de velocidade não linear (Speed Ramping)"
                >
                  <Gauge className="w-3.5 h-3.5 text-[#E58E26]" />
                  <span>Speed Ramp</span>
                  {hasActiveSpeedRamp(selectedClip) && (
                    <span className="text-[10px] font-mono text-[#E58E26]">Curva</span>
                  )}
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-[#8B929E] transition-transform ${
                      activeDrawer === 'speed' ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setKeyframeScopeHint('clip');
                    setActiveDrawer((d) => (d === 'keyframes' ? 'none' : 'keyframes'));
                  }}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-medium transition-colors whitespace-nowrap ${
                    activeDrawer === 'keyframes' || (selectedClip.keyframes?.length ?? 0) > 0
                      ? 'bg-[#2C2418] border-[#E58E26] text-[#FDE68A]'
                      : 'bg-[#1D2026] border-[#2C313B] text-[#CBD5E1] hover:border-[#424957]'
                  }`}
                  title="Animar opacidade, zoom e posição com marcadores na timeline"
                >
                  <Diamond className="w-3.5 h-3.5 text-[#E58E26]" />
                  <span>Keyframes</span>
                  {(selectedClip.keyframes?.length ?? 0) > 0 && (
                    <span className="text-[10px] font-mono tabular-nums text-[#E58E26]">
                      {selectedClip.keyframes?.length}
                    </span>
                  )}
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-[#8B929E] transition-transform ${
                      activeDrawer === 'keyframes' ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {/* Visual Transition Selector Trigger + Quick Select */}
                <div className="flex items-center gap-2">
                  <span className="text-[#9CA3AF]">{tr('Transição de Entrada:', 'In Transition:')}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveDrawer((d) => (d === 'transition' ? 'none' : 'transition'))
                    }
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-medium transition-colors whitespace-nowrap ${
                      activeDrawer === 'transition' || selectedClip.transitionIn !== 'none'
                        ? 'bg-[#222630] border-[#E58E26]/70 text-[#ECEEF2]'
                        : 'bg-[#1D2026] border-[#2C313B] text-[#CBD5E1] hover:border-[#424957]'
                    }`}
                  >
                    <Sparkles className="w-3 h-3 text-[#E58E26]" />
                    <span>{lang === 'en' ? activeTransitionMeta.labelEn : activeTransitionMeta.label}</span>
                    {selectedClip.transitionIn !== 'none' && (
                      <span className="font-mono tabular-nums text-[11px] text-[#E58E26]">
                        {selectedClip.transitionDuration.toFixed(1)}s
                      </span>
                    )}
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-[#8B929E] transition-transform ${
                        activeDrawer === 'transition' ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {selectedClip.transitionIn !== 'none' && (
                    <button
                      type="button"
                      onClick={() => onPreviewTransition(selectedClip.startTime)}
                      className="flex items-center gap-1 px-2 py-1 rounded bg-[#1E222A] hover:bg-[#E58E26] text-[#ECEEF2] hover:text-[#111214] text-[11px] font-medium transition-colors whitespace-nowrap"
                      title={tr('Reproduzir transição no monitor', 'Preview transition in monitor')}
                    >
                      <Play className="w-3 h-3 fill-current" />
                      {tr('Testar', 'Preview')}
                    </button>
                  )}

                  {prevClipForSelected && (
                    <button
                      type="button"
                      disabled={aiSuggestLoading}
                      onClick={handleAnalyzeTransitionWithAI}
                      className="flex items-center gap-1 px-2 py-1 rounded bg-[#1D2026] hover:bg-[#2A241A] border border-[#E58E26]/40 text-[#FDE68A] text-[11px] font-medium transition-colors disabled:opacity-50 whitespace-nowrap"
                      title={tr(
                        `Analisar ${prevClipForSelected.name} e ${selectedClip.name} com IA para sugerir a melhor transição`,
                        `Analyze ${prevClipForSelected.name} and ${selectedClip.name} with AI to suggest best transition`
                      )}
                    >
                      {aiSuggestLoading ? (
                        <Loader2 className="w-3 h-3 animate-spin text-[#E58E26]" />
                      ) : (
                        <Sparkles className="w-3 h-3 text-[#E58E26]" />
                      )}
                      {tr('Sugerir (IA)', 'Suggest (AI)')}
                    </button>
                  )}
                </div>

                {/* Audio Spectrum Visualizer Trigger */}
                <button
                  type="button"
                  onClick={() => setActiveDrawer((d) => (d === 'audio' ? 'none' : 'audio'))}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-medium transition-colors whitespace-nowrap ${
                    activeDrawer === 'audio' || selectedClip.highPassEnabled || (selectedClip.noiseReduction ?? 0) > 0
                      ? 'bg-[#172824] border-[#34D399]/70 text-[#ECEEF2]'
                      : 'bg-[#1D2026] border-[#2C313B] text-[#CBD5E1] hover:border-[#424957]'
                  }`}
                >
                  <Waves className="w-3.5 h-3.5 text-[#34D399]" />
                  <span>{tr('Espectro de Áudio', 'Audio Spectrum')}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-[#8B929E] transition-transform ${
                      activeDrawer === 'audio' ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {/* Keyframe-aware Opacity & Zoom Controls */}
                {(
                  [
                    {
                      prop: 'opacity' as const,
                      label: tr('Opacidade', 'Opacity'),
                      min: 0,
                      max: 1,
                      step: 0.01,
                      accent: '#38BDF8',
                    },
                    {
                      prop: 'scale' as const,
                      label: 'Zoom',
                      min: 0.7,
                      max: 2.0,
                      step: 0.01,
                      accent: '#E58E26',
                    },
                  ] as const
                ).map((ctrl) => {
                  const propKfs = getPropertyKeyframes(selectedClip, ctrl.prop);
                  const liveVal = evaluateKeyframeProperty(
                    selectedClip,
                    ctrl.prop,
                    selectedLocalTime
                  );
                  const hitAtPlayhead = propKfs.some(
                    (k) => Math.abs(k.timeOffset - selectedLocalTime) <= 0.08
                  );
                  return (
                    <div
                      key={ctrl.prop}
                      className={`flex items-center gap-1.5 px-2 py-1 rounded border text-[11px] transition-colors ${
                        propKfs.length > 0
                          ? 'bg-[#171B22] border-[#333B4A]'
                          : 'bg-[#15181E] border-[#262B34]'
                      }`}
                    >
                      <span className="text-[#9CA3AF] whitespace-nowrap">{ctrl.label}:</span>
                      <input
                        type="range"
                        min={ctrl.min}
                        max={ctrl.max}
                        step={ctrl.step}
                        value={liveVal}
                        onChange={(e) =>
                          handleQuickPropertySlider(ctrl.prop, Number(e.target.value))
                        }
                        className="w-16 studio-slider"
                        aria-label={ctrl.label}
                      />
                      <span
                        className="font-mono tabular-nums text-[11px] font-medium w-9 text-right"
                        style={{ color: propKfs.length > 0 ? ctrl.accent : '#ECEEF2' }}
                      >
                        {Math.round(liveVal * 100)}%
                      </span>
                      {propKfs.length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleJumpQuickKeyframe(ctrl.prop, -1)}
                          className="p-0.5 rounded text-[#8B929E] hover:text-white"
                          title={tr('Keyframe anterior', 'Previous keyframe')}
                        >
                          <ChevronLeft className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleToggleQuickKeyframe(ctrl.prop)}
                        style={
                          hitAtPlayhead
                            ? {
                                borderColor: ctrl.accent,
                                color: ctrl.accent,
                                backgroundColor: 'rgba(255,255,255,0.06)',
                              }
                            : undefined
                        }
                        className={`p-1 rounded border transition-colors ${
                          hitAtPlayhead
                            ? ''
                            : propKfs.length > 0
                            ? 'border-[#394150] text-[#CBD5E1] hover:text-white'
                            : 'border-[#2B303A] text-[#6B7280] hover:text-[#ECEEF2] hover:border-[#424957]'
                        }`}
                        title={
                          hitAtPlayhead
                            ? tr(
                                `Remover keyframe de ${ctrl.label} no cursor`,
                                `Remove ${ctrl.label} keyframe at playhead`
                              )
                            : tr(
                                `Marcar keyframe de ${ctrl.label} no cursor`,
                                `Add ${ctrl.label} keyframe at playhead`
                              )
                        }
                      >
                        <Diamond className={`w-2.5 h-2.5 ${hitAtPlayhead ? 'fill-current' : ''}`} />
                      </button>
                      {propKfs.length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleJumpQuickKeyframe(ctrl.prop, 1)}
                          className="p-0.5 rounded text-[#8B929E] hover:text-white"
                          title={tr('Próximo keyframe', 'Next keyframe')}
                        >
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}

                {selectedClip.multiCam && selectedClip.multiCam.angles.length > 0 && (() => {
                  const mc = selectedClip.multiCam;
                  const insideClip =
                    currentTime >= selectedClip.startTime &&
                    currentTime <= selectedClip.startTime + selectedClip.duration;
                  const localOffset = insideClip
                    ? Number((currentTime - selectedClip.startTime).toFixed(2))
                    : 0;
                  const resolved = resolveMultiCamSourceAtTime(selectedClip, localOffset);

                  const handleSwitchAngle = (angleIdx: number) => {
                    const nextAngles = mc.angles[angleIdx];
                    if (!nextAngles) return;
                    if (insideClip && localOffset > 0.12) {
                      const existing = (mc.angleSwitches || []).filter(
                        (sw) => Math.abs(sw.timeOffset - localOffset) > 0.15
                      );
                      existing.push({ timeOffset: localOffset, angleIndex: angleIdx });
                      existing.sort((a, b) => a.timeOffset - b.timeOffset);
                      onUpdateClip(selectedClip.id, {
                        multiCam: {
                          ...mc,
                          angleSwitches: existing,
                        },
                      });
                    } else {
                      onUpdateClip(selectedClip.id, {
                        multiCam: {
                          ...mc,
                          activeAngleIndex: angleIdx,
                        },
                      });
                    }
                  };

                  return (
                    <div className="flex flex-wrap items-center gap-1.5 pl-2 border-l border-[#262A34]">
                      <span className="flex items-center gap-1 text-[#38BDF8] font-medium whitespace-nowrap">
                        <Layers className="w-3.5 h-3.5" />
                        Multi-Cam:
                      </span>
                      {mc.angles.map((ang, idx) => {
                        const isActiveAngle = resolved.angleIndex === idx;
                        return (
                          <button
                            key={ang.id}
                            type="button"
                            onClick={() => handleSwitchAngle(idx)}
                            title={
                              insideClip && localOffset > 0.12
                                ? `Alternar para ${ang.label} a partir de ${localOffset.toFixed(1)}s`
                                : `Definir ${ang.label} como ângulo inicial`
                            }
                            className={`px-2 py-0.5 rounded border text-[11px] font-medium transition-colors whitespace-nowrap ${
                              isActiveAngle
                                ? 'bg-[#0F2536] border-[#38BDF8] text-[#E0F2FE]'
                                : 'bg-[#1D2026] border-[#2C313B] text-[#9CA3AF] hover:text-[#ECEEF2]'
                            }`}
                          >
                            {ang.label}
                          </button>
                        );
                      })}
                      {(mc.angleSwitches?.length ?? 0) > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateClip(selectedClip.id, {
                              multiCam: { ...mc, angleSwitches: [] },
                            })
                          }
                          className="text-[10px] text-[#8B929E] hover:text-[#F87171] px-1 whitespace-nowrap"
                          title="Limpar cortes de câmera no tempo"
                        >
                          Limpar ({mc.angleSwitches?.length ?? 0})
                        </button>
                      )}
                    </div>
                  );
                })()}
              </>
            )}

            {selectedText && (
              <>
                <span className="font-medium text-[#E58E26]">Legenda / Título:</span>
                <input
                  type="text"
                  value={selectedText.text}
                  onChange={(e) => onUpdateTextOverlay(selectedText.id, { text: e.target.value })}
                  className="px-2 py-0.5 rounded bg-[#1D2026] border border-[#2C313B] text-[#ECEEF2] w-44"
                />
                <select
                  value={selectedText.position}
                  onChange={(e) =>
                    onUpdateTextOverlay(selectedText.id, {
                      position: e.target.value as TextOverlayClip['position'],
                    })
                  }
                  className="px-2 py-0.5 rounded bg-[#1D2026] border border-[#2C313B] text-[#ECEEF2]"
                >
                  <option value="bottom-left">Inferior Esq.</option>
                  <option value="bottom-center">Inferior Centro</option>
                  <option value="center">Centro</option>
                  <option value="top-center">Superior</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteTextOverlay(selectedText.id);
                    setSelectedTextId(null);
                  }}
                  className="text-[#F87171] hover:underline ml-auto"
                >
                  Remover texto
                </button>
              </>
            )}
          </div>
          )}

          {/* Dedicated Subtitle Editor & Sync Drawer */}
          {selectedSubtitle && (
            <SubtitleEditorDrawer
              subtitle={selectedSubtitle}
              subtitleCount={subtitles.length}
              currentTime={currentTime}
              onUpdateSubtitle={onUpdateSubtitle}
              onApplyFooterToAll={(source) => {
                const effShape = resolveEffectiveFooterShape(source);
                const patch: Partial<SubtitleClip> = {
                  footerShape: effShape,
                  footerColor: source.footerColor,
                  footerAccentColor: source.footerAccentColor,
                  backgroundOpacity: source.backgroundOpacity,
                  footerRadius: resolveEffectiveFooterRadius(source, effShape, 24),
                  footerBlur: source.footerBlur ?? 0,
                  footerBorderMode: resolveEffectiveFooterBorderMode(source, effShape),
                  footerBorderColor: source.footerBorderColor,
                  footerBorderColor2: source.footerBorderColor2,
                  footerBorderWidth: source.footerBorderWidth ?? 2,
                };
                subtitles.forEach((item) => {
                  onUpdateSubtitle(item.id, patch);
                });
              }}
              onApplyAnimationToAll={(source) => {
                const patch: Partial<SubtitleClip> = {
                  animationIn: source.animationIn || 'none',
                  animationDuration: source.animationDuration ?? 0.35,
                  animationOut: resolveEffectiveOutAnimation(source),
                  animationOutDuration: source.animationOutDuration ?? 0.35,
                };
                subtitles.forEach((item) => {
                  onUpdateSubtitle(item.id, patch);
                });
              }}
              onPreviewAnimation={(sub) => {
                onPreviewTransition(Math.max(0, sub.startTime + 0.15));
              }}
              onPreviewExit={(sub) => {
                const outDur = sub.animationOutDuration ?? 0.35;
                const exitStart = Math.max(0, sub.startTime + sub.duration - outDur);
                onPreviewTransition(Math.max(0, exitStart - 0.15));
              }}
              onDeleteSubtitle={(id) => {
                onDeleteSubtitle(id);
                setSelectedSubtitleId(null);
              }}
              onAddNextSubtitle={(afterSub) => {
                const nextStart = Number((afterSub.startTime + afterSub.duration).toFixed(2));
                const newId = onAddSubtitle(nextStart);
                setSelectedSubtitleId(newId);
                onSeek(nextStart + 0.05);
              }}
              onSeek={onSeek}
              onClose={() => setSelectedSubtitleId(null)}
            />
          )}

          {/* Expandable Visual Transition Customizer Drawer */}
          {selectedClip && !selectedText && !selectedSubtitle && activeDrawer === 'transition' && (() => {
            const maxTransDur = Math.max(0.4, Math.min(3.0, Number((selectedClip.duration * 0.85).toFixed(1))));
            const customCfg: CustomTransitionConfig = selectedClip.transitionCustom || DEFAULT_CUSTOM_TRANSITION;
            const visibleOptions = TRANSITION_OPTIONS.filter(
              (o) => transitionCategory === 'all' || o.category === transitionCategory
            );
            const updateCustom = (patch: Partial<CustomTransitionConfig>) => {
              onUpdateClip(selectedClip.id, {
                transitionIn: 'custom',
                transitionCustom: { ...customCfg, ...patch },
              });
            };
            const applyTransitionToAllClips = () => {
              project.clips.forEach((c, idx) => {
                if (idx === 0 && c.id !== selectedClip.id) return;
                onUpdateClip(c.id, {
                  transitionIn: selectedClip.transitionIn,
                  transitionDuration: Math.min(
                    Math.max(0.2, Number((c.duration * 0.85).toFixed(1))),
                    selectedClip.transitionDuration
                  ),
                  transitionColor: selectedClip.transitionColor,
                  transitionIntensity: selectedClip.transitionIntensity,
                  transitionEasing: selectedClip.transitionEasing,
                  transitionDirection: selectedClip.transitionDirection,
                  transitionCustom: selectedClip.transitionCustom,
                });
              });
            };

            return (
            <div className="px-3 py-3 border-t border-[#1F2229] bg-[#101215] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <div>
                    <span className="text-xs font-semibold text-[#ECEEF2]">
                      {tr('Seletor de Transições Avançadas', 'Advanced Transitions & Customizer')}
                    </span>
                    <span className="text-[11px] text-[#8B929E] ml-2">
                      {tr('Entrada de', 'In for')} {selectedClip.name}
                    </span>
                  </div>

                  {/* Category Filter Bar */}
                  <div className="flex items-center bg-[#15181E] border border-[#252A34] rounded p-0.5 text-[11px]">
                    {(
                      [
                        { id: 'all', label: tr('Todas', 'All') },
                        { id: 'basic', label: tr('Básicas', 'Basic') },
                        { id: 'advanced', label: tr('Avançadas', 'Advanced') },
                        { id: 'custom', label: tr('Personalizada', 'Custom') },
                      ] as const
                    ).map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setTransitionCategory(cat.id)}
                        className={`px-2 py-0.5 rounded transition-colors whitespace-nowrap ${
                          transitionCategory === cat.id
                            ? 'bg-[#252A34] text-[#FDE68A] font-medium'
                            : 'text-[#8B929E] hover:text-[#ECEEF2]'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {project.clips.length > 1 && (
                    <button
                      type="button"
                      onClick={applyTransitionToAllClips}
                      className="px-2.5 py-1 rounded bg-[#181B22] hover:bg-[#232833] border border-[#2C313C] text-[11px] text-[#CBD5E1] transition-colors whitespace-nowrap"
                      title={tr('Aplicar esta transição e duração a todos os cortes da sequência', 'Apply this transition and duration to all cuts')}
                    >
                      {tr('Aplicar a todos', 'Apply to all')}
                    </button>
                  )}

                  {prevClipForSelected ? (
                    <button
                      type="button"
                      disabled={aiSuggestLoading}
                      onClick={handleAnalyzeTransitionWithAI}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#1C2027] hover:bg-[#2A241A] border border-[#E58E26]/50 text-xs font-medium text-[#FDE68A] transition-colors disabled:opacity-50 whitespace-nowrap"
                      title={tr(
                        'Comparar o final do clipe anterior com o início deste clipe via IA',
                        'Compare end of previous clip with start of this clip via AI'
                      )}
                    >
                      {aiSuggestLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E58E26]" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 text-[#E58E26]" />
                      )}
                      {aiSuggestLoading
                        ? tr('Analisando clipes adjacentes...', 'Analyzing adjacent clips...')
                        : tr('Sugerir Melhor Transição (IA)', 'Suggest Best Transition (AI)')}
                    </button>
                  ) : (
                    <span className="text-[11px] text-[#7B828F]">
                      {tr(
                        'Primeiro clipe · Selecione um corte entre dois clipes para sugestão por IA',
                        'First clip · Select a cut between two clips for AI suggestion'
                      )}
                    </span>
                  )}
                </div>
              </div>

              {/* Duration, Easing, Intensity, Direction & Color Controls */}
              {selectedClip.transitionIn !== 'none' && (
                <div className="p-2.5 rounded bg-[#14171C] border border-[#222630] flex flex-wrap items-center gap-x-5 gap-y-2.5">
                  {/* Duration Slider + Quick Steps */}
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#9CA3AF]">
                    <span className="font-medium text-[#CBD5E1]">{tr('Duração:', 'Duration:')}</span>
                    <input
                      type="range"
                      min={0.1}
                      max={maxTransDur}
                      step={0.1}
                      value={Math.min(maxTransDur, selectedClip.transitionDuration)}
                      onChange={(e) =>
                        onUpdateClip(selectedClip.id, {
                          transitionDuration: Number(e.target.value),
                        })
                      }
                      className="w-28 studio-slider"
                    />
                    <span className="font-mono tabular-nums text-[#E58E26] w-9">
                      {selectedClip.transitionDuration.toFixed(1)}s
                    </span>
                    <div className="flex items-center bg-[#101216] border border-[#252A34] rounded p-0.5 text-[10px] font-mono">
                      {[0.3, 0.5, 0.8, 1.2].map((presetSec) => {
                        const clamped = Math.min(maxTransDur, presetSec);
                        const activeDur = Math.abs(selectedClip.transitionDuration - clamped) < 0.05;
                        return (
                          <button
                            key={presetSec}
                            type="button"
                            onClick={() =>
                              onUpdateClip(selectedClip.id, { transitionDuration: clamped })
                            }
                            className={`px-1.5 py-0.5 rounded transition-colors ${
                              activeDur
                                ? 'bg-[#E58E26] text-[#111214] font-semibold'
                                : 'text-[#8B929E] hover:text-[#ECEEF2]'
                            }`}
                          >
                            {presetSec}s
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Easing Curve */}
                  <label className="flex items-center gap-1.5 text-xs text-[#9CA3AF]">
                    <span>{tr('Curva:', 'Easing:')}</span>
                    <select
                      value={selectedClip.transitionEasing || 'ease-in-out'}
                      onChange={(e) =>
                        onUpdateClip(selectedClip.id, {
                          transitionEasing: e.target.value as TransitionEasing,
                        })
                      }
                      className="px-2 py-1 rounded bg-[#101216] border border-[#2A2F3A] text-[11px] text-[#ECEEF2]"
                    >
                      <option value="ease-in-out">{tr('Suave (Cubic)', 'Smooth (Cubic)')}</option>
                      <option value="expo-out">{tr('Explosiva (Expo)', 'Punchy (Expo)')}</option>
                      <option value="snap-bounce">{tr('Elástica (Snap)', 'Snap Bounce')}</option>
                      <option value="linear">{tr('Linear', 'Linear')}</option>
                    </select>
                  </label>

                  {/* Intensity Slider */}
                  {activeTransitionMeta.supportsIntensity && (
                    <label className="flex items-center gap-2 text-xs text-[#9CA3AF]">
                      <span>{tr('Intensidade:', 'Intensity:')}</span>
                      <input
                        type="range"
                        min={0.25}
                        max={2.0}
                        step={0.05}
                        value={selectedClip.transitionIntensity ?? 1}
                        onChange={(e) =>
                          onUpdateClip(selectedClip.id, {
                            transitionIntensity: Number(e.target.value),
                          })
                        }
                        className="w-20 studio-slider"
                      />
                      <span className="font-mono tabular-nums text-[#ECEEF2] w-10">
                        {Math.round((selectedClip.transitionIntensity ?? 1) * 100)}%
                      </span>
                    </label>
                  )}

                  {/* Direction Selector */}
                  {activeTransitionMeta.supportsDirection && (
                    <div className="flex items-center gap-1.5 text-xs text-[#9CA3AF]">
                      <span>{tr('Direção:', 'Direction:')}</span>
                      <div className="flex items-center bg-[#101216] border border-[#252A34] rounded p-0.5 text-[10px]">
                        {(
                          [
                            { id: 'left', label: '←' },
                            { id: 'right', label: '→' },
                            { id: 'up', label: '↑' },
                            { id: 'down', label: '↓' },
                          ] as { id: TransitionDirection; label: string }[]
                        ).map((dir) => (
                          <button
                            key={dir.id}
                            type="button"
                            onClick={() =>
                              onUpdateClip(selectedClip.id, { transitionDirection: dir.id })
                            }
                            className={`px-1.5 py-0.5 rounded transition-colors ${
                              (selectedClip.transitionDirection || 'left') === dir.id
                                ? 'bg-[#252A34] text-[#FDE68A] font-semibold'
                                : 'text-[#8B929E] hover:text-[#ECEEF2]'
                            }`}
                          >
                            {dir.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Color Swatches + Picker */}
                  {activeTransitionMeta.supportsColor && (
                    <div className="flex items-center gap-2 text-xs text-[#9CA3AF]">
                      <span>{tr('Cor:', 'Color:')}</span>
                      <div className="flex items-center gap-1.5">
                        {DIP_COLOR_SWATCHES.map((sw) => {
                          const defaultHex = selectedClip.transitionIn === 'film-burn' ? '#FF6B1A' : '#FFFFFF';
                          const currentHex = (
                            selectedClip.transitionIn === 'custom'
                              ? customCfg.flashColor
                              : selectedClip.transitionColor || defaultHex
                          ).toUpperCase();
                          return (
                            <button
                              key={sw.hex}
                              type="button"
                              onClick={() => {
                                if (selectedClip.transitionIn === 'custom') {
                                  updateCustom({ flashColor: sw.hex });
                                } else {
                                  onUpdateClip(selectedClip.id, { transitionColor: sw.hex });
                                }
                              }}
                              title={sw.label}
                              className={`w-4 h-4 rounded-full border transition-transform ${
                                currentHex === sw.hex
                                  ? 'border-[#E58E26] scale-110'
                                  : 'border-[#3A404D]'
                              }`}
                              style={{ backgroundColor: sw.hex }}
                            />
                          );
                        })}
                        <input
                          type="color"
                          value={
                            selectedClip.transitionIn === 'custom'
                              ? customCfg.flashColor
                              : selectedClip.transitionColor ||
                                (selectedClip.transitionIn === 'film-burn' ? '#FF6B1A' : '#FFFFFF')
                          }
                          onChange={(e) => {
                            if (selectedClip.transitionIn === 'custom') {
                              updateCustom({ flashColor: e.target.value });
                            } else {
                              onUpdateClip(selectedClip.id, { transitionColor: e.target.value });
                            }
                          }}
                          aria-label={tr('Escolher cor da transição', 'Pick transition color')}
                          className="w-6 h-5 p-0 border border-[#2C313B] rounded bg-transparent cursor-pointer"
                        />
                      </div>
                    </div>
                  )}

                  {selectedClip.transitionIn !== 'custom' && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateClip(selectedClip.id, {
                          transitionIn: 'custom',
                          transitionCustom: presetToCustomConfig(selectedClip.transitionIn),
                        })
                      }
                      className="ml-auto px-2 py-1 rounded bg-[#1E222B] hover:bg-[#282D38] border border-[#323846] text-[11px] font-medium text-[#FDE68A] transition-colors whitespace-nowrap"
                    >
                      {tr('Personalizar Parâmetros', 'Customize Parameters')}
                    </button>
                  )}
                </div>
              )}

              {/* Custom Transition Multi-Axis Builder */}
              {selectedClip.transitionIn === 'custom' && (
                <div className="p-3 rounded bg-[#13161C] border border-[#E58E26]/40 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#FDE68A]">
                      {tr('Construtor de Transição Personalizada', 'Custom Transition Builder')}
                    </span>
                    <div className="flex items-center gap-1.5 text-[10px]">
                      <span className="text-[#8B929E]">{tr('Modelo base:', 'Template:')}</span>
                      {(
                        [
                          { id: 'cross-zoom', label: 'Cross Zoom' },
                          { id: 'glitch', label: 'Glitch' },
                          { id: 'whip-pan', label: 'Whip Pan' },
                          { id: 'spin-blur', label: 'Spin' },
                          { id: 'film-burn', label: 'Film Burn' },
                        ] as { id: TransitionType; label: string }[]
                      ).map((tpl) => (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() =>
                            onUpdateClip(selectedClip.id, {
                              transitionCustom: presetToCustomConfig(tpl.id),
                            })
                          }
                          className="px-1.5 py-0.5 rounded bg-[#1B1F28] hover:bg-[#272D39] border border-[#2E3442] text-[#CBD5E1]"
                        >
                          {tpl.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-[11px]">
                    <label className="space-y-1">
                      <div className="flex justify-between text-[#9CA3AF]">
                        <span>Zoom</span>
                        <span className="font-mono text-[#ECEEF2]">
                          {customCfg.zoomAmount >= 0 ? '+' : ''}
                          {Math.round(customCfg.zoomAmount * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-0.4}
                        max={1.2}
                        step={0.05}
                        value={customCfg.zoomAmount}
                        onChange={(e) => updateCustom({ zoomAmount: Number(e.target.value) })}
                        className="w-full studio-slider"
                      />
                    </label>

                    <label className="space-y-1">
                      <div className="flex justify-between text-[#9CA3AF]">
                        <span>{tr('Deslize X', 'Slide X')}</span>
                        <span className="font-mono text-[#ECEEF2]">
                          {Math.round(customCfg.slideX * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-1}
                        max={1}
                        step={0.05}
                        value={customCfg.slideX}
                        onChange={(e) => updateCustom({ slideX: Number(e.target.value) })}
                        className="w-full studio-slider"
                      />
                    </label>

                    <label className="space-y-1">
                      <div className="flex justify-between text-[#9CA3AF]">
                        <span>{tr('Deslize Y', 'Slide Y')}</span>
                        <span className="font-mono text-[#ECEEF2]">
                          {Math.round(customCfg.slideY * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-1}
                        max={1}
                        step={0.05}
                        value={customCfg.slideY}
                        onChange={(e) => updateCustom({ slideY: Number(e.target.value) })}
                        className="w-full studio-slider"
                      />
                    </label>

                    <label className="space-y-1">
                      <div className="flex justify-between text-[#9CA3AF]">
                        <span>{tr('Rotação', 'Rotation')}</span>
                        <span className="font-mono text-[#ECEEF2]">{customCfg.rotationDeg}°</span>
                      </div>
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        step={5}
                        value={customCfg.rotationDeg}
                        onChange={(e) => updateCustom({ rotationDeg: Number(e.target.value) })}
                        className="w-full studio-slider"
                      />
                    </label>

                    <label className="space-y-1">
                      <div className="flex justify-between text-[#9CA3AF]">
                        <span>Glitch RGB</span>
                        <span className="font-mono text-[#ECEEF2]">
                          {Math.round(customCfg.glitchAmount * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={customCfg.glitchAmount}
                        onChange={(e) => updateCustom({ glitchAmount: Number(e.target.value) })}
                        className="w-full studio-slider"
                      />
                    </label>

                    <label className="space-y-1">
                      <div className="flex justify-between text-[#9CA3AF]">
                        <span>{tr('Flash Luz', 'Light Flash')}</span>
                        <span className="font-mono text-[#ECEEF2]">
                          {Math.round(customCfg.flashOpacity * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={customCfg.flashOpacity}
                        onChange={(e) => updateCustom({ flashOpacity: Number(e.target.value) })}
                        className="w-full studio-slider"
                      />
                    </label>
                  </div>
                </div>
              )}

              {aiSuggestError && (
                <div className="px-3 py-2 rounded bg-[#2B1618] border border-[#7F1D1D] text-xs text-[#FCA5A5]">
                  {aiSuggestError}
                </div>
              )}

              {activeAiSuggestion && activeAiMeta && (
                <div className="p-2.5 rounded bg-[#14171D] border border-[#E58E26]/40 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    {/* Adjacent Boundary Frame Previews */}
                    <div className="flex items-center gap-1 shrink-0">
                      <img
                        src={activeAiSuggestion.prevFramePreviewUrl}
                        alt="Final do clipe anterior"
                        className="w-12 h-7 rounded object-cover border border-[#2C313C]"
                      />
                      <span className="text-[10px] text-[#E58E26] font-mono">→</span>
                      <img
                        src={activeAiSuggestion.nextFramePreviewUrl}
                        alt="Início do próximo clipe"
                        className="w-12 h-7 rounded object-cover border border-[#2C313C]"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-[#ECEEF2]">
                          {tr('Recomendado pela IA:', 'AI Recommended:')}{' '}
                          {lang === 'en' ? activeAiMeta.labelEn : activeAiMeta.label}
                        </span>
                        {activeAiSuggestion.transition !== 'none' && (
                          <span className="font-mono tabular-nums text-[#E58E26]">
                            {activeAiSuggestion.duration.toFixed(1)}s
                          </span>
                        )}
                        <span className="text-[11px] font-mono tabular-nums text-[#34D399]">
                          · {Math.round(activeAiSuggestion.confidence * 100)}% {tr('compatibilidade', 'match')}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#CBD5E1] mt-0.5 leading-snug">
                        {activeAiSuggestion.visualMatchSummaryPt} —{' '}
                        <span className="text-[#8B929E]">{activeAiSuggestion.reasonPt}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {selectedClip.transitionIn === activeAiSuggestion.transition &&
                    (activeAiSuggestion.transition === 'none' ||
                      Math.abs(selectedClip.transitionDuration - activeAiSuggestion.duration) < 0.05) ? (
                      <span className="flex items-center gap-1 text-xs font-medium text-[#34D399] whitespace-nowrap px-2">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {tr('Aplicada', 'Applied')}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={handleApplyAiSuggestion}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#E58E26] hover:bg-[#F09A32] text-[#111214] text-xs font-semibold transition-colors whitespace-nowrap"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        {tr('Aplicar Sugestão', 'Apply Suggestion')}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onPreviewTransition(selectedClip.startTime)}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#1E222A] hover:bg-[#2A2F3A] border border-[#2E3440] text-xs text-[#ECEEF2] transition-colors whitespace-nowrap"
                    >
                      <Play className="w-3 h-3 fill-current text-[#E58E26]" />
                      {tr('Testar', 'Preview')}
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
                {visibleOptions.map((opt) => {
                  const isActive = selectedClip.transitionIn === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        onUpdateClip(selectedClip.id, {
                          transitionIn: opt.id as TransitionType,
                          transitionDuration:
                            selectedClip.transitionDuration > 0 ? selectedClip.transitionDuration : 0.5,
                          transitionColor:
                            opt.id === 'dip-color'
                              ? selectedClip.transitionColor || '#FFFFFF'
                              : opt.id === 'film-burn'
                              ? selectedClip.transitionColor || '#FF6B1A'
                              : selectedClip.transitionColor,
                          transitionCustom:
                            opt.id === 'custom'
                              ? selectedClip.transitionCustom || presetToCustomConfig(selectedClip.transitionIn)
                              : selectedClip.transitionCustom,
                        });
                      }}
                      className={`p-2 rounded border text-left transition-colors ${
                        isActive
                          ? 'bg-[#232730] border-[#E58E26] text-[#ECEEF2]'
                          : 'bg-[#15171B] border-[#242830] text-[#CBD5E1] hover:border-[#3A404D]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-medium truncate">
                          {lang === 'en' ? opt.labelEn : opt.label}
                        </span>
                        {opt.category !== 'basic' && (
                          <span
                            className={`text-[9px] font-mono uppercase shrink-0 ${
                              opt.category === 'custom' ? 'text-[#38BDF8]' : 'text-[#E58E26]'
                            }`}
                          >
                            {opt.category === 'custom' ? 'PRO' : 'FX'}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-[#8B929E] line-clamp-2 mt-0.5 leading-snug">
                        {lang === 'en' ? opt.descriptionEn : opt.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
            );
          })()}

          {/* Expandable Audio Spectrum & Peak Visualizer Drawer */}
          {selectedClip && !selectedText && !selectedSubtitle && activeDrawer === 'audio' && (
            <AudioSpectrumPanel
              clip={selectedClip}
              clips={project.clips}
              autoAudioFades={project.autoAudioFades}
              audioTrack={project.audioClips.find((a) => a.kind !== 'sfx')}
              currentTime={currentTime}
              isPlaying={isPlaying}
              fps={project.fps}
              analyserNode={analyserNode}
              onUpdateClip={onUpdateClip}
              onUpdateAllClips={onUpdateAllClips}
              onToggleAutoAudioFades={onToggleAutoAudioFades}
              onSeek={onSeek}
            />
          )}

          {/* Expandable AI Scene Detection Drawer */}
          {selectedClip && !selectedText && !selectedSubtitle && activeDrawer === 'scenes' && (
            <SceneDetectionPanel
              clip={selectedClip}
              fps={project.fps}
              hasUndoSplits={hasUndoSplits}
              onApplySceneSplits={onApplySceneSplits}
              onUndoLastSplits={onUndoLastSplits}
              onCreateAndSelectDemoVideo={onCreateAndSelectDemoVideo}
              onSeek={onSeek}
            />
          )}

          {/* Expandable Speed Ramping Curve Editor Drawer */}
          {selectedClip && !selectedText && !selectedSubtitle && activeDrawer === 'speed' && (
            <SpeedRampEditor
              clip={selectedClip}
              currentTime={currentTime}
              onUpdateClip={onUpdateClip}
              onSeek={onSeek}
              onPreviewClip={onPreviewTransition}
            />
          )}

          {/* Expandable Smart Silence Removal Drawer */}
          {selectedClip && !selectedText && !selectedSubtitle && activeDrawer === 'silence' && (
            <SilenceRemovalPanel
              clip={selectedClip}
              currentTime={currentTime}
              fps={project.fps}
              hasUndoSplits={hasUndoSplits}
              onApplySilenceAction={onApplySilenceAction}
              onUndoLastSplits={onUndoLastSplits}
              onCreateAndSelectDemoVideo={(blobUrl, duration, name) =>
                onCreateAndSelectDemoVideo(
                  blobUrl,
                  duration,
                  name,
                  'Vídeo com pausas criado. Analisando trechos silenciosos...'
                )
              }
              onSeek={onSeek}
            />
          )}

          {/* Expandable Effect Keyframes Drawer (Supports Current Clip & All Clips) */}
          {!selectedText && !selectedSubtitle && activeDrawer === 'keyframes' && (
            <KeyframePanel
              key={keyframeScopeHint}
              clip={selectedClip}
              clips={project.clips}
              currentTime={currentTime}
              selectedKeyframeId={selectedKeyframeId}
              initialScope={keyframeScopeHint}
              onSelectKeyframe={setSelectedKeyframeId}
              onSelectClip={onSelectClip}
              onUpdateClip={onUpdateClip}
              onUpdateAllClips={onUpdateAllClips}
              onSeek={onSeek}
              onPreviewClip={onPreviewTransition}
            />
          )}
        </div>
      )}

      {/* Multi-Track Scrollable Workspace */}
      <div className="flex overflow-hidden">
        {/* Track Headers */}
        <div className="w-24 shrink-0 border-r border-[#22252C] bg-[#14161A] flex flex-col text-[11px] font-medium text-[#8B929E]">
          <div className="h-7 border-b border-[#22252C] px-2.5 flex items-center font-mono text-[10px]">
            TC
          </div>
          <div className="h-10 border-b border-[#22252C] px-2.5 flex items-center justify-between">
            <span className="text-[#38BDF8]">S1</span>
            <span className="text-[10px] text-[#6B7280]">{tr('Legendas', 'Subtitles')}</span>
          </div>
          <div className="h-10 border-b border-[#22252C] px-2.5 flex items-center justify-between">
            <span>V2</span>
            <span className="text-[10px] text-[#6B7280]">{tr('Títulos', 'Titles')}</span>
          </div>
          <div className="h-16 border-b border-[#22252C] px-2.5 flex items-center justify-between">
            <span className="text-[#ECEEF2]">V1</span>
            <span className="text-[10px] text-[#6B7280]">{tr('Vídeo', 'Video')}</span>
          </div>
          <div className="h-12 border-b border-[#22252C] px-2.5 flex items-center justify-between">
            <span>A1</span>
            <span className="text-[10px] text-[#6B7280]">{tr('Música', 'Music')}</span>
          </div>
          <div className="h-12 px-2.5 flex items-center justify-between">
            <span className="text-[#FDE68A]">A2</span>
            <span className="text-[10px] text-[#6B7280]">SFX</span>
          </div>
        </div>

        {/* Scrollable Ruler + Tracks */}
        <div
          ref={trackAreaRef}
          onScroll={() => setHoveredTransition(null)}
          className="flex-1 overflow-x-auto relative bg-[#101114] select-none"
        >
          <div style={{ width: trackWidth }} className="relative">
            {/* Timecode Ruler */}
            <div
              onPointerDown={handleRulerPointerDown}
              onPointerMove={handleRulerPointerMove}
              className="h-7 border-b border-[#22252C] bg-[#16181D] relative cursor-ew-resize"
            >
              {ticks.map((sec) => (
                <div
                  key={sec}
                  className="absolute top-0 bottom-0 border-l border-[#2B303A] pl-1 flex items-center text-[10px] font-mono tabular-nums text-[#7B828F]"
                  style={{ left: sec * pxPerSec }}
                >
                  {sec % labelStepSec === 0 ? formatTimecode(sec, project.fps).slice(3, 8) : ''}
                </div>
              ))}
            </div>

            {/* S1 Dedicated Subtitles Track (drag to move, edges to trim & sync) */}
            <div className="h-10 border-b border-[#1E2027] relative bg-[#0E1318]">
              {subtitles.map((sub) => {
                const isSel = selectedSubtitleId === sub.id;

                const startDragSubtitle = (
                  mode: 'move' | 'trim-left' | 'trim-right',
                  e: React.PointerEvent<HTMLDivElement>
                ) => {
                  e.stopPropagation();
                  setSelectedTextId(null);
                  setSelectedSubtitleId(sub.id);
                  e.currentTarget.setPointerCapture(e.pointerId);
                  const startX = e.clientX;
                  const origStart = sub.startTime;
                  const origDur = sub.duration;

                  const onMove = (moveEvt: PointerEvent) => {
                    const deltaSec = (moveEvt.clientX - startX) / pxPerSec;
                    if (mode === 'move') {
                      const nextStart = Math.max(0, Number((origStart + deltaSec).toFixed(2)));
                      onUpdateSubtitle(sub.id, { startTime: nextStart });
                    } else if (mode === 'trim-right') {
                      const nextDur = Math.max(0.4, Number((origDur + deltaSec).toFixed(2)));
                      onUpdateSubtitle(sub.id, { duration: nextDur });
                    } else {
                      const maxShift = origDur - 0.4;
                      const clampedDelta = Math.max(-origStart, Math.min(maxShift, deltaSec));
                      const nextStart = Math.max(0, Number((origStart + clampedDelta).toFixed(2)));
                      const nextDur = Math.max(0.4, Number((origDur - clampedDelta).toFixed(2)));
                      onUpdateSubtitle(sub.id, { startTime: nextStart, duration: nextDur });
                    }
                  };

                  const onUp = () => {
                    window.removeEventListener('pointermove', onMove);
                    window.removeEventListener('pointerup', onUp);
                  };
                  window.addEventListener('pointermove', onMove);
                  window.addEventListener('pointerup', onUp);
                };

                return (
                  <div
                    key={sub.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      setSelectedTextId(null);
                      setSelectedSubtitleId(sub.id);
                      const settleOffset = Math.min(sub.duration * 0.5, (sub.animationDuration ?? 0.35) + 0.08);
                      onSeek(sub.startTime + settleOffset);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedTextId(null);
                        setSelectedSubtitleId(sub.id);
                      }
                    }}
                    onPointerDown={(e) => startDragSubtitle('move', e)}
                    style={{
                      left: sub.startTime * pxPerSec,
                      width: Math.max(54, sub.duration * pxPerSec),
                    }}
                    title="Arraste para sincronizar ou ajuste as bordas para definir início e fim"
                    className={`group/sub absolute top-1.5 bottom-1.5 rounded px-2.5 flex items-center gap-1.5 text-left text-[11px] border cursor-grab active:cursor-grabbing transition-colors overflow-hidden ${
                      isSel
                        ? 'bg-[#123042] border-[#38BDF8] text-[#E0F2FE] ring-1 ring-[#38BDF8]/40'
                        : 'bg-[#13222D] border-[#244459] text-[#BAE6FD] hover:border-[#38BDF8]/70'
                    }`}
                  >
                    {/* Left Trim Handle */}
                    <div
                      onPointerDown={(e) => startDragSubtitle('trim-left', e)}
                      onClick={(e) => e.stopPropagation()}
                      title="Arrastar borda esquerda para sincronizar início"
                      className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-[#38BDF8]/60"
                    />
                    <Captions className="w-3 h-3 text-[#38BDF8] shrink-0" />
                    <span className="truncate flex-1">{sub.text || 'Legenda vazia'}</span>
                    {(() => {
                      const effShape = resolveEffectiveFooterShape(sub);
                      const shapeOption =
                        effShape !== 'none'
                          ? SUBTITLE_FOOTER_SHAPES.find((s) => s.id === effShape)
                          : undefined;
                      const animOpt =
                        sub.animationIn && sub.animationIn !== 'none'
                          ? SUBTITLE_ANIMATION_OPTIONS.find((a) => a.id === sub.animationIn)
                          : undefined;
                      const effOut = resolveEffectiveOutAnimation(sub);
                      const outOpt =
                        effOut !== 'none'
                          ? SUBTITLE_OUT_ANIMATION_OPTIONS.find((a) => a.id === effOut)
                          : undefined;
                      const shapeText = shapeOption
                        ? lang === 'en'
                          ? shapeOption.labelEn
                          : shapeOption.label
                        : '';
                      const animText = [animOpt?.shortTag, outOpt?.shortTag]
                        .filter(Boolean)
                        .join('→');
                      if (!shapeText && !animText) return null;
                      return (
                        <span className="hidden sm:inline text-[9px] text-[#93C5FD]/85 shrink-0 truncate max-w-[140px]">
                          {[shapeText, animText].filter(Boolean).join(' · ')}
                        </span>
                      );
                    })()}
                    <span className="font-mono tabular-nums text-[9px] text-[#7DD3FC] shrink-0">
                      {sub.duration.toFixed(1)}s
                    </span>
                    {/* Right Trim Handle */}
                    <div
                      onPointerDown={(e) => startDragSubtitle('trim-right', e)}
                      onClick={(e) => e.stopPropagation()}
                      title="Arrastar borda direita para ajustar duração"
                      className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-[#38BDF8]/60"
                    />
                  </div>
                );
              })}
            </div>

            {/* V2 Text Overlay Track */}
            <div className="h-10 border-b border-[#1E2027] relative bg-[#111317]">
              {project.textOverlays.map((txt) => {
                const isSel = selectedTextId === txt.id;
                return (
                  <button
                    key={txt.id}
                    type="button"
                    onClick={() => {
                      setSelectedSubtitleId(null);
                      setSelectedTextId(txt.id);
                    }}
                    style={{
                      left: txt.startTime * pxPerSec,
                      width: Math.max(48, txt.duration * pxPerSec),
                    }}
                    className={`absolute top-1.5 bottom-1.5 rounded px-2 text-left text-[11px] truncate border transition-colors ${
                      isSel
                        ? 'bg-[#2C2418] border-[#E58E26] text-[#FDE68A]'
                        : 'bg-[#1E222B] border-[#313847] text-[#CBD5E1] hover:border-[#4B5563]'
                    }`}
                  >
                    T: {txt.text}
                  </button>
                );
              })}
            </div>

            {/* V1 Primary Video Track */}
            <div className="h-16 border-b border-[#1E2027] relative bg-[#121418]">
              {project.clips.map((clip, idx) => {
                const isSelected = clip.id === selectedClipId;
                const hasCustomGrade = clip.grade.presetId !== 'rec709-natural';
                const transMeta = TRANSITION_OPTIONS.find((t) => t.id === clip.transitionIn);
                const hasTransition = clip.transitionIn !== 'none';
                const transWidthPx = hasTransition
                  ? Math.min(
                      clip.duration * pxPerSec * 0.65,
                      Math.max(24, clip.transitionDuration * pxPerSec)
                    )
                  : 0;

                const handleOpenClipTransition = (e: React.MouseEvent) => {
                  e.stopPropagation();
                  setSelectedTextId(null);
                  setSelectedSubtitleId(null);
                  onSelectClip(clip.id);
                  setActiveDrawer((prev) =>
                    isSelected && prev === 'transition' ? 'none' : 'transition'
                  );
                };

                const handleResizeTransitionStart = (e: React.PointerEvent<HTMLDivElement>) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setResizingTransClipId(clip.id);
                  const startX = e.clientX;
                  const startDur = clip.transitionDuration || 0.5;
                  const maxDur = Math.max(0.4, Math.min(3.0, Number((clip.duration * 0.85).toFixed(1))));

                  const onMove = (moveEvt: PointerEvent) => {
                    const deltaSec = (moveEvt.clientX - startX) / pxPerSec;
                    const nextDur = Math.max(
                      0.1,
                      Math.min(maxDur, Number((startDur + deltaSec).toFixed(1)))
                    );
                    onUpdateClip(clip.id, { transitionDuration: nextDur });
                  };

                  const onUp = () => {
                    setResizingTransClipId(null);
                    window.removeEventListener('pointermove', onMove);
                    window.removeEventListener('pointerup', onUp);
                  };

                  window.addEventListener('pointermove', onMove);
                  window.addEventListener('pointerup', onUp);
                };

                return (
                  <React.Fragment key={clip.id}>
                    <div
                      onClick={() => {
                        setSelectedTextId(null);
                        setSelectedSubtitleId(null);
                        onSelectClip(clip.id);
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedTextId(null);
                          setSelectedSubtitleId(null);
                          onSelectClip(clip.id);
                        }
                      }}
                      style={{
                        left: clip.startTime * pxPerSec,
                        width: Math.max(40, clip.duration * pxPerSec - 2),
                      }}
                      className={`group/clip absolute top-1.5 bottom-1.5 rounded overflow-hidden flex items-center gap-2 px-2 text-left border transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-[#E58E26] bg-[#22262E] ring-1 ring-[#E58E26]/40'
                          : 'border-[#2E3440] bg-[#1B1E25] hover:border-[#464E5E]'
                      }`}
                    >
                      {/* Visual Transition Span Overlay + Drag Resize Edge */}
                      {hasTransition && transWidthPx > 0 && (
                        <div
                          onClick={handleOpenClipTransition}
                          onMouseEnter={(e) => {
                            const r = e.currentTarget.getBoundingClientRect();
                            setHoveredTransition({
                              clipId: clip.id,
                              rect: { left: r.left, top: r.top, width: r.width },
                            });
                          }}
                          onMouseLeave={() => setHoveredTransition(null)}
                          style={{ width: transWidthPx }}
                          title={`Clique para editar: ${transMeta?.label} (${clip.transitionDuration.toFixed(1)}s). Arraste a borda direita para ajustar a duração.`}
                          className={`absolute left-0 top-0 bottom-0 z-20 transition-colors cursor-pointer flex flex-col justify-between p-1 ${
                            resizingTransClipId === clip.id
                              ? 'bg-[#E58E26]/35 border-r-2 border-[#E58E26]'
                              : 'bg-gradient-to-r from-[#E58E26]/30 via-[#E58E26]/15 to-transparent border-r border-[#E58E26]/60 hover:from-[#E58E26]/45'
                          }`}
                        >
                          {/* Diagonal ramp indicator */}
                          <svg
                            viewBox="0 0 100 100"
                            preserveAspectRatio="none"
                            className="absolute inset-0 w-full h-full opacity-35 pointer-events-none"
                          >
                            <polygon points="0,100 100,0 100,100" fill="none" />
                            <line
                              x1="0"
                              y1="100"
                              x2="100"
                              y2="0"
                              stroke="#E58E26"
                              strokeWidth="2"
                            />
                          </svg>

                          <span className="relative text-[9px] font-mono font-semibold text-[#FDE68A] truncate leading-none bg-[#111214]/75 px-1 py-0.5 rounded w-fit max-w-full">
                            {transMeta?.shortLabel} · {clip.transitionDuration.toFixed(1)}s
                          </span>

                          {/* Drag handle to resize transition duration directly on timeline */}
                          <div
                            onPointerDown={handleResizeTransitionStart}
                            onClick={(e) => e.stopPropagation()}
                            title="Arrastar para ajustar duração da transição"
                            className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-[#E58E26]/60"
                          />
                        </div>
                      )}

                      {clip.type === 'image' && (
                        <img
                          src={clip.src}
                          alt={clip.name}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded object-cover shrink-0 border border-black/40 relative z-10"
                        />
                      )}
                      <div className="min-w-0 flex-1 relative z-10">
                        <div className="text-[11px] font-medium text-[#ECEEF2] truncate">
                          {clip.name}
                        </div>
                        <div className="text-[10px] font-mono tabular-nums text-[#8B929E] truncate">
                          {clip.duration.toFixed(1)}s · {hasCustomGrade ? clip.grade.presetName : 'Original'}
                          {clip.multiCam ? ` · Multi-Cam (${clip.multiCam.angles.length} câms)` : ''}
                          {hasActiveSpeedRamp(clip) ? ' · Ramp' : ''}
                          {(clip.opacity ?? 1) < 0.995 &&
                          getPropertyKeyframes(clip, 'opacity').length === 0
                            ? ` · Opac ${Math.round((clip.opacity ?? 1) * 100)}%`
                            : ''}
                          {(clip.keyframes?.length ?? 0) > 0 ? ` · ${clip.keyframes?.length} ◆` : ''}
                          {clip.type === 'video' &&
                          (() => {
                            const af = resolveClipAudioFades(
                              project.clips,
                              idx,
                              project.autoAudioFades !== false,
                              project.autoAudioFadeDuration
                            );
                            return af.isEnabled
                              ? ` · Fade ${af.fadeInSec.toFixed(1)}/${af.fadeOutSec.toFixed(1)}s`
                              : '';
                          })()}
                        </div>
                      </div>

                      {/* Automatic Audio Transition Fade-In / Fade-Out Ramp Overlays (Video Clips) */}
                      {clip.type === 'video' &&
                        (() => {
                          const af = resolveClipAudioFades(
                            project.clips,
                            idx,
                            project.autoAudioFades !== false,
                            project.autoAudioFadeDuration
                          );
                          if (!af.isEnabled) return null;
                          const clipW = Math.max(40, clip.duration * pxPerSec - 2);
                          const inW = Math.min(clipW * 0.48, Math.max(8, af.fadeInSec * pxPerSec));
                          const outW = Math.min(clipW * 0.48, Math.max(8, af.fadeOutSec * pxPerSec));

                          const buildRampPoints = (isIn: boolean) => {
                            const pts: string[] = [];
                            for (let s = 0; s <= 10; s++) {
                              const u = s / 10;
                              const gain = evaluateFadeShape(isIn ? u : 1 - u, af.curve);
                              const x = (u * 100).toFixed(1);
                              const y = (100 - gain * 100).toFixed(1);
                              pts.push(`${x},${y}`);
                            }
                            return pts;
                          };

                          const inPts = buildRampPoints(true);
                          const outPts = buildRampPoints(false);

                          return (
                            <>
                              {af.fadeInSec > 0.005 && (
                                <svg
                                  viewBox="0 0 100 100"
                                  preserveAspectRatio="none"
                                  style={{ width: inW }}
                                  className="absolute left-0 top-0 bottom-0 h-full pointer-events-none z-10"
                                >
                                  <polygon
                                    points={`0,0 ${inPts.join(' ')} 100,0`}
                                    fill="rgba(16, 185, 129, 0.14)"
                                  />
                                  <polyline
                                    points={inPts.join(' ')}
                                    fill="none"
                                    stroke="#34D399"
                                    strokeOpacity={0.8}
                                    strokeWidth="1.5"
                                    vectorEffect="non-scaling-stroke"
                                  />
                                </svg>
                              )}
                              {af.fadeOutSec > 0.005 && (
                                <svg
                                  viewBox="0 0 100 100"
                                  preserveAspectRatio="none"
                                  style={{ width: outW }}
                                  className="absolute right-0 top-0 bottom-0 h-full pointer-events-none z-10"
                                >
                                  <polygon
                                    points={`0,0 ${outPts.join(' ')} 100,0`}
                                    fill="rgba(56, 189, 248, 0.14)"
                                  />
                                  <polyline
                                    points={outPts.join(' ')}
                                    fill="none"
                                    stroke="#38BDF8"
                                    strokeOpacity={0.8}
                                    strokeWidth="1.5"
                                    vectorEffect="non-scaling-stroke"
                                  />
                                </svg>
                              )}
                            </>
                          );
                        })()}

                      {/* Multi-Cam Angle Cut Ticks */}
                      {(clip.multiCam?.angleSwitches || []).map((sw, swIdx) => {
                        const clipW = Math.max(40, clip.duration * pxPerSec - 2);
                        const tickLeft = Math.max(4, Math.min(clipW - 4, sw.timeOffset * pxPerSec));
                        const angLabel =
                          clip.multiCam?.angles[sw.angleIndex]?.label || `Câm ${sw.angleIndex + 1}`;
                        return (
                          <div
                            key={`${sw.timeOffset}_${swIdx}`}
                            style={{ left: tickLeft }}
                            title={`Corte Multi-Cam para ${angLabel} em ${sw.timeOffset.toFixed(1)}s`}
                            className="absolute top-0 bottom-0 w-0.5 bg-[#38BDF8]/80 pointer-events-none z-20"
                          />
                        );
                      })}

                      {/* Opacity & Zoom Keyframe Curves Overlay */}
                      {(getPropertyKeyframes(clip, 'opacity').length >= 2 ||
                        getPropertyKeyframes(clip, 'scale').length >= 2) && (
                        <svg
                          viewBox="0 0 100 32"
                          preserveAspectRatio="none"
                          className="absolute inset-0 w-full h-full pointer-events-none z-10"
                        >
                          {getPropertyKeyframes(clip, 'opacity').length >= 2 && (() => {
                            const pts: string[] = [];
                            const safeDur = Math.max(0.2, clip.duration);
                            for (let i = 0; i <= 24; i++) {
                              const t = (i / 24) * safeDur;
                              const op = evaluateKeyframeProperty(clip, 'opacity', t);
                              const y = Math.max(3, Math.min(29, 29 - op * 24));
                              pts.push(`${((i / 24) * 100).toFixed(1)},${y.toFixed(1)}`);
                            }
                            const linePath = `M ${pts.join(' L ')}`;
                            const areaPath = `${linePath} L 100,32 L 0,32 Z`;
                            return (
                              <>
                                <path d={areaPath} fill="rgba(56, 189, 248, 0.08)" />
                                <path
                                  d={linePath}
                                  fill="none"
                                  stroke="#38BDF8"
                                  strokeOpacity={0.75}
                                  strokeWidth="1.4"
                                  vectorEffect="non-scaling-stroke"
                                />
                              </>
                            );
                          })()}
                          {getPropertyKeyframes(clip, 'scale').length >= 2 && (() => {
                            const pts: string[] = [];
                            const safeDur = Math.max(0.2, clip.duration);
                            for (let i = 0; i <= 24; i++) {
                              const t = (i / 24) * safeDur;
                              const sc = evaluateKeyframeProperty(clip, 'scale', t);
                              const norm = Math.max(0, Math.min(1, (sc - 0.7) / 1.3));
                              const y = Math.max(3, Math.min(29, 29 - norm * 24));
                              pts.push(`${((i / 24) * 100).toFixed(1)},${y.toFixed(1)}`);
                            }
                            return (
                              <path
                                d={`M ${pts.join(' L ')}`}
                                fill="none"
                                stroke="#E58E26"
                                strokeOpacity={0.8}
                                strokeWidth="1.4"
                                strokeDasharray="3 2"
                                vectorEffect="non-scaling-stroke"
                              />
                            );
                          })()}
                        </svg>
                      )}

                      {/* Speed Ramping Timeline Sparkline Overlay */}
                      {hasActiveSpeedRamp(clip) && clip.speedCurve && (
                        <svg
                          viewBox="0 0 100 24"
                          preserveAspectRatio="none"
                          className="absolute inset-x-0 bottom-0 h-5 w-full pointer-events-none z-10 opacity-75"
                        >
                          <path
                            d={(() => {
                              const pts: string[] = [];
                              for (let i = 0; i <= 20; i++) {
                                const t = i / 20;
                                const spd = evaluateSpeedAt(clip.speedCurve, t, clip.speed);
                                const y = Math.max(2, Math.min(22, 22 - ((spd - 0.25) / 3.75) * 19));
                                pts.push(`${(t * 100).toFixed(1)},${y.toFixed(1)}`);
                              }
                              return `M ${pts.join(' L ')}`;
                            })()}
                            fill="none"
                            stroke="#E58E26"
                            strokeWidth="1.6"
                          />
                        </svg>
                      )}

                      {/* Interactive Timeline Keyframe Markers (◆) */}
                      {(clip.keyframes || []).map((kf) => {
                        const meta = getPropertyMeta(kf.property);
                        const clipW = Math.max(40, clip.duration * pxPerSec - 2);
                        const leftPx = Math.max(6, Math.min(clipW - 6, kf.timeOffset * pxPerSec));
                        const isSelKf = isSelected && selectedKeyframeId === kf.id;
                        const laneClass =
                          kf.property === 'opacity' ? 'bottom-[15px]' : 'bottom-1';

                        return (
                          <button
                            key={kf.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedTextId(null);
                              setSelectedSubtitleId(null);
                              if (!isSelected) {
                                onSelectClip(clip.id);
                              }
                              setSelectedKeyframeId(kf.id);
                              setKeyframeScopeHint('clip');
                              setActiveDrawer('keyframes');
                              onSeek(clip.startTime + kf.timeOffset);
                            }}
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              const nextKfs = (clip.keyframes || []).filter((k) => k.id !== kf.id);
                              onUpdateClip(clip.id, { keyframes: nextKfs });
                              if (selectedKeyframeId === kf.id) {
                                setSelectedKeyframeId(nextKfs[0]?.id || null);
                              }
                            }}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              setSelectedTextId(null);
                              setSelectedSubtitleId(null);
                              if (!isSelected) {
                                onSelectClip(clip.id);
                              }
                              setSelectedKeyframeId(kf.id);
                              e.currentTarget.setPointerCapture(e.pointerId);
                              const startX = e.clientX;
                              const origOffset = kf.timeOffset;

                              const onMove = (moveEvt: PointerEvent) => {
                                const deltaSec = (moveEvt.clientX - startX) / pxPerSec;
                                const nextOffset = Number(
                                  Math.max(0, Math.min(clip.duration, origOffset + deltaSec)).toFixed(2)
                                );
                                const nextKfs = (clip.keyframes || [])
                                  .map((k) =>
                                    k.id === kf.id ? { ...k, timeOffset: nextOffset } : k
                                  )
                                  .sort((a, b) => a.timeOffset - b.timeOffset);
                                onUpdateClip(clip.id, { keyframes: nextKfs });
                                onSeek(clip.startTime + nextOffset);
                              };

                              const onUp = () => {
                                window.removeEventListener('pointermove', onMove);
                                window.removeEventListener('pointerup', onUp);
                              };
                              window.addEventListener('pointermove', onMove);
                              window.addEventListener('pointerup', onUp);
                            }}
                            style={{
                              left: leftPx,
                              borderColor: isSelKf ? '#FDE68A' : meta.color,
                              backgroundColor: isSelKf ? meta.color : '#111318',
                            }}
                            title={`Keyframe ${lang === 'en' ? meta.labelEn : meta.label}: ${meta.formatValue(kf.value)} (${kf.timeOffset.toFixed(2)}s) · ${tr('Arraste para mover · Duplo clique para remover', 'Drag to move · Double-click to remove')}`}
                            className={`absolute ${laneClass} -translate-x-1/2 w-2.5 h-2.5 rotate-45 border-[1.5px] z-20 cursor-grab active:cursor-grabbing transition-transform ${
                              isSelKf ? 'scale-125' : 'hover:scale-125'
                            }`}
                          />
                        );
                      })}
                    </div>

                    {/* Interactive Cut-Seam Transition Junction Handle between clips */}
                    {(idx > 0 || hasTransition) && (
                      <button
                        type="button"
                        onClick={handleOpenClipTransition}
                        onMouseEnter={(e) => {
                          const r = e.currentTarget.getBoundingClientRect();
                          setHoveredTransition({
                            clipId: clip.id,
                            rect: { left: r.left, top: r.top, width: r.width },
                          });
                        }}
                        onMouseLeave={() => setHoveredTransition(null)}
                        style={{ left: clip.startTime * pxPerSec }}
                        title={
                          hasTransition
                            ? `Editar transição: ${transMeta?.label} (${clip.transitionDuration.toFixed(1)}s)`
                            : 'Clique para adicionar transição entre clipes'
                        }
                        className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 z-30 flex items-center gap-1 rounded border transition-all whitespace-nowrap ${
                          hasTransition
                            ? isSelected && activeDrawer === 'transition'
                              ? 'px-1.5 py-0.5 bg-[#E58E26] border-[#FDE68A] text-[#111214] shadow-md'
                              : 'px-1.5 py-0.5 bg-[#1B1E25] border-[#E58E26] text-[#FDE68A] hover:bg-[#2A251B] shadow-md'
                            : 'p-1 bg-[#181A1F]/90 border-[#363C4A] text-[#8B929E] hover:text-[#ECEEF2] hover:border-[#E58E26] opacity-75 hover:opacity-100'
                        }`}
                      >
                        <Blend className="w-3 h-3 shrink-0" />
                        {hasTransition && (
                          <span className="text-[9px] font-mono tabular-nums font-semibold leading-none">
                            {clip.transitionDuration.toFixed(1)}s
                          </span>
                        )}
                      </button>
                    )}
                  </React.Fragment>
                );
              })}
            </div>

            {/* A1 Music Track + A2 Preloaded SFX Drag-and-Drop Track */}
            {(() => {
              const musicClips = project.audioClips.filter((a) => a.kind !== 'sfx');
              const sfxClips = project.audioClips.filter((a) => a.kind === 'sfx');

              const extractSfxId = (dt: DataTransfer): string | null => {
                const direct = dt.getData('application/x-aja-sfx');
                if (direct) return direct;
                const plain = dt.getData('text/plain');
                if (plain && plain.startsWith('aja-sfx:')) {
                  return plain.slice('aja-sfx:'.length);
                }
                return null;
              };

              const isSfxDrag = (dt: DataTransfer) =>
                Array.from(dt.types || []).some(
                  (t) => t === 'application/x-aja-sfx' || t === 'text/plain'
                );

              const calcDropTime = (e: React.DragEvent<HTMLDivElement>) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const rawSec = Math.max(0, (e.clientX - rect.left) / pxPerSec);
                // Soft snap within 0.18s to any video cut startTime
                for (const c of project.clips) {
                  if (Math.abs(rawSec - c.startTime) < 0.18) {
                    return Number(c.startTime.toFixed(2));
                  }
                }
                return Number(rawSec.toFixed(2));
              };

              const handleAudioLaneDragOver = (e: React.DragEvent<HTMLDivElement>) => {
                if (!onDropSfxClip || !isSfxDrag(e.dataTransfer)) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'copy';
                setSfxDropTimeSec(calcDropTime(e));
              };

              const handleAudioLaneDrop = (e: React.DragEvent<HTMLDivElement>) => {
                if (!onDropSfxClip) return;
                const sfxId = extractSfxId(e.dataTransfer);
                if (!sfxId) return;
                e.preventDefault();
                const dropSec = calcDropTime(e);
                setSfxDropTimeSec(null);
                onDropSfxClip(sfxId, dropSec);
              };

              const startDragSfxClip = (
                aud: AudioTrackClip,
                e: React.PointerEvent<HTMLDivElement>
              ) => {
                if (!onUpdateAudioClip) return;
                e.stopPropagation();
                setSelectedAudioId(aud.id);
                const startX = e.clientX;
                const origStart = aud.startTime;

                const onMove = (moveEvt: PointerEvent) => {
                  const deltaSec = (moveEvt.clientX - startX) / pxPerSec;
                  let nextStart = Math.max(0, Number((origStart + deltaSec).toFixed(2)));
                  for (const c of project.clips) {
                    if (Math.abs(nextStart - c.startTime) < 0.14) {
                      nextStart = Number(c.startTime.toFixed(2));
                      break;
                    }
                  }
                  onUpdateAudioClip(aud.id, { startTime: nextStart });
                };

                const onUp = () => {
                  window.removeEventListener('pointermove', onMove);
                  window.removeEventListener('pointerup', onUp);
                };

                window.addEventListener('pointermove', onMove);
                window.addEventListener('pointerup', onUp);
              };

              return (
                <>
                  {/* A1 Music Track */}
                  <div
                    onDragOver={handleAudioLaneDragOver}
                    onDragLeave={() => setSfxDropTimeSec(null)}
                    onDrop={handleAudioLaneDrop}
                    className="h-12 border-b border-[#1E2027] relative bg-[#101215]"
                  >
                    {musicClips.map((aud) => (
                      <div
                        key={aud.id}
                        style={{
                          left: aud.startTime * pxPerSec,
                          width: Math.max(60, aud.duration * pxPerSec),
                        }}
                        className="absolute top-1.5 bottom-1.5 rounded bg-[#142622] border border-[#1E473D] px-2 flex items-center justify-between gap-2 overflow-hidden"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Volume2 className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
                          <span className="text-[11px] text-[#A7F3D0] truncate">{aud.name}</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={aud.volume}
                          onChange={(e) => onUpdateAudioVolume(aud.id, Number(e.target.value))}
                          aria-label={tr('Volume da trilha sonora', 'Soundtrack volume')}
                          className="w-16 studio-slider shrink-0"
                        />
                      </div>
                    ))}
                  </div>

                  {/* A2 Sound Effects (SFX) Drag-and-Drop Track */}
                  <div
                    onDragOver={handleAudioLaneDragOver}
                    onDragLeave={() => setSfxDropTimeSec(null)}
                    onDrop={handleAudioLaneDrop}
                    className={`h-12 relative transition-colors ${
                      sfxDropTimeSec !== null
                        ? 'bg-[#1D1912] ring-1 ring-inset ring-[#E58E26]/60'
                        : 'bg-[#0E1014]'
                    }`}
                  >
                    {sfxClips.length === 0 && sfxDropTimeSec === null && (
                      <div className="absolute inset-0 flex items-center pl-4 pointer-events-none">
                        <span className="text-[11px] text-[#525A69] italic">
                          {tr(
                            'Arraste efeitos sonoros (transições, whooshes, cliques) da barra lateral para cá',
                            'Drag sound effects (transitions, whooshes, clicks) from the sidebar here'
                          )}
                        </span>
                      </div>
                    )}

                    {sfxClips.map((aud) => {
                      const isSel = selectedAudioId === aud.id;
                      const catStyle =
                        aud.sfxCategory === 'transitions'
                          ? isSel
                            ? 'bg-[#2E2212] border-[#E58E26] text-[#FDE68A]'
                            : 'bg-[#211A11] border-[#8A5A19] text-[#FCD34D] hover:border-[#E58E26]'
                          : aud.sfxCategory === 'whooshes'
                          ? isSel
                            ? 'bg-[#112A3A] border-[#38BDF8] text-[#E0F2FE]'
                            : 'bg-[#11202B] border-[#1F5673] text-[#BAE6FD] hover:border-[#38BDF8]'
                          : isSel
                          ? 'bg-[#122D25] border-[#34D399] text-[#D1FAE5]'
                          : 'bg-[#11221D] border-[#1E5947] text-[#A7F3D0] hover:border-[#34D399]';

                      return (
                        <div
                          key={aud.id}
                          onPointerDown={(e) => startDragSfxClip(aud, e)}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedAudioId(aud.id);
                          }}
                          style={{
                            left: aud.startTime * pxPerSec,
                            width: Math.max(68, aud.duration * pxPerSec),
                          }}
                          title={`${aud.name} · ${aud.startTime.toFixed(2)}s (${aud.duration.toFixed(1)}s) — ${tr('Arraste para mover', 'Drag to reposition')}`}
                          className={`group/sfx absolute top-1.5 bottom-1.5 rounded border px-1.5 flex items-center justify-between gap-1.5 cursor-grab active:cursor-grabbing overflow-hidden transition-colors ${catStyle}`}
                        >
                          <div className="flex items-center gap-1 min-w-0">
                            <Volume2 className="w-3 h-3 shrink-0 opacity-85" />
                            <span className="text-[10px] font-medium truncate">{aud.name}</span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {isSel && (
                              <input
                                type="range"
                                min={0}
                                max={1.5}
                                step={0.05}
                                value={aud.volume}
                                onPointerDown={(e) => e.stopPropagation()}
                                onChange={(e) => onUpdateAudioVolume(aud.id, Number(e.target.value))}
                                aria-label={tr('Volume do efeito sonoro', 'SFX volume')}
                                className="w-12 studio-slider"
                              />
                            )}
                            {onDeleteAudioClip && (
                              <button
                                type="button"
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteAudioClip(aud.id);
                                  if (selectedAudioId === aud.id) setSelectedAudioId(null);
                                }}
                                title={tr('Remover efeito sonoro', 'Remove sound effect')}
                                className="p-0.5 rounded opacity-60 group-hover/sfx:opacity-100 hover:bg-black/30 hover:text-[#FCA5A5] transition-opacity"
                              >
                                <Trash2 className="w-2.5 h-2.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {/* Live Drop Insertion Needle + Timecode Pill */}
                    {sfxDropTimeSec !== null && (
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-[#E58E26] pointer-events-none z-30"
                        style={{ left: sfxDropTimeSec * pxPerSec }}
                      >
                        <span className="absolute -top-5 -translate-x-1/2 px-1.5 py-0.5 rounded bg-[#E58E26] text-[#111214] font-mono text-[9px] font-bold whitespace-nowrap shadow">
                          {sfxDropTimeSec.toFixed(2)}s
                        </span>
                      </div>
                    )}
                  </div>
                </>
              );
            })()}

            {/* Playhead Needle */}
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-[#E58E26] pointer-events-none z-20"
              style={{ left: currentTime * pxPerSec }}
            >
              <div className="w-2.5 h-2.5 -ml-[4px] bg-[#E58E26] rotate-45 -mt-0.5 rounded-[1px]" />
            </div>
          </div>
        </div>
      </div>

      {hoveredTransition && !resizingTransClipId && hoveredClip && (
        <TransitionHoverPreview
          clip={hoveredClip}
          prevClip={hoveredPrevClip}
          anchorRect={hoveredTransition.rect}
        />
      )}
    </div>
  );
};

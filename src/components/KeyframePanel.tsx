import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CopyCheck,
  Diamond,
  Layers,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  EffectKeyframe,
  KeyframeEasing,
  KeyframeProperty,
  TimelineClip,
} from '../types/studio';
import {
  applyCustomEnvelopeToAllClips,
  applyKeyframePresetToAllClips,
  clearKeyframesAcrossClips,
  copyClipKeyframesToAllClips,
  countTotalKeyframes,
  evaluateKeyframeEasing,
  evaluateKeyframeProperty,
  getBasePropertyValue,
  getPropertyKeyframes,
  getPropertyMeta,
  KEYFRAME_EASINGS,
  KEYFRAME_PRESETS,
  KEYFRAME_PROPERTIES,
  removeKeyframesByProperty,
  upsertKeyframeAtTime,
} from '../engine/keyframes';
import { useLanguage } from '../i18n/LanguageContext';

interface KeyframePanelProps {
  clip: TimelineClip | null;
  clips: TimelineClip[];
  currentTime: number;
  selectedKeyframeId?: string | null;
  initialScope?: 'clip' | 'all';
  onSelectKeyframe?: (id: string | null) => void;
  onSelectClip?: (id: string) => void;
  onUpdateClip: (id: string, patch: Partial<TimelineClip>) => void;
  onUpdateAllClips?: (nextClips: TimelineClip[], toastMessage?: string) => void;
  onSeek: (time: number) => void;
  onPreviewClip: (clipStartTime: number) => void;
}

function buildEasingPreviewPath(easing: KeyframeEasing): string {
  const pts: string[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const y = 1 - evaluateKeyframeEasing(t, easing);
    pts.push(`${(2 + t * 20).toFixed(1)},${(2 + y * 10).toFixed(1)}`);
  }
  return `M ${pts.join(' L ')}`;
}

export const KeyframePanel: React.FC<KeyframePanelProps> = ({
  clip,
  clips,
  currentTime,
  selectedKeyframeId: controlledSelectedId,
  initialScope,
  onSelectKeyframe,
  onSelectClip,
  onUpdateClip,
  onUpdateAllClips,
  onSeek,
  onPreviewClip,
}) => {
  const { lang, tr } = useLanguage();
  const [scopeMode, setScopeMode] = useState<'clip' | 'all'>(
    initialScope || (clip ? 'clip' : 'all')
  );
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(null);

  // Batch envelope builder state for "Todos os Clipes"
  const [batchProp, setBatchProp] = useState<'opacity' | 'scale'>('scale');
  const [batchPoints, setBatchPoints] = useState<2 | 3>(2);
  const [batchStartVal, setBatchStartVal] = useState<number>(1.0);
  const [batchMidVal, setBatchMidVal] = useState<number>(1.25);
  const [batchEndVal, setBatchEndVal] = useState<number>(1.22);
  const [batchEasing, setBatchEasing] = useState<KeyframeEasing>('ease-in-out');

  const selectedKfId =
    controlledSelectedId !== undefined ? controlledSelectedId : internalSelectedId;
  const setSelectedKfId = (id: string | null) => {
    setInternalSelectedId(id);
    onSelectKeyframe?.(id);
  };

  const lanesWrapRef = useRef<HTMLDivElement>(null);
  const activeClip = clip || clips[0] || null;
  const keyframes = activeClip?.keyframes || [];
  const safeDuration = Math.max(0.2, activeClip?.duration || 1);

  const isInsideClip = activeClip
    ? currentTime >= activeClip.startTime &&
      currentTime <= activeClip.startTime + activeClip.duration
    : false;
  const localTime =
    activeClip && isInsideClip
      ? Number(
          Math.max(0, Math.min(activeClip.duration, currentTime - activeClip.startTime)).toFixed(2)
        )
      : 0;
  const playheadPct = Math.max(0, Math.min(100, (localTime / safeDuration) * 100));

  const selectedKf = useMemo(
    () => keyframes.find((k) => k.id === selectedKfId) || keyframes[0] || null,
    [keyframes, selectedKfId]
  );

  const totalAllKeyframes = useMemo(() => countTotalKeyframes(clips), [clips]);
  const totalOpacityKeyframes = useMemo(() => countTotalKeyframes(clips, 'opacity'), [clips]);
  const totalScaleKeyframes = useMemo(() => countTotalKeyframes(clips, 'scale'), [clips]);

  const commitBatchClips = (nextClips: TimelineClip[], toastMessage?: string) => {
    if (onUpdateAllClips) {
      onUpdateAllClips(nextClips, toastMessage);
      return;
    }
    nextClips.forEach((next) => {
      onUpdateClip(next.id, {
        keyframes: next.keyframes,
        opacity: next.opacity,
      });
    });
  };

  const commitKeyframes = (next: EffectKeyframe[], extraPatch?: Partial<TimelineClip>) => {
    if (!activeClip) return;
    onUpdateClip(activeClip.id, {
      ...extraPatch,
      keyframes: [...next].sort((a, b) => a.timeOffset - b.timeOffset),
    });
  };

  const handleToggleKeyframeAtPlayhead = (prop: KeyframeProperty) => {
    if (!activeClip) return;
    const existingHit = keyframes.find(
      (k) => k.property === prop && Math.abs(k.timeOffset - localTime) <= 0.08
    );
    if (existingHit) {
      const next = keyframes.filter((k) => k.id !== existingHit.id);
      commitKeyframes(next);
      if (selectedKfId === existingHit.id) {
        setSelectedKfId(next[0]?.id || null);
      }
      return;
    }

    const currentVal = evaluateKeyframeProperty(activeClip, prop, localTime);
    const { nextKeyframes, activeId } = upsertKeyframeAtTime(
      keyframes,
      prop,
      localTime,
      currentVal,
      'ease-in-out'
    );
    commitKeyframes(nextKeyframes);
    setSelectedKfId(activeId);
    if (!isInsideClip) {
      onSeek(activeClip.startTime + localTime);
    }
  };

  const handlePropertySliderChange = (prop: KeyframeProperty, value: number) => {
    if (!activeClip) return;
    const propKfs = keyframes.filter((k) => k.property === prop);
    const hitAtPlayhead = propKfs.find((k) => Math.abs(k.timeOffset - localTime) <= 0.08);

    if (propKfs.length > 0 || hitAtPlayhead) {
      const { nextKeyframes, activeId } = upsertKeyframeAtTime(
        keyframes,
        prop,
        localTime,
        value,
        hitAtPlayhead?.easing || 'ease-in-out'
      );
      commitKeyframes(nextKeyframes);
      setSelectedKfId(activeId);
      if (!isInsideClip) {
        onSeek(activeClip.startTime + localTime);
      }
      return;
    }

    if (prop === 'opacity') {
      onUpdateClip(activeClip.id, { opacity: value });
    } else if (prop === 'scale') {
      onUpdateClip(activeClip.id, { scale: value });
    } else if (prop === 'panX') {
      onUpdateClip(activeClip.id, { panX: value });
    } else if (prop === 'panY') {
      onUpdateClip(activeClip.id, { panY: value });
    }
  };

  const handleJumpKeyframe = (prop: KeyframeProperty, dir: -1 | 1) => {
    if (!activeClip) return;
    const propKfs = keyframes
      .filter((k) => k.property === prop)
      .sort((a, b) => a.timeOffset - b.timeOffset);
    if (propKfs.length === 0) return;

    const target =
      dir > 0
        ? propKfs.find((k) => k.timeOffset > localTime + 0.03) || propKfs[0]
        : [...propKfs].reverse().find((k) => k.timeOffset < localTime - 0.03) ||
          propKfs[propKfs.length - 1];

    setSelectedKfId(target.id);
    onSeek(activeClip.startTime + target.timeOffset);
  };

  const handleLaneScrubOrAdd = (
    e: React.PointerEvent<HTMLDivElement>,
    prop?: KeyframeProperty
  ) => {
    if (!activeClip) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / (rect.width || 1)));
    const nextLocal = Number((frac * safeDuration).toFixed(2));
    onSeek(activeClip.startTime + nextLocal);

    if (e.detail === 2 && prop) {
      const val = evaluateKeyframeProperty(activeClip, prop, nextLocal);
      const { nextKeyframes, activeId } = upsertKeyframeAtTime(
        keyframes,
        prop,
        nextLocal,
        val,
        'ease-in-out'
      );
      commitKeyframes(nextKeyframes);
      setSelectedKfId(activeId);
    }
  };

  const handleDragMarker = (kf: EffectKeyframe, e: React.PointerEvent<HTMLButtonElement>) => {
    if (!activeClip) return;
    e.stopPropagation();
    setSelectedKfId(kf.id);
    onSeek(activeClip.startTime + kf.timeOffset);
    const laneEl = e.currentTarget.parentElement;
    if (!laneEl) return;
    e.currentTarget.setPointerCapture(e.pointerId);

    const onMove = (moveEvt: PointerEvent) => {
      const rect = laneEl.getBoundingClientRect();
      const frac = Math.max(0, Math.min(1, (moveEvt.clientX - rect.left) / (rect.width || 1)));
      const nextTime = Number((frac * safeDuration).toFixed(2));
      const next = keyframes.map((k) =>
        k.id === kf.id ? { ...k, timeOffset: nextTime } : k
      );
      commitKeyframes(next);
      onSeek(activeClip.startTime + nextTime);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleSwitchBatchProp = (nextProp: 'opacity' | 'scale') => {
    setBatchProp(nextProp);
    if (nextProp === 'opacity') {
      setBatchStartVal(0);
      setBatchMidVal(1);
      setBatchEndVal(1);
    } else {
      setBatchStartVal(1.0);
      setBatchMidVal(1.25);
      setBatchEndVal(1.22);
    }
  };

  const selectedMeta = selectedKf ? getPropertyMeta(selectedKf.property) : null;
  const batchMeta = getPropertyMeta(batchProp);

  const batchPreviewPath = useMemo(() => {
    const pts: string[] = [];
    const mid = batchPoints === 3 ? batchMidVal : null;
    for (let i = 0; i <= 28; i++) {
      const frac = i / 28;
      let val = batchStartVal;
      if (mid !== null) {
        if (frac <= 0.5) {
          const t = evaluateKeyframeEasing(frac / 0.5, batchEasing);
          val = batchStartVal + (mid - batchStartVal) * t;
        } else {
          const t = evaluateKeyframeEasing((frac - 0.5) / 0.5, batchEasing);
          val = mid + (batchEndVal - mid) * t;
        }
      } else {
        const t = evaluateKeyframeEasing(frac, batchEasing);
        val = batchStartVal + (batchEndVal - batchStartVal) * t;
      }
      const normY = 1 - (val - batchMeta.min) / (batchMeta.max - batchMeta.min || 1);
      pts.push(`${(frac * 100).toFixed(1)},${Math.max(3, Math.min(29, 3 + normY * 26)).toFixed(1)}`);
    }
    return `M ${pts.join(' L ')}`;
  }, [batchPoints, batchStartVal, batchMidVal, batchEndVal, batchEasing, batchMeta]);

  return (
    <div className="px-3 py-3 border-t border-[#1F2229] bg-[#101215] space-y-3">
      {/* Header + Scope Toggle (Clipe Atual vs Todos os Clipes) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <Diamond className="w-4 h-4 text-[#E58E26] shrink-0" />
          <span className="text-xs font-semibold text-[#ECEEF2] whitespace-nowrap">
            {tr('Keyframes Avançados · Opacidade & Zoom', 'Advanced Keyframes · Opacity & Zoom')}
          </span>

          {/* Scope Segmented Tabs */}
          <div className="inline-flex rounded-md bg-[#16191F] border border-[#282D38] p-0.5 text-[11px]">
            <button
              type="button"
              disabled={!activeClip}
              onClick={() => setScopeMode('clip')}
              className={`px-2.5 py-0.5 rounded font-medium transition-colors whitespace-nowrap disabled:opacity-40 ${
                scopeMode === 'clip'
                  ? 'bg-[#2C2418] text-[#FDE68A]'
                  : 'text-[#9CA3AF] hover:text-[#ECEEF2]'
              }`}
            >
              {tr('Clipe Atual', 'Current Clip')}
              {activeClip ? ` (${keyframes.length})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setScopeMode('all')}
              className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded font-medium transition-colors whitespace-nowrap ${
                scopeMode === 'all'
                  ? 'bg-[#13222F] text-[#E0F2FE]'
                  : 'text-[#9CA3AF] hover:text-[#ECEEF2]'
              }`}
            >
              <Layers className="w-3 h-3 text-[#38BDF8]" />
              {tr(`Todos os Clipes (${clips.length})`, `All Clips (${clips.length})`)}
              <span className="font-mono tabular-nums text-[10px] text-[#38BDF8]">
                {totalAllKeyframes}◆
              </span>
            </button>
          </div>
        </div>

        {/* Clip-Specific Presets or Quick All-Clips Actions */}
        {scopeMode === 'clip' && activeClip ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {KEYFRAME_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  const built = preset.build(activeClip);
                  const touchedProps = new Set(built.map((k) => k.property));
                  const keptOthers = keyframes.filter((k) => !touchedProps.has(k.property));
                  const merged = [...keptOthers, ...built];
                  commitKeyframes(merged);
                  setSelectedKfId(built[0]?.id || null);
                  onSeek(activeClip.startTime + 0.02);
                }}
                title={lang === 'en' ? preset.descriptionEn : preset.description}
                className="px-2 py-1 rounded bg-[#181B21] hover:bg-[#232732] border border-[#2A2F3A] text-[11px] text-[#CBD5E1] hover:text-white transition-colors whitespace-nowrap"
              >
                {lang === 'en' ? preset.labelEn : preset.label}
              </button>
            ))}

            {clips.length > 1 && keyframes.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const propsToCopy: KeyframeProperty[] = ['opacity', 'scale', 'panX', 'panY'];
                  const nextClips = copyClipKeyframesToAllClips(
                    activeClip,
                    clips,
                    propsToCopy,
                    true
                  );
                  commitBatchClips(
                    nextClips,
                    tr(
                      `Keyframes de "${activeClip.name}" replicados em todos os ${clips.length} clipes.`,
                      `Keyframes from "${activeClip.name}" applied across all ${clips.length} clips.`
                    )
                  );
                }}
                className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#0E293A] hover:bg-[#13384F] border border-[#38BDF8]/50 text-[11px] font-medium text-[#BAE6FD] transition-colors whitespace-nowrap"
                title={tr(
                  'Copiar Opacidade, Zoom e Posição deste clipe para todos os clipes da linha do tempo (ajustando proporcionalmente à duração)',
                  'Copy Opacity, Zoom & Position from this clip to all timeline clips (scaled proportionally by duration)'
                )}
              >
                <CopyCheck className="w-3 h-3" />
                {tr('Aplicar em Todos', 'Apply to All')}
              </button>
            )}

            <button
              type="button"
              onClick={() => onPreviewClip(activeClip.startTime)}
              className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#E58E26] hover:bg-[#F09A32] text-[#111214] text-[11px] font-semibold transition-colors whitespace-nowrap"
              title={tr('Reproduzir clipe com animação no monitor', 'Preview animated clip in monitor')}
            >
              <Play className="w-3 h-3 fill-current" />
              {tr('Testar', 'Preview')}
            </button>

            {keyframes.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onUpdateClip(activeClip.id, { keyframes: [], opacity: 1 });
                  setSelectedKfId(null);
                }}
                className="flex items-center gap-1 px-2 py-1 rounded bg-[#181B21] hover:bg-[#3A1E22] border border-[#2A2F3A] text-[11px] text-[#9CA3AF] hover:text-[#FCA5A5] transition-colors whitespace-nowrap"
                title={tr('Remover todos os keyframes do clipe', 'Clear all keyframes on clip')}
              >
                <RotateCcw className="w-3 h-3" />
                {tr('Limpar', 'Clear')}
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            {totalOpacityKeyframes > 0 && (
              <button
                type="button"
                onClick={() =>
                  commitBatchClips(
                    clearKeyframesAcrossClips(clips, ['opacity']),
                    tr('Keyframes de opacidade removidos de todos os clipes.', 'Opacity keyframes cleared from all clips.')
                  )
                }
                className="flex items-center gap-1 px-2 py-1 rounded bg-[#181B21] hover:bg-[#2A2227] border border-[#2A2F3A] text-[11px] text-[#38BDF8] hover:text-[#BAE6FD] transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                {tr('Limpar Opacidade', 'Clear Opacity')} ({totalOpacityKeyframes})
              </button>
            )}
            {totalScaleKeyframes > 0 && (
              <button
                type="button"
                onClick={() =>
                  commitBatchClips(
                    clearKeyframesAcrossClips(clips, ['scale']),
                    tr('Keyframes de zoom removidos de todos os clipes.', 'Zoom keyframes cleared from all clips.')
                  )
                }
                className="flex items-center gap-1 px-2 py-1 rounded bg-[#181B21] hover:bg-[#2A2227] border border-[#2A2F3A] text-[11px] text-[#E58E26] hover:text-[#FDE68A] transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                {tr('Limpar Zoom', 'Clear Zoom')} ({totalScaleKeyframes})
              </button>
            )}
            {totalAllKeyframes > 0 && (
              <button
                type="button"
                onClick={() =>
                  commitBatchClips(
                    clearKeyframesAcrossClips(clips),
                    tr('Todos os keyframes removidos da linha do tempo.', 'All timeline keyframes cleared.')
                  )
                }
                className="flex items-center gap-1 px-2 py-1 rounded bg-[#181B21] hover:bg-[#3A1E22] border border-[#2A2F3A] text-[11px] text-[#9CA3AF] hover:text-[#FCA5A5] transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-3 h-3" />
                {tr('Limpar Tudo', 'Clear All')}
              </button>
            )}
          </div>
        )}
      </div>

      {/* MODE 1: CURRENT CLIP ADVANCED KEYFRAME EDITOR */}
      {scopeMode === 'clip' && activeClip && (
        <>
          {/* Quick Clip Switcher Strip so user can step across all clips seamlessly */}
          {clips.length > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#14161A] border border-[#222630] text-[11px]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[#8B929E] mr-1">{tr('Clipe:', 'Clip:')}</span>
                {clips.map((c, idx) => {
                  const isActive = c.id === activeClip.id;
                  const count = (c.keyframes || []).length;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        onSelectClip?.(c.id);
                        onSeek(c.startTime + 0.02);
                      }}
                      className={`flex items-center gap-1 px-2 py-0.5 rounded border transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-[#2C2418] border-[#E58E26] text-[#FDE68A]'
                          : 'bg-[#181B21] border-[#262B35] text-[#9CA3AF] hover:text-[#ECEEF2]'
                      }`}
                    >
                      <span className="font-mono tabular-nums text-[10px] opacity-75">
                        {idx + 1}.
                      </span>
                      <span className="truncate max-w-[110px]">{c.name}</span>
                      {count > 0 && (
                        <span className="font-mono tabular-nums text-[10px] text-[#38BDF8]">
                          {count}◆
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Quick Separate Copy Buttons for Opacity Only / Zoom Only */}
              <div className="flex items-center gap-1.5">
                {getPropertyKeyframes(activeClip, 'opacity').length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      commitBatchClips(
                        copyClipKeyframesToAllClips(activeClip, clips, ['opacity'], true),
                        tr('Curva de opacidade aplicada em todos os clipes.', 'Opacity curve applied to all clips.')
                      )
                    }
                    className="px-2 py-0.5 rounded bg-[#0E2430] hover:bg-[#143344] border border-[#38BDF8]/40 text-[10px] text-[#BAE6FD] whitespace-nowrap"
                  >
                    {tr('Opacidade → Todos', 'Opacity → All')}
                  </button>
                )}
                {getPropertyKeyframes(activeClip, 'scale').length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      commitBatchClips(
                        copyClipKeyframesToAllClips(activeClip, clips, ['scale'], true),
                        tr('Curva de zoom aplicada em todos os clipes.', 'Zoom curve applied to all clips.')
                      )
                    }
                    className="px-2 py-0.5 rounded bg-[#261D12] hover:bg-[#352717] border border-[#E58E26]/40 text-[10px] text-[#FDE68A] whitespace-nowrap"
                  >
                    {tr('Zoom → Todos', 'Zoom → All')}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Main 12-Col Layout: Property Lanes + Selected Marker Inspector */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
            {/* Keyframe Property Lanes */}
            <div
              ref={lanesWrapRef}
              className="lg:col-span-9 rounded border border-[#232730] bg-[#14161A] overflow-hidden flex flex-col"
            >
              {/* Mini Clip Time Ruler */}
              <div className="flex items-center border-b border-[#222630] bg-[#171A20]">
                <div className="w-60 shrink-0 px-2.5 py-1.5 text-[10px] font-mono tabular-nums text-[#8B929E] border-r border-[#222630] flex items-center justify-between">
                  <span>{tr('Propriedade', 'Property')}</span>
                  <span className="text-[#E58E26]">
                    {tr('Cursor:', 'Playhead:')} {localTime.toFixed(2)}s
                  </span>
                </div>
                <div
                  onPointerDown={(e) => handleLaneScrubOrAdd(e)}
                  onPointerMove={(e) => {
                    if (e.buttons === 1) handleLaneScrubOrAdd(e);
                  }}
                  className="flex-1 h-7 relative cursor-ew-resize select-none"
                  title={tr('Arraste para mover o cursor dentro do clipe', 'Drag to scrub inside clip')}
                >
                  {[0, 0.25, 0.5, 0.75, 1].map((frac) => (
                    <span
                      key={frac}
                      style={{ left: `${frac * 100}%` }}
                      className={`absolute top-1.5 text-[9px] font-mono tabular-nums text-[#6B7280] pointer-events-none ${
                        frac === 1
                          ? '-translate-x-full pr-1'
                          : frac === 0
                          ? 'pl-1'
                          : '-translate-x-1/2'
                      }`}
                    >
                      {(frac * safeDuration).toFixed(1)}s
                    </span>
                  ))}
                  <div
                    style={{ left: `${playheadPct}%` }}
                    className="absolute top-0 bottom-0 w-0.5 bg-[#E58E26] pointer-events-none"
                  />
                </div>
              </div>

              {/* 4 Property Tracks */}
              {KEYFRAME_PROPERTIES.map((meta) => {
                const propKfs = keyframes
                  .filter((k) => k.property === meta.id)
                  .sort((a, b) => a.timeOffset - b.timeOffset);
                const liveVal = evaluateKeyframeProperty(activeClip, meta.id, localTime);
                const hitAtPlayhead = propKfs.find(
                  (k) => Math.abs(k.timeOffset - localTime) <= 0.08
                );

                let curvePath = '';
                if (propKfs.length >= 2) {
                  const pts: string[] = [];
                  for (let i = 0; i <= 32; i++) {
                    const t = (i / 32) * safeDuration;
                    const val = evaluateKeyframeProperty(activeClip, meta.id, t);
                    const normY = 1 - (val - meta.min) / (meta.max - meta.min || 1);
                    pts.push(`${((i / 32) * 100).toFixed(1)},${(4 + normY * 24).toFixed(1)}`);
                  }
                  curvePath = `M ${pts.join(' L ')}`;
                }

                return (
                  <div
                    key={meta.id}
                    className="flex items-center border-b last:border-b-0 border-[#1D2028]"
                  >
                    {/* Left Property Controls */}
                    <div className="w-60 shrink-0 px-2.5 py-1.5 border-r border-[#222630] flex flex-col gap-1 bg-[#14161A]">
                      <div className="flex items-center justify-between gap-1 text-[11px]">
                        <span className="font-medium text-[#ECEEF2] truncate">
                          {lang === 'en' ? meta.labelEn : meta.label}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <span
                            className="font-mono tabular-nums text-[11px] font-semibold mr-0.5"
                            style={{ color: meta.color }}
                          >
                            {meta.formatValue(liveVal)}
                          </span>
                          <button
                            type="button"
                            disabled={propKfs.length === 0}
                            onClick={() => handleJumpKeyframe(meta.id, -1)}
                            className="p-0.5 rounded text-[#8B929E] hover:text-white disabled:opacity-30"
                            title={tr('Ir para marcador anterior', 'Go to previous keyframe')}
                          >
                            <ChevronLeft className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleKeyframeAtPlayhead(meta.id)}
                            className={`p-1 rounded border transition-colors ${
                              hitAtPlayhead
                                ? 'bg-[#2C2418] border-[#E58E26] text-[#E58E26]'
                                : 'bg-[#1A1D24] border-[#2C313B] text-[#8B929E] hover:text-white hover:border-[#E58E26]/60'
                            }`}
                            title={
                              hitAtPlayhead
                                ? tr('Remover marcador de keyframe no cursor', 'Remove keyframe at playhead')
                                : tr('Adicionar marcador de keyframe no cursor', 'Add keyframe at playhead')
                            }
                          >
                            <Diamond
                              className={`w-2.5 h-2.5 ${hitAtPlayhead ? 'fill-current' : ''}`}
                            />
                          </button>
                          <button
                            type="button"
                            disabled={propKfs.length === 0}
                            onClick={() => handleJumpKeyframe(meta.id, 1)}
                            className="p-0.5 rounded text-[#8B929E] hover:text-white disabled:opacity-30"
                            title={tr('Ir para próximo marcador', 'Go to next keyframe')}
                          >
                            <ChevronRight className="w-3 h-3" />
                          </button>
                          {propKfs.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const next = removeKeyframesByProperty(keyframes, meta.id);
                                commitKeyframes(
                                  next,
                                  meta.id === 'opacity' ? { opacity: 1 } : undefined
                                );
                                if (selectedKf?.property === meta.id) {
                                  setSelectedKfId(next[0]?.id || null);
                                }
                              }}
                              className="p-0.5 rounded text-[#8B929E] hover:text-[#FCA5A5]"
                              title={tr('Limpar keyframes desta propriedade', 'Clear keyframes for this property')}
                            >
                              <RotateCcw className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <input
                        type="range"
                        min={meta.min}
                        max={meta.max}
                        step={meta.step}
                        value={liveVal}
                        onChange={(e) =>
                          handlePropertySliderChange(meta.id, Number(e.target.value))
                        }
                        className="w-full studio-slider"
                        aria-label={meta.label}
                      />
                    </div>

                    {/* Right Mini-Timeline Lane with Draggable Diamond Markers */}
                    <div
                      onPointerDown={(e) => handleLaneScrubOrAdd(e, meta.id)}
                      title={tr(
                        'Clique para navegar · Duplo clique para criar marcador nesta propriedade',
                        'Click to scrub · Double-click to add keyframe on this property'
                      )}
                      className="flex-1 h-11 relative bg-[#0D0E11] cursor-crosshair overflow-hidden select-none"
                    >
                      <div className="absolute inset-x-0 top-1/2 border-t border-[#1D2028] pointer-events-none" />

                      {curvePath && (
                        <svg
                          viewBox="0 0 100 32"
                          preserveAspectRatio="none"
                          className="absolute inset-0 w-full h-full pointer-events-none opacity-65"
                        >
                          <path
                            d={curvePath}
                            fill="none"
                            stroke={meta.color}
                            strokeWidth="1.5"
                            vectorEffect="non-scaling-stroke"
                          />
                        </svg>
                      )}

                      <div
                        style={{ left: `${playheadPct}%` }}
                        className="absolute top-0 bottom-0 w-px bg-[#E58E26]/70 pointer-events-none z-10"
                      />

                      {propKfs.map((kf) => {
                        const leftPct = Math.max(
                          1.5,
                          Math.min(98.5, (kf.timeOffset / safeDuration) * 100)
                        );
                        const isSel = selectedKf?.id === kf.id;
                        return (
                          <button
                            key={kf.id}
                            type="button"
                            onPointerDown={(e) => handleDragMarker(kf, e)}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedKfId(kf.id);
                              onSeek(activeClip.startTime + kf.timeOffset);
                            }}
                            style={{
                              left: `${leftPct}%`,
                              borderColor: isSel ? '#FDE68A' : meta.color,
                              backgroundColor: isSel ? meta.color : '#171A21',
                            }}
                            title={`${meta.label}: ${meta.formatValue(kf.value)} em ${kf.timeOffset.toFixed(2)}s`}
                            className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 rotate-45 border-2 transition-transform cursor-grab active:cursor-grabbing z-20 ${
                              isSel ? 'scale-125 shadow-md' : 'hover:scale-110'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Selected Keyframe Marker Inspector (6 Interpolation Curves + Exact Timing/Value) */}
            <div className="lg:col-span-3 rounded border border-[#232730] bg-[#14161A] p-2.5 flex flex-col justify-between gap-2 text-xs">
              {selectedKf && selectedMeta ? (
                <>
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#ECEEF2] truncate">
                        {tr('Marcador', 'Keyframe')} ·{' '}
                        {lang === 'en' ? selectedMeta.labelEn : selectedMeta.label}
                      </span>
                      <span
                        className="font-mono tabular-nums text-[11px] font-semibold"
                        style={{ color: selectedMeta.color }}
                      >
                        {selectedMeta.formatValue(selectedKf.value)}
                      </span>
                    </div>

                    <label className="block space-y-1">
                      <div className="flex justify-between text-[11px] text-[#9CA3AF]">
                        <span>{tr('Tempo no Clipe (s)', 'Clip Offset (s)')}</span>
                        <span className="font-mono tabular-nums text-[#ECEEF2]">
                          {selectedKf.timeOffset.toFixed(2)}s
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={safeDuration}
                        step={0.02}
                        value={selectedKf.timeOffset}
                        onChange={(e) => {
                          const nextTime = Number(e.target.value);
                          commitKeyframes(
                            keyframes.map((k) =>
                              k.id === selectedKf.id ? { ...k, timeOffset: nextTime } : k
                            )
                          );
                          onSeek(activeClip.startTime + nextTime);
                        }}
                        className="w-full studio-slider"
                      />
                    </label>

                    <label className="block space-y-1">
                      <div className="flex justify-between text-[11px] text-[#9CA3AF]">
                        <span>{tr('Valor do Efeito', 'Effect Value')}</span>
                        <span className="font-mono tabular-nums text-[#ECEEF2]">
                          {selectedMeta.formatValue(selectedKf.value)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={selectedMeta.min}
                        max={selectedMeta.max}
                        step={selectedMeta.step}
                        value={selectedKf.value}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          commitKeyframes(
                            keyframes.map((k) =>
                              k.id === selectedKf.id ? { ...k, value: val } : k
                            )
                          );
                        }}
                        className="w-full studio-slider"
                      />
                    </label>

                    <div className="space-y-1">
                      <span className="text-[11px] text-[#9CA3AF]">
                        {tr('Curva de Interpolação', 'Easing Curve')}
                      </span>
                      <div className="grid grid-cols-3 gap-1">
                        {KEYFRAME_EASINGS.map((mode) => {
                          const active = (selectedKf.easing || 'ease-in-out') === mode.id;
                          return (
                            <button
                              key={mode.id}
                              type="button"
                              onClick={() =>
                                commitKeyframes(
                                  keyframes.map((k) =>
                                    k.id === selectedKf.id ? { ...k, easing: mode.id } : k
                                  )
                                )
                              }
                              title={lang === 'en' ? mode.labelEn : mode.label}
                              className={`flex items-center justify-center gap-1 px-1.5 py-1 rounded border text-[10px] transition-colors whitespace-nowrap ${
                                active
                                  ? 'bg-[#2C2418] border-[#E58E26] text-[#FDE68A]'
                                  : 'bg-[#191C23] border-[#292E39] text-[#9CA3AF] hover:text-white'
                              }`}
                            >
                              <svg viewBox="0 0 24 14" className="w-4 h-2.5 shrink-0" aria-hidden="true">
                                <path
                                  d={buildEasingPreviewPath(mode.id)}
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="1.6"
                                  strokeLinecap="round"
                                />
                              </svg>
                              <span>{mode.shortLabel}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1F232C]">
                    <span className="text-[10px] text-[#7B828F] font-mono tabular-nums">
                      Base:{' '}
                      {selectedMeta.formatValue(
                        getBasePropertyValue(activeClip, selectedKf.property)
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const next = keyframes.filter((k) => k.id !== selectedKf.id);
                        commitKeyframes(next);
                        setSelectedKfId(next[0]?.id || null);
                      }}
                      className="flex items-center gap-1 px-2 py-1 rounded bg-[#1E2128] hover:bg-[#3A1E22] text-[11px] text-[#F87171] transition-colors whitespace-nowrap"
                    >
                      <Trash2 className="w-3 h-3" />
                      {tr('Remover', 'Delete')}
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex flex-col justify-between h-full gap-2 text-[#8B929E]">
                  <div className="space-y-1.5">
                    <p className="font-medium text-[#ECEEF2]">
                      {tr('Nenhum marcador ativo', 'No active keyframe')}
                    </p>
                    <p className="text-[11px] leading-relaxed">
                      {tr(
                        'Clique no botão ◆ ao lado de Opacidade, Zoom ou Posição, dê um duplo clique em qualquer faixa ou aplique um preset acima.',
                        'Click ◆ next to Opacity, Zoom, or Position, double-click any lane, or pick a preset above.'
                      )}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleKeyframeAtPlayhead('opacity')}
                      className="flex items-center justify-center gap-1 px-2 py-1.5 rounded bg-[#1C2027] hover:bg-[#252A34] border border-[#2F3542] text-[10px] font-medium text-[#ECEEF2] transition-colors whitespace-nowrap"
                    >
                      <Diamond className="w-3 h-3 text-[#38BDF8]" />
                      {tr('+ Opacidade', '+ Opacity')}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleKeyframeAtPlayhead('scale')}
                      className="flex items-center justify-center gap-1 px-2 py-1.5 rounded bg-[#1C2027] hover:bg-[#252A34] border border-[#2F3542] text-[10px] font-medium text-[#ECEEF2] transition-colors whitespace-nowrap"
                    >
                      <Diamond className="w-3 h-3 text-[#E58E26]" />
                      {tr('+ Zoom', '+ Zoom')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* MODE 2: ALL CLIPS MASTER OPACITY & ZOOM KEYFRAME STUDIO */}
      {scopeMode === 'all' && (
        <div className="space-y-3">
          {/* Top Row: Batch Presets + Custom Envelope Builder */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            {/* Batch Presets Across Every Clip */}
            <div className="lg:col-span-5 rounded border border-[#232730] bg-[#14161A] p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#ECEEF2] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#E58E26]" />
                  {tr('Presets em Todos os Clipes', 'Presets Across All Clips')}
                </span>
                <span className="text-[10px] font-mono tabular-nums text-[#8B929E]">
                  {clips.length} {clips.length === 1 ? tr('clipe', 'clip') : tr('clipes', 'clips')}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {KEYFRAME_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={clips.length === 0}
                    onClick={() =>
                      commitBatchClips(
                        applyKeyframePresetToAllClips(clips, preset.id),
                        tr(
                          `Preset "${preset.label}" aplicado a todos os ${clips.length} clipes.`,
                          `"${preset.labelEn}" applied to all ${clips.length} clips.`
                        )
                      )
                    }
                    title={lang === 'en' ? preset.descriptionEn : preset.description}
                    className="px-2 py-1.5 rounded bg-[#181B22] hover:bg-[#222732] border border-[#292F3B] hover:border-[#3D4657] text-[11px] font-medium text-[#CBD5E1] hover:text-white text-left transition-colors disabled:opacity-40 whitespace-nowrap truncate"
                  >
                    {lang === 'en' ? preset.labelEn : preset.label}
                  </button>
                ))}

                <button
                  type="button"
                  disabled={clips.length === 0}
                  onClick={() =>
                    commitBatchClips(
                      applyKeyframePresetToAllClips(clips, 'alternating-zoom', {
                        alternatingZoom: true,
                      }),
                      tr(
                        'Zoom alternado (In ↔ Out) aplicado em todos os clipes da linha do tempo.',
                        'Alternating Zoom (In ↔ Out) applied across all timeline clips.'
                      )
                    )
                  }
                  title={tr(
                    'Alterna Zoom In nos clipes pares e Zoom Out nos ímpares automaticamente',
                    'Alternates Zoom In on even clips and Zoom Out on odd clips automatically'
                  )}
                  className="px-2 py-1.5 rounded bg-[#231C13] hover:bg-[#312518] border border-[#E58E26]/45 text-[11px] font-medium text-[#FDE68A] text-left transition-colors disabled:opacity-40 whitespace-nowrap truncate"
                >
                  {tr('Zoom Alternado', 'Alternating Zoom')}
                </button>
              </div>
            </div>

            {/* Custom Multi-Clip Opacity / Zoom Envelope Curve Builder */}
            <div className="lg:col-span-7 rounded border border-[#232730] bg-[#14161A] p-2.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[#ECEEF2]">
                    {tr('Curva Personalizada Global', 'Global Custom Curve')}
                  </span>
                  <div className="inline-flex rounded bg-[#191C22] border border-[#2B303B] p-0.5 text-[10px]">
                    <button
                      type="button"
                      onClick={() => handleSwitchBatchProp('opacity')}
                      className={`px-2 py-0.5 rounded font-medium transition-colors ${
                        batchProp === 'opacity'
                          ? 'bg-[#122736] text-[#38BDF8]'
                          : 'text-[#9CA3AF] hover:text-white'
                      }`}
                    >
                      {tr('Opacidade', 'Opacity')}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchBatchProp('scale')}
                      className={`px-2 py-0.5 rounded font-medium transition-colors ${
                        batchProp === 'scale'
                          ? 'bg-[#2C2114] text-[#E58E26]'
                          : 'text-[#9CA3AF] hover:text-white'
                      }`}
                    >
                      Zoom
                    </button>
                  </div>

                  <div className="inline-flex rounded bg-[#191C22] border border-[#2B303B] p-0.5 text-[10px]">
                    <button
                      type="button"
                      onClick={() => setBatchPoints(2)}
                      className={`px-2 py-0.5 rounded font-medium transition-colors ${
                        batchPoints === 2
                          ? 'bg-[#252A34] text-[#ECEEF2]'
                          : 'text-[#9CA3AF] hover:text-white'
                      }`}
                    >
                      {tr('2 Pontos', '2 Points')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setBatchPoints(3)}
                      className={`px-2 py-0.5 rounded font-medium transition-colors ${
                        batchPoints === 3
                          ? 'bg-[#252A34] text-[#ECEEF2]'
                          : 'text-[#9CA3AF] hover:text-white'
                      }`}
                    >
                      {tr('3 Pontos (Pico)', '3 Points (Peak)')}
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={clips.length === 0}
                  onClick={() => {
                    const nextClips = applyCustomEnvelopeToAllClips(
                      clips,
                      batchProp,
                      batchStartVal,
                      batchPoints === 3 ? batchMidVal : null,
                      batchEndVal,
                      batchEasing
                    );
                    commitBatchClips(
                      nextClips,
                      tr(
                        `Curva de ${batchProp === 'opacity' ? 'Opacidade' : 'Zoom'} aplicada a todos os ${clips.length} clipes.`,
                        `${batchProp === 'opacity' ? 'Opacity' : 'Zoom'} curve applied to all ${clips.length} clips.`
                      )
                    );
                  }}
                  className="flex items-center gap-1.5 px-3 py-1 rounded bg-[#E58E26] hover:bg-[#F09A32] text-[#111214] text-[11px] font-semibold transition-colors disabled:opacity-40 whitespace-nowrap"
                >
                  <CopyCheck className="w-3.5 h-3.5" />
                  {tr(`Aplicar em Todos (${clips.length})`, `Apply to All (${clips.length})`)}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center text-[11px]">
                {/* Value Sliders */}
                <div className="md:col-span-6 space-y-1.5">
                  <label className="flex items-center gap-2 text-[#9CA3AF]">
                    <span className="w-16 shrink-0">{tr('Início:', 'Start:')}</span>
                    <input
                      type="range"
                      min={batchMeta.min}
                      max={batchMeta.max}
                      step={batchMeta.step}
                      value={batchStartVal}
                      onChange={(e) => setBatchStartVal(Number(e.target.value))}
                      className="flex-1 studio-slider"
                    />
                    <span className="font-mono tabular-nums text-[#ECEEF2] w-10 text-right">
                      {batchMeta.formatValue(batchStartVal)}
                    </span>
                  </label>

                  {batchPoints === 3 && (
                    <label className="flex items-center gap-2 text-[#9CA3AF]">
                      <span className="w-16 shrink-0">{tr('Meio 50%:', 'Mid 50%:')}</span>
                      <input
                        type="range"
                        min={batchMeta.min}
                        max={batchMeta.max}
                        step={batchMeta.step}
                        value={batchMidVal}
                        onChange={(e) => setBatchMidVal(Number(e.target.value))}
                        className="flex-1 studio-slider"
                      />
                      <span className="font-mono tabular-nums text-[#ECEEF2] w-10 text-right">
                        {batchMeta.formatValue(batchMidVal)}
                      </span>
                    </label>
                  )}

                  <label className="flex items-center gap-2 text-[#9CA3AF]">
                    <span className="w-16 shrink-0">{tr('Fim:', 'End:')}</span>
                    <input
                      type="range"
                      min={batchMeta.min}
                      max={batchMeta.max}
                      step={batchMeta.step}
                      value={batchEndVal}
                      onChange={(e) => setBatchEndVal(Number(e.target.value))}
                      className="flex-1 studio-slider"
                    />
                    <span className="font-mono tabular-nums text-[#ECEEF2] w-10 text-right">
                      {batchMeta.formatValue(batchEndVal)}
                    </span>
                  </label>
                </div>

                {/* Live Curve Preview + 6 Easing Selectors */}
                <div className="md:col-span-6 flex items-center gap-2.5">
                  <svg
                    viewBox="0 0 100 32"
                    preserveAspectRatio="none"
                    className="w-24 h-12 rounded border border-[#242934] bg-[#0D0E11] shrink-0"
                  >
                    <line x1="0" y1="16" x2="100" y2="16" stroke="#1E222B" strokeWidth="1" />
                    <path
                      d={batchPreviewPath}
                      fill="none"
                      stroke={batchMeta.color}
                      strokeWidth="2"
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>

                  <div className="flex-1 grid grid-cols-3 gap-1">
                    {KEYFRAME_EASINGS.map((mode) => {
                      const active = batchEasing === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => setBatchEasing(mode.id)}
                          title={lang === 'en' ? mode.labelEn : mode.label}
                          className={`px-1.5 py-1 rounded border text-[10px] transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[#2C2418] border-[#E58E26] text-[#FDE68A]'
                              : 'bg-[#191C23] border-[#292E39] text-[#9CA3AF] hover:text-white'
                          }`}
                        >
                          {mode.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* All Clips Overview Matrix (Individual Sparklines + Quick Jump/Edit) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
            {clips.map((item, idx) => {
              const opKfs = getPropertyKeyframes(item, 'opacity');
              const scKfs = getPropertyKeyframes(item, 'scale');
              const itemDur = Math.max(0.2, item.duration);
              const isUnderCursor =
                currentTime >= item.startTime && currentTime <= item.startTime + item.duration;
              const isFocused = activeClip?.id === item.id;

              const opPts: string[] = [];
              const scPts: string[] = [];
              for (let i = 0; i <= 20; i++) {
                const t = (i / 20) * itemDur;
                const op = evaluateKeyframeProperty(item, 'opacity', t);
                const sc = evaluateKeyframeProperty(item, 'scale', t);
                opPts.push(`${((i / 20) * 100).toFixed(1)},${(28 - op * 24).toFixed(1)}`);
                const scNorm = Math.max(0, Math.min(1, (sc - 0.7) / 1.3));
                scPts.push(`${((i / 20) * 100).toFixed(1)},${(28 - scNorm * 24).toFixed(1)}`);
              }

              return (
                <div
                  key={item.id}
                  className={`rounded border p-2 bg-[#14161A] flex flex-col gap-1.5 transition-colors ${
                    isUnderCursor
                      ? 'border-[#E58E26]'
                      : isFocused
                      ? 'border-[#38BDF8]/70'
                      : 'border-[#232730] hover:border-[#343B48]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectClip?.(item.id);
                        onSeek(item.startTime + 0.02);
                        setScopeMode('clip');
                      }}
                      className="flex items-center gap-1.5 min-w-0 text-left hover:text-white text-[#ECEEF2] font-medium"
                      title={tr('Abrir editor detalhado deste clipe', 'Open detailed keyframe editor for this clip')}
                    >
                      <span className="font-mono tabular-nums text-[10px] text-[#8B929E]">
                        #{idx + 1}
                      </span>
                      <span className="truncate">{item.name}</span>
                    </button>
                    <span className="font-mono tabular-nums text-[10px] text-[#8B929E] shrink-0">
                      {item.duration.toFixed(1)}s
                    </span>
                  </div>

                  {/* Dual Curve Sparkline (Opacity = cyan, Zoom = amber dashed) */}
                  <svg
                    viewBox="0 0 100 32"
                    preserveAspectRatio="none"
                    onClick={() => {
                      onSelectClip?.(item.id);
                      onSeek(item.startTime + 0.02);
                    }}
                    className="w-full h-9 rounded bg-[#0D0E11] border border-[#1E222B] cursor-pointer"
                  >
                    <path
                      d={`M ${opPts.join(' L ')}`}
                      fill="none"
                      stroke="#38BDF8"
                      strokeOpacity={opKfs.length > 0 ? 0.95 : 0.35}
                      strokeWidth="1.5"
                      vectorEffect="non-scaling-stroke"
                    />
                    <path
                      d={`M ${scPts.join(' L ')}`}
                      fill="none"
                      stroke="#E58E26"
                      strokeOpacity={scKfs.length > 0 ? 0.95 : 0.35}
                      strokeWidth="1.5"
                      strokeDasharray={scKfs.length > 0 ? undefined : '2 2'}
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>

                  <div className="flex items-center justify-between gap-1 text-[10px]">
                    <div className="flex items-center gap-2 font-mono tabular-nums">
                      <span className={opKfs.length > 0 ? 'text-[#38BDF8]' : 'text-[#6B7280]'}>
                        Op {opKfs.length}◆
                      </span>
                      <span className={scKfs.length > 0 ? 'text-[#E58E26]' : 'text-[#6B7280]'}>
                        Zm {scKfs.length}◆
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectClip?.(item.id);
                          onSeek(item.startTime + 0.02);
                          setScopeMode('clip');
                        }}
                        className="px-1.5 py-0.5 rounded bg-[#1B1F27] hover:bg-[#252B36] text-[#CBD5E1]"
                      >
                        {tr('Editar', 'Edit')}
                      </button>
                      <button
                        type="button"
                        onClick={() => onPreviewClip(item.startTime)}
                        className="p-1 rounded bg-[#1B1F27] hover:bg-[#E58E26] text-[#CBD5E1] hover:text-[#111214] transition-colors"
                        title={tr('Reproduzir este clipe', 'Preview this clip')}
                      >
                        <Play className="w-2.5 h-2.5 fill-current" />
                      </button>
                      {(item.keyframes?.length ?? 0) > 0 && (
                        <button
                          type="button"
                          onClick={() => onUpdateClip(item.id, { keyframes: [], opacity: 1 })}
                          className="p-1 rounded bg-[#1B1F27] hover:bg-[#3A1E22] text-[#9CA3AF] hover:text-[#FCA5A5] transition-colors"
                          title={tr('Limpar keyframes deste clipe', 'Clear keyframes on this clip')}
                        >
                          <Trash2 className="w-2.5 h-2.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

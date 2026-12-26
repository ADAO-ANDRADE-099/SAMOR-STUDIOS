import React, { useState } from 'react';
import {
  Captions,
  ChevronDown,
  Clock,
  Plus,
  Trash2,
  ArrowRightToLine,
  ArrowLeftToLine,
  Shapes,
  Check,
  CopyCheck,
  X,
  Minus,
  Eye,
  Maximize2,
  ArrowUpFromLine,
  Waves,
  Play,
  EyeOff,
  ArrowLeft,
  ArrowRight,
  ArrowDownToLine,
  Minimize2,
} from 'lucide-react';
import type {
  SubtitleAnimationPreset,
  SubtitleClip,
  SubtitleFooterBorderMode,
  SubtitleFooterShape,
  SubtitleOutAnimationPreset,
  SubtitleStylePreset,
} from '../types/studio';
import {
  DUAL_TONE_BORDER_PRESETS,
  resolveEffectiveFooterBorderMode,
  resolveEffectiveFooterRadius,
  resolveEffectiveFooterShape,
  resolveEffectiveOutAnimation,
  SUBTITLE_ANIMATION_OPTIONS,
  SUBTITLE_FOOTER_SHAPES,
  SUBTITLE_OUT_ANIMATION_OPTIONS,
  SUBTITLE_STYLE_OPTIONS,
} from '../engine/subtitleRenderer';
import { useLanguage } from '../i18n/LanguageContext';

interface SubtitleEditorDrawerProps {
  subtitle: SubtitleClip;
  subtitleCount: number;
  currentTime: number;
  onUpdateSubtitle: (id: string, patch: Partial<SubtitleClip>) => void;
  onApplyFooterToAll?: (source: SubtitleClip) => void;
  onApplyAnimationToAll?: (source: SubtitleClip) => void;
  onPreviewAnimation?: (subtitle: SubtitleClip) => void;
  onPreviewExit?: (subtitle: SubtitleClip) => void;
  onDeleteSubtitle: (id: string) => void;
  onAddNextSubtitle: (afterSubtitle: SubtitleClip) => void;
  onSeek: (time: number) => void;
  onClose?: () => void;
}

const SUBTITLE_COLORS = ['#FFFFFF', '#FACC15', '#E58E26', '#67E8F9'];
const FOOTER_BG_SWATCHES = ['#0A0C10', '#111827', '#1E293B', '#31102F', '#064E3B', '#7C2D12'];
const FOOTER_ACCENT_SWATCHES = ['#38BDF8', '#E58E26', '#FACC15', '#F43F5E', '#10B981', '#FFFFFF'];

interface ShapeThumbProps {
  shape: SubtitleFooterShape;
  fillHex: string;
  accentHex: string;
  textHex: string;
  radiusPx: number;
  blurPx: number;
  borderMode: SubtitleFooterBorderMode;
  borderColor1: string;
  borderColor2: string;
}

const FooterShapeThumbnail: React.FC<ShapeThumbProps> = ({
  shape,
  fillHex,
  accentHex,
  textHex,
  radiusPx,
  blurPx,
  borderMode,
  borderColor1,
  borderColor2,
}) => {
  const gradId = `subBorderGrad_${shape}`;
  const svgRx = Math.max(0, Math.min(8, Math.round(radiusPx * 0.32)));
  const hasStroke = borderMode !== 'none';
  const strokePaint =
    borderMode === 'gradient' ? `url(#${gradId})` : borderColor1;
  const strokeWidth = hasStroke ? 1.35 : 0;

  return (
    <svg
      viewBox="0 0 96 42"
      className="w-full h-9 rounded bg-[#090B0E] border border-[#222731] overflow-hidden"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={borderColor1} />
          <stop offset="100%" stopColor={borderColor2} />
        </linearGradient>
      </defs>

      {/* Subtle 16:9 frame guide */}
      <rect x="0.5" y="0.5" width="95" height="41" rx="3" fill="#0B0E14" />
      <line x1="8" y1="8" x2="88" y2="8" stroke="#181C24" strokeWidth="1" />
      {blurPx > 0 && shape !== 'none' && (
        <ellipse cx="48" cy="28" rx="28" ry="8" fill="#38BDF8" opacity="0.16" />
      )}

      {shape === 'none' && (
        <>
          <line
            x1="22"
            y1="28"
            x2="74"
            y2="28"
            stroke={textHex}
            strokeWidth="2.5"
            strokeLinecap="round"
            opacity="0.85"
          />
          <line
            x1="31"
            y1="34"
            x2="65"
            y2="34"
            stroke={textHex}
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.6"
          />
        </>
      )}

      {shape === 'rounded-pill' && (
        <>
          <rect
            x="14"
            y="21"
            width="68"
            height="15"
            rx={svgRx}
            fill={fillHex}
            fillOpacity={blurPx > 0 ? 0.72 : 1}
            stroke={hasStroke ? strokePaint : '#2E3645'}
            strokeWidth={hasStroke ? strokeWidth : 0.8}
          />
          <line x1="25" y1="28.5" x2="71" y2="28.5" stroke={textHex} strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}

      {shape === 'full-banner' && (
        <>
          <rect
            x={svgRx > 0 ? 3 : 0}
            y="21"
            width={svgRx > 0 ? 90 : 96}
            height="16"
            rx={svgRx > 0 ? Math.min(7, svgRx) : 0}
            fill={fillHex}
            fillOpacity={blurPx > 0 ? 0.72 : 1}
            stroke={svgRx > 0 && hasStroke ? strokePaint : 'none'}
            strokeWidth={svgRx > 0 && hasStroke ? strokeWidth : 0}
          />
          {svgRx === 0 && (
            <rect
              x="0"
              y="21"
              width="96"
              height="2"
              fill={borderMode === 'gradient' ? `url(#${gradId})` : accentHex}
            />
          )}
          <line x1="22" y1="29.5" x2="74" y2="29.5" stroke={textHex} strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}

      {shape === 'angled-ribbon' && (
        <>
          <polygon
            points="18,21 82,21 76,36 12,36"
            fill={fillHex}
            fillOpacity={blurPx > 0 ? 0.72 : 1}
            stroke={hasStroke ? strokePaint : 'none'}
            strokeWidth={strokeWidth}
            strokeLinejoin={svgRx > 0 ? 'round' : 'miter'}
          />
          <polygon points="14,21 18,21 12,36 8,36" fill={accentHex} />
          <line x1="26" y1="28.5" x2="69" y2="28.5" stroke={textHex} strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}

      {shape === 'notched-tech' && (
        <>
          <polygon
            points="21,21 82,21 82,30 76,36 14,36 14,27"
            fill={fillHex}
            fillOpacity={blurPx > 0 ? 0.72 : 1}
            stroke={hasStroke ? strokePaint : accentHex}
            strokeWidth={hasStroke ? strokeWidth : 1.1}
          />
          <line x1="26" y1="28.5" x2="70" y2="28.5" stroke={textHex} strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}

      {shape === 'accent-bar' && (
        <>
          <rect
            x="14"
            y="21"
            width="68"
            height="15"
            rx={svgRx}
            fill={fillHex}
            fillOpacity={blurPx > 0 ? 0.72 : 1}
            stroke={hasStroke ? strokePaint : 'none'}
            strokeWidth={strokeWidth}
          />
          <path d="M14,23.5 Q14,21 16.5,21 L19,21 L19,36 L16.5,36 Q14,36 14,33.5 Z" fill={accentHex} />
          <line x1="26" y1="28.5" x2="72" y2="28.5" stroke={textHex} strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}

      {shape === 'speech-bubble' && (
        <>
          <path
            d="M16,19 H80 Q83,19 83,22 V30 Q83,33 80,33 H53 L48,38.5 L43,33 H16 Q13,33 13,30 V22 Q13,19 16,19 Z"
            fill={fillHex}
            fillOpacity={blurPx > 0 ? 0.72 : 1}
            stroke={hasStroke ? strokePaint : accentHex}
            strokeWidth={hasStroke ? strokeWidth : 1}
            strokeOpacity={hasStroke ? 0.95 : 0.7}
          />
          <line x1="25" y1="26" x2="71" y2="26" stroke={textHex} strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}

      {shape === 'gradient-fade' && (
        <>
          <defs>
            <linearGradient id="subThumbGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={fillHex} stopOpacity="0" />
              <stop offset="45%" stopColor={fillHex} stopOpacity="0.82" />
              <stop offset="100%" stopColor={fillHex} stopOpacity="0.98" />
            </linearGradient>
          </defs>
          <rect x="0" y="16" width="96" height="26" fill="url(#subThumbGrad)" />
          <rect
            x="30"
            y="22"
            width="36"
            height="1.6"
            rx="0.8"
            fill={borderMode === 'gradient' ? `url(#${gradId})` : accentHex}
            opacity="0.95"
          />
          <line x1="23" y1="30" x2="73" y2="30" stroke={textHex} strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
};

export const SubtitleEditorDrawer: React.FC<SubtitleEditorDrawerProps> = ({
  subtitle,
  subtitleCount,
  currentTime,
  onUpdateSubtitle,
  onApplyFooterToAll,
  onApplyAnimationToAll,
  onPreviewAnimation,
  onPreviewExit,
  onDeleteSubtitle,
  onAddNextSubtitle,
  onSeek,
  onClose,
}) => {
  const { tr, lang } = useLanguage();
  const [isFooterStyleOpen, setIsFooterStyleOpen] = useState(true);
  const effectiveShape = resolveEffectiveFooterShape(subtitle);
  const shapeMeta =
    SUBTITLE_FOOTER_SHAPES.find((s) => s.id === effectiveShape) || SUBTITLE_FOOTER_SHAPES[0];
  const activeFooterColor = subtitle.footerColor || shapeMeta.defaultFooterColor;
  const activeAccentColor = subtitle.footerAccentColor || shapeMeta.defaultAccentColor;
  const hasFooterShape = effectiveShape !== 'none';
  const activeRadius = resolveEffectiveFooterRadius(subtitle, effectiveShape, 24);
  const activeBlur = Math.max(0, Math.min(24, subtitle.footerBlur ?? 0));
  const activeBorderMode = resolveEffectiveFooterBorderMode(subtitle, effectiveShape);
  const activeBorderColor1 = subtitle.footerBorderColor || activeAccentColor || '#38BDF8';
  const activeBorderColor2 = subtitle.footerBorderColor2 || '#E58E26';
  const activeBorderWidth = Math.max(1, Math.min(6, subtitle.footerBorderWidth ?? 2));
  const activeAnimation: SubtitleAnimationPreset = subtitle.animationIn || 'none';
  const activeAnimationMeta =
    SUBTITLE_ANIMATION_OPTIONS.find((a) => a.id === activeAnimation) || SUBTITLE_ANIMATION_OPTIONS[0];
  const activeAnimDuration = subtitle.animationDuration ?? activeAnimationMeta.defaultDuration;

  const activeOutAnimation: SubtitleOutAnimationPreset = resolveEffectiveOutAnimation(subtitle);
  const activeOutMeta =
    SUBTITLE_OUT_ANIMATION_OPTIONS.find((a) => a.id === activeOutAnimation) ||
    SUBTITLE_OUT_ANIMATION_OPTIONS[0];
  const activeOutDuration = subtitle.animationOutDuration ?? activeOutMeta.defaultDuration;

  const renderAnimIcon = (id: SubtitleAnimationPreset) => {
    switch (id) {
      case 'none':
        return <Minus className="w-3.5 h-3.5" />;
      case 'fade-in':
        return <Eye className="w-3.5 h-3.5" />;
      case 'pop-up':
        return <Maximize2 className="w-3.5 h-3.5" />;
      case 'float-up':
        return <ArrowUpFromLine className="w-3.5 h-3.5" />;
      case 'drift-float':
        return <Waves className="w-3.5 h-3.5" />;
    }
  };

  const renderOutAnimIcon = (id: SubtitleOutAnimationPreset) => {
    switch (id) {
      case 'none':
        return <Minus className="w-3.5 h-3.5" />;
      case 'fade-out':
        return <EyeOff className="w-3.5 h-3.5" />;
      case 'slide-out-left':
        return <ArrowLeft className="w-3.5 h-3.5" />;
      case 'slide-out-right':
        return <ArrowRight className="w-3.5 h-3.5" />;
      case 'slide-out-down':
        return <ArrowDownToLine className="w-3.5 h-3.5" />;
      case 'pop-down':
        return <Minimize2 className="w-3.5 h-3.5" />;
    }
  };

  const handleSyncStartToPlayhead = () => {
    const end = subtitle.startTime + subtitle.duration;
    const nextStart = Number(Math.max(0, currentTime).toFixed(2));
    const nextDur = Math.max(0.5, Number((end - nextStart).toFixed(2)));
    onUpdateSubtitle(subtitle.id, {
      startTime: nextStart,
      duration: nextDur,
    });
  };

  const handleSyncEndToPlayhead = () => {
    const nextDur = Math.max(0.5, Number((currentTime - subtitle.startTime).toFixed(2)));
    onUpdateSubtitle(subtitle.id, { duration: nextDur });
  };

  const handleSelectFooterShape = (shapeId: SubtitleFooterShape) => {
    const preset = SUBTITLE_FOOTER_SHAPES.find((s) => s.id === shapeId);
    if (!preset) return;

    if (shapeId === 'none') {
      onUpdateSubtitle(subtitle.id, {
        footerShape: 'none',
        backgroundOpacity: 0,
      });
      return;
    }

    const nextOpacity =
      subtitle.backgroundOpacity < 0.12 ? preset.defaultBgOpacity : subtitle.backgroundOpacity;

    onUpdateSubtitle(subtitle.id, {
      footerShape: shapeId,
      backgroundOpacity: nextOpacity,
      footerColor: subtitle.footerColor || preset.defaultFooterColor,
      footerAccentColor: subtitle.footerAccentColor || preset.defaultAccentColor,
    });
  };

  return (
    <div className="px-3 py-3 border-t border-[#1F2229] bg-[#101215] space-y-3">
      {/* Header + Sync Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Captions className="w-4 h-4 text-[#38BDF8]" />
          <span className="text-xs font-semibold text-[#ECEEF2]">
            {tr('Editor & Sincronização de Legenda (S1)', 'Subtitle Editor & Sync (S1)')}
          </span>
          <button
            type="button"
            onClick={() => onSeek(subtitle.startTime + 0.05)}
            className="font-mono tabular-nums text-[11px] text-[#38BDF8] hover:underline"
            title={tr('Ir para o início desta legenda', 'Jump to start of subtitle')}
          >
            {subtitle.startTime.toFixed(2)}s → {(subtitle.startTime + subtitle.duration).toFixed(2)}s
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleSyncStartToPlayhead}
            className="flex items-center gap-1 px-2 py-1 rounded bg-[#181B21] hover:bg-[#222730] border border-[#2B303B] text-[11px] text-[#CBD5E1] hover:text-white transition-colors whitespace-nowrap"
            title={tr('Definir o início da legenda na posição atual do cursor', 'Set subtitle start to playhead')}
          >
            <ArrowLeftToLine className="w-3 h-3 text-[#38BDF8]" />
            {tr('Início no Cursor', 'Start at Playhead')}
          </button>

          <button
            type="button"
            onClick={handleSyncEndToPlayhead}
            className="flex items-center gap-1 px-2 py-1 rounded bg-[#181B21] hover:bg-[#222730] border border-[#2B303B] text-[11px] text-[#CBD5E1] hover:text-white transition-colors whitespace-nowrap"
            title={tr('Ajustar o término da legenda até a posição atual do cursor', 'Set subtitle end to playhead')}
          >
            <ArrowRightToLine className="w-3 h-3 text-[#38BDF8]" />
            {tr('Fim no Cursor', 'End at Playhead')}
          </button>

          <button
            type="button"
            onClick={() => onAddNextSubtitle(subtitle)}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#0E293A] hover:bg-[#13384F] border border-[#38BDF8]/50 text-[11px] font-medium text-[#BAE6FD] transition-colors whitespace-nowrap"
            title={tr('Criar próxima legenda imediatamente após esta', 'Create next subtitle right after this one')}
          >
            <Plus className="w-3 h-3" />
            {tr('Próxima em Sequência', 'Next in Sequence')}
          </button>

          <button
            type="button"
            onClick={() => onDeleteSubtitle(subtitle.id)}
            className="p-1.5 rounded bg-[#1E2128] hover:bg-[#3A1E22] text-[#F87171] transition-colors"
            title={tr('Remover legenda', 'Delete subtitle')}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded bg-[#181B21] hover:bg-[#232730] text-[#9CA3AF] hover:text-white transition-colors"
              title={tr('Fechar editor de legenda', 'Close subtitle editor')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Text + Timing + Simple Style Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        {/* Textarea */}
        <div className="lg:col-span-5 space-y-1.5">
          <label className="block text-[11px] text-[#9CA3AF]">
            {tr('Texto da Legenda (sobre o vídeo)', 'Subtitle Text (overlay)')}
          </label>
          <textarea
            rows={2}
            value={subtitle.text}
            onChange={(e) => onUpdateSubtitle(subtitle.id, { text: e.target.value })}
            placeholder={tr('Digite a fala ou legenda sincronizada...', 'Type synced speech or subtitle...')}
            className="w-full px-2.5 py-1.5 rounded bg-[#16191F] border border-[#2C313C] focus:border-[#38BDF8] text-xs text-[#ECEEF2] focus:outline-none resize-none"
          />
        </div>

        {/* Timing Inputs */}
        <div className="lg:col-span-3 grid grid-cols-2 gap-2 text-xs">
          <label className="space-y-1">
            <span className="flex items-center gap-1 text-[11px] text-[#9CA3AF]">
              <Clock className="w-3 h-3" />
              {tr('Início (s)', 'Start (s)')}
            </span>
            <input
              type="number"
              min={0}
              step={0.1}
              value={Number(subtitle.startTime.toFixed(2))}
              onChange={(e) =>
                onUpdateSubtitle(subtitle.id, {
                  startTime: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className="w-full px-2 py-1.5 rounded bg-[#16191F] border border-[#2C313C] font-mono tabular-nums text-[#ECEEF2] focus:outline-none focus:border-[#38BDF8]"
            />
          </label>

          <label className="space-y-1">
            <span className="text-[11px] text-[#9CA3AF] block">{tr('Duração (s)', 'Duration (s)')}</span>
            <input
              type="number"
              min={0.4}
              max={60}
              step={0.1}
              value={Number(subtitle.duration.toFixed(2))}
              onChange={(e) =>
                onUpdateSubtitle(subtitle.id, {
                  duration: Math.max(0.4, Number(e.target.value) || 1),
                })
              }
              className="w-full px-2 py-1.5 rounded bg-[#16191F] border border-[#2C313C] font-mono tabular-nums text-[#ECEEF2] focus:outline-none focus:border-[#38BDF8]"
            />
          </label>
        </div>

        {/* Text Style Options */}
        <div className="lg:col-span-4 grid grid-cols-2 gap-2 text-xs">
          <label className="space-y-1">
            <span className="text-[11px] text-[#9CA3AF] block">{tr('Tipografia', 'Typography')}</span>
            <select
              value={subtitle.style}
              onChange={(e) => {
                const nextStyle = e.target.value as SubtitleStylePreset;
                const opt = SUBTITLE_STYLE_OPTIONS.find((o) => o.id === nextStyle);
                const hasCustomShape =
                  subtitle.footerShape &&
                  subtitle.footerShape !== 'none' &&
                  subtitle.footerShape !== 'rounded-pill';

                onUpdateSubtitle(subtitle.id, {
                  style: nextStyle,
                  color: opt?.defaultColor || subtitle.color,
                  ...(hasCustomShape
                    ? {}
                    : {
                        backgroundOpacity: opt?.defaultBgOpacity ?? subtitle.backgroundOpacity,
                      }),
                });
              }}
              className="w-full px-2 py-1.5 rounded bg-[#16191F] border border-[#2C313C] text-[#ECEEF2] focus:outline-none focus:border-[#38BDF8]"
            >
              {SUBTITLE_STYLE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {lang === 'en' ? opt.labelEn : opt.label}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-1.5">
            <label className="space-y-1">
              <span className="text-[11px] text-[#9CA3AF] block">{tr('Posição', 'Position')}</span>
              <select
                value={subtitle.position}
                onChange={(e) =>
                  onUpdateSubtitle(subtitle.id, {
                    position: e.target.value as SubtitleClip['position'],
                  })
                }
                className="w-full px-1.5 py-1.5 rounded bg-[#16191F] border border-[#2C313C] text-[#ECEEF2] focus:outline-none focus:border-[#38BDF8]"
              >
                <option value="bottom">{tr('Rodapé', 'Bottom')}</option>
                <option value="middle">{tr('Centro', 'Center')}</option>
                <option value="top">{tr('Topo', 'Top')}</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] text-[#9CA3AF] block">{tr('Tamanho', 'Size')}</span>
              <select
                value={subtitle.fontSize}
                onChange={(e) =>
                  onUpdateSubtitle(subtitle.id, {
                    fontSize: e.target.value as SubtitleClip['fontSize'],
                  })
                }
                className="w-full px-1.5 py-1.5 rounded bg-[#16191F] border border-[#2C313C] text-[#ECEEF2] focus:outline-none focus:border-[#38BDF8]"
              >
                <option value="sm">{tr('Peq.', 'Sm')}</option>
                <option value="md">{tr('Méd.', 'Md')}</option>
                <option value="lg">{tr('Gde.', 'Lg')}</option>
              </select>
            </label>
          </div>

          <div className="col-span-2 flex items-center justify-between gap-3 pt-0.5">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-[#9CA3AF]">{tr('Cor do Texto:', 'Text Color:')}</span>
              {SUBTITLE_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onUpdateSubtitle(subtitle.id, { color: hex })}
                  aria-label={`${tr('Cor', 'Color')} ${hex}`}
                  className={`w-4 h-4 rounded-full border transition-transform ${
                    subtitle.color.toUpperCase() === hex
                      ? 'border-[#38BDF8] scale-110'
                      : 'border-[#3A404D]'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Dedicated Accordion Area: Footer Shapes & Style Options for Subtitles */}
      <div className="pt-2.5 border-t border-[#1D212A]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            aria-expanded={isFooterStyleOpen}
            aria-controls="subtitle-footer-style-accordion"
            onClick={() => setIsFooterStyleOpen((open) => !open)}
            className="group flex items-center gap-2 px-2 py-1 -ml-2 rounded-md hover:bg-[#171B22] transition-colors text-left"
          >
            <ChevronDown
              className={`w-3.5 h-3.5 text-[#8B929E] group-hover:text-[#ECEEF2] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                isFooterStyleOpen ? 'rotate-180 text-[#E58E26]' : 'rotate-0'
              }`}
            />
            <Shapes className="w-3.5 h-3.5 text-[#E58E26]" />
            <span className="text-xs font-semibold text-[#ECEEF2]">
              {tr('Formas e Estilo do Rodapé', 'Subtitle Footer Shapes & Style')}
            </span>
            <span className="text-[11px] font-medium text-[#38BDF8]">
              · {lang === 'en' ? shapeMeta.labelEn : shapeMeta.label}
            </span>
            {hasFooterShape && (
              <span className="inline-flex items-center gap-1.5 ml-1 text-[10px] font-mono tabular-nums text-[#8B929E]">
                <span
                  className="w-2.5 h-2.5 rounded-sm border border-white/20 shrink-0"
                  style={{
                    background:
                      activeBorderMode === 'gradient'
                        ? `linear-gradient(135deg, ${activeBorderColor1}, ${activeBorderColor2})`
                        : activeFooterColor,
                  }}
                />
                <span>{activeRadius}px</span>
                {activeBlur > 0 && <span>· Blur {activeBlur}</span>}
              </span>
            )}
          </button>

          <div className="flex items-center gap-2">
            {subtitle.position !== 'bottom' && (
              <button
                type="button"
                onClick={() => onUpdateSubtitle(subtitle.id, { position: 'bottom' })}
                className="px-2 py-1 rounded bg-[#181B21] hover:bg-[#222730] border border-[#2B303B] text-[10px] text-[#CBD5E1] transition-colors"
              >
                {tr('Mover para Rodapé', 'Snap to Bottom')}
              </button>
            )}
            {onApplyFooterToAll && subtitleCount > 1 && (
              <button
                type="button"
                onClick={() => onApplyFooterToAll(subtitle)}
                className="flex items-center gap-1 px-2 py-1 rounded bg-[#1C1812] hover:bg-[#292116] border border-[#E58E26]/40 text-[10px] font-medium text-[#FCD34D] transition-colors whitespace-nowrap"
                title={tr(
                  'Copiar esta forma e cores de rodapé para todas as legendas da linha do tempo',
                  'Copy this footer shape and colors to all subtitles on the timeline'
                )}
              >
                <CopyCheck className="w-3 h-3" />
                {tr('Aplicar Forma em Todas', 'Apply Shape to All')}
              </button>
            )}
          </div>
        </div>

        {/* Smooth CSS Grid Accordion Wrapper */}
        <div
          id="subtitle-footer-style-accordion"
          aria-hidden={!isFooterStyleOpen}
          inert={!isFooterStyleOpen}
          className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            isFooterStyleOpen
              ? 'grid-rows-[1fr] opacity-100'
              : 'grid-rows-[0fr] opacity-0 pointer-events-none'
          }`}
        >
          <div className="overflow-hidden min-h-0">
            <div
              className={`space-y-2.5 pt-2.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                isFooterStyleOpen ? 'translate-y-0' : '-translate-y-2'
              }`}
            >
              {/* Visual Shape Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          {SUBTITLE_FOOTER_SHAPES.map((shape) => {
            const isActive = effectiveShape === shape.id;
            return (
              <button
                key={shape.id}
                type="button"
                onClick={() => handleSelectFooterShape(shape.id)}
                className={`group relative p-1.5 rounded-md border text-left transition-all ${
                  isActive
                    ? 'bg-[#13222F] border-[#38BDF8] ring-1 ring-[#38BDF8]/40'
                    : 'bg-[#15181E] border-[#252A34] hover:border-[#3B4252] hover:bg-[#191D24]'
                }`}
              >
                <FooterShapeThumbnail
                  shape={shape.id}
                  fillHex={
                    isActive
                      ? activeFooterColor
                      : shape.defaultFooterColor
                  }
                  accentHex={
                    isActive
                      ? activeAccentColor
                      : shape.defaultAccentColor
                  }
                  textHex={subtitle.color || '#FFFFFF'}
                  radiusPx={
                    isActive
                      ? activeRadius
                      : resolveEffectiveFooterRadius({ ...subtitle, footerRadius: undefined }, shape.id, 24)
                  }
                  blurPx={isActive ? activeBlur : 0}
                  borderMode={
                    isActive
                      ? activeBorderMode
                      : resolveEffectiveFooterBorderMode({ ...subtitle, footerBorderMode: undefined }, shape.id)
                  }
                  borderColor1={isActive ? activeBorderColor1 : shape.defaultAccentColor}
                  borderColor2={isActive ? activeBorderColor2 : '#E58E26'}
                />
                <div className="mt-1 flex items-center justify-between gap-1 px-0.5">
                  <span
                    className={`text-[10px] font-medium truncate ${
                      isActive ? 'text-[#E0F2FE]' : 'text-[#9CA3AF] group-hover:text-[#ECEEF2]'
                    }`}
                  >
                    {lang === 'en' ? shape.labelEn : shape.label}
                  </span>
                  {isActive && <Check className="w-3 h-3 text-[#38BDF8] shrink-0" />}
                </div>
              </button>
            );
          })}
        </div>

        {/* Footer Colors & Opacity Controls */}
        <div
          className={`flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-[11px] transition-opacity ${
            hasFooterShape ? 'opacity-100' : 'opacity-45 pointer-events-none'
          }`}
        >
          {/* Footer Fill Color */}
          <div className="flex items-center gap-1.5">
            <span className="text-[#9CA3AF]">{tr('Cor do Rodapé:', 'Footer Color:')}</span>
            {FOOTER_BG_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => onUpdateSubtitle(subtitle.id, { footerColor: hex })}
                aria-label={`${tr('Cor do rodapé', 'Footer color')} ${hex}`}
                className={`w-4 h-4 rounded-sm border transition-transform ${
                  activeFooterColor.toUpperCase() === hex
                    ? 'border-[#38BDF8] scale-110'
                    : 'border-[#3A404D]'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
            <input
              type="color"
              value={activeFooterColor}
              onChange={(e) => onUpdateSubtitle(subtitle.id, { footerColor: e.target.value })}
              aria-label={tr('Escolher cor personalizada do rodapé', 'Pick custom footer color')}
              className="w-5 h-4 rounded border border-[#3A404D] bg-transparent cursor-pointer p-0"
            />
          </div>

          {/* Footer Accent Color */}
          {(shapeMeta.supportsAccent || subtitle.style === 'social-pop') && (
            <div className="flex items-center gap-1.5">
              <span className="text-[#9CA3AF]">{tr('Destaque:', 'Accent:')}</span>
              {FOOTER_ACCENT_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onUpdateSubtitle(subtitle.id, { footerAccentColor: hex })}
                  aria-label={`${tr('Cor de destaque', 'Accent color')} ${hex}`}
                  className={`w-4 h-4 rounded-sm border transition-transform ${
                    activeAccentColor.toUpperCase() === hex
                      ? 'border-[#38BDF8] scale-110'
                      : 'border-[#3A404D]'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
              <input
                type="color"
                value={activeAccentColor}
                onChange={(e) =>
                  onUpdateSubtitle(subtitle.id, { footerAccentColor: e.target.value })
                }
                aria-label={tr('Escolher cor de destaque personalizada', 'Pick custom accent color')}
                className="w-5 h-4 rounded border border-[#3A404D] bg-transparent cursor-pointer p-0"
              />
            </div>
          )}

          {/* Footer Opacity Slider */}
          <label className="flex items-center gap-2 text-[#9CA3AF] ml-auto">
            <span>{tr('Opacidade:', 'Opacity:')}</span>
            <input
              type="range"
              min={0.1}
              max={0.95}
              step={0.05}
              value={Math.max(0.1, subtitle.backgroundOpacity || 0.78)}
              onChange={(e) =>
                onUpdateSubtitle(subtitle.id, {
                  backgroundOpacity: Number(e.target.value),
                })
              }
              className="w-24 studio-slider"
            />
            <span className="font-mono tabular-nums text-[10px] text-[#CBD5E1] w-8 text-right">
              {Math.round((subtitle.backgroundOpacity || 0) * 100)}%
            </span>
          </label>
        </div>

        {/* Footer Geometry, Frosted Blur & Dual-Tone Gradient Border Controls */}
        <div
          className={`grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-[#181C24] text-[11px] transition-opacity ${
            hasFooterShape ? 'opacity-100' : 'opacity-45 pointer-events-none'
          }`}
        >
          {/* Corner Rounding Slider */}
          <label className="md:col-span-3 flex items-center gap-2 text-[#9CA3AF]">
            <span className="whitespace-nowrap">{tr('Arredondamento:', 'Corner Radius:')}</span>
            <input
              type="range"
              min={0}
              max={28}
              step={1}
              value={activeRadius}
              onChange={(e) =>
                onUpdateSubtitle(subtitle.id, {
                  footerRadius: Number(e.target.value),
                })
              }
              className="flex-1 min-w-[68px] studio-slider"
            />
            <span className="font-mono tabular-nums text-[10px] text-[#CBD5E1] w-8 text-right">
              {activeRadius}px
            </span>
          </label>

          {/* Backdrop Blur Slider */}
          <label className="md:col-span-3 flex items-center gap-2 text-[#9CA3AF]">
            <span className="whitespace-nowrap">{tr('Desfoque Fundo:', 'Backdrop Blur:')}</span>
            <input
              type="range"
              min={0}
              max={24}
              step={1}
              value={activeBlur}
              onChange={(e) =>
                onUpdateSubtitle(subtitle.id, {
                  footerBlur: Number(e.target.value),
                })
              }
              className="flex-1 min-w-[68px] studio-slider"
            />
            <span className="font-mono tabular-nums text-[10px] text-[#CBD5E1] w-8 text-right">
              {activeBlur}px
            </span>
          </label>

          {/* Border Style & Dual-Tone Gradient Border Controls */}
          <div className="md:col-span-6 flex flex-wrap items-center gap-2 justify-start md:justify-end">
            <span className="text-[#9CA3AF] whitespace-nowrap">{tr('Borda:', 'Border:')}</span>
            <div className="inline-flex rounded bg-[#16191F] border border-[#282D38] p-0.5">
              {(
                [
                  { id: 'none', labelPt: 'Sem', labelEn: 'None' },
                  { id: 'solid', labelPt: 'Sólida', labelEn: 'Solid' },
                  { id: 'gradient', labelPt: 'Gradiente 2 Cores', labelEn: 'Dual Gradient' },
                ] as const
              ).map((mode) => {
                const selected = activeBorderMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() =>
                      onUpdateSubtitle(subtitle.id, {
                        footerBorderMode: mode.id,
                        footerBorderColor: subtitle.footerBorderColor || activeAccentColor,
                        footerBorderColor2: subtitle.footerBorderColor2 || '#E58E26',
                        footerBorderWidth: subtitle.footerBorderWidth ?? 2,
                      })
                    }
                    className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors whitespace-nowrap ${
                      selected
                        ? 'bg-[#1D2B3A] text-[#E0F2FE]'
                        : 'text-[#9CA3AF] hover:text-[#ECEEF2]'
                    }`}
                  >
                    {lang === 'en' ? mode.labelEn : mode.labelPt}
                  </button>
                );
              })}
            </div>

            {activeBorderMode !== 'none' && (
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="color"
                  value={activeBorderColor1}
                  onChange={(e) =>
                    onUpdateSubtitle(subtitle.id, { footerBorderColor: e.target.value })
                  }
                  aria-label={tr('Cor 1 da borda', 'Border color 1')}
                  title={tr('Cor 1 da borda', 'Border color 1')}
                  className="w-5 h-4 rounded border border-[#3A404D] bg-transparent cursor-pointer p-0"
                />

                {activeBorderMode === 'gradient' && (
                  <>
                    <span className="text-[10px] text-[#6B7280]">→</span>
                    <input
                      type="color"
                      value={activeBorderColor2}
                      onChange={(e) =>
                        onUpdateSubtitle(subtitle.id, { footerBorderColor2: e.target.value })
                      }
                      aria-label={tr('Cor 2 da borda gradiente', 'Gradient border color 2')}
                      title={tr('Cor 2 da borda gradiente', 'Gradient border color 2')}
                      className="w-5 h-4 rounded border border-[#3A404D] bg-transparent cursor-pointer p-0"
                    />

                    {/* Dual-Tone Gradient Swatch Presets */}
                    {DUAL_TONE_BORDER_PRESETS.map((preset) => {
                      const isPresetActive =
                        activeBorderColor1.toUpperCase() === preset.color1 &&
                        activeBorderColor2.toUpperCase() === preset.color2;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            onUpdateSubtitle(subtitle.id, {
                              footerBorderMode: 'gradient',
                              footerBorderColor: preset.color1,
                              footerBorderColor2: preset.color2,
                            })
                          }
                          aria-label={preset.label}
                          title={preset.label}
                          className={`w-4 h-4 rounded-sm border transition-transform ${
                            isPresetActive
                              ? 'border-white scale-110'
                              : 'border-[#3A404D]'
                          }`}
                          style={{
                            background: `linear-gradient(135deg, ${preset.color1}, ${preset.color2})`,
                          }}
                        />
                      );
                    })}
                  </>
                )}

                <select
                  value={activeBorderWidth}
                  onChange={(e) =>
                    onUpdateSubtitle(subtitle.id, {
                      footerBorderWidth: Number(e.target.value),
                    })
                  }
                  aria-label={tr('Espessura da borda', 'Border thickness')}
                  title={tr('Espessura da borda', 'Border thickness')}
                  className="px-1.5 py-0.5 rounded bg-[#16191F] border border-[#2C313C] font-mono tabular-nums text-[10px] text-[#ECEEF2] focus:outline-none focus:border-[#38BDF8]"
                >
                  {[1, 2, 3, 4, 5, 6].map((w) => (
                    <option key={w} value={w}>
                      {w}px
                    </option>
                  ))}
                </select>
              </div>
            )}
              </div>
            </div>
          </div>
        </div>
      </div>
      </div>

      {/* Dedicated Area: Floating Animation Effects (fade-in, pop-up, float-up, drift-float) */}
      <div className="pt-2.5 border-t border-[#1D212A] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ArrowUpFromLine className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span className="text-xs font-semibold text-[#ECEEF2]">
              {tr('Animação Flutuante da Legenda', 'Floating Subtitle Animation')}
            </span>
            <span className="text-[11px] font-medium text-[#38BDF8]">
              · {lang === 'en' ? activeAnimationMeta.labelEn : activeAnimationMeta.label}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onPreviewAnimation && (
              <button
                type="button"
                onClick={() => onPreviewAnimation(subtitle)}
                className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#0E293A] hover:bg-[#13384F] border border-[#38BDF8]/50 text-[10px] font-medium text-[#BAE6FD] transition-colors whitespace-nowrap"
                title={tr(
                  'Reproduzir trecho para visualizar a animação da legenda ao vivo',
                  'Play segment to preview the subtitle animation live'
                )}
              >
                <Play className="w-3 h-3" />
                {tr('Testar Animação', 'Preview Animation')}
              </button>
            )}

            {onApplyAnimationToAll && subtitleCount > 1 && (
              <button
                type="button"
                onClick={() => onApplyAnimationToAll(subtitle)}
                className="flex items-center gap-1 px-2 py-1 rounded bg-[#1C1812] hover:bg-[#292116] border border-[#E58E26]/40 text-[10px] font-medium text-[#FCD34D] transition-colors whitespace-nowrap"
                title={tr(
                  'Aplicar esta animação e duração em todas as legendas da trilha S1',
                  'Apply this animation and duration to all subtitles on track S1'
                )}
              >
                <CopyCheck className="w-3 h-3" />
                {tr('Aplicar Animação em Todas', 'Apply Animation to All')}
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Segmented Animation Preset Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            {SUBTITLE_ANIMATION_OPTIONS.map((opt) => {
              const isSelected = activeAnimation === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    onUpdateSubtitle(subtitle.id, {
                      animationIn: opt.id,
                      animationDuration:
                        subtitle.animationDuration ?? opt.defaultDuration,
                    })
                  }
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'bg-[#13222F] border-[#38BDF8] text-[#E0F2FE]'
                      : 'bg-[#15181E] border-[#252A34] text-[#9CA3AF] hover:border-[#3B4252] hover:text-[#ECEEF2]'
                  }`}
                >
                  <span className={isSelected ? 'text-[#38BDF8]' : 'text-[#6B7280]'}>
                    {renderAnimIcon(opt.id)}
                  </span>
                  {lang === 'en' ? opt.labelEn : opt.label}
                </button>
              );
            })}
          </div>

          {/* Intro / Outro Transition Speed Slider */}
          <label
            className={`flex items-center gap-2 text-[11px] text-[#9CA3AF] transition-opacity ${
              activeAnimation === 'none' ? 'opacity-45 pointer-events-none' : 'opacity-100'
            }`}
          >
            <span>{tr('Velocidade da Entrada:', 'Intro Duration:')}</span>
            <input
              type="range"
              min={0.15}
              max={1.0}
              step={0.05}
              value={activeAnimDuration}
              onChange={(e) =>
                onUpdateSubtitle(subtitle.id, {
                  animationDuration: Number(e.target.value),
                })
              }
              className="w-24 studio-slider"
            />
            <span className="font-mono tabular-nums text-[10px] text-[#CBD5E1] w-9 text-right">
              {activeAnimDuration.toFixed(2)}s
            </span>
          </label>
        </div>
      </div>

      {/* Dedicated Area: Exit Transition Effects (fade-out, slide-out, pop-down) */}
      <div className="pt-2.5 border-t border-[#1D212A] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ArrowDownToLine className="w-3.5 h-3.5 text-[#E58E26]" />
            <span className="text-xs font-semibold text-[#ECEEF2]">
              {tr('Transição de Saída da Legenda', 'Subtitle Exit Transition')}
            </span>
            <span className="text-[11px] font-medium text-[#E58E26]">
              · {lang === 'en' ? activeOutMeta.labelEn : activeOutMeta.label}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onPreviewExit && (
              <button
                type="button"
                onClick={() => onPreviewExit(subtitle)}
                className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#231B12] hover:bg-[#312518] border border-[#E58E26]/45 text-[10px] font-medium text-[#FDE68A] transition-colors whitespace-nowrap"
                title={tr(
                  'Reproduzir o final deste trecho para ver a transição de saída',
                  'Play the end of this subtitle to preview the exit transition'
                )}
              >
                <Play className="w-3 h-3" />
                {tr('Testar Saída', 'Preview Exit')}
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Segmented Exit Transition Preset Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            {SUBTITLE_OUT_ANIMATION_OPTIONS.map((opt) => {
              const isSelected = activeOutAnimation === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    onUpdateSubtitle(subtitle.id, {
                      animationOut: opt.id,
                      animationOutDuration:
                        subtitle.animationOutDuration ?? opt.defaultDuration,
                    })
                  }
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'bg-[#251D13] border-[#E58E26] text-[#FEF3C7]'
                      : 'bg-[#15181E] border-[#252A34] text-[#9CA3AF] hover:border-[#3B4252] hover:text-[#ECEEF2]'
                  }`}
                >
                  <span className={isSelected ? 'text-[#E58E26]' : 'text-[#6B7280]'}>
                    {renderOutAnimIcon(opt.id)}
                  </span>
                  {lang === 'en' ? opt.labelEn : opt.label}
                </button>
              );
            })}
          </div>

          {/* Outro Transition Speed Slider */}
          <label
            className={`flex items-center gap-2 text-[11px] text-[#9CA3AF] transition-opacity ${
              activeOutAnimation === 'none' ? 'opacity-45 pointer-events-none' : 'opacity-100'
            }`}
          >
            <span>{tr('Velocidade da Saída:', 'Exit Duration:')}</span>
            <input
              type="range"
              min={0.15}
              max={1.0}
              step={0.05}
              value={activeOutDuration}
              onChange={(e) =>
                onUpdateSubtitle(subtitle.id, {
                  animationOutDuration: Number(e.target.value),
                })
              }
              className="w-24 studio-slider"
            />
            <span className="font-mono tabular-nums text-[10px] text-[#CBD5E1] w-9 text-right">
              {activeOutDuration.toFixed(2)}s
            </span>
          </label>
        </div>
      </div>
    </div>
  );
};

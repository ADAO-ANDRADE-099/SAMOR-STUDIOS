import React from 'react';
import { Activity, Cpu, HardDrive, X } from 'lucide-react';
import type { PerformanceSnapshot } from '../engine/performanceDiagnostics';
import { useLanguage } from '../i18n/LanguageContext';

interface DiagnosticOverlayProps {
  snapshot: PerformanceSnapshot;
  isPlaying: boolean;
  offsetBelowCompare?: boolean;
  onClose: () => void;
}

export const DiagnosticOverlay: React.FC<DiagnosticOverlayProps> = ({
  snapshot,
  isPlaying,
  offsetBelowCompare = false,
  onClose,
}) => {
  const { lang, tr } = useLanguage();

  const statusMeta =
    snapshot.status === 'heavy'
      ? { label: tr('Carga Alta', 'Heavy Load'), color: 'text-[#F87171]', bar: 'bg-[#F87171]' }
      : snapshot.status === 'moderate'
      ? { label: tr('Moderado', 'Moderate'), color: 'text-[#E58E26]', bar: 'bg-[#E58E26]' }
      : { label: tr('Estável', 'Optimal'), color: 'text-[#34D399]', bar: 'bg-[#34D399]' };

  const fpsColor =
    !isPlaying
      ? 'text-[#CBD5E1]'
      : snapshot.actualFps >= snapshot.targetFps * 0.9
      ? 'text-[#34D399]'
      : snapshot.actualFps >= snapshot.targetFps * 0.72
      ? 'text-[#E58E26]'
      : 'text-[#F87171]';

  const memoryBarPct = snapshot.memoryLimitMb
    ? Math.min(100, Math.max(4, (snapshot.memoryUsedMb / snapshot.memoryLimitMb) * 100))
    : Math.min(100, Math.max(8, (snapshot.mediaBuffersMb / 512) * 100));

  const sparkPoints = (() => {
    const pts = snapshot.fpsHistory;
    if (pts.length < 2) return '';
    const maxFps = Math.max(snapshot.targetFps, ...pts, 1);
    return pts
      .map((val, idx) => {
        const x = (idx / Math.max(1, pts.length - 1)) * 68;
        const y = 18 - Math.min(1, val / maxFps) * 15;
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  })();

  return (
    <div
      className={`absolute left-2.5 z-30 w-[264px] rounded-md bg-[#0B0D10]/90 border border-[#262B35] backdrop-blur-sm p-2.5 shadow-xl pointer-events-none select-none ${
        offsetBelowCompare ? 'top-10' : 'top-2.5'
      }`}
      aria-label={tr('Painel de diagnóstico de desempenho', 'Performance diagnostic overlay')}
    >
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2 pb-1.5 mb-2 border-b border-[#1E222B]">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#ECEEF2]">
          <Activity className="w-3.5 h-3.5 text-[#E58E26] shrink-0" />
          <span>{tr('Diagnóstico', 'Diagnostics')}</span>
          <span className="text-[#565E6D]" aria-hidden="true">
            ·
          </span>
          <span className={`font-medium ${statusMeta.color}`}>{statusMeta.label}</span>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="pointer-events-auto p-0.5 rounded text-[#8B929E] hover:text-[#ECEEF2] hover:bg-[#1E222A] transition-colors"
          title={tr('Ocultar diagnóstico de desempenho', 'Hide performance diagnostics')}
          aria-label={tr('Ocultar diagnóstico', 'Hide diagnostics')}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Metrics Grid */}
      <div className="space-y-2 text-[11px]">
        {/* FPS & Frame Time */}
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[10px] text-[#8B929E]">
              {tr('Taxa de Quadros (FPS)', 'Frame Rate (FPS)')}
            </div>
            <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
              <span className={`text-xs font-semibold ${fpsColor}`}>
                {isPlaying
                  ? `${snapshot.actualFps.toFixed(1)} fps`
                  : `${snapshot.targetFps}.0 ${tr('alvo', 'target')}`}
              </span>
              <span className="text-[10px] text-[#7B828F]">
                {snapshot.frameTimeMs.toFixed(1)}ms / {snapshot.frameBudgetMs}ms
              </span>
            </div>
          </div>

          {sparkPoints && (
            <svg width="68" height="20" className="shrink-0 overflow-visible">
              <path
                d={sparkPoints}
                fill="none"
                stroke={isPlaying ? '#34D399' : '#6B7280'}
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </div>

        {/* Memory Usage */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="flex items-center gap-1 text-[10px] text-[#8B929E]">
              <HardDrive className="w-3 h-3 text-[#38BDF8]" />
              {tr('Memória', 'Memory')} {snapshot.hasJsHeapApi ? '(JS Heap)' : tr('(Buffers)', '(Buffers)')}
            </span>
            <span className="font-mono tabular-nums text-[10px] text-[#ECEEF2]">
              {snapshot.memoryUsedMb.toFixed(1)} MB
              {snapshot.memoryLimitMb ? ` / ${snapshot.memoryLimitMb} MB` : ''}
            </span>
          </div>
          <div className="w-full h-1 rounded-full bg-[#191D24] overflow-hidden">
            <div
              className="h-full bg-[#38BDF8] transition-all duration-150"
              style={{ width: `${memoryBarPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[9px] font-mono tabular-nums text-[#7B828F] mt-0.5">
            <span>
              {tr('Texturas/Canvas:', 'Textures/Canvas:')} {snapshot.mediaBuffersMb.toFixed(1)} MB
            </span>
            <span>
              {tr('Quedas:', 'Drops:')} {snapshot.droppedFrames}
            </span>
          </div>
        </div>

        {/* GPU Resource Load */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="flex items-center gap-1 text-[10px] text-[#8B929E] truncate">
              <Cpu className="w-3 h-3 text-[#E58E26] shrink-0" />
              <span className="truncate">
                {tr('Carga GPU', 'GPU Load')} ({snapshot.gpuRendererLabel})
              </span>
            </span>
            <span className="font-mono tabular-nums text-[10px] font-semibold text-[#ECEEF2] shrink-0">
              {snapshot.gpuLoadPct}%
            </span>
          </div>
          <div className="w-full h-1 rounded-full bg-[#191D24] overflow-hidden">
            <div
              className={`h-full transition-all duration-150 ${statusMeta.bar}`}
              style={{ width: `${snapshot.gpuLoadPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Actionable Optimization Hint */}
      <div className="mt-2 pt-1.5 border-t border-[#1E222B] text-[10px] text-[#9CA3AF] leading-snug">
        {lang === 'en' ? snapshot.optimizationTipEn : snapshot.optimizationTipPt}
      </div>
    </div>
  );
};

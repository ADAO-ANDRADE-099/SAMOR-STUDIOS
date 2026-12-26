import React, { useMemo, useRef, useState } from 'react';
import { Gauge, RotateCcw, Trash2, Play } from 'lucide-react';
import type { SpeedCurvePoint, TimelineClip } from '../types/studio';
import {
  evaluateSpeedAt,
  getEffectiveSourceDuration,
  getNormalizedCurvePoints,
  MAX_SPEED_MULT,
  MIN_SPEED_MULT,
  SPEED_RAMP_PRESETS,
} from '../engine/speedCurve';
import { useLanguage } from '../i18n/LanguageContext';

interface SpeedRampEditorProps {
  clip: TimelineClip;
  currentTime: number;
  onUpdateClip: (id: string, patch: Partial<TimelineClip>) => void;
  onSeek: (time: number) => void;
  onPreviewClip: (clipStartTime: number) => void;
}

const SVG_W = 640;
const SVG_H = 156;
const PAD_X = 16;
const PAD_Y = 14;
const PLOT_W = SVG_W - PAD_X * 2;
const PLOT_H = SVG_H - PAD_Y * 2;

// Non-linear Y mapping so 0.25x..1.0x slow-mo range gets generous visual precision
function speedToY(speed: number): number {
  const clamped = Math.max(MIN_SPEED_MULT, Math.min(MAX_SPEED_MULT, speed));
  const norm =
    (Math.log2(clamped) - Math.log2(MIN_SPEED_MULT)) /
    (Math.log2(MAX_SPEED_MULT) - Math.log2(MIN_SPEED_MULT));
  return PAD_Y + (1 - norm) * PLOT_H;
}

function yToSpeed(y: number): number {
  const norm = Math.max(0, Math.min(1, 1 - (y - PAD_Y) / PLOT_H));
  const logMin = Math.log2(MIN_SPEED_MULT);
  const logMax = Math.log2(MAX_SPEED_MULT);
  const spd = Math.pow(2, logMin + norm * (logMax - logMin));
  return Number(Math.max(MIN_SPEED_MULT, Math.min(MAX_SPEED_MULT, spd)).toFixed(2));
}

function tToX(t: number): number {
  return PAD_X + Math.max(0, Math.min(1, t)) * PLOT_W;
}

function xToT(x: number): number {
  return Math.max(0, Math.min(1, (x - PAD_X) / PLOT_W));
}

export const SpeedRampEditor: React.FC<SpeedRampEditorProps> = ({
  clip,
  currentTime,
  onUpdateClip,
  onSeek,
  onPreviewClip,
}) => {
  const { tr } = useLanguage();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const points = useMemo(() => getNormalizedCurvePoints(clip), [clip]);
  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);

  const safeSelIdx = Math.min(selectedIdx, points.length - 1);
  const selectedPt = points[safeSelIdx];

  const isPlayheadInClip =
    currentTime >= clip.startTime && currentTime <= clip.startTime + clip.duration;
  const playheadTNorm = isPlayheadInClip && clip.duration > 0
    ? (currentTime - clip.startTime) / clip.duration
    : null;
  const speedAtPlayhead =
    playheadTNorm !== null ? evaluateSpeedAt(points, playheadTNorm, clip.speed) : null;
  const effectiveSourceDur = getEffectiveSourceDuration(clip);

  const commitPoints = (nextPts: SpeedCurvePoint[]) => {
    const sorted = [...nextPts].sort((a, b) => a.t - b.t);
    onUpdateClip(clip.id, { speedCurve: sorted });
  };

  // Sample smooth SVG curve path across 80 points
  const { linePath, areaPath } = useMemo(() => {
    const samples = 80;
    const coords: string[] = [];
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const spd = evaluateSpeedAt(points, t, clip.speed);
      coords.push(`${tToX(t).toFixed(1)},${speedToY(spd).toFixed(1)}`);
    }
    const line = `M ${coords.join(' L ')}`;
    const bottomY = speedToY(MIN_SPEED_MULT).toFixed(1);
    const area = `${line} L ${tToX(1).toFixed(1)},${bottomY} L ${tToX(0).toFixed(1)},${bottomY} Z`;
    return { linePath: line, areaPath: area };
  }, [points, clip.speed]);

  const getSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: PAD_X, y: PAD_Y };
    const rect = svg.getBoundingClientRect();
    const x = ((clientX - rect.left) / (rect.width || 1)) * SVG_W;
    const y = ((clientY - rect.top) / (rect.height || 1)) * SVG_H;
    return { x, y };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const { x, y } = getSvgCoords(e.clientX, e.clientY);
    const newT = Number(xToT(x).toFixed(3));
    const newSpeed = yToSpeed(y);

    // Avoid adding on top of an existing point
    const existingIdx = points.findIndex((p) => Math.abs(p.t - newT) < 0.035);
    if (existingIdx !== -1) {
      setSelectedIdx(existingIdx);
      return;
    }

    const clampedT = Math.max(0.03, Math.min(0.97, newT));
    const nextPts = [...points, { t: clampedT, speed: newSpeed }].sort((a, b) => a.t - b.t);
    const addedIdx = nextPts.findIndex((p) => p.t === clampedT);
    commitPoints(nextPts);
    setSelectedIdx(addedIdx !== -1 ? addedIdx : 0);
    onSeek(clip.startTime + clampedT * clip.duration);
  };

  const handlePointPointerDown = (idx: number, e: React.PointerEvent<SVGCircleElement>) => {
    e.stopPropagation();
    setSelectedIdx(idx);
    setDraggingIdx(idx);
    e.currentTarget.setPointerCapture(e.pointerId);

    const onMove = (moveEvt: PointerEvent) => {
      const { x, y } = getSvgCoords(moveEvt.clientX, moveEvt.clientY);
      const nextSpeed = yToSpeed(y);
      const isEndpoint = idx === 0 || idx === points.length - 1;
      let nextT = points[idx].t;
      if (!isEndpoint) {
        const minT = points[idx - 1].t + 0.03;
        const maxT = points[idx + 1].t - 0.03;
        nextT = Number(Math.max(minT, Math.min(maxT, xToT(x))).toFixed(3));
      }
      const nextPts = points.map((p, i) =>
        i === idx ? { t: nextT, speed: nextSpeed } : p
      );
      commitPoints(nextPts);
      onSeek(clip.startTime + nextT * clip.duration);
    };

    const onUp = () => {
      setDraggingIdx(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleRemovePoint = (idx: number) => {
    if (idx === 0 || idx === points.length - 1 || points.length <= 2) return;
    const nextPts = points.filter((_, i) => i !== idx);
    commitPoints(nextPts);
    setSelectedIdx(Math.max(0, idx - 1));
  };

  const handleResetLinear = () => {
    onUpdateClip(clip.id, { speedCurve: undefined, speed: 1 });
    setSelectedIdx(0);
  };

  const speedRefLines = [4.0, 2.0, 1.0, 0.5, 0.25];

  return (
    <div className="px-3 py-3 border-t border-[#1F2229] bg-[#101215] space-y-3">
      {/* Header & Presets */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Gauge className="w-4 h-4 text-[#E58E26]" />
          <span className="text-xs font-semibold text-[#ECEEF2]">
            {tr('Editor de Curva de Velocidade (Speed Ramping)', 'Speed Curve Editor (Speed Ramping)')}
          </span>
          <span className="text-[11px] text-[#8B929E] font-mono tabular-nums">
            · {tr('Fonte consumida:', 'Source span:')} {effectiveSourceDur.toFixed(1)}s
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {SPEED_RAMP_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                if (preset.id === 'linear') {
                  handleResetLinear();
                } else {
                  commitPoints(preset.points.map((p) => ({ ...p })));
                  setSelectedIdx(1);
                }
              }}
              title={preset.description}
              className="px-2 py-1 rounded bg-[#181B21] hover:bg-[#232732] border border-[#2A2F3A] text-[11px] text-[#CBD5E1] hover:text-white transition-colors whitespace-nowrap"
            >
              {preset.label}
            </button>
          ))}

          <button
            type="button"
            onClick={() => onPreviewClip(clip.startTime)}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#E58E26] hover:bg-[#F09A32] text-[#111214] text-[11px] font-semibold transition-colors whitespace-nowrap"
            title={tr('Reproduzir clipe com Speed Ramping no monitor', 'Preview clip with Speed Ramping')}
          >
            <Play className="w-3 h-3 fill-current" />
            {tr('Testar', 'Preview')}
          </button>

          <button
            type="button"
            onClick={handleResetLinear}
            className="flex items-center gap-1 px-2 py-1 rounded bg-[#181B21] hover:bg-[#232732] border border-[#2A2F3A] text-[11px] text-[#9CA3AF] hover:text-white transition-colors whitespace-nowrap"
            title={tr('Voltar para velocidade linear constante 1.0x', 'Reset to constant 1.0x linear speed')}
          >
            <RotateCcw className="w-3 h-3" />
            Linear
          </button>
        </div>
      </div>

      {/* Main Curve SVG + Selected Keyframe Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
        <div className="lg:col-span-9 rounded border border-[#232730] bg-[#0B0C0E] p-1.5 relative">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            onPointerDown={handleCanvasPointerDown}
            className="w-full h-36 cursor-crosshair select-none touch-none"
          >
            <defs>
              <linearGradient id={`speedGrad-${clip.id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#E58E26" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#E58E26" stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {/* Horizontal Speed Reference Lines */}
            {speedRefLines.map((spd) => {
              const y = speedToY(spd);
              const isNeutral = spd === 1.0;
              return (
                <g key={spd}>
                  <line
                    x1={PAD_X}
                    y1={y}
                    x2={SVG_W - PAD_X}
                    y2={y}
                    stroke={isNeutral ? 'rgba(203, 213, 225, 0.32)' : 'rgba(55, 65, 81, 0.4)'}
                    strokeDasharray={isNeutral ? '4 4' : undefined}
                    strokeWidth={1}
                  />
                  <text
                    x={PAD_X + 3}
                    y={y - 3}
                    fill={isNeutral ? '#9CA3AF' : '#6B7280'}
                    fontSize="9.5"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {spd}x
                  </text>
                </g>
              );
            })}

            {/* Vertical Quarter Guides */}
            {[0.25, 0.5, 0.75].map((frac) => (
              <line
                key={frac}
                x1={tToX(frac)}
                y1={PAD_Y}
                x2={tToX(frac)}
                y2={SVG_H - PAD_Y}
                stroke="rgba(55, 65, 81, 0.3)"
                strokeWidth={1}
              />
            ))}

            {/* Area & Curve */}
            <path d={areaPath} fill={`url(#speedGrad-${clip.id})`} className="pointer-events-none" />
            <path
              d={linePath}
              fill="none"
              stroke="#E58E26"
              strokeWidth={2.2}
              className="pointer-events-none"
            />

            {/* Live Playhead Indicator inside Clip */}
            {playheadTNorm !== null && (
              <g className="pointer-events-none">
                <line
                  x1={tToX(playheadTNorm)}
                  y1={PAD_Y}
                  x2={tToX(playheadTNorm)}
                  y2={SVG_H - PAD_Y}
                  stroke="#34D399"
                  strokeWidth={1.4}
                  strokeDasharray="3 2"
                />
                {speedAtPlayhead !== null && (
                  <circle
                    cx={tToX(playheadTNorm)}
                    cy={speedToY(speedAtPlayhead)}
                    r={3.5}
                    fill="#34D399"
                  />
                )}
              </g>
            )}

            {/* Draggable Keyframe Nodes */}
            {points.map((pt, idx) => {
              const cx = tToX(pt.t);
              const cy = speedToY(pt.speed);
              const isSel = idx === safeSelIdx;
              const isDrag = idx === draggingIdx;
              return (
                <g key={idx}>
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isSel || isDrag ? 6.5 : 5}
                    fill={isSel ? '#E58E26' : '#181B22'}
                    stroke={isSel ? '#FDE68A' : '#E58E26'}
                    strokeWidth={2}
                    className="cursor-grab active:cursor-grabbing"
                    onPointerDown={(e) => handlePointPointerDown(idx, e)}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      handleRemovePoint(idx);
                    }}
                  />
                  {(isSel || isDrag) && (
                    <text
                      x={Math.min(SVG_W - 44, Math.max(PAD_X + 20, cx))}
                      y={Math.max(12, cy - 10)}
                      textAnchor="middle"
                      fill="#FDE68A"
                      fontSize="10"
                      fontFamily="JetBrains Mono, monospace"
                      className="pointer-events-none"
                    >
                      {pt.speed.toFixed(2)}x
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Selected Keyframe Inspector */}
        <div className="lg:col-span-3 rounded border border-[#232730] bg-[#14161B] p-2.5 flex flex-col justify-between gap-2 text-xs">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#ECEEF2]">
                {tr('Ponto', 'Point')} #{safeSelIdx + 1}
              </span>
              <span className="font-mono tabular-nums text-[11px] text-[#E58E26]">
                {(selectedPt.t * clip.duration).toFixed(2)}s
              </span>
            </div>

            <label className="block space-y-1">
              <div className="flex justify-between text-[11px] text-[#9CA3AF]">
                <span>{tr('Multiplicador', 'Multiplier')}</span>
                <span className="font-mono tabular-nums text-[#ECEEF2]">
                  {selectedPt.speed.toFixed(2)}x
                </span>
              </div>
              <input
                type="range"
                min={MIN_SPEED_MULT}
                max={MAX_SPEED_MULT}
                step={0.05}
                value={selectedPt.speed}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  commitPoints(
                    points.map((p, i) => (i === safeSelIdx ? { ...p, speed: val } : p))
                  );
                }}
                className="w-full studio-slider"
              />
            </label>

            {speedAtPlayhead !== null && (
              <div className="flex items-center justify-between text-[11px] text-[#34D399] pt-1 border-t border-[#1F232C]">
                <span>{tr('No cursor:', 'At playhead:')}</span>
                <span className="font-mono tabular-nums font-semibold">
                  {speedAtPlayhead.toFixed(2)}x
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[10px] text-[#7B828F] leading-tight">
              {tr('Clique na curva p/ criar · Duplo clique remove', 'Click curve to add · Double-click removes')}
            </span>
            {safeSelIdx > 0 && safeSelIdx < points.length - 1 && (
              <button
                type="button"
                onClick={() => handleRemovePoint(safeSelIdx)}
                className="p-1 rounded bg-[#1E2128] hover:bg-[#3A1E22] text-[#F87171] shrink-0"
                title={tr('Remover ponto selecionado', 'Delete selected point')}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

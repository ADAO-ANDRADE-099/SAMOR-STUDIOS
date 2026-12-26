import React, { useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { CurvePoint, ToneCurves } from '../types/studio';
import { buildCurveLUT } from '../engine/colorEngine';
import { useLanguage } from '../i18n/LanguageContext';

type CurveChannel = 'master' | 'red' | 'green' | 'blue';

interface ToneCurveEditorProps {
  curves: ToneCurves;
  onChange: (next: ToneCurves) => void;
}

const CHANNEL_META: Record<CurveChannel, { label: string; stroke: string }> = {
  master: { label: 'Mestre', stroke: '#ECEEF2' },
  red: { label: 'Vermelho', stroke: '#F87171' },
  green: { label: 'Verde', stroke: '#4ADE80' },
  blue: { label: 'Azul', stroke: '#60A5FA' },
};

export const ToneCurveEditor: React.FC<ToneCurveEditorProps> = ({ curves, onChange }) => {
  const { tr } = useLanguage();
  const [channel, setChannel] = useState<CurveChannel>('master');
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const points = curves[channel];
  const lut = buildCurveLUT(points);

  const pathD = Array.from({ length: 65 }, (_, i) => {
    const lutIdx = Math.min(255, Math.round((i / 64) * 255));
    const x = (i / 64) * 200;
    const y = 200 - (lut[lutIdx] / 255) * 200;
    return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(' ');

  const getNormalizedCoords = (clientX: number, clientY: number): CurvePoint => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0.5, y: 0.5 };
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
    return { x: Number(x.toFixed(3)), y: Number(y.toFixed(3)) };
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = getNormalizedCoords(e.clientX, e.clientY);
    // Check if near an existing point
    const hitIdx = points.findIndex((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 0.065);
    if (hitIdx !== -1) {
      setActiveIdx(hitIdx);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    // Add new point and sort by x
    const nextPoints = [...points, pt].sort((a, b) => a.x - b.x);
    const newIdx = nextPoints.findIndex((p) => p.x === pt.x && p.y === pt.y);
    setActiveIdx(newIdx);
    onChange({ ...curves, [channel]: nextPoints });
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activeIdx === null || e.buttons !== 1) return;
    const pt = getNormalizedCoords(e.clientX, e.clientY);
    const updated = [...points];
    const isEndpoint = activeIdx === 0 || activeIdx === updated.length - 1;

    if (isEndpoint) {
      updated[activeIdx] = {
        x: activeIdx === 0 ? 0 : 1,
        y: pt.y,
      };
    } else {
      const minX = updated[activeIdx - 1].x + 0.02;
      const maxX = updated[activeIdx + 1].x - 0.02;
      updated[activeIdx] = {
        x: Math.max(minX, Math.min(maxX, pt.x)),
        y: pt.y,
      };
    }
    onChange({ ...curves, [channel]: updated });
  };

  const handleSvgPointerUp = () => {
    setActiveIdx(null);
  };

  const removePoint = (idx: number) => {
    if (idx === 0 || idx === points.length - 1) return;
    const next = points.filter((_, i) => i !== idx);
    onChange({ ...curves, [channel]: next });
  };

  const resetChannel = () => {
    const defaultPts =
      channel === 'master'
        ? [
            { x: 0, y: 0 },
            { x: 0.25, y: 0.25 },
            { x: 0.75, y: 0.75 },
            { x: 1, y: 1 },
          ]
        : [
            { x: 0, y: 0 },
            { x: 1, y: 1 },
          ];
    onChange({ ...curves, [channel]: defaultPts });
  };

  return (
    <div className="bg-[#15171A] border border-[#252830] rounded-lg p-3">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-1 bg-[#101114] p-1 rounded-md border border-[#22252C]">
          {(Object.keys(CHANNEL_META) as CurveChannel[]).map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => setChannel(ch)}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                channel === ch
                  ? 'bg-[#252830] text-[#ECEEF2]'
                  : 'text-[#8B929E] hover:text-[#ECEEF2]'
              }`}
            >
              {ch === 'master'
                ? tr('Mestre', 'Master')
                : ch === 'red'
                ? tr('Vermelho', 'Red')
                : ch === 'green'
                ? tr('Verde', 'Green')
                : tr('Azul', 'Blue')}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={resetChannel}
          className="flex items-center gap-1.5 px-2.5 py-1 text-xs text-[#9CA3AF] hover:text-[#ECEEF2] rounded hover:bg-[#22252C] transition-colors whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          {tr('Resetar curva', 'Reset curve')}
        </button>
      </div>

      <div className="relative aspect-square max-h-56 w-full mx-auto bg-[#0E0F12] border border-[#24272F] rounded overflow-hidden">
        <svg
          ref={svgRef}
          viewBox="0 0 200 200"
          className="w-full h-full cursor-crosshair touch-none select-none"
          onPointerDown={handleSvgPointerDown}
          onPointerMove={handleSvgPointerMove}
          onPointerUp={handleSvgPointerUp}
        >
          {/* 4x4 Grid */}
          {[50, 100, 150].map((pos) => (
            <React.Fragment key={pos}>
              <line x1={pos} y1={0} x2={pos} y2={200} stroke="#1F222A" strokeWidth="1" />
              <line x1={0} y1={pos} x2={200} y2={pos} stroke="#1F222A" strokeWidth="1" />
            </React.Fragment>
          ))}
          {/* Diagonal neutral reference */}
          <line
            x1="0"
            y1="200"
            x2="200"
            y2="0"
            stroke="#2B2F3A"
            strokeDasharray="3 3"
            strokeWidth="1"
          />

          {/* Active Spline Curve */}
          <path
            d={pathD}
            fill="none"
            stroke={CHANNEL_META[channel].stroke}
            strokeWidth="2"
            strokeLinecap="round"
          />

          {/* Control Points */}
          {points.map((pt, idx) => (
            <circle
              key={`${idx}-${pt.x}`}
              cx={pt.x * 200}
              cy={(1 - pt.y) * 200}
              r={activeIdx === idx ? 5.5 : 4.5}
              fill={activeIdx === idx ? '#E58E26' : '#111214'}
              stroke={CHANNEL_META[channel].stroke}
              strokeWidth="2"
              onDoubleClick={(e) => {
                e.stopPropagation();
                removePoint(idx);
              }}
            />
          ))}
        </svg>
      </div>

      <p className="mt-2 text-[11px] text-[#7B828F]">
        {tr(
          'Clique na curva para adicionar pontos. Clique duplo em um ponto interno para removê-lo.',
          'Click on the curve to add points. Double-click an inner point to remove it.'
        )}
      </p>
    </div>
  );
};

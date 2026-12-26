import React, { useRef } from 'react';
import { RotateCcw } from 'lucide-react';
import type { ColorWheelOffset } from '../types/studio';
import { useLanguage } from '../i18n/LanguageContext';

interface SingleWheelProps {
  label: string;
  sublabel: string;
  value: ColorWheelOffset;
  onChange: (next: ColorWheelOffset) => void;
  onReset: () => void;
}

function SingleColorWheel({ label, sublabel, value, onChange, onReset }: SingleWheelProps) {
  const wheelRef = useRef<HTMLDivElement>(null);

  // Map RGB offset back to 2D wheel coordinates (-1..1)
  // Red ~ 0deg (top-right/top), Green ~ 120deg (bottom-left), Blue ~ 240deg (bottom-right)
  // Actually standard vectorscope-like layout: R at top-left (-30deg), G at bottom-left, B at right:
  // Let's use clean polar mapping:
  // x = (b - r) * 0.866, y = -g + (r + b) * 0.5 -> inverse from (dx, dy) to RGB!
  const dx = Math.max(-1, Math.min(1, (value.b - value.r) * 1.15));
  const dy = Math.max(-1, Math.min(1, (value.g * -1.1 + (value.r + value.b) * 0.45) * 1.1));

  const updateFromPointer = (clientX: number, clientY: number) => {
    const el = wheelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const radius = rect.width / 2 - 8;

    let nx = (clientX - cx) / radius;
    let ny = (clientY - cy) / radius;
    const dist = Math.hypot(nx, ny);
    if (dist > 1) {
      nx /= dist;
      ny /= dist;
    }

    // Convert 2D puck (nx, ny) into balanced RGB offset centered at zero sum
    const r = Math.max(-1, Math.min(1, (-nx * 0.65 + ny * 0.35) * 0.85));
    const g = Math.max(-1, Math.min(1, -ny * 0.78));
    const b = Math.max(-1, Math.min(1, (nx * 0.65 + ny * 0.35) * 0.85));

    onChange({
      ...value,
      r: Number(r.toFixed(3)),
      g: Number(g.toFixed(3)),
      b: Number(b.toFixed(3)),
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1) return;
    updateFromPointer(e.clientX, e.clientY);
  };

  const isModified =
    Math.abs(value.r) > 0.004 ||
    Math.abs(value.g) > 0.004 ||
    Math.abs(value.b) > 0.004 ||
    Math.abs(value.luma) > 0.004;

  return (
    <div className="flex flex-col items-center bg-[#15171A] border border-[#252830] rounded-lg p-3">
      <div className="w-full flex items-center justify-between mb-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-[#ECEEF2] truncate">{label}</div>
          <div className="text-[11px] text-[#8B929E] truncate">{sublabel}</div>
        </div>
        <button
          type="button"
          onClick={onReset}
          title={`Resetar ${label}`}
          className={`p-1 rounded transition-colors ${
            isModified
              ? 'text-[#E58E26] hover:bg-[#252830]'
              : 'text-[#555B66] hover:text-[#9CA3AF]'
          }`}
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Interactive 2D Color Wheel */}
      <div
        ref={wheelRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onDoubleClick={onReset}
        role="slider"
        aria-label={`Roda de cor ${label}`}
        aria-valuenow={Math.round(value.luma * 100)}
        tabIndex={0}
        className="relative w-28 h-28 rounded-full cursor-crosshair select-none touch-none border border-[#2E323C]"
        style={{
          background:
            'radial-gradient(circle at center, rgba(24,26,30,0.92) 0%, rgba(24,26,30,0.45) 42%, rgba(24,26,30,0.08) 100%), conic-gradient(from 0deg, #3b82f6, #8b5cf6, #ec4899, #ef4444, #f59e0b, #22c55e, #06b6d4, #3b82f6)',
        }}
      >
        {/* Crosshair center guides */}
        <div className="absolute inset-x-3 top-1/2 h-px bg-white/15 pointer-events-none" />
        <div className="absolute inset-y-3 left-1/2 w-px bg-white/15 pointer-events-none" />

        {/* Puck */}
        <div
          className="absolute w-3.5 h-3.5 rounded-full border-2 border-white bg-[#111214] shadow-md pointer-events-none -translate-x-1/2 -translate-y-1/2"
          style={{
            left: `${50 + dx * 38}%`,
            top: `${50 + dy * 38}%`,
          }}
        />
      </div>

      {/* Master Luma Slider */}
      <div className="w-full mt-3 space-y-1">
        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#8B929E]">
          <span>Luma</span>
          <span className={Math.abs(value.luma) > 0.004 ? 'text-[#E58E26]' : ''}>
            {value.luma >= 0 ? `+${value.luma.toFixed(2)}` : value.luma.toFixed(2)}
          </span>
        </div>
        <input
          type="range"
          min={-0.6}
          max={0.6}
          step={0.01}
          value={value.luma}
          onChange={(e) => onChange({ ...value, luma: Number(e.target.value) })}
          className="w-full studio-slider"
          aria-label={`Luminância ${label}`}
        />
      </div>

      {/* RGB Numeric Readout */}
      <div className="w-full grid grid-cols-3 gap-1 mt-2 pt-2 border-t border-[#22252C] text-[10px] font-mono tabular-nums text-center">
        <span className="text-[#F87171]">R {value.r.toFixed(2)}</span>
        <span className="text-[#4ADE80]">G {value.g.toFixed(2)}</span>
        <span className="text-[#60A5FA]">B {value.b.toFixed(2)}</span>
      </div>
    </div>
  );
}

interface ColorWheelsProps {
  lift: ColorWheelOffset;
  gamma: ColorWheelOffset;
  gain: ColorWheelOffset;
  offset: ColorWheelOffset;
  onChangeWheel: (key: 'lift' | 'gamma' | 'gain' | 'offset', value: ColorWheelOffset) => void;
  onResetWheel: (key: 'lift' | 'gamma' | 'gain' | 'offset') => void;
}

export const ColorWheels: React.FC<ColorWheelsProps> = ({
  lift,
  gamma,
  gain,
  offset,
  onChangeWheel,
  onResetWheel,
}) => {
  const { tr } = useLanguage();
  return (
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
      <SingleColorWheel
        label="Lift"
        sublabel={tr('Sombras', 'Shadows')}
        value={lift}
        onChange={(v) => onChangeWheel('lift', v)}
        onReset={() => onResetWheel('lift')}
      />
      <SingleColorWheel
        label="Gamma"
        sublabel={tr('Meios-Tons', 'Midtones')}
        value={gamma}
        onChange={(v) => onChangeWheel('gamma', v)}
        onReset={() => onResetWheel('gamma')}
      />
      <SingleColorWheel
        label="Gain"
        sublabel={tr('Realces', 'Highlights')}
        value={gain}
        onChange={(v) => onChangeWheel('gain', v)}
        onReset={() => onResetWheel('gain')}
      />
      <SingleColorWheel
        label="Offset"
        sublabel={tr('Global', 'Global')}
        value={offset}
        onChange={(v) => onChangeWheel('offset', v)}
        onReset={() => onResetWheel('offset')}
      />
    </div>
  );
};

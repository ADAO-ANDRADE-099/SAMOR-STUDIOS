import React, { useEffect, useRef } from 'react';
import type { ScopeType } from '../types/studio';
import { useLanguage } from '../i18n/LanguageContext';

interface ColorScopesProps {
  imageData: ImageData | null;
  scopeType: ScopeType;
  onChangeScope: (scope: ScopeType) => void;
}

export const ColorScopes: React.FC<ColorScopesProps> = ({
  imageData,
  scopeType,
  onChangeScope,
}) => {
  const { tr } = useLanguage();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const scopeLabels: { id: ScopeType; label: string }[] = [
    { id: 'parade', label: tr('Parade RGB', 'RGB Parade') },
    { id: 'waveform', label: tr('Forma de Onda', 'Waveform') },
    { id: 'vectorscope', label: tr('Vetorscópio', 'Vectorscope') },
    { id: 'histogram', label: tr('Histograma', 'Histogram') },
  ];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#0D0E11';
    ctx.fillRect(0, 0, w, h);

    // Subtle graticule lines
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    if (scopeType === 'parade' || scopeType === 'waveform') {
      [0.25, 0.5, 0.75].forEach((frac) => {
        const y = Math.round(h * frac) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      });
    }

    if (!imageData) return;

    const src = imageData.data;
    const imgW = imageData.width;
    const imgH = imageData.height;

    if (scopeType === 'parade') {
      const colW = Math.floor(w / 3);
      const stepX = Math.max(1, Math.floor(imgW / colW));
      const stepY = Math.max(1, Math.floor(imgH / 90));

      for (let sx = 0; sx < colW; sx++) {
        const ix = Math.min(imgW - 1, Math.floor((sx / colW) * imgW));
        for (let iy = 0; iy < imgH; iy += stepY) {
          const idx = (iy * imgW + ix) << 2;
          const r = src[idx];
          const g = src[idx + 1];
          const b = src[idx + 2];

          const yr = h - 1 - Math.round((r / 255) * (h - 2));
          const yg = h - 1 - Math.round((g / 255) * (h - 2));
          const yb = h - 1 - Math.round((b / 255) * (h - 2));

          ctx.fillStyle = 'rgba(248, 113, 113, 0.24)';
          ctx.fillRect(sx, yr, 1, 1.5);

          ctx.fillStyle = 'rgba(74, 222, 128, 0.24)';
          ctx.fillRect(colW + sx, yg, 1, 1.5);

          ctx.fillStyle = 'rgba(96, 165, 250, 0.24)';
          ctx.fillRect(colW * 2 + sx, yb, 1, 1.5);
        }
      }

      // Dividers between R / G / B parades
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.moveTo(colW + 0.5, 0);
      ctx.lineTo(colW + 0.5, h);
      ctx.moveTo(colW * 2 + 0.5, 0);
      ctx.lineTo(colW * 2 + 0.5, h);
      ctx.stroke();
    } else if (scopeType === 'waveform') {
      const stepY = Math.max(1, Math.floor(imgH / 95));
      for (let sx = 0; sx < w; sx++) {
        const ix = Math.min(imgW - 1, Math.floor((sx / w) * imgW));
        for (let iy = 0; iy < imgH; iy += stepY) {
          const idx = (iy * imgW + ix) << 2;
          const luma = 0.2126 * src[idx] + 0.7152 * src[idx + 1] + 0.0722 * src[idx + 2];
          const y = h - 1 - Math.round((luma / 255) * (h - 2));
          ctx.fillStyle = 'rgba(236, 238, 242, 0.22)';
          ctx.fillRect(sx, y, 1, 1.5);
        }
      }
    } else if (scopeType === 'vectorscope') {
      const cx = w / 2;
      const cy = h / 2;
      const radius = Math.min(w, h) * 0.44;

      // Outer circle & crosshairs
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.5, 0, Math.PI * 2);
      ctx.stroke();

      // Skin tone indicator line (~123 deg in Cb/Cr plane -> ~top-left quadrant)
      ctx.strokeStyle = 'rgba(229, 142, 38, 0.45)';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx - radius * 0.54, cy - radius * 0.84);
      ctx.stroke();

      const stepX = Math.max(2, Math.floor(imgW / 120));
      const stepY = Math.max(2, Math.floor(imgH / 90));
      for (let iy = 0; iy < imgH; iy += stepY) {
        for (let ix = 0; ix < imgW; ix += stepX) {
          const idx = (iy * imgW + ix) << 2;
          const r = src[idx] / 255;
          const g = src[idx + 1] / 255;
          const b = src[idx + 2] / 255;

          const cb = -0.1687 * r - 0.3313 * g + 0.5 * b;
          const cr = 0.5 * r - 0.4187 * g - 0.0813 * b;

          const px = cx + cb * radius * 1.9;
          const py = cy - cr * radius * 1.9;
          ctx.fillStyle = `rgba(${src[idx]}, ${src[idx + 1]}, ${src[idx + 2]}, 0.35)`;
          ctx.fillRect(px, py, 1.5, 1.5);
        }
      }
    } else if (scopeType === 'histogram') {
      const binsR = new Uint32Array(256);
      const binsG = new Uint32Array(256);
      const binsB = new Uint32Array(256);
      const stride = Math.max(1, Math.floor((imgW * imgH) / 14000));

      for (let i = 0; i < imgW * imgH; i += stride) {
        const idx = i << 2;
        binsR[src[idx]]++;
        binsG[src[idx + 1]]++;
        binsB[src[idx + 2]]++;
      }

      let maxBin = 1;
      for (let i = 4; i < 252; i++) {
        if (binsR[i] > maxBin) maxBin = binsR[i];
        if (binsG[i] > maxBin) maxBin = binsG[i];
        if (binsB[i] > maxBin) maxBin = binsB[i];
      }

      const drawChannel = (bins: Uint32Array, fill: string) => {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x < w; x++) {
          const binIdx = Math.min(255, Math.floor((x / w) * 256));
          const norm = Math.min(1, bins[binIdx] / maxBin);
          ctx.lineTo(x, h - norm * (h - 8));
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();
      };

      ctx.globalCompositeOperation = 'screen';
      drawChannel(binsR, 'rgba(248, 113, 113, 0.48)');
      drawChannel(binsG, 'rgba(74, 222, 128, 0.48)');
      drawChannel(binsB, 'rgba(96, 165, 250, 0.48)');
      ctx.globalCompositeOperation = 'source-over';
    }
  }, [imageData, scopeType]);

  return (
    <div className="bg-[#15171A] border border-[#252830] rounded-lg p-3">
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <span className="text-xs font-semibold text-[#ECEEF2] whitespace-nowrap">
          {tr('Escopos em Tempo Real', 'Real-Time Scopes')}
        </span>
        <div className="flex items-center gap-1 bg-[#101114] p-0.5 rounded border border-[#22252C]">
          {scopeLabels.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeScope(item.id)}
              className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                scopeType === item.id
                  ? 'bg-[#252830] text-[#E58E26]'
                  : 'text-[#8B929E] hover:text-[#ECEEF2]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <canvas
        ref={canvasRef}
        width={380}
        height={160}
        className="w-full h-36 rounded border border-[#22252C] bg-[#0D0E11]"
      />
      <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono tabular-nums text-[#7B828F]">
        <span>IRE 0–100 · Rec.709</span>
        <span>
          {scopeType === 'vectorscope'
            ? tr('Linha Âmbar = Tom de Pele', 'Amber Line = Skin Tone')
            : tr('Leitura ao Vivo', 'Live Readout')}
        </span>
      </div>
    </div>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, Waves, Sparkles, SlidersHorizontal, CopyCheck } from 'lucide-react';
import type { AudioFadeCurve, AudioTrackClip, TimelineClip } from '../types/studio';
import { formatTimecode } from '../engine/colorEngine';
import {
  AUDIO_FADE_CURVES,
  evaluateAudioFadeGain,
  resolveClipAudioFades,
} from '../engine/audioFades';
import { useLanguage } from '../i18n/LanguageContext';

interface AudioSpectrumPanelProps {
  clip: TimelineClip;
  clips?: TimelineClip[];
  autoAudioFades?: boolean;
  audioTrack?: AudioTrackClip;
  currentTime: number;
  isPlaying: boolean;
  fps: number;
  analyserNode: AnalyserNode | null;
  onUpdateClip: (id: string, patch: Partial<TimelineClip>) => void;
  onUpdateAllClips?: (nextClips: TimelineClip[], toastMessage?: string) => void;
  onToggleAutoAudioFades?: (enabled: boolean) => void;
  onSeek: (time: number) => void;
}

interface DecodedClipAudio {
  peaks: number[]; // 64 normalized 0..1 peak samples across clip
  maxPeakDb: number;
  noiseFloorDb: number;
  hasRealAudio: boolean;
  buffer: AudioBuffer | null;
}

const BAND_LABELS = ['32Hz', '63Hz', '125Hz', '250Hz', '500Hz', '1kHz', '2kHz', '4kHz', '8kHz', '16kHz'];
const NUM_BANDS = 32;

function linearToDb(amp: number): number {
  if (amp <= 0.0001) return -60;
  return Math.max(-60, Math.min(0, 20 * Math.log10(amp)));
}

export const AudioSpectrumPanel: React.FC<AudioSpectrumPanelProps> = ({
  clip,
  clips = [clip],
  autoAudioFades = true,
  audioTrack,
  currentTime,
  isPlaying,
  fps,
  analyserNode,
  onUpdateClip,
  onUpdateAllClips,
  onToggleAutoAudioFades,
  onSeek,
}) => {
  const { lang, tr } = useLanguage();
  const spectrumCanvasRef = useRef<HTMLCanvasElement>(null);
  const waveformCanvasRef = useRef<HTMLCanvasElement>(null);
  const peakHoldRef = useRef<Float32Array>(new Float32Array(NUM_BANDS));
  const decodedCacheRef = useRef<Map<string, DecodedClipAudio>>(new Map());
  const [decodedInfo, setDecodedInfo] = useState<DecodedClipAudio | null>(null);
  const [decoding, setDecoding] = useState(false);

  const highPass = Boolean(clip.highPassEnabled);
  const noiseReduction = clip.noiseReduction ?? 0;
  const clipVolume = clip.volume;

  const clipIndex = useMemo(() => {
    const idx = clips.findIndex((c) => c.id === clip.id);
    return idx >= 0 ? idx : 0;
  }, [clips, clip.id]);

  const resolvedFades = useMemo(
    () => resolveClipAudioFades(clips, clipIndex, autoAudioFades !== false),
    [clips, clipIndex, autoAudioFades]
  );

  // Decode real audio buffer for uploaded video clips, or synthesize deterministic envelope for plates/soundtrack
  useEffect(() => {
    let cancelled = false;

    const buildSyntheticProfile = (): DecodedClipAudio => {
      const seed = (audioTrack?.waveformSeed ?? 17) + clip.name.length * 3;
      const peaks: number[] = [];
      let maxAmp = 0.01;
      for (let i = 0; i < 64; i++) {
        const t = i / 64;
        const base =
          0.26 +
          0.24 * Math.abs(Math.sin(t * Math.PI * 5 + seed)) +
          0.18 * Math.abs(Math.cos(t * Math.PI * 13 + seed * 0.7)) +
          (i % 11 === 0 ? 0.16 : 0);
        const val = Math.min(0.95, base);
        if (val > maxAmp) maxAmp = val;
        peaks.push(val);
      }
      return {
        peaks,
        maxPeakDb: linearToDb(maxAmp),
        noiseFloorDb: -48,
        hasRealAudio: false,
        buffer: null,
      };
    };

    const cached = decodedCacheRef.current.get(clip.src);
    if (cached) {
      setDecodedInfo(cached);
      return;
    }

    if (clip.type !== 'video') {
      const synth = buildSyntheticProfile();
      decodedCacheRef.current.set(clip.src, synth);
      setDecodedInfo(synth);
      return;
    }

    setDecoding(true);
    fetch(clip.src)
      .then((res) => res.arrayBuffer())
      .then(async (arr) => {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        try {
          const audioBuf = await ctx.decodeAudioData(arr);
          const channel = audioBuf.getChannelData(0);
          const numBins = 64;
          const blockSize = Math.max(1, Math.floor(channel.length / numBins));
          const peaks: number[] = [];
          let globalMax = 0.0001;
          const sortedEnergy: number[] = [];

          for (let b = 0; b < numBins; b++) {
            const start = b * blockSize;
            const end = Math.min(channel.length, start + blockSize);
            let peak = 0;
            let sumSq = 0;
            const step = Math.max(1, Math.floor((end - start) / 120));
            let count = 0;
            for (let i = start; i < end; i += step) {
              const v = Math.abs(channel[i]);
              if (v > peak) peak = v;
              sumSq += v * v;
              count++;
            }
            const rms = Math.sqrt(sumSq / Math.max(1, count));
            sortedEnergy.push(rms);
            if (peak > globalMax) globalMax = peak;
            peaks.push(peak);
          }

          sortedEnergy.sort((a, b) => a - b);
          const floorRms = sortedEnergy[Math.floor(sortedEnergy.length * 0.15)] || 0.002;

          const result: DecodedClipAudio = {
            peaks,
            maxPeakDb: linearToDb(globalMax),
            noiseFloorDb: linearToDb(floorRms),
            hasRealAudio: true,
            buffer: audioBuf,
          };
          decodedCacheRef.current.set(clip.src, result);
          if (!cancelled) setDecodedInfo(result);
        } finally {
          ctx.close().catch(() => {});
        }
      })
      .catch(() => {
        const fallback = buildSyntheticProfile();
        decodedCacheRef.current.set(clip.src, fallback);
        if (!cancelled) setDecodedInfo(fallback);
      })
      .finally(() => {
        if (!cancelled) setDecoding(false);
      });

    return () => {
      cancelled = true;
    };
  }, [clip.src, clip.type, clip.name, audioTrack?.waveformSeed]);

  // Effective scaled metrics reflecting clip volume & noise filters
  const effectiveMetrics = useMemo(() => {
    const baseMax = decodedInfo?.maxPeakDb ?? -8.2;
    const baseFloor = decodedInfo?.noiseFloorDb ?? -48;
    const volDb = clipVolume <= 0.01 ? -60 : 20 * Math.log10(clipVolume);
    const floorReduction = (highPass ? 5.5 : 0) + noiseReduction * 11;
    const maxPeakDb = Math.max(-60, Math.min(0, baseMax + volDb));
    const noiseFloorDb = Math.max(-60, Math.min(-12, baseFloor + volDb - floorReduction));
    return {
      maxPeakDb,
      noiseFloorDb,
      isClipping: maxPeakDb > -1.2,
      elevatedNoise: noiseFloorDb > -38,
    };
  }, [decodedInfo, clipVolume, highPass, noiseReduction]);

  // Draw 32-band Frequency Spectrum Analyzer
  useEffect(() => {
    const canvas = spectrumCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const freqData = analyserNode ? new Uint8Array(analyserNode.frequencyBinCount) : null;

    const drawSpectrum = () => {
      const w = canvas.width;
      const h = canvas.height;

      ctx.fillStyle = '#0D0E11';
      ctx.fillRect(0, 0, w, h);

      // Low-end background rumble region (< ~120Hz = first 5 bands)
      const rumbleWidth = (5 / NUM_BANDS) * w;
      ctx.fillStyle = highPass ? 'rgba(52, 211, 153, 0.04)' : 'rgba(229, 142, 38, 0.06)';
      ctx.fillRect(0, 0, rumbleWidth, h);

      // Horizontal dBFS gridlines
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1;
      [0.2, 0.45, 0.7].forEach((yFrac) => {
        const y = Math.round(h * yFrac) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      });

      // Vertical cut line at ~100Hz
      ctx.strokeStyle = highPass ? 'rgba(52, 211, 153, 0.35)' : 'rgba(255,255,255,0.1)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(rumbleWidth, 0);
      ctx.lineTo(rumbleWidth, h);
      ctx.stroke();
      ctx.setLineDash([]);

      // Compute 32 frequency band amplitudes (0..1)
      const bands = new Float32Array(NUM_BANDS);
      if (isPlaying && analyserNode && freqData) {
        analyserNode.getByteFrequencyData(freqData);
        for (let b = 0; b < NUM_BANDS; b++) {
          const binIdx = Math.min(
            freqData.length - 1,
            Math.floor((b / NUM_BANDS) * freqData.length * 0.8)
          );
          bands[b] = freqData[binIdx] / 255;
        }
      }

      // Blend with decoded PCM FFT / clip envelope so scrubbing & paused state are also informative
      const localProgress =
        clip.duration > 0
          ? Math.max(0, Math.min(1, (currentTime - clip.startTime) / clip.duration))
          : 0.25;
      const waveformIdx = Math.min(63, Math.floor(localProgress * 64));
      const localAmp = decodedInfo?.peaks[waveformIdx] ?? 0.4;

      const barGap = 2;
      const barW = (w - barGap * (NUM_BANDS - 1)) / NUM_BANDS;
      const peakHold = peakHoldRef.current;

      for (let b = 0; b < NUM_BANDS; b++) {
        // Synthetic / decoded spectral shape at current frame
        const speechTilt = Math.exp(-Math.pow((b - 11) / 9, 2)) * 0.72;
        const rumble = b < 5 ? 0.34 * (1 - b / 6) : 0;
        const hiss = b > 21 ? 0.22 * ((b - 21) / 11) : 0;
        const mod =
          0.75 + 0.25 * Math.sin(currentTime * 6 + b * 0.85 + (audioTrack?.waveformSeed ?? 5));

        let amp = (speechTilt * localAmp * mod + rumble + hiss) * clipVolume;

        // If playing with live analyser, mix real FFT energy
        if (isPlaying && analyserNode) {
          amp = Math.max(amp * 0.65, bands[b] * Math.max(0.5, clipVolume));
        }

        // Apply active High-Pass 100Hz & Noise Reduction visually so user sees the effect immediately
        if (highPass && b < 5) {
          const cutFactor = 0.14 + (b / 5) * 0.26;
          amp *= cutFactor;
        }
        if (noiseReduction > 0) {
          // Attenuate low-level noise floor & upper hiss
          const hissMask = b > 19 ? 0.55 : 0.22;
          amp = Math.max(0, amp - noiseReduction * hissMask * 0.35);
        }

        const clamped = Math.max(0.02, Math.min(1, amp));
        if (clamped >= peakHold[b]) {
          peakHold[b] = clamped;
        } else {
          peakHold[b] = Math.max(clamped, peakHold[b] - 0.014);
        }

        const barH = clamped * (h - 8);
        const x = b * (barW + barGap);
        const y = h - barH;

        // Color coding: crimson clipping > 0.88, amber hot > 0.68, emerald nominal
        if (clamped > 0.88) {
          ctx.fillStyle = '#EF4444';
        } else if (clamped > 0.68) {
          ctx.fillStyle = '#E58E26';
        } else if (b < 5 && !highPass) {
          ctx.fillStyle = '#D97706';
        } else {
          ctx.fillStyle = '#34D399';
        }
        ctx.fillRect(x, y, Math.max(2, barW), barH);

        // Peak-hold cap
        const capY = Math.max(2, h - peakHold[b] * (h - 8) - 2);
        ctx.fillStyle = peakHold[b] > 0.88 ? '#FCA5A5' : '#ECEEF2';
        ctx.fillRect(x, capY, Math.max(2, barW), 1.5);
      }

      if (isPlaying) {
        rafId = requestAnimationFrame(drawSpectrum);
      }
    };

    drawSpectrum();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [
    clip.startTime,
    clip.duration,
    clipVolume,
    highPass,
    noiseReduction,
    currentTime,
    isPlaying,
    analyserNode,
    decodedInfo,
    audioTrack?.waveformSeed,
  ]);

  // Draw Peak Envelope Waveform across the Clip
  useEffect(() => {
    const canvas = waveformCanvasRef.current;
    if (!canvas || !decodedInfo) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#0D0E11';
    ctx.fillRect(0, 0, w, h);

    // Center zero line
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    // Noise floor threshold band
    const floorNorm = Math.min(0.45, Math.pow(10, effectiveMetrics.noiseFloorDb / 20) * 1.4);
    const floorBandH = Math.max(4, floorNorm * h);
    ctx.fillStyle = 'rgba(229, 142, 38, 0.08)';
    ctx.fillRect(0, h / 2 - floorBandH / 2, w, floorBandH);

    const peaks = decodedInfo.peaks;
    const step = w / peaks.length;
    const noiseFactor = 1 - noiseReduction * 0.25;

    peaks.forEach((rawPeak, i) => {
      const tLocal = ((i + 0.5) / peaks.length) * clip.duration;
      const fadeEnv = evaluateAudioFadeGain(
        tLocal,
        clip.duration,
        resolvedFades.fadeInSec,
        resolvedFades.fadeOutSec,
        resolvedFades.curve
      );
      const scaled = Math.min(1, rawPeak * clipVolume * noiseFactor * fadeEnv);
      const barH = Math.max(2, scaled * (h - 8));
      const x = i * step;
      const y = (h - barH) / 2;

      ctx.fillStyle = scaled > 0.88 ? '#EF4444' : scaled > 0.7 ? '#E58E26' : '#34D399';
      ctx.fillRect(x, y, Math.max(1.5, step - 1.5), barH);
    });

    // Draw Fade-In & Fade-Out gain envelope overlay across waveform
    if (resolvedFades.isEnabled && clip.duration > 0) {
      ctx.save();
      ctx.beginPath();
      const samples = 48;
      for (let i = 0; i <= samples; i++) {
        const frac = i / samples;
        const tLocal = frac * clip.duration;
        const env = evaluateAudioFadeGain(
          tLocal,
          clip.duration,
          resolvedFades.fadeInSec,
          resolvedFades.fadeOutSec,
          resolvedFades.curve
        );
        const x = frac * w;
        const y = h - 4 - env * (h - 10);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }

    // Playhead indicator inside clip waveform
    const localProgress =
      clip.duration > 0
        ? Math.max(0, Math.min(1, (currentTime - clip.startTime) / clip.duration))
        : 0;
    const px = localProgress * w;
    ctx.strokeStyle = '#ECEEF2';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, h);
    ctx.stroke();
  }, [
    decodedInfo,
    clipVolume,
    noiseReduction,
    effectiveMetrics.noiseFloorDb,
    currentTime,
    clip.startTime,
    clip.duration,
    resolvedFades.fadeInSec,
    resolvedFades.fadeOutSec,
    resolvedFades.curve,
    resolvedFades.isEnabled,
  ]);

  const handleWaveformClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(clip.startTime + frac * clip.duration);
  };

  const handleNormalizePeaks = () => {
    const rawMaxDb = decodedInfo?.maxPeakDb ?? -8.2;
    const targetDb = -1.5;
    const deltaDb = targetDb - rawMaxDb;
    const nextVol = Math.max(0.15, Math.min(1.5, Number(Math.pow(10, deltaDb / 20).toFixed(2))));
    onUpdateClip(clip.id, { volume: nextVol });
  };

  return (
    <div className="px-3 py-3 border-t border-[#1F2229] bg-[#101215] space-y-3">
      {/* Header Telemetry Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Waves className="w-4 h-4 text-[#34D399]" />
          <span className="text-xs font-semibold text-[#ECEEF2]">
            {tr('Visualizador de Espectro e Picos de Áudio', 'Audio Spectrum & Peak Visualizer')}
          </span>
          <span className="text-[11px] text-[#8B929E]">
            {decoding
              ? tr('Decodificando áudio...', 'Decoding audio...')
              : decodedInfo?.hasRealAudio
              ? tr('Faixa PCM do vídeo', 'Video PCM track')
              : tr('Barramento de áudio do clipe', 'Clip audio bus')}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums">
          <span className={effectiveMetrics.isClipping ? 'text-[#F87171] font-semibold' : 'text-[#34D399]'}>
            {tr('Pico Máx:', 'Max Peak:')} {effectiveMetrics.maxPeakDb.toFixed(1)} dBFS
            {effectiveMetrics.isClipping ? tr(' (Clipando)', ' (Clipping)') : ''}
          </span>
          <span className="text-[#4B5563]" aria-hidden="true">·</span>
          <span className={effectiveMetrics.elevatedNoise ? 'text-[#E58E26]' : 'text-[#9CA3AF]'}>
            {tr('Ruído de Fundo:', 'Noise Floor:')} {effectiveMetrics.noiseFloorDb.toFixed(1)} dBFS
          </span>
          <span className="text-[#4B5563]" aria-hidden="true">·</span>
          <span className="text-[#8B929E]">{formatTimecode(currentTime, fps)}</span>
        </div>
      </div>

      {/* Main Split: Spectrum + Peak Waveform & Cleanup Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
        {/* 32-Band Frequency Spectrum */}
        <div className="lg:col-span-6 bg-[#14161A] border border-[#232730] rounded p-2.5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[10px] text-[#8B929E] mb-1.5">
            <span>{tr('Espectro de Frequências (32 Bandas)', 'Frequency Spectrum (32 Bands)')}</span>
            <span className={highPass ? 'text-[#34D399]' : 'text-[#E58E26]'}>
              {highPass
                ? tr('Corte < 100 Hz Ativo', 'High-Pass < 100 Hz Active')
                : tr('Graves < 120 Hz sem filtro', 'Sub < 120 Hz unfiltered')}
            </span>
          </div>
          <canvas
            ref={spectrumCanvasRef}
            width={420}
            height={104}
            className="w-full h-24 rounded border border-[#1E222A] bg-[#0D0E11]"
          />
          <div className="flex items-center justify-between text-[9px] font-mono tabular-nums text-[#6B7280] mt-1 px-0.5">
            {BAND_LABELS.map((lbl) => (
              <span key={lbl}>{lbl}</span>
            ))}
          </div>
        </div>

        {/* Clip Peak Waveform Envelope */}
        <div className="lg:col-span-3 bg-[#14161A] border border-[#232730] rounded p-2.5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[10px] text-[#8B929E] mb-1.5">
            <span>{tr('Picos no Clipe', 'Clip Peaks')}</span>
            <span className="text-[#6B7280]">{tr('Clique para navegar', 'Click to scrub')}</span>
          </div>
          <canvas
            ref={waveformCanvasRef}
            width={240}
            height={104}
            onClick={handleWaveformClick}
            className="w-full h-24 rounded border border-[#1E222A] bg-[#0D0E11] cursor-pointer"
          />
          <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[#7B828F] mt-1">
            <span>0.0s</span>
            <span>{tr('Faixa âmbar = Piso ruído', 'Amber band = Noise floor')}</span>
            <span>{clip.duration.toFixed(1)}s</span>
          </div>
        </div>

        {/* Fast Cleanup & Gain Controls */}
        <div className="lg:col-span-3 bg-[#14161A] border border-[#232730] rounded p-2.5 flex flex-col justify-between gap-2.5">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 text-[#CBD5E1]">
                <Volume2 className="w-3.5 h-3.5 text-[#34D399]" />
                {tr('Ganho do Clipe', 'Clip Gain')}
              </span>
              <span className="font-mono tabular-nums text-[#ECEEF2]">
                {Math.round(clipVolume * 100)}% ({linearToDb(clipVolume).toFixed(1)} dB)
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1.5}
              step={0.02}
              value={clipVolume}
              onChange={(e) => onUpdateClip(clip.id, { volume: Number(e.target.value) })}
              className="w-full studio-slider"
              aria-label={tr('Ganho de volume do clipe', 'Clip volume gain')}
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 text-[#CBD5E1]">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#E58E26]" />
                {tr('Redução de Ruído', 'Noise Reduction')}
              </span>
              <span className="font-mono tabular-nums text-[#ECEEF2]">
                {Math.round(noiseReduction * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={noiseReduction}
              onChange={(e) => onUpdateClip(clip.id, { noiseReduction: Number(e.target.value) })}
              className="w-full studio-slider"
              aria-label={tr('Redução de ruído de fundo', 'Background noise reduction')}
            />
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => onUpdateClip(clip.id, { highPassEnabled: !highPass })}
              className={`px-2 py-1.5 rounded border text-[11px] font-medium transition-colors whitespace-nowrap ${
                highPass
                  ? 'bg-[#173028] border-[#34D399] text-[#A7F3D0]'
                  : 'bg-[#1A1D24] border-[#2C313B] text-[#CBD5E1] hover:border-[#424957]'
              }`}
              title={tr('Remove zumbido grave e ruído de vento abaixo de 100 Hz', 'Removes low rumble and wind noise below 100 Hz')}
            >
              {tr('Corte 100Hz', '100Hz Cut')}
            </button>

            <button
              type="button"
              onClick={handleNormalizePeaks}
              className="flex items-center justify-center gap-1 px-2 py-1.5 rounded bg-[#1A1D24] hover:bg-[#252A34] border border-[#2C313B] text-[11px] font-medium text-[#ECEEF2] transition-colors whitespace-nowrap"
              title={tr('Ajusta ganho para -1.5 dBFS sem distorção', 'Normalizes gain to -1.5 dBFS without clipping')}
            >
              <Sparkles className="w-3 h-3 text-[#E58E26]" />
              {tr('Normalizar', 'Normalize')}
            </button>
          </div>
        </div>
      </div>

      {/* Automatic Audio Transition Fade-In & Fade-Out Controls */}
      <div className="bg-[#14161A] border border-[#232730] rounded p-2.5 flex flex-wrap items-center justify-between gap-3 text-[11px]">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-semibold text-[#ECEEF2] whitespace-nowrap">
            {tr('Fades de Transição de Áudio', 'Audio Transition Fades')}
          </span>

          <button
            type="button"
            onClick={() => {
              if (!autoAudioFades && onToggleAutoAudioFades) {
                onToggleAutoAudioFades(true);
              }
              const nextAuto = !(clip.audioAutoFade !== false && clip.audioFadeIn === undefined && clip.audioFadeOut === undefined);
              onUpdateClip(clip.id, {
                audioAutoFade: nextAuto,
                audioFadeIn: nextAuto ? undefined : 0,
                audioFadeOut: nextAuto ? undefined : 0,
              });
            }}
            className={`px-2 py-1 rounded border text-[10px] font-semibold transition-colors whitespace-nowrap ${
              clip.audioAutoFade !== false &&
              clip.audioFadeIn === undefined &&
              clip.audioFadeOut === undefined &&
              autoAudioFades
                ? 'bg-[#122D25] border-[#34D399] text-[#A7F3D0]'
                : 'bg-[#1A1D24] border-[#2C313B] text-[#9CA3AF] hover:text-white'
            }`}
            title={tr(
              'Sincroniza automaticamente o fade-in e fade-out com as transições entre clipes',
              'Automatically sync audio fade-in and fade-out with clip transitions'
            )}
          >
            {tr('Auto Transição', 'Auto Transition')}
          </button>

          <label className="flex items-center gap-1.5 text-[#9CA3AF]">
            <span className="whitespace-nowrap">
              {tr('Fade In:', 'Fade In:')}
            </span>
            <input
              type="range"
              min={0}
              max={Math.min(3, Math.max(0.5, Number((clip.duration * 0.5).toFixed(2))))}
              step={0.05}
              value={resolvedFades.fadeInSec}
              onChange={(e) =>
                onUpdateClip(clip.id, {
                  audioAutoFade: true,
                  audioFadeIn: Number(e.target.value),
                })
              }
              className="w-20 studio-slider"
              aria-label={tr('Duração do fade-in de áudio', 'Audio fade-in duration')}
            />
            <span className="font-mono tabular-nums text-[#34D399] w-14">
              {resolvedFades.fadeInSec.toFixed(2)}s
              {resolvedFades.isAutoIn ? '·A' : ''}
            </span>
          </label>

          <label className="flex items-center gap-1.5 text-[#9CA3AF]">
            <span className="whitespace-nowrap">
              {tr('Fade Out:', 'Fade Out:')}
            </span>
            <input
              type="range"
              min={0}
              max={Math.min(3, Math.max(0.5, Number((clip.duration * 0.5).toFixed(2))))}
              step={0.05}
              value={resolvedFades.fadeOutSec}
              onChange={(e) =>
                onUpdateClip(clip.id, {
                  audioAutoFade: true,
                  audioFadeOut: Number(e.target.value),
                })
              }
              className="w-20 studio-slider"
              aria-label={tr('Duração do fade-out de áudio', 'Audio fade-out duration')}
            />
            <span className="font-mono tabular-nums text-[#38BDF8] w-14">
              {resolvedFades.fadeOutSec.toFixed(2)}s
              {resolvedFades.isAutoOut ? '·A' : ''}
            </span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded bg-[#181B22] border border-[#292F3B] p-0.5 text-[10px]">
            {AUDIO_FADE_CURVES.map((c) => {
              const selected = resolvedFades.curve === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() =>
                    onUpdateClip(clip.id, { audioFadeCurve: c.id as AudioFadeCurve })
                  }
                  className={`px-2 py-0.5 rounded font-medium transition-colors whitespace-nowrap ${
                    selected
                      ? 'bg-[#173028] text-[#A7F3D0]'
                      : 'text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  {lang === 'en' ? c.labelEn : c.label}
                </button>
              );
            })}
          </div>

          {onUpdateAllClips && clips.length > 1 && (
            <button
              type="button"
              onClick={() => {
                const nextClips = clips.map((c) => ({
                  ...c,
                  audioAutoFade: clip.audioAutoFade ?? true,
                  audioFadeIn: clip.audioFadeIn,
                  audioFadeOut: clip.audioFadeOut,
                  audioFadeCurve: resolvedFades.curve,
                }));
                onUpdateAllClips(
                  nextClips,
                  tr(
                    `Configuração de fade de áudio aplicada a todos os ${clips.length} clipes.`,
                    `Audio fade settings applied to all ${clips.length} clips.`
                  )
                );
              }}
              className="flex items-center gap-1 px-2 py-1 rounded bg-[#122620] hover:bg-[#19352D] border border-[#34D399]/40 text-[10px] font-medium text-[#A7F3D0] transition-colors whitespace-nowrap"
              title={tr(
                'Copiar curva e modo de fade de áudio para todos os clipes da linha do tempo',
                'Copy audio fade curve and mode to all timeline clips'
              )}
            >
              <CopyCheck className="w-3 h-3" />
              {tr('Aplicar em Todos', 'Apply to All')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

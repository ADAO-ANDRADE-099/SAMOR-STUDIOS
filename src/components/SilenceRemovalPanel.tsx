import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  CheckCircle2,
  Film,
  Loader2,
  Scissors,
  Trash2,
  Undo2,
  VolumeX,
} from 'lucide-react';
import type { TimelineClip } from '../types/studio';
import { formatTimecode } from '../engine/colorEngine';
import {
  analyzeClipAudioEnvelope,
  computeKeptSpeechIntervals,
  DecodedAudioEnvelope,
  detectSilentSegments,
  generateSpeechWithSilencesDemoVideo,
  SpeechKeepInterval,
} from '../engine/silenceDetection';
import { useLanguage } from '../i18n/LanguageContext';

interface SilenceRemovalPanelProps {
  clip: TimelineClip;
  currentTime: number;
  fps: number;
  hasUndoSplits: boolean;
  onApplySilenceAction: (
    clipId: string,
    keepIntervals: SpeechKeepInterval[],
    mode: 'remove' | 'split-only'
  ) => void;
  onUndoLastSplits: () => void;
  onCreateAndSelectDemoVideo: (blobUrl: string, duration: number, name: string) => void;
  onSeek: (time: number) => void;
}

export const SilenceRemovalPanel: React.FC<SilenceRemovalPanelProps> = ({
  clip,
  currentTime,
  fps,
  hasUndoSplits,
  onApplySilenceAction,
  onUndoLastSplits,
  onCreateAndSelectDemoVideo,
  onSeek,
}) => {
  const { tr } = useLanguage();
  const [phase, setPhase] = useState<'idle' | 'analyzing' | 'creating-demo'>('idle');
  const [progressPct, setProgressPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [envelope, setEnvelope] = useState<DecodedAudioEnvelope | null>(null);

  // Configurable thresholds
  const [thresholdDb, setThresholdDb] = useState<number>(-34);
  const [minSilenceSec, setMinSilenceSec] = useState<number>(0.45);
  const [paddingSec, setPaddingSec] = useState<number>(0.1);
  const [excludedIds, setExcludedIds] = useState<Set<string>>(new Set());

  const canvasRef = useRef<HTMLCanvasElement>(null);

  const runAnalysis = async () => {
    if (clip.type !== 'video') return;
    setPhase('analyzing');
    setErrorMsg(null);
    setProgressPct(0);
    try {
      const result = await analyzeClipAudioEnvelope(
        clip.src,
        clip.inPoint,
        clip.duration,
        clip.speed,
        clip.volume,
        setProgressPct
      );
      setEnvelope(result);
      setExcludedIds(new Set());
    } catch (err: any) {
      setEnvelope(null);
      setErrorMsg(err?.message || tr('Falha ao analisar o áudio do clipe.', 'Failed to analyze clip audio.'));
    } finally {
      setPhase('idle');
    }
  };

  // Auto-analyze whenever a video clip is selected in this drawer
  useEffect(() => {
    setEnvelope(null);
    setErrorMsg(null);
    setExcludedIds(new Set());
    if (clip.type === 'video') {
      runAnalysis();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clip.id, clip.src, clip.inPoint, clip.duration, clip.speed, clip.volume]);

  const detectedSilences = useMemo(() => {
    if (!envelope) return [];
    return detectSilentSegments(envelope, thresholdDb, minSilenceSec, paddingSec);
  }, [envelope, thresholdDb, minSilenceSec, paddingSec]);

  const activeSilences = useMemo(
    () => detectedSilences.filter((s) => !excludedIds.has(s.id)),
    [detectedSilences, excludedIds]
  );

  const keptIntervals = useMemo(
    () => computeKeptSpeechIntervals(clip.duration, activeSilences),
    [clip.duration, activeSilences]
  );

  const totalRemovedSec = useMemo(
    () => activeSilences.reduce((sum, s) => sum + s.durationSec, 0),
    [activeSilences]
  );

  const savedPercent =
    clip.duration > 0 ? Math.min(99, Math.round((totalRemovedSec / clip.duration) * 100)) : 0;

  // Render interactive dBFS waveform + threshold line + shaded silence cut bands
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !envelope) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#0D0E11';
    ctx.fillRect(0, 0, w, h);

    // dBFS horizontal reference lines (-20, -40 dB)
    const dbToY = (db: number) => {
      const norm = Math.max(0, Math.min(1, (db + 60) / 60));
      return h - 6 - norm * (h - 14);
    };

    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    [-20, -40].forEach((db) => {
      const y = Math.round(dbToY(db)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    });

    // Shaded silence cut zones
    detectedSilences.forEach((sil) => {
      const isExcluded = excludedIds.has(sil.id);
      const x1 = (sil.startSec / Math.max(0.1, envelope.durationSec)) * w;
      const x2 = (sil.endSec / Math.max(0.1, envelope.durationSec)) * w;
      const bandW = Math.max(3, x2 - x1);

      ctx.fillStyle = isExcluded
        ? 'rgba(139, 146, 158, 0.10)'
        : 'rgba(248, 113, 113, 0.22)';
      ctx.fillRect(x1, 0, bandW, h);

      if (!isExcluded) {
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.75)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(x1, 0);
        ctx.lineTo(x1, h);
        ctx.moveTo(x1 + bandW, 0);
        ctx.lineTo(x1 + bandW, h);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    });

    // Draw RMS bars
    const samples = envelope.samples;
    const step = w / Math.max(1, samples.length);
    samples.forEach((s, i) => {
      const barTop = dbToY(s.rmsDb);
      const barH = Math.max(2, h - 4 - barTop);
      const x = i * step;
      const belowThreshold = s.rmsDb < thresholdDb;

      ctx.fillStyle = belowThreshold ? '#64748B' : '#34D399';
      ctx.fillRect(x, barTop, Math.max(1.5, step - 1), barH);
    });

    // Draw configurable threshold line
    const threshY = Math.round(dbToY(thresholdDb)) + 0.5;
    ctx.strokeStyle = '#E58E26';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(0, threshY);
    ctx.lineTo(w, threshY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#E58E26';
    ctx.font = '10px monospace';
    ctx.fillText(`${tr('Limite', 'Threshold')} ${thresholdDb} dBFS`, 8, Math.max(12, threshY - 4));

    // Playhead needle inside clip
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
  }, [envelope, detectedSilences, excludedIds, thresholdDb, currentTime, clip.startTime, clip.duration, tr]);

  const toggleSegment = (id: string) => {
    setExcludedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleGenerateDemoVideo = async () => {
    setErrorMsg(null);
    setProgressPct(0);
    setPhase('creating-demo');
    try {
      const res = await generateSpeechWithSilencesDemoVideo(setProgressPct);
      onCreateAndSelectDemoVideo(res.blobUrl, res.duration, res.name);
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          tr('Erro ao gerar vídeo de demonstração com pausas.', 'Error generating demo video with pauses.')
      );
    } finally {
      setPhase('idle');
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(clip.startTime + frac * clip.duration);
  };

  return (
    <div className="px-3 py-3 border-t border-[#1F2229] bg-[#101215] space-y-3">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <AudioLines className="w-4 h-4 text-[#E58E26] shrink-0" />
          <span className="text-xs font-semibold text-[#ECEEF2] whitespace-nowrap">
            {tr('Remoção Inteligente de Silêncio', 'Smart Silence Removal')}
          </span>
          <span className="text-[11px] text-[#8B929E] truncate max-w-[240px]">
            {clip.name} · {clip.duration.toFixed(1)}s
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasUndoSplits && (
            <button
              type="button"
              onClick={onUndoLastSplits}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#1E2128] hover:bg-[#282C35] border border-[#2D323D] text-xs text-[#CBD5E1] transition-colors whitespace-nowrap"
            >
              <Undo2 className="w-3.5 h-3.5" />
              {tr('Desfazer Cortes', 'Undo Splits')}
            </button>
          )}

          {clip.type === 'video' ? (
            <>
              <button
                type="button"
                disabled={phase !== 'idle'}
                onClick={runAnalysis}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#1A1D24] hover:bg-[#242832] border border-[#2C313B] text-xs font-medium text-[#CBD5E1] transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                {phase === 'analyzing' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E58E26]" />
                ) : (
                  <AudioLines className="w-3.5 h-3.5 text-[#34D399]" />
                )}
                {phase === 'analyzing'
                  ? `${tr('Analisando', 'Analyzing')} (${progressPct}%)`
                  : tr('Reanalisar Áudio', 'Re-analyze Audio')}
              </button>

              {activeSilences.length > 0 && keptIntervals.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => onApplySilenceAction(clip.id, keptIntervals, 'split-only')}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#1D2026] hover:bg-[#272B33] border border-[#343A46] text-xs font-medium text-[#ECEEF2] transition-colors whitespace-nowrap"
                    title={tr(
                      'Cria pontos de corte na timeline mantendo os trechos silenciosos para revisão manual',
                      'Creates split points on timeline keeping silent segments for manual review'
                    )}
                  >
                    <Scissors className="w-3.5 h-3.5 text-[#E58E26]" />
                    {tr('Sugerir Cortes na Timeline', 'Suggest Timeline Cuts')}
                  </button>

                  <button
                    type="button"
                    onClick={() => onApplySilenceAction(clip.id, keptIntervals, 'remove')}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#E58E26] hover:bg-[#F09A32] text-[#111214] text-xs font-semibold transition-colors whitespace-nowrap"
                    title={tr(
                      'Remove os trechos silenciosos selecionados e junta os blocos ativos',
                      'Removes selected silent segments and joins active speech blocks'
                    )}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {tr('Remover', 'Remove')} {activeSilences.length}{' '}
                    {activeSilences.length === 1 ? tr('Silêncio', 'Silence') : tr('Silêncios', 'Silences')} (-
                    {totalRemovedSec.toFixed(1)}s)
                  </button>
                </>
              )}
            </>
          ) : (
            <button
              type="button"
              disabled={phase !== 'idle'}
              onClick={handleGenerateDemoVideo}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#E58E26] hover:bg-[#F09A32] text-[#111214] text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              {phase === 'creating-demo' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Film className="w-3.5 h-3.5" />
              )}
              {phase === 'creating-demo'
                ? `${tr('Gerando vídeo com pausas', 'Generating video with pauses')} (${progressPct}%)`
                : tr('Gerar Vídeo com Pausas de Teste (8s)', 'Generate Demo Speech Video (8s)')}
            </button>
          )}
        </div>
      </div>

      {clip.type !== 'video' && (
        <p className="text-xs text-[#8B929E]">
          {tr(
            'A remoção inteligente de silêncio analisa a faixa de áudio real de clipes de vídeo (MP4, WebM, MOV). Importe um vídeo falado na Biblioteca de Mídia ou gere o vídeo de teste com pausas ao lado.',
            'Smart silence removal analyzes the real audio track of video clips (MP4, WebM, MOV). Import a spoken video in the Media Pool or generate the demo speech video on the right.'
          )}
        </p>
      )}

      {phase !== 'idle' && (
        <div className="w-full h-1.5 rounded-full bg-[#181B20] overflow-hidden">
          <div
            className="h-full bg-[#E58E26] transition-all duration-150"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      )}

      {errorMsg && (
        <div className="px-3 py-2 rounded bg-[#2B1618] border border-[#7F1D1D] text-xs text-[#FCA5A5]">
          {errorMsg}
        </div>
      )}

      {/* Analysis Workspace when envelope is decoded */}
      {envelope && (
        <div className="space-y-3">
          {/* Interactive Envelope + Threshold Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
            {/* Waveform Envelope Canvas */}
            <div className="lg:col-span-8 bg-[#14161A] border border-[#232730] rounded p-2.5 flex flex-col justify-between">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8B929E] mb-1.5">
                <span>
                  {tr(
                    'Envelope de Volume (dBFS) · Clique para posicionar o cursor',
                    'Volume Envelope (dBFS) · Click to scrub playhead'
                  )}
                </span>
                <span className="font-mono tabular-nums">
                  {tr('Pico:', 'Peak:')} <span className="text-[#34D399]">{envelope.maxPeakDb.toFixed(1)} dBFS</span>
                  {' · '}
                  {tr('Mínimo:', 'Floor:')} <span className="text-[#CBD5E1]">{envelope.minFloorDb.toFixed(1)} dBFS</span>
                </span>
              </div>

              <canvas
                ref={canvasRef}
                width={720}
                height={108}
                onClick={handleCanvasClick}
                className="w-full h-24 rounded border border-[#1E222A] bg-[#0D0E11] cursor-pointer"
              />

              <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[#7B828F] mt-1">
                <span>0.0s</span>
                <span>
                  {tr(
                    'Verde = Áudio ativo · Faixa vermelha = Silêncio sugerido para corte',
                    'Green = Active audio · Red band = Suggested silence cut'
                  )}
                </span>
                <span>{clip.duration.toFixed(1)}s</span>
              </div>
            </div>

            {/* Threshold & Timing Parameters */}
            <div className="lg:col-span-4 bg-[#14161A] border border-[#232730] rounded p-2.5 flex flex-col justify-between gap-2.5">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#CBD5E1]">
                    {tr('Limite de Volume (Silêncio)', 'Volume Threshold (Silence)')}
                  </span>
                  <span className="font-mono tabular-nums text-[#E58E26] font-semibold">
                    {thresholdDb} dBFS
                  </span>
                </div>
                <input
                  type="range"
                  min={-55}
                  max={-15}
                  step={1}
                  value={thresholdDb}
                  onChange={(e) => setThresholdDb(Number(e.target.value))}
                  className="w-full studio-slider"
                  aria-label={tr('Limite de volume para detectar silêncio em dBFS', 'Silence volume threshold in dBFS')}
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#CBD5E1]">{tr('Duração Mínima da Pausa', 'Minimum Pause Duration')}</span>
                  <span className="font-mono tabular-nums text-[#ECEEF2]">
                    {minSilenceSec.toFixed(2)}s
                  </span>
                </div>
                <input
                  type="range"
                  min={0.25}
                  max={2.0}
                  step={0.05}
                  value={minSilenceSec}
                  onChange={(e) => setMinSilenceSec(Number(e.target.value))}
                  className="w-full studio-slider"
                  aria-label={tr('Duração mínima do silêncio em segundos', 'Minimum silence duration in seconds')}
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#CBD5E1]">{tr('Margem de Segurança (Respiro)', 'Safety Padding (Breath)')}</span>
                  <span className="font-mono tabular-nums text-[#ECEEF2]">
                    {paddingSec.toFixed(2)}s
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.35}
                  step={0.05}
                  value={paddingSec}
                  onChange={(e) => setPaddingSec(Number(e.target.value))}
                  className="w-full studio-slider"
                  aria-label={tr('Margem de segurança antes e depois do corte', 'Safety padding before and after cut')}
                />
              </div>
            </div>
          </div>

          {/* Suggested Cuts List */}
          {detectedSilences.length > 0 ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-[#34D399]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {detectedSilences.length}{' '}
                    {detectedSilences.length === 1
                      ? tr('pausa silenciosa sugerida', 'silent pause suggested')
                      : tr('pausas silenciosas sugeridas', 'silent pauses suggested')}{' '}
                    {tr('abaixo de', 'below')} {thresholdDb} dBFS
                  </span>
                </div>
                <span className="font-mono tabular-nums text-[11px] text-[#CBD5E1]">
                  {tr('Selecionados:', 'Selected:')} {activeSilences.length} · {tr('Economia estimada:', 'Time saved:')} -{totalRemovedSec.toFixed(1)}s ({savedPercent}%)
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 max-h-36 overflow-y-auto pr-0.5">
                {detectedSilences.map((sil, idx) => {
                  const isChecked = !excludedIds.has(sil.id);
                  return (
                    <div
                      key={sil.id}
                      className={`flex items-center gap-2 p-2 rounded border text-left transition-colors ${
                        isChecked
                          ? 'bg-[#191517] border-[#7F1D1D]/70 text-[#ECEEF2]'
                          : 'bg-[#15171B] border-[#242830] text-[#8B929E] opacity-75'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleSegment(sil.id)}
                        aria-label={tr(`Selecionar silêncio ${idx + 1} para corte`, `Select silence ${idx + 1} to cut`)}
                        className="accent-[#E58E26] cursor-pointer shrink-0"
                      />
                      <button
                        type="button"
                        onClick={() => onSeek(clip.startTime + sil.startSec + 0.02)}
                        className="min-w-0 flex-1 text-left"
                        title={tr('Clique para ir até este trecho silencioso no monitor', 'Click to jump to this silent segment')}
                      >
                        <div className="flex items-center justify-between gap-1 text-[11px]">
                          <span className="font-medium truncate">
                            {tr(`Silêncio 0${idx + 1}`, `Silence 0${idx + 1}`)}
                          </span>
                          <span className="font-mono tabular-nums text-[#F87171] shrink-0">
                            -{sil.durationSec.toFixed(1)}s
                          </span>
                        </div>
                        <div className="text-[10px] font-mono tabular-nums text-[#8B929E] truncate mt-0.5">
                          {formatTimecode(clip.startTime + sil.startSec, fps)} →{' '}
                          {formatTimecode(clip.startTime + sil.endSec, fps)} · {sil.avgDb} dB
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 px-3 py-2 rounded bg-[#14161A] border border-[#232730] text-xs text-[#8B929E]">
              <VolumeX className="w-4 h-4 text-[#8B929E] shrink-0" />
              <span>
                {tr(
                  `Nenhum trecho abaixo de ${thresholdDb} dBFS com duração mínima de ${minSilenceSec.toFixed(2)}s foi encontrado. Aumente o limite em dBFS para detectar pausas mais sutis.`,
                  `No segment below ${thresholdDb} dBFS lasting at least ${minSilenceSec.toFixed(2)}s was found. Raise the dBFS threshold to detect subtler pauses.`
                )}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

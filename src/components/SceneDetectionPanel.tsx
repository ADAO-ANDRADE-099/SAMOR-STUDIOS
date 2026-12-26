import React, { useEffect, useState } from 'react';
import { ScanEye, Loader2, Scissors, Undo2, Film, CheckCircle2 } from 'lucide-react';
import type { TimelineClip } from '../types/studio';
import {
  DetectedSceneCut,
  extractVideoKeyframes,
  generateMultiSceneTestVideo,
} from '../engine/sceneDetection';
import { formatTimecode } from '../engine/colorEngine';
import { useLanguage } from '../i18n/LanguageContext';

interface SceneDetectionPanelProps {
  clip: TimelineClip;
  fps: number;
  hasUndoSplits: boolean;
  onApplySceneSplits: (clipId: string, cutOffsetsSec: number[]) => void;
  onUndoLastSplits: () => void;
  onCreateAndSelectDemoVideo: (blobUrl: string, duration: number, name: string) => void;
  onSeek: (time: number) => void;
}

export const SceneDetectionPanel: React.FC<SceneDetectionPanelProps> = ({
  clip,
  fps,
  hasUndoSplits,
  onApplySceneSplits,
  onUndoLastSplits,
  onCreateAndSelectDemoVideo,
  onSeek,
}) => {
  const { lang, tr } = useLanguage();
  const [phase, setPhase] = useState<'idle' | 'extracting' | 'analyzing' | 'creating-demo'>('idle');
  const [extractProgress, setExtractProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [summaryPt, setSummaryPt] = useState<string | null>(null);
  const [detectedCuts, setDetectedCuts] = useState<DetectedSceneCut[]>([]);

  useEffect(() => {
    setErrorMsg(null);
    setSummaryPt(null);
    setDetectedCuts([]);
  }, [clip.id, clip.src]);

  const handleRunSceneDetection = async () => {
    if (clip.type !== 'video') return;
    setErrorMsg(null);
    setSummaryPt(null);
    setDetectedCuts([]);
    setExtractProgress(0);
    setPhase('extracting');

    try {
      const frames = await extractVideoKeyframes(
        clip.src,
        clip.inPoint,
        clip.duration,
        clip.speed,
        setExtractProgress
      );

      setPhase('analyzing');
      const res = await fetch('/api/ai/detect-scenes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clipName: clip.name,
          clipDurationSec: clip.duration,
          frames,
          lang,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || tr('Falha ao detectar cenas com IA.', 'AI scene detection failed.'));
      }

      const cuts: DetectedSceneCut[] = Array.isArray(data.cuts) ? data.cuts : [];
      setDetectedCuts(cuts);
      setSummaryPt(
        data.summaryPt ||
          tr(`${cuts.length} cortes de cena detectados.`, `${cuts.length} scene cuts detected.`)
      );

      if (cuts.length > 0) {
        onApplySceneSplits(
          clip.id,
          cuts.map((c) => c.timestampSec)
        );
      }
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Erro ao analisar cenas do vídeo.', 'Error analyzing video scenes.'));
    } finally {
      setPhase('idle');
    }
  };

  const handleGenerateDemoVideo = async () => {
    setErrorMsg(null);
    setExtractProgress(0);
    setPhase('creating-demo');
    try {
      const res = await generateMultiSceneTestVideo(setExtractProgress);
      onCreateAndSelectDemoVideo(res.blobUrl, res.duration, res.name);
    } catch (err: any) {
      setErrorMsg(
        err?.message || tr('Erro ao gerar vídeo de demonstração.', 'Error generating demo video.')
      );
    } finally {
      setPhase('idle');
    }
  };

  return (
    <div className="px-3 py-3 border-t border-[#1F2229] bg-[#101215] space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ScanEye className="w-4 h-4 text-[#E58E26]" />
          <span className="text-xs font-semibold text-[#ECEEF2]">
            {tr('Detecção Automática de Cenas por IA', 'AI Automatic Scene Detection')}
          </span>
          <span className="text-[11px] text-[#8B929E] truncate max-w-[220px]">
            {clip.name} · {clip.duration.toFixed(1)}s
          </span>
        </div>

        <div className="flex items-center gap-2">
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
            <button
              type="button"
              disabled={phase !== 'idle'}
              onClick={handleRunSceneDetection}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#E58E26] hover:bg-[#F09A32] text-[#111214] text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              {phase === 'extracting' || phase === 'analyzing' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Scissors className="w-3.5 h-3.5" />
              )}
              {phase === 'extracting'
                ? `${tr('Extraindo quadros', 'Extracting frames')} (${extractProgress}%)`
                : phase === 'analyzing'
                ? tr('Analisando mudanças visuais...', 'Analyzing visual changes...')
                : tr('Detectar e Dividir Cenas (IA)', 'Detect & Split Scenes (AI)')}
            </button>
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
                ? `${tr('Gerando vídeo', 'Generating video')} (${extractProgress}%)`
                : tr('Gerar Vídeo Multi-Cenas de Teste (10s)', 'Generate Multi-Scene Test Video (10s)')}
            </button>
          )}
        </div>
      </div>

      {clip.type !== 'video' && (
        <p className="text-xs text-[#8B929E]">
          {tr(
            'A detecção de cenas funciona em clipes de vídeo importados (MP4, WebM, MOV). Importe um vídeo longo na Biblioteca de Mídia ou gere o vídeo de teste multi-cenas ao lado para testar o corte automático por IA.',
            'Scene detection works on imported video clips (MP4, WebM, MOV). Import a video in the Media Pool or generate the multi-scene test video on the right to test AI auto-splitting.'
          )}
        </p>
      )}

      {(phase === 'extracting' || phase === 'creating-demo') && (
        <div className="w-full h-1.5 rounded-full bg-[#181B20] overflow-hidden">
          <div
            className="h-full bg-[#E58E26] transition-all duration-150"
            style={{ width: `${extractProgress}%` }}
          />
        </div>
      )}

      {errorMsg && (
        <div className="px-3 py-2 rounded bg-[#2B1618] border border-[#7F1D1D] text-xs text-[#FCA5A5]">
          {errorMsg}
        </div>
      )}

      {summaryPt && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs text-[#34D399]">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{summaryPt}</span>
          </div>

          {detectedCuts.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {detectedCuts.map((cut, idx) => (
                <button
                  key={`${cut.timestampSec}-${idx}`}
                  type="button"
                  onClick={() => onSeek(clip.startTime + cut.timestampSec)}
                  className="p-2 rounded bg-[#15171B] hover:bg-[#1C2027] border border-[#242830] text-left transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[#ECEEF2] truncate">{cut.sceneLabel}</span>
                    <span className="font-mono tabular-nums text-[11px] text-[#E58E26] shrink-0">
                      {formatTimecode(clip.startTime + cut.timestampSec, fps)}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#8B929E] line-clamp-1 mt-0.5">
                    {cut.reasonPt}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

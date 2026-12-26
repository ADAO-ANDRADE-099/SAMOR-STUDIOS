import React, { useState } from 'react';
import { Pipette, Undo2, CopyCheck, Loader2, SlidersHorizontal } from 'lucide-react';
import type { ColorGrade } from '../types/studio';
import {
  AI_SKIN_AND_WB_PRESETS,
  applyPresetToGrade,
  cloneGrade,
} from '../engine/colorEngine';
import { useLanguage } from '../i18n/LanguageContext';

export interface AiDiagnosisResult {
  diagnosisPt: string;
  detectedLighting: string;
  skinToneStatus: string;
  modeLabel: string;
}

interface AiSkinColorPanelProps {
  grade: ColorGrade;
  clipName: string;
  eyedropperActive: boolean;
  onToggleEyedropper: () => void;
  onCaptureFrameBase64: () => string | null;
  onApplyGrade: (next: ColorGrade) => void;
  onApplyGradeToAllClips: (next: ColorGrade) => void;
}

export const AiSkinColorPanel: React.FC<AiSkinColorPanelProps> = ({
  grade,
  clipName,
  eyedropperActive,
  onToggleEyedropper,
  onCaptureFrameBase64,
  onApplyGrade,
  onApplyGradeToAllClips,
}) => {
  const { lang, tr } = useLanguage();
  const [loadingMode, setLoadingMode] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [diagnosis, setDiagnosis] = useState<AiDiagnosisResult | null>(null);
  const [previousGrade, setPreviousGrade] = useState<ColorGrade | null>(null);

  const runAiCorrection = async (
    mode: 'skin-balance' | 'auto-white-balance' | 'cinema-quick',
    modeLabel: string
  ) => {
    setErrorMsg(null);
    const frameBase64 = onCaptureFrameBase64();
    if (!frameBase64) {
      setErrorMsg(
        tr(
          'Nenhum frame ativo disponível no monitor para análise.',
          'No active frame available in monitor for analysis.'
        )
      );
      return;
    }

    setLoadingMode(mode);
    const snapshotBefore = cloneGrade(grade);

    try {
      const res = await fetch('/api/ai/auto-color', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: frameBase64,
          mode,
          lang,
          currentGrade: {
            temperature: grade.temperature,
            tint: grade.tint,
            contrast: grade.contrast,
          },
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data?.error || tr('Falha na análise de cor por IA.', 'AI color analysis failed.')
        );
      }

      const adj = data.adjustment;
      const next: ColorGrade = {
        ...cloneGrade(grade),
        presetId: `ai-${mode}`,
        presetName: modeLabel,
        temperature: Number(adj.temperature ?? grade.temperature),
        tint: Number(adj.tint ?? grade.tint),
        contrast: Number(adj.contrast ?? grade.contrast),
        pivot: Number(adj.pivot ?? grade.pivot),
        saturation: Number(adj.saturation ?? grade.saturation),
        vibrance: Number(adj.vibrance ?? grade.vibrance),
        highlights: Number(adj.highlights ?? grade.highlights),
        shadows: Number(adj.shadows ?? grade.shadows),
        lift: {
          ...grade.lift,
          luma: Number(adj.liftLuma ?? grade.lift.luma),
        },
        gamma: {
          r: Number(adj.gammaR ?? grade.gamma.r),
          g: Number(adj.gammaG ?? grade.gamma.g),
          b: Number(adj.gammaB ?? grade.gamma.b),
          luma: Number(adj.gammaLuma ?? grade.gamma.luma),
        },
        gain: {
          ...grade.gain,
          luma: Number(adj.gainLuma ?? grade.gain.luma),
        },
      };

      setPreviousGrade(snapshotBefore);
      setDiagnosis({
        diagnosisPt:
          adj.diagnosisPt ||
          tr('Ajuste calibrado para o frame atual.', 'Adjustment calibrated for current frame.'),
        detectedLighting:
          adj.detectedLighting || tr('Iluminação mista', 'Mixed lighting'),
        skinToneStatus:
          adj.skinToneStatus || tr('Tons médios equilibrados', 'Balanced midtones'),
        modeLabel,
      });
      onApplyGrade(next);
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Erro ao conectar ao serviço de IA.', 'Error connecting to AI service.'));
    } finally {
      setLoadingMode(null);
    }
  };

  const handleUndoAi = () => {
    if (!previousGrade) return;
    onApplyGrade(previousGrade);
    setPreviousGrade(null);
    setDiagnosis(null);
  };

  return (
    <div className="bg-[#15171A] border border-[#252830] rounded-lg p-3.5 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-xs font-semibold text-[#ECEEF2] truncate">
            {tr(
              'Assistente Rápido de Pele e Balanço de Branco',
              'Quick Skin Tone & White Balance Assistant'
            )}
          </h3>
          <p className="text-[11px] text-[#8B929E] truncate">
            {tr('Clipe ativo:', 'Active clip:')} {clipName}
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleEyedropper}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
            eyedropperActive
              ? 'bg-[#E58E26] text-[#111214] border-[#E58E26]'
              : 'bg-[#1D2026] text-[#ECEEF2] border-[#2E333D] hover:border-[#464D5B]'
          }`}
        >
          <Pipette className="w-3.5 h-3.5" />
          {eyedropperActive
            ? tr('Clique no cinza/branco', 'Click neutral gray/white')
            : tr('Conta-gotas WB', 'WB Eyedropper')}
        </button>
      </div>

      {/* Primary 1-Click AI Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <button
          type="button"
          disabled={loadingMode !== null}
          onClick={() =>
            runAiCorrection('skin-balance', tr('Pele Equilibrada (IA)', 'Balanced Skin (AI)'))
          }
          className="flex items-center justify-center gap-2 px-3 py-2.5 rounded bg-[#1E2128] hover:bg-[#262A33] border border-[#2E333D] text-xs font-medium text-[#ECEEF2] transition-colors disabled:opacity-50 whitespace-nowrap"
        >
          {loadingMode === 'skin-balance' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E58E26]" />
          ) : (
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#E58E26]" />
          )}
          {tr('Equilibrar Pele (IA)', 'Balance Skin (AI)')}
        </button>

        <button
          type="button"
          disabled={loadingMode !== null}
          onClick={() =>
            runAiCorrection('auto-white-balance', tr('Balanço Auto (IA)', 'Auto WB (AI)'))
          }
          className="flex items-center justify-center gap-2 px-3 py-2.5 rounded bg-[#1E2128] hover:bg-[#262A33] border border-[#2E333D] text-xs font-medium text-[#ECEEF2] transition-colors disabled:opacity-50 whitespace-nowrap"
        >
          {loadingMode === 'auto-white-balance' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E58E26]" />
          ) : (
            <Pipette className="w-3.5 h-3.5 text-[#E58E26]" />
          )}
          {tr('Balanço Branco (IA)', 'White Balance (AI)')}
        </button>

        <button
          type="button"
          disabled={loadingMode !== null}
          onClick={() =>
            runAiCorrection('cinema-quick', tr('Correção Completa (IA)', 'Full Auto Grade (AI)'))
          }
          className="flex items-center justify-center gap-2 px-3 py-2.5 rounded bg-[#E58E26] hover:bg-[#F09A32] text-xs font-semibold text-[#111214] transition-colors disabled:opacity-50 whitespace-nowrap"
        >
          {loadingMode === 'cinema-quick' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : null}
          {tr('Correção Expressa (IA)', 'Express Grade (AI)')}
        </button>
      </div>

      {/* Error State */}
      {errorMsg && (
        <div className="px-3 py-2 rounded bg-[#2B1618] border border-[#7F1D1D] text-xs text-[#FCA5A5]">
          {errorMsg}
        </div>
      )}

      {/* AI Diagnosis Summary */}
      {diagnosis && (
        <div className="px-3 py-2.5 rounded bg-[#1B1E24] border border-[#2D323D] space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#E58E26]">
              {diagnosis.modeLabel}
            </span>
            <div className="flex items-center gap-2">
              {previousGrade && (
                <button
                  type="button"
                  onClick={handleUndoAi}
                  className="flex items-center gap-1 text-[11px] text-[#9CA3AF] hover:text-[#ECEEF2] transition-colors"
                >
                  <Undo2 className="w-3 h-3" />
                  {tr('Desfazer', 'Undo')}
                </button>
              )}
              <button
                type="button"
                onClick={() => onApplyGradeToAllClips(grade)}
                className="flex items-center gap-1 text-[11px] text-[#ECEEF2] hover:text-[#E58E26] transition-colors"
              >
                <CopyCheck className="w-3 h-3" />
                {tr('Aplicar a todos', 'Apply to all')}
              </button>
            </div>
          </div>
          <p className="text-xs text-[#D1D5DB]">{diagnosis.diagnosisPt}</p>
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#8B929E]">
            <span>{tr('Luz:', 'Light:')} {diagnosis.detectedLighting}</span>
            <span aria-hidden="true">·</span>
            <span>{tr('Pele:', 'Skin:')} {diagnosis.skinToneStatus}</span>
          </div>
        </div>
      )}

      {/* Instant Deterministic Presets for Skin & Lighting */}
      <div className="pt-2 border-t border-[#22252C]">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-medium text-[#9CA3AF]">
            {tr('Predefinições Rápidas de Pele e Iluminação', 'Quick Skin & Lighting Presets')}
          </span>
          <button
            type="button"
            onClick={() => onApplyGradeToAllClips(grade)}
            className="text-[11px] text-[#E58E26] hover:underline whitespace-nowrap"
          >
            {tr('Sincronizar grade na timeline', 'Sync grade across timeline')}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {AI_SKIN_AND_WB_PRESETS.map((preset) => {
            const active = grade.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setPreviousGrade(cloneGrade(grade));
                  onApplyGrade(applyPresetToGrade(preset));
                }}
                className={`text-left px-2.5 py-2 rounded border transition-colors ${
                  active
                    ? 'bg-[#252830] border-[#E58E26] text-[#ECEEF2]'
                    : 'bg-[#111215] border-[#242830] text-[#CBD5E1] hover:border-[#3A404D]'
                }`}
              >
                <div className="text-xs font-medium truncate">{preset.name}</div>
                <div className="text-[11px] text-[#8B929E] line-clamp-1 mt-0.5">
                  {preset.description}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

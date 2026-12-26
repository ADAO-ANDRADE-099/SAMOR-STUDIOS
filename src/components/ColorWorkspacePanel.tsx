import React, { useState } from 'react';
import { RotateCcw, CloudUpload, Check } from 'lucide-react';
import type { CloudLutPreset, ColorGrade, ColorWheelOffset, NodeToggles } from '../types/studio';
import {
  CINEMA_LUT_PRESETS,
  applyPresetToGrade,
  cloneGrade,
  createDefaultGrade,
  createNeutralWheel,
} from '../engine/colorEngine';
import { ColorWheels } from './ColorWheels';
import { ToneCurveEditor } from './ToneCurveEditor';
import { AiSkinColorPanel } from './AiSkinColorPanel';
import { useLanguage } from '../i18n/LanguageContext';

type ColorSubTab = 'ai-skin' | 'wheels' | 'curves' | 'luts';

interface ColorWorkspacePanelProps {
  grade: ColorGrade;
  clipName: string;
  cloudLuts: CloudLutPreset[];
  eyedropperActive: boolean;
  onToggleEyedropper: () => void;
  onCaptureFrameBase64: () => string | null;
  onChangeGrade: (next: ColorGrade) => void;
  onApplyGradeToAllClips: (next: ColorGrade) => void;
  onSaveGradeAsCloudLut: (name: string, grade: ColorGrade) => Promise<void>;
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  defaultVal: number;
  format?: (v: number) => string;
  onChange: (v: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step,
  defaultVal,
  format,
  onChange,
}) => {
  const { tr } = useLanguage();
  const modified = Math.abs(value - defaultVal) > 0.005;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <button
          type="button"
          onDoubleClick={() => onChange(defaultVal)}
          title={tr('Clique duplo para resetar', 'Double-click to reset')}
          className="text-[#CBD5E1] hover:text-white text-left"
        >
          {label}
        </button>
        <span className={`font-mono tabular-nums ${modified ? 'text-[#E58E26]' : 'text-[#8B929E]'}`}>
          {format ? format(value) : value.toFixed(2)}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full studio-slider"
      />
    </div>
  );
};

export const ColorWorkspacePanel: React.FC<ColorWorkspacePanelProps> = ({
  grade,
  clipName,
  cloudLuts,
  eyedropperActive,
  onToggleEyedropper,
  onCaptureFrameBase64,
  onChangeGrade,
  onApplyGradeToAllClips,
  onSaveGradeAsCloudLut,
}) => {
  const { tr } = useLanguage();
  const [subTab, setSubTab] = useState<ColorSubTab>('ai-skin');
  const [newLutName, setNewLutName] = useState('');
  const [savingLut, setSavingLut] = useState(false);

  const toggleNode = (key: keyof NodeToggles) => {
    onChangeGrade({
      ...grade,
      nodes: {
        ...grade.nodes,
        [key]: !grade.nodes[key],
      },
    });
  };

  const handleWheelChange = (
    key: 'lift' | 'gamma' | 'gain' | 'offset',
    value: ColorWheelOffset
  ) => {
    onChangeGrade({ ...grade, [key]: value });
  };

  const handleWheelReset = (key: 'lift' | 'gamma' | 'gain' | 'offset') => {
    onChangeGrade({ ...grade, [key]: createNeutralWheel() });
  };

  const handleSaveLut = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLutName.trim()) return;
    setSavingLut(true);
    try {
      await onSaveGradeAsCloudLut(newLutName.trim(), grade);
      setNewLutName('');
    } finally {
      setSavingLut(false);
    }
  };

  const NODE_ITEMS: { key: keyof NodeToggles; title: string; num: string }[] = [
    { key: 'exposure', num: '01', title: tr('Exposição', 'Exposure') },
    { key: 'balance', num: '02', title: tr('Pele & Balanço', 'Skin & Balance') },
    { key: 'curvesAndLut', num: '03', title: tr('Curva & LUT', 'Curve & LUT') },
    { key: 'filmEffects', num: '04', title: tr('Filme & Vinheta', 'Film & Vignette') },
  ];

  return (
    <div className="space-y-3">
      {/* Serial Color Node Graph Strip */}
      <div className="bg-[#15171A] border border-[#252830] rounded-lg px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-[#8B929E] mr-1">
            {tr('Nós de Cor:', 'Color Nodes:')}
          </span>
          {NODE_ITEMS.map((node, idx) => {
            const active = grade.nodes[node.key];
            return (
              <React.Fragment key={node.key}>
                <button
                  type="button"
                  onClick={() => toggleNode(node.key)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#1D2027] border-[#E58E26]/70 text-[#ECEEF2]'
                      : 'bg-[#111215] border-[#252830] text-[#6B7280] line-through'
                  }`}
                  title={tr('Clique para ativar/ignorar este nó', 'Click to toggle/bypass this node')}
                >
                  <span className="font-mono text-[10px] text-[#E58E26]">{node.num}</span>
                  <span>{node.title}</span>
                </button>
                {idx < NODE_ITEMS.length - 1 && (
                  <span className="text-[#4B5563] text-xs" aria-hidden="true">
                    →
                  </span>
                )}
              </React.Fragment>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onChangeGrade(createDefaultGrade())}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs text-[#9CA3AF] hover:text-white hover:bg-[#22252C] transition-colors whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          {tr('Resetar Tudo', 'Reset All')}
        </button>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 bg-[#15171A] p-1 rounded-lg border border-[#252830]">
        {[
          { id: 'ai-skin', label: tr('IA Pele & Balanço', 'AI Skin & Balance') },
          { id: 'wheels', label: tr('Rodas Primárias', 'Primary Wheels') },
          { id: 'curves', label: tr('Curvas RGB', 'RGB Curves') },
          { id: 'luts', label: tr('LUTs & Nuvem', 'LUTs & Cloud') },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id as ColorSubTab)}
            className={`flex-1 px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
              subTab === tab.id
                ? 'bg-[#252830] text-[#E58E26]'
                : 'text-[#8B929E] hover:text-[#ECEEF2]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Active Sub-Tab Panel */}
      {subTab === 'ai-skin' && (
        <div className="space-y-3">
          <AiSkinColorPanel
            grade={grade}
            clipName={clipName}
            eyedropperActive={eyedropperActive}
            onToggleEyedropper={onToggleEyedropper}
            onCaptureFrameBase64={onCaptureFrameBase64}
            onApplyGrade={onChangeGrade}
            onApplyGradeToAllClips={onApplyGradeToAllClips}
          />

          {/* Essential Quick Fine-Tuning Sliders right below AI for rapid tweaks */}
          <div className="bg-[#15171A] border border-[#252830] rounded-lg p-3.5 grid grid-cols-2 sm:grid-cols-3 gap-x-5 gap-y-3">
            <SliderRow
              label={tr('Temperatura', 'Temperature')}
              value={grade.temperature}
              min={-100}
              max={100}
              step={1}
              defaultVal={0}
              format={(v) => `${v > 0 ? '+' : ''}${Math.round(v)}`}
              onChange={(v) => onChangeGrade({ ...grade, temperature: v })}
            />
            <SliderRow
              label={tr('Matiz (Tint)', 'Tint')}
              value={grade.tint}
              min={-100}
              max={100}
              step={1}
              defaultVal={0}
              format={(v) => `${v > 0 ? '+' : ''}${Math.round(v)}`}
              onChange={(v) => onChangeGrade({ ...grade, tint: v })}
            />
            <SliderRow
              label={tr('Contraste', 'Contrast')}
              value={grade.contrast}
              min={0.6}
              max={1.6}
              step={0.01}
              defaultVal={1}
              onChange={(v) => onChangeGrade({ ...grade, contrast: v })}
            />
            <SliderRow
              label={tr('Vibrance (Pele Segura)', 'Vibrance (Skin Safe)')}
              value={grade.vibrance}
              min={-0.6}
              max={0.8}
              step={0.02}
              defaultVal={0}
              onChange={(v) => onChangeGrade({ ...grade, vibrance: v })}
            />
            <SliderRow
              label={tr('Realces', 'Highlights')}
              value={grade.highlights}
              min={-0.8}
              max={0.8}
              step={0.02}
              defaultVal={0}
              onChange={(v) => onChangeGrade({ ...grade, highlights: v })}
            />
            <SliderRow
              label={tr('Sombras', 'Shadows')}
              value={grade.shadows}
              min={-0.8}
              max={0.8}
              step={0.02}
              defaultVal={0}
              onChange={(v) => onChangeGrade({ ...grade, shadows: v })}
            />
          </div>
        </div>
      )}

      {subTab === 'wheels' && (
        <div className="space-y-3">
          <ColorWheels
            lift={grade.lift}
            gamma={grade.gamma}
            gain={grade.gain}
            offset={grade.offset}
            onChangeWheel={handleWheelChange}
            onResetWheel={handleWheelReset}
          />

          <div className="bg-[#15171A] border border-[#252830] rounded-lg p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-3">
            <SliderRow
              label={tr('Temperatura', 'Temperature')}
              value={grade.temperature}
              min={-100}
              max={100}
              step={1}
              defaultVal={0}
              format={(v) => `${v > 0 ? '+' : ''}${Math.round(v)}`}
              onChange={(v) => onChangeGrade({ ...grade, temperature: v })}
            />
            <SliderRow
              label={tr('Matiz (Tint)', 'Tint')}
              value={grade.tint}
              min={-100}
              max={100}
              step={1}
              defaultVal={0}
              format={(v) => `${v > 0 ? '+' : ''}${Math.round(v)}`}
              onChange={(v) => onChangeGrade({ ...grade, tint: v })}
            />
            <SliderRow
              label={tr('Contraste', 'Contrast')}
              value={grade.contrast}
              min={0.5}
              max={1.8}
              step={0.01}
              defaultVal={1}
              onChange={(v) => onChangeGrade({ ...grade, contrast: v })}
            />
            <SliderRow
              label={tr('Pivô', 'Pivot')}
              value={grade.pivot}
              min={0.15}
              max={0.85}
              step={0.01}
              defaultVal={0.5}
              onChange={(v) => onChangeGrade({ ...grade, pivot: v })}
            />
            <SliderRow
              label={tr('Saturação', 'Saturation')}
              value={grade.saturation}
              min={0}
              max={1.8}
              step={0.02}
              defaultVal={1}
              onChange={(v) => onChangeGrade({ ...grade, saturation: v })}
            />
            <SliderRow
              label="Vibrance"
              value={grade.vibrance}
              min={-0.6}
              max={0.8}
              step={0.02}
              defaultVal={0}
              onChange={(v) => onChangeGrade({ ...grade, vibrance: v })}
            />
            <SliderRow
              label={tr('Vinheta', 'Vignette')}
              value={grade.vignette}
              min={0}
              max={1}
              step={0.02}
              defaultVal={0}
              onChange={(v) => onChangeGrade({ ...grade, vignette: v })}
            />
            <SliderRow
              label={tr('Granulação', 'Film Grain')}
              value={grade.filmGrain}
              min={0}
              max={1}
              step={0.02}
              defaultVal={0}
              onChange={(v) => onChangeGrade({ ...grade, filmGrain: v })}
            />
          </div>
        </div>
      )}

      {subTab === 'curves' && (
        <ToneCurveEditor
          curves={grade.curves}
          onChange={(curves) => onChangeGrade({ ...grade, curves })}
        />
      )}

      {subTab === 'luts' && (
        <div className="bg-[#15171A] border border-[#252830] rounded-lg p-3.5 space-y-4">
          <div>
            <div className="text-xs font-semibold text-[#ECEEF2] mb-2">
              {tr('LUTs Cinematográficos Integrados', 'Built-in Cinema LUTs')}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {CINEMA_LUT_PRESETS.map((preset) => {
                const active = grade.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      onChangeGrade({
                        ...applyPresetToGrade(preset),
                        masks: grade.masks || [],
                      })
                    }
                    className={`flex items-start justify-between gap-2 p-2.5 rounded border text-left transition-colors ${
                      active
                        ? 'bg-[#242730] border-[#E58E26] text-[#ECEEF2]'
                        : 'bg-[#111215] border-[#242830] text-[#CBD5E1] hover:border-[#3A404D]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">{preset.name}</div>
                      <div className="text-[11px] text-[#8B929E] line-clamp-1 mt-0.5">
                        {preset.description}
                      </div>
                    </div>
                    {active && <Check className="w-3.5 h-3.5 text-[#E58E26] shrink-0 mt-0.5" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-[#22252C] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#ECEEF2]">
                {tr('Salvar Look Atual na Nuvem', 'Save Current Look to Cloud')}
              </span>
            </div>
            <form onSubmit={handleSaveLut} className="flex items-center gap-2">
              <input
                type="text"
                placeholder={tr('Nome do Look (ex: Meu Podcast Quente)', 'Look Name (e.g. Warm Studio)')}
                value={newLutName}
                onChange={(e) => setNewLutName(e.target.value)}
                className="flex-1 px-3 py-1.5 rounded bg-[#111215] border border-[#2A2E38] text-xs text-[#ECEEF2] placeholder:text-[#6B7280] focus:outline-none focus:border-[#E58E26]"
              />
              <button
                type="submit"
                disabled={savingLut || !newLutName.trim()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#E58E26] hover:bg-[#F09A32] text-[#111214] text-xs font-semibold disabled:opacity-50 whitespace-nowrap"
              >
                <CloudUpload className="w-3.5 h-3.5" />
                {savingLut ? tr('Salvando...', 'Saving...') : tr('Salvar Look', 'Save Look')}
              </button>
            </form>

            {cloudLuts.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                {cloudLuts.map((lut) => (
                  <button
                    key={lut.id}
                    type="button"
                    onClick={() => onChangeGrade(cloneGrade(lut.grade))}
                    className="p-2 rounded bg-[#111215] border border-[#242830] hover:border-[#E58E26] text-left transition-colors"
                  >
                    <div className="text-xs font-medium text-[#ECEEF2] truncate">{lut.name}</div>
                    <div className="text-[10px] text-[#8B929E]">
                      {tr('Look da Nuvem', 'Cloud Look')} · {lut.category}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

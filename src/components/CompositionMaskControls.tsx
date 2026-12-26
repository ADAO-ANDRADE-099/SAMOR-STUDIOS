import React from 'react';
import {
  Circle,
  Square,
  Paintbrush,
  Eye,
  EyeOff,
  Trash2,
  Sun,
  Moon,
  FlipHorizontal2,
  Scan,
  RotateCcw,
} from 'lucide-react';
import type {
  SelectiveColorMask,
  SelectiveMaskAdjustments,
  SelectiveMaskShape,
} from '../types/studio';
import {
  createDefaultMaskAdjustments,
  createSelectiveMask,
} from '../engine/colorEngine';
import { useLanguage } from '../i18n/LanguageContext';

interface CompositionMaskControlsProps {
  masks: SelectiveColorMask[];
  selectedMaskId: string | null;
  drawTool: SelectiveMaskShape;
  showRubylith: boolean;
  onChangeDrawTool: (tool: SelectiveMaskShape) => void;
  onSelectMask: (id: string | null) => void;
  onAddMask: (mask: SelectiveColorMask) => void;
  onUpdateMask: (id: string, patch: Partial<SelectiveColorMask>) => void;
  onDeleteMask: (id: string) => void;
  onToggleRubylith: () => void;
}

export const CompositionMaskControls: React.FC<CompositionMaskControlsProps> = ({
  masks,
  selectedMaskId,
  drawTool,
  showRubylith,
  onChangeDrawTool,
  onSelectMask,
  onAddMask,
  onUpdateMask,
  onDeleteMask,
  onToggleRubylith,
}) => {
  const { tr } = useLanguage();
  const activeMask = masks.find((m) => m.id === selectedMaskId) || masks[0] || null;

  const updateAdj = (key: keyof SelectiveMaskAdjustments, val: number) => {
    if (!activeMask) return;
    onUpdateMask(activeMask.id, {
      adjustments: {
        ...activeMask.adjustments,
        [key]: val,
      },
    });
  };

  const handleQuickBrightenFace = () => {
    const mask = createSelectiveMask('ellipse', {
      name: `${tr('Brilhar Rosto', 'Brighten Face')} ${masks.length + 1}`,
      x: 0.5,
      y: 0.4,
      rx: 0.17,
      ry: 0.23,
      feather: 0.6,
      inverted: false,
      adjustments: {
        exposure: 0.34,
        contrast: 0.08,
        temperature: 8,
        saturation: 0.12,
        highlights: 0.06,
        shadows: 0.18,
      },
    });
    onAddMask(mask);
  };

  const handleQuickDarkenBackground = () => {
    const mask = createSelectiveMask('ellipse', {
      name: `${tr('Escurecer Fundo', 'Darken Background')} ${masks.length + 1}`,
      x: 0.5,
      y: 0.45,
      rx: 0.28,
      ry: 0.34,
      feather: 0.72,
      inverted: true,
      adjustments: {
        exposure: -0.46,
        contrast: 0.08,
        temperature: -6,
        saturation: -0.18,
        highlights: -0.18,
        shadows: -0.2,
      },
    });
    onAddMask(mask);
  };

  return (
    <div className="border-t border-[#22252C] bg-[#121418] px-3 py-2.5 space-y-2.5">
      {/* Row 1: Draw Tools, Quick Presets & Multi-Area Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-[#E58E26] mr-1 whitespace-nowrap">
            {tr('Composição:', 'Power Windows:')}
          </span>

          {(
            [
              { id: 'ellipse', label: tr('Elipse', 'Ellipse'), Icon: Circle },
              { id: 'rect', label: tr('Retângulo', 'Rectangle'), Icon: Square },
              { id: 'brush', label: tr('Pincel', 'Brush'), Icon: Paintbrush },
            ] as const
          ).map(({ id, label, Icon }) => {
            const isTool = drawTool === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onChangeDrawTool(id)}
                className={`flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-medium transition-colors whitespace-nowrap ${
                  isTool
                    ? 'bg-[#2C2418] border-[#E58E26] text-[#FDE68A]'
                    : 'bg-[#191C22] border-[#2A2F3A] text-[#CBD5E1] hover:text-white'
                }`}
                title={tr(
                  `Arraste na imagem para criar uma máscara de ${label}`,
                  `Drag on frame to draw a ${label} mask`
                )}
              >
                <Icon className="w-3 h-3" />
                {label}
              </button>
            );
          })}

          <span className="text-[#343A46] mx-0.5 hidden sm:inline">|</span>

          <button
            type="button"
            onClick={handleQuickBrightenFace}
            className="flex items-center gap-1 px-2 py-1 rounded bg-[#1B1F27] hover:bg-[#252A35] border border-[#2C323E] text-[11px] text-[#ECEEF2] transition-colors whitespace-nowrap"
            title={tr(
              'Adicionar área suave para iluminar e aquecer o rosto',
              'Add soft power window to brighten & warm the face'
            )}
          >
            <Sun className="w-3 h-3 text-[#FBBF24]" />
            {tr('+ Brilhar Rosto', '+ Brighten Face')}
          </button>

          <button
            type="button"
            onClick={handleQuickDarkenBackground}
            className="flex items-center gap-1 px-2 py-1 rounded bg-[#1B1F27] hover:bg-[#252A35] border border-[#2C323E] text-[11px] text-[#ECEEF2] transition-colors whitespace-nowrap"
            title={tr(
              'Adicionar máscara invertida para escurecer o fundo ao redor do assunto',
              'Add inverted mask to darken background around subject'
            )}
          >
            <Moon className="w-3 h-3 text-[#93C5FD]" />
            {tr('+ Escurecer Fundo', '+ Darken Bg')}
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleRubylith}
          className={`flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-medium transition-colors whitespace-nowrap ${
            showRubylith
              ? 'bg-[#E58E26] border-[#FDE68A] text-[#111214]'
              : 'bg-[#191C22] border-[#2A2F3A] text-[#CBD5E1] hover:text-white'
          }`}
          title={tr(
            'Destacar em âmbar a área exata afetada pela máscara ativa',
            'Highlight exact area affected by the active mask in amber'
          )}
        >
          <Scan className="w-3 h-3" />
          {tr('Ver Máscara', 'Show Mask')}
        </button>
      </div>

      {/* Multi-Area Mask List */}
      {masks.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {masks.map((m, idx) => {
            const isSel = activeMask?.id === m.id;
            return (
              <div
                key={m.id}
                className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] transition-colors ${
                  isSel
                    ? 'bg-[#232731] border-[#E58E26] text-[#ECEEF2]'
                    : 'bg-[#17191E] border-[#272B35] text-[#9CA3AF] hover:border-[#3D4454]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectMask(m.id)}
                  className="flex items-center gap-1.5 text-left"
                >
                  <span className="font-mono text-[10px] text-[#E58E26]">M{idx + 1}</span>
                  <span className="truncate max-w-[120px] font-medium">{m.name}</span>
                  {m.inverted && (
                    <span className="text-[10px] text-[#93C5FD] font-mono">Inv</span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateMask(m.id, { enabled: !m.enabled })}
                  className="p-0.5 text-[#8B929E] hover:text-white"
                  title={m.enabled ? 'Desativar máscara' : 'Ativar máscara'}
                >
                  {m.enabled ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteMask(m.id)}
                  className="p-0.5 text-[#8B929E] hover:text-[#F87171]"
                  title="Remover área"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="text-[11px] text-[#8B929E]">
          {tr(
            'Clique e arraste diretamente sobre o vídeo para marcar uma ou mais áreas, ou use os atalhos acima.',
            'Click and drag directly on the video frame to draw one or more masks, or use the quick presets above.'
          )}
        </div>
      )}

      {/* Row 2: Active Mask Selective Color Sliders & Inversion */}
      {activeMask && (
        <div className="pt-2 border-t border-[#1E2129] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={activeMask.name}
                onChange={(e) => onUpdateMask(activeMask.id, { name: e.target.value })}
                aria-label={tr('Nome da área de máscara', 'Mask area name')}
                className="bg-[#181B21] border border-[#2B303C] rounded px-2 py-0.5 text-[11px] font-medium text-[#ECEEF2] w-36 focus:outline-none focus:border-[#E58E26]"
              />
              <button
                type="button"
                onClick={() =>
                  onUpdateMask(activeMask.id, { inverted: !activeMask.inverted })
                }
                className={`flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-medium transition-colors whitespace-nowrap ${
                  activeMask.inverted
                    ? 'bg-[#1D283A] border-[#60A5FA] text-[#BFDBFE]'
                    : 'bg-[#181B21] border-[#2B303C] text-[#CBD5E1] hover:text-white'
                }`}
                title={tr('Alternar entre dentro ou fora da área selecionada', 'Toggle inside vs outside selected mask')}
              >
                <FlipHorizontal2 className="w-3 h-3" />
                {activeMask.inverted
                  ? tr('Fora da Área (Invertida)', 'Outside Area (Inverted)')
                  : tr('Dentro da Área', 'Inside Area')}
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                onUpdateMask(activeMask.id, { adjustments: createDefaultMaskAdjustments() })
              }
              className="flex items-center gap-1 text-[11px] text-[#8B929E] hover:text-white whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              {tr('Zerar Cor da Área', 'Reset Mask Color')}
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-3 gap-y-2 text-[11px]">
            <label className="space-y-1">
              <div className="flex justify-between text-[#9CA3AF]">
                <span>{tr('Exposição', 'Exposure')}</span>
                <span className="font-mono tabular-nums text-[#ECEEF2]">
                  {activeMask.adjustments.exposure > 0 ? '+' : ''}
                  {activeMask.adjustments.exposure.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={-1}
                max={1}
                step={0.02}
                value={activeMask.adjustments.exposure}
                onChange={(e) => updateAdj('exposure', Number(e.target.value))}
                className="w-full studio-slider"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between text-[#9CA3AF]">
                <span>{tr('Temperatura', 'Temperature')}</span>
                <span className="font-mono tabular-nums text-[#ECEEF2]">
                  {activeMask.adjustments.temperature > 0 ? '+' : ''}
                  {Math.round(activeMask.adjustments.temperature)}
                </span>
              </div>
              <input
                type="range"
                min={-50}
                max={50}
                step={1}
                value={activeMask.adjustments.temperature}
                onChange={(e) => updateAdj('temperature', Number(e.target.value))}
                className="w-full studio-slider"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between text-[#9CA3AF]">
                <span>{tr('Saturação', 'Saturation')}</span>
                <span className="font-mono tabular-nums text-[#ECEEF2]">
                  {activeMask.adjustments.saturation > 0 ? '+' : ''}
                  {Math.round(activeMask.adjustments.saturation * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={-1}
                max={1}
                step={0.02}
                value={activeMask.adjustments.saturation}
                onChange={(e) => updateAdj('saturation', Number(e.target.value))}
                className="w-full studio-slider"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between text-[#9CA3AF]">
                <span>{tr('Contraste', 'Contrast')}</span>
                <span className="font-mono tabular-nums text-[#ECEEF2]">
                  {activeMask.adjustments.contrast > 0 ? '+' : ''}
                  {activeMask.adjustments.contrast.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={-0.5}
                max={0.5}
                step={0.02}
                value={activeMask.adjustments.contrast}
                onChange={(e) => updateAdj('contrast', Number(e.target.value))}
                className="w-full studio-slider"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between text-[#9CA3AF]">
                <span>{tr('Suavidade', 'Feather')}</span>
                <span className="font-mono tabular-nums text-[#ECEEF2]">
                  {Math.round(activeMask.feather * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.05}
                max={1}
                step={0.02}
                value={activeMask.feather}
                onChange={(e) =>
                  onUpdateMask(activeMask.id, { feather: Number(e.target.value) })
                }
                className="w-full studio-slider"
              />
            </label>

            {activeMask.shape === 'brush' ? (
              <label className="space-y-1">
                <div className="flex justify-between text-[#9CA3AF]">
                  <span>{tr('Raio Pincel', 'Brush Size')}</span>
                  <span className="font-mono tabular-nums text-[#ECEEF2]">
                    {Math.round((activeMask.brushRadius ?? 0.1) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.03}
                  max={0.25}
                  step={0.01}
                  value={activeMask.brushRadius ?? 0.1}
                  onChange={(e) =>
                    onUpdateMask(activeMask.id, { brushRadius: Number(e.target.value) })
                  }
                  className="w-full studio-slider"
                />
              </label>
            ) : (
              <label className="space-y-1">
                <div className="flex justify-between text-[#9CA3AF]">
                  <span>{tr('Opacidade', 'Opacity')}</span>
                  <span className="font-mono tabular-nums text-[#ECEEF2]">
                    {Math.round(activeMask.opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={activeMask.opacity}
                  onChange={(e) =>
                    onUpdateMask(activeMask.id, { opacity: Number(e.target.value) })
                  }
                  className="w-full studio-slider"
                />
              </label>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

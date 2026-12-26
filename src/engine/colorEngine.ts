import type {
  ColorGrade,
  ColorWheelOffset,
  CurvePoint,
  SelectiveColorMask,
  SelectiveMaskAdjustments,
  SelectiveMaskShape,
} from '../types/studio';

export function createNeutralWheel(): ColorWheelOffset {
  return { r: 0, g: 0, b: 0, luma: 0 };
}

export function createDefaultMaskAdjustments(): SelectiveMaskAdjustments {
  return {
    exposure: 0,
    contrast: 0,
    temperature: 0,
    saturation: 0,
    highlights: 0,
    shadows: 0,
  };
}

export function createSelectiveMask(
  shape: SelectiveMaskShape,
  overrides?: Partial<SelectiveColorMask>
): SelectiveColorMask {
  const labelMap: Record<SelectiveMaskShape, string> = {
    ellipse: 'Área Circular',
    rect: 'Área Retangular',
    brush: 'Área Pincelada',
  };
  return {
    id: `mask_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: overrides?.name || labelMap[shape],
    shape,
    enabled: true,
    inverted: false,
    x: 0.5,
    y: 0.45,
    rx: 0.22,
    ry: 0.26,
    feather: 0.45,
    opacity: 1,
    brushRadius: 0.1,
    points: shape === 'brush' ? [] : undefined,
    ...overrides,
    adjustments: {
      ...createDefaultMaskAdjustments(),
      ...(overrides?.adjustments || {}),
    },
  };
}

export function createDefaultGrade(): ColorGrade {
  return {
    presetId: 'rec709-natural',
    presetName: 'Rec.709 Natural',
    lift: createNeutralWheel(),
    gamma: createNeutralWheel(),
    gain: createNeutralWheel(),
    offset: createNeutralWheel(),
    temperature: 0,
    tint: 0,
    contrast: 1,
    pivot: 0.5,
    saturation: 1,
    vibrance: 0,
    highlights: 0,
    shadows: 0,
    clarity: 0,
    vignette: 0,
    filmGrain: 0,
    curves: {
      master: [
        { x: 0, y: 0 },
        { x: 0.25, y: 0.25 },
        { x: 0.75, y: 0.75 },
        { x: 1, y: 1 },
      ],
      red: [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
      ],
      green: [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
      ],
      blue: [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
      ],
    },
    nodes: {
      exposure: true,
      balance: true,
      curvesAndLut: true,
      filmEffects: true,
    },
    masks: [],
  };
}

export function cloneGrade(grade: ColorGrade): ColorGrade {
  return JSON.parse(JSON.stringify(grade));
}

export interface PresetDefinition {
  id: string;
  name: string;
  category: 'Pele & Balanço IA' | 'Cinema LUT' | 'Criador Rápido';
  description: string;
  patch: Partial<ColorGrade>;
}

export const AI_SKIN_AND_WB_PRESETS: PresetDefinition[] = [
  {
    id: 'ai-skin-warm',
    name: 'Pele Natural Quente',
    category: 'Pele & Balanço IA',
    description: 'Realça o subtom dourado saudável da pele preservando brancos neutros.',
    patch: {
      presetId: 'ai-skin-warm',
      presetName: 'Pele Natural Quente',
      temperature: 10,
      tint: 3,
      contrast: 1.06,
      pivot: 0.48,
      saturation: 1.02,
      vibrance: 0.16,
      highlights: -0.08,
      shadows: 0.1,
      gamma: { r: 0.04, g: 0.01, b: -0.03, luma: 0.03 },
      lift: { r: -0.01, g: 0, b: 0.02, luma: 0 },
      gain: { r: 0.02, g: 0.01, b: -0.01, luma: 0 },
    },
  },
  {
    id: 'ai-skin-studio',
    name: 'Estúdio Pele Neutra',
    category: 'Pele & Balanço IA',
    description: 'Equilíbrio limpo para YouTube e entrevistas com iluminação LED ou softbox.',
    patch: {
      presetId: 'ai-skin-studio',
      presetName: 'Estúdio Pele Neutra',
      temperature: 3,
      tint: -2,
      contrast: 1.08,
      pivot: 0.5,
      saturation: 0.98,
      vibrance: 0.12,
      highlights: -0.1,
      shadows: 0.12,
      gamma: { r: 0.02, g: 0, b: -0.01, luma: 0.02 },
      lift: { r: 0, g: 0, b: 0, luma: -0.02 },
      gain: { r: 0, g: 0, b: 0, luma: 0.03 },
    },
  },
  {
    id: 'ai-wb-tungsten',
    name: 'Correção Luz Amarela (Tungstênio)',
    category: 'Pele & Balanço IA',
    description: 'Neutraliza excesso de lâmpada quente interna e devolve brancos reais.',
    patch: {
      presetId: 'ai-wb-tungsten',
      presetName: 'Correção Luz Amarela',
      temperature: -26,
      tint: -4,
      contrast: 1.05,
      saturation: 0.94,
      vibrance: 0.1,
      highlights: -0.12,
      shadows: 0.08,
      gamma: { r: -0.03, g: 0, b: 0.04, luma: 0.02 },
      gain: { r: -0.04, g: 0, b: 0.05, luma: 0.02 },
    },
  },
  {
    id: 'ai-wb-fluorescent',
    name: 'Correção Luz Fluorescente / Verde',
    category: 'Pele & Balanço IA',
    description: 'Remove dominante esverdeada de escritórios e devolve vitalidade ao rosto.',
    patch: {
      presetId: 'ai-wb-fluorescent',
      presetName: 'Correção Fluorescente',
      temperature: 6,
      tint: 20,
      contrast: 1.07,
      saturation: 1.02,
      vibrance: 0.14,
      highlights: -0.05,
      shadows: 0.06,
      gamma: { r: 0.03, g: -0.04, b: 0.02, luma: 0.02 },
    },
  },
];

export const CINEMA_LUT_PRESETS: PresetDefinition[] = [
  {
    id: 'rec709-natural',
    name: 'Rec.709 Natural',
    category: 'Criador Rápido',
    description: 'Perfil neutro balanceado sem estilização.',
    patch: {},
  },
  {
    id: 'kodak-2383',
    name: 'Kodak 2383 Cinema',
    category: 'Cinema LUT',
    description: 'Pretos profundos, meios-tons ricos e realces quentes clássicos.',
    patch: {
      presetId: 'kodak-2383',
      presetName: 'Kodak 2383 Cinema',
      temperature: 8,
      tint: 2,
      contrast: 1.18,
      pivot: 0.46,
      saturation: 1.06,
      vibrance: 0.12,
      highlights: -0.14,
      shadows: -0.06,
      lift: { r: -0.02, g: 0.01, b: 0.04, luma: -0.03 },
      gamma: { r: 0.03, g: 0.01, b: -0.02, luma: 0.01 },
      gain: { r: 0.05, g: 0.02, b: -0.04, luma: 0.02 },
      vignette: 0.22,
      filmGrain: 0.12,
      curves: {
        master: [
          { x: 0, y: 0.02 },
          { x: 0.22, y: 0.18 },
          { x: 0.78, y: 0.84 },
          { x: 1, y: 0.98 },
        ],
        red: [
          { x: 0, y: 0 },
          { x: 1, y: 1 },
        ],
        green: [
          { x: 0, y: 0 },
          { x: 1, y: 1 },
        ],
        blue: [
          { x: 0, y: 0.03 },
          { x: 1, y: 0.95 },
        ],
      },
    },
  },
  {
    id: 'teal-orange',
    name: 'Teal & Orange Pro',
    category: 'Cinema LUT',
    description: 'Separação ciano nas sombras e pele/âmbar vibrante nos realces.',
    patch: {
      presetId: 'teal-orange',
      presetName: 'Teal & Orange Pro',
      temperature: 12,
      tint: -3,
      contrast: 1.16,
      pivot: 0.48,
      saturation: 1.12,
      vibrance: 0.18,
      highlights: -0.1,
      shadows: 0.04,
      lift: { r: -0.08, g: 0.02, b: 0.07, luma: -0.02 },
      gamma: { r: 0.04, g: 0, b: -0.03, luma: 0.02 },
      gain: { r: 0.07, g: 0.02, b: -0.06, luma: 0.02 },
      vignette: 0.18,
    },
  },
  {
    id: 'fuji-eterna',
    name: 'Fuji Eterna Suave',
    category: 'Cinema LUT',
    description: 'Sombras suavemente elevadas com transições orgânicas de contraste.',
    patch: {
      presetId: 'fuji-eterna',
      presetName: 'Fuji Eterna Suave',
      temperature: -3,
      tint: 2,
      contrast: 0.96,
      pivot: 0.52,
      saturation: 0.92,
      vibrance: 0.14,
      highlights: -0.18,
      shadows: 0.16,
      lift: { r: 0.01, g: 0.02, b: 0.02, luma: 0.04 },
      gamma: { r: 0.01, g: 0, b: -0.01, luma: 0.02 },
      gain: { r: 0.02, g: 0.01, b: -0.01, luma: -0.02 },
      filmGrain: 0.16,
    },
  },
  {
    id: 'vlog-crisp',
    name: 'Vlog Claro & Nítido',
    category: 'Criador Rápido',
    description: 'Visual vibrante, limpo e nítido pronto para YouTube e Reels.',
    patch: {
      presetId: 'vlog-crisp',
      presetName: 'Vlog Claro & Nítido',
      temperature: 4,
      tint: 0,
      contrast: 1.12,
      pivot: 0.5,
      saturation: 1.08,
      vibrance: 0.2,
      highlights: -0.06,
      shadows: 0.14,
      clarity: 0.25,
      gamma: { r: 0.01, g: 0, b: -0.01, luma: 0.04 },
      gain: { r: 0.01, g: 0.01, b: 0, luma: 0.04 },
    },
  },
  {
    id: 'noir-silver',
    name: 'Noir Alto Contraste',
    category: 'Cinema LUT',
    description: 'Preto e branco dramático de película prata com granulação fina.',
    patch: {
      presetId: 'noir-silver',
      presetName: 'Noir Alto Contraste',
      contrast: 1.32,
      pivot: 0.45,
      saturation: 0,
      vibrance: 0,
      highlights: 0.08,
      shadows: -0.12,
      vignette: 0.35,
      filmGrain: 0.24,
      curves: {
        master: [
          { x: 0, y: 0 },
          { x: 0.25, y: 0.17 },
          { x: 0.75, y: 0.84 },
          { x: 1, y: 1 },
        ],
        red: [
          { x: 0, y: 0 },
          { x: 1, y: 1 },
        ],
        green: [
          { x: 0, y: 0 },
          { x: 1, y: 1 },
        ],
        blue: [
          { x: 0, y: 0 },
          { x: 1, y: 1 },
        ],
      },
    },
  },
];

export function applyPresetToGrade(preset: PresetDefinition): ColorGrade {
  const base = createDefaultGrade();
  return {
    ...base,
    ...preset.patch,
    presetId: preset.id,
    presetName: preset.name,
    lift: { ...base.lift, ...(preset.patch.lift || {}) },
    gamma: { ...base.gamma, ...(preset.patch.gamma || {}) },
    gain: { ...base.gain, ...(preset.patch.gain || {}) },
    offset: { ...base.offset, ...(preset.patch.offset || {}) },
    curves: {
      master: preset.patch.curves?.master ? [...preset.patch.curves.master] : base.curves.master,
      red: preset.patch.curves?.red ? [...preset.patch.curves.red] : base.curves.red,
      green: preset.patch.curves?.green ? [...preset.patch.curves.green] : base.curves.green,
      blue: preset.patch.curves?.blue ? [...preset.patch.curves.blue] : base.curves.blue,
    },
    nodes: { ...base.nodes },
  };
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Builds a 256-entry lookup table from sorted CurvePoints via Catmull-Rom / linear spline.
 */
export function buildCurveLUT(points: CurvePoint[]): Uint8Array {
  const lut = new Uint8Array(256);
  const sorted = [...points].sort((a, b) => a.x - b.x);
  if (sorted.length < 2) {
    for (let i = 0; i < 256; i++) lut[i] = i;
    return lut;
  }

  for (let i = 0; i < 256; i++) {
    const x = i / 255;
    if (x <= sorted[0].x) {
      lut[i] = Math.round(clamp01(sorted[0].y) * 255);
      continue;
    }
    if (x >= sorted[sorted.length - 1].x) {
      lut[i] = Math.round(clamp01(sorted[sorted.length - 1].y) * 255);
      continue;
    }

    let idx = 0;
    while (idx < sorted.length - 2 && x > sorted[idx + 1].x) {
      idx++;
    }

    const p0 = sorted[Math.max(0, idx - 1)];
    const p1 = sorted[idx];
    const p2 = sorted[idx + 1];
    const p3 = sorted[Math.min(sorted.length - 1, idx + 2)];

    const span = p2.x - p1.x || 0.0001;
    const t = clamp01((x - p1.x) / span);

    // Smooth Catmull-Rom interpolation
    const t2 = t * t;
    const t3 = t2 * t;
    const y =
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);

    lut[i] = Math.round(clamp01(y) * 255);
  }
  return lut;
}

/**
 * Computes auto white balance temperature & tint deltas from a sampled RGB neutral pixel.
 */
export function computeAutoWhiteBalanceFromPixel(r: number, g: number, b: number): {
  temperature: number;
  tint: number;
} {
  const avg = (r + g + b) / 3 || 1;
  // Warm/cool bias: R vs B difference
  const rbDiff = (b - r) / avg; // if image is too warm (r > b), rbDiff is negative -> cool down
  const gmDiff = (g - (r + b) / 2) / avg; // if greenish (g > avg), add positive tint (magenta)

  const temperature = Math.max(-80, Math.min(80, Math.round(rbDiff * 95)));
  const tint = Math.max(-80, Math.min(80, Math.round(gmDiff * 95)));
  return { temperature, tint };
}

const brushMaskCache = new Map<string, Uint8Array>();
const BRUSH_GRID_W = 160;
const BRUSH_GRID_H = 90;

function getBrushAlphaGrid(mask: SelectiveColorMask): Uint8Array | null {
  const pts = mask.points;
  if (!pts || pts.length === 0) return null;

  const radius = Math.max(0.02, Math.min(0.3, mask.brushRadius ?? 0.1));
  const feather = clamp01(mask.feather);
  const sig = `${mask.id}_${pts.length}_${pts[pts.length - 1].x.toFixed(3)}_${pts[
    pts.length - 1
  ].y.toFixed(3)}_${radius.toFixed(3)}_${feather.toFixed(2)}`;

  const cached = brushMaskCache.get(sig);
  if (cached) return cached;

  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = BRUSH_GRID_W;
  c.height = BRUSH_GRID_H;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, BRUSH_GRID_W, BRUSH_GRID_H);
  const baseR = radius * Math.min(BRUSH_GRID_W, BRUSH_GRID_H);
  const innerR = baseR * Math.max(0.05, 1 - feather * 0.85);
  const outerR = Math.max(innerR + 1, baseR * (1 + feather * 0.55));

  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < pts.length; i++) {
    const px = pts[i].x * BRUSH_GRID_W;
    const py = pts[i].y * BRUSH_GRID_H;
    const grad = ctx.createRadialGradient(px, py, innerR, px, py, outerR);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, outerR, 0, Math.PI * 2);
    ctx.fill();
  }

  const img = ctx.getImageData(0, 0, BRUSH_GRID_W, BRUSH_GRID_H).data;
  const alpha = new Uint8Array(BRUSH_GRID_W * BRUSH_GRID_H);
  for (let i = 0; i < alpha.length; i++) {
    alpha[i] = img[i * 4];
  }

  if (brushMaskCache.size > 24) {
    const firstKey = brushMaskCache.keys().next().value;
    if (firstKey) brushMaskCache.delete(firstKey);
  }
  brushMaskCache.set(sig, alpha);
  return alpha;
}

interface CompiledMask {
  mask: SelectiveColorMask;
  invRx: number;
  invRy: number;
  inner: number;
  outerSpan: number;
  brushGrid: Uint8Array | null;
  hasGradingEffect: boolean;
}

function compileMasks(
  masks: SelectiveColorMask[] | undefined,
  rubylithMaskId: string | null
): CompiledMask[] {
  if (!masks || masks.length === 0) return [];
  const compiled: CompiledMask[] = [];

  for (const m of masks) {
    if (!m.enabled || m.opacity <= 0.005) continue;
    const a = m.adjustments;
    const hasGradingEffect =
      Math.abs(a.exposure) > 0.005 ||
      Math.abs(a.contrast) > 0.005 ||
      Math.abs(a.temperature) > 0.1 ||
      Math.abs(a.saturation) > 0.005 ||
      Math.abs(a.highlights) > 0.005 ||
      Math.abs(a.shadows) > 0.005;

    if (!hasGradingEffect && rubylithMaskId !== m.id) continue;

    const rx = Math.max(0.03, m.rx);
    const ry = Math.max(0.03, m.ry);
    const feather = clamp01(m.feather);
    const inner = Math.max(0, 1 - feather * 0.72);
    const outer = 1 + feather * 0.68;

    compiled.push({
      mask: m,
      invRx: 1 / rx,
      invRy: 1 / ry,
      inner,
      outerSpan: Math.max(0.001, outer - inner),
      brushGrid: m.shape === 'brush' ? getBrushAlphaGrid(m) : null,
      hasGradingEffect,
    });
  }
  return compiled;
}

function evalCompiledMaskWeight(cm: CompiledMask, nx: number, ny: number): number {
  const m = cm.mask;
  let w = 0;

  if (m.shape === 'brush') {
    if (cm.brushGrid) {
      const gx = Math.min(BRUSH_GRID_W - 1, Math.max(0, Math.round(nx * (BRUSH_GRID_W - 1))));
      const gy = Math.min(BRUSH_GRID_H - 1, Math.max(0, Math.round(ny * (BRUSH_GRID_H - 1))));
      w = cm.brushGrid[gy * BRUSH_GRID_W + gx] / 255;
    }
  } else {
    const dx = Math.abs(nx - m.x) * cm.invRx;
    const dy = Math.abs(ny - m.y) * cm.invRy;
    const dist = m.shape === 'ellipse' ? Math.sqrt(dx * dx + dy * dy) : Math.max(dx, dy);
    if (dist <= cm.inner) {
      w = 1;
    } else if (dist >= cm.inner + cm.outerSpan) {
      w = 0;
    } else {
      const t = (dist - cm.inner) / cm.outerSpan;
      w = 1 - t * t * (3 - 2 * t);
    }
  }

  if (m.inverted) w = 1 - w;
  return w * m.opacity;
}

/**
 * Applies the full 4-node color grading pipeline + selective composition masks directly to ImageData pixels.
 */
export function applyColorGradeToImageData(
  srcData: ImageData,
  dstData: ImageData,
  grade: ColorGrade,
  splitRatio: number | null = null,
  rubylithMaskId: string | null = null
): void {
  const src = srcData.data;
  const dst = dstData.data;
  const width = srcData.width;
  const height = srcData.height;
  const splitX = splitRatio !== null ? Math.round(width * splitRatio) : width + 1;
  const activeMasks = compileMasks(grade.masks, rubylithMaskId);
  const invW = width > 0 ? 1 / width : 0;
  const invH = height > 0 ? 1 / height : 0;

  const useExposure = grade.nodes.exposure;
  const useBalance = grade.nodes.balance;
  const useCurvesLut = grade.nodes.curvesAndLut;
  const useFilm = grade.nodes.filmEffects;

  // Node 1: Exposure / Contrast / Shadows & Highlights
  const contrast = useExposure ? grade.contrast : 1;
  const pivot = useExposure ? grade.pivot : 0.5;
  const shadows = useExposure ? grade.shadows : 0;
  const highlights = useExposure ? grade.highlights : 0;

  // Node 2: Balance / Wheels
  const temp = useBalance ? grade.temperature / 100 : 0;
  const tint = useBalance ? grade.tint / 100 : 0;

  const liftR = useBalance ? grade.lift.r * 0.35 + grade.lift.luma * 0.25 : 0;
  const liftG = useBalance ? grade.lift.g * 0.35 + grade.lift.luma * 0.25 : 0;
  const liftB = useBalance ? grade.lift.b * 0.35 + grade.lift.luma * 0.25 : 0;

  const gammaR = useBalance ? grade.gamma.r * 0.45 + grade.gamma.luma * 0.3 : 0;
  const gammaG = useBalance ? grade.gamma.g * 0.45 + grade.gamma.luma * 0.3 : 0;
  const gammaB = useBalance ? grade.gamma.b * 0.45 + grade.gamma.luma * 0.3 : 0;

  const gainR = useBalance ? 1 + grade.gain.r * 0.45 + grade.gain.luma * 0.35 : 1;
  const gainG = useBalance ? 1 + grade.gain.g * 0.45 + grade.gain.luma * 0.35 : 1;
  const gainB = useBalance ? 1 + grade.gain.b * 0.45 + grade.gain.luma * 0.35 : 1;

  const offR = useBalance ? grade.offset.r * 0.25 + grade.offset.luma * 0.25 + temp * 0.18 + tint * 0.08 : 0;
  const offG = useBalance ? grade.offset.g * 0.25 + grade.offset.luma * 0.25 - tint * 0.14 : 0;
  const offB = useBalance ? grade.offset.b * 0.25 + grade.offset.luma * 0.25 - temp * 0.18 + tint * 0.08 : 0;

  // Node 3: Curves + Sat/Vib
  const lutMaster = useCurvesLut ? buildCurveLUT(grade.curves.master) : null;
  const lutRed = useCurvesLut ? buildCurveLUT(grade.curves.red) : null;
  const lutGreen = useCurvesLut ? buildCurveLUT(grade.curves.green) : null;
  const lutBlue = useCurvesLut ? buildCurveLUT(grade.curves.blue) : null;
  const sat = useCurvesLut ? grade.saturation : 1;
  const vib = useCurvesLut ? grade.vibrance : 0;

  // Node 4: Film Vignette & Grain
  const vignette = useFilm ? grade.vignette : 0;
  const grain = useFilm ? grade.filmGrain : 0;
  const clarity = useFilm ? grade.clarity : 0;

  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const invHalfW = halfW > 0 ? 1 / halfW : 0;
  const invHalfH = halfH > 0 ? 1 / halfH : 0;

  // Deterministic fast pseudo-random for grain
  let seed = 1337;

  for (let y = 0; y < height; y++) {
    const ny = (y - halfH) * invHalfH;
    const ny2 = ny * ny;
    const rowOffset = y * width;

    for (let x = 0; x < width; x++) {
      const idx = (rowOffset + x) << 2;

      // Before / After split wipe: left side is graded, right side is original
      if (splitRatio !== null && x > splitX) {
        dst[idx] = src[idx];
        dst[idx + 1] = src[idx + 1];
        dst[idx + 2] = src[idx + 2];
        dst[idx + 3] = src[idx + 3];
        continue;
      }

      let r = src[idx] * (1 / 255);
      let g = src[idx + 1] * (1 / 255);
      let b = src[idx + 2] * (1 / 255);

      // Node 1: Shadows / Highlights + Contrast around pivot
      if (useExposure) {
        const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        if (shadows !== 0) {
          const shadowMask = (1 - luma) * (1 - luma);
          const sDelta = shadows * 0.32 * shadowMask;
          r += sDelta;
          g += sDelta;
          b += sDelta;
        }
        if (highlights !== 0) {
          const hiMask = luma * luma;
          const hDelta = highlights * 0.32 * hiMask;
          r += hDelta;
          g += hDelta;
          b += hDelta;
        }
        if (contrast !== 1) {
          r = (r - pivot) * contrast + pivot;
          g = (g - pivot) * contrast + pivot;
          b = (b - pivot) * contrast + pivot;
        }
      }

      // Node 2: Lift / Gamma / Gain + WB Offset
      if (useBalance) {
        // Lift affects shadows, Gain scales highlights, Gamma bends midtones
        r = r * gainR + liftR * (1 - clamp01(r)) + offR;
        g = g * gainG + liftG * (1 - clamp01(g)) + offG;
        b = b * gainB + liftB * (1 - clamp01(b)) + offB;

        if (gammaR !== 0) {
          const cr = clamp01(r);
          r = cr + gammaR * 4 * cr * (1 - cr) * 0.35;
        }
        if (gammaG !== 0) {
          const cg = clamp01(g);
          g = cg + gammaG * 4 * cg * (1 - cg) * 0.35;
        }
        if (gammaB !== 0) {
          const cb = clamp01(b);
          b = cb + gammaB * 4 * cb * (1 - cb) * 0.35;
        }
      }

      // Node 3: Curves & Saturation / Skin-aware Vibrance
      if (useCurvesLut && lutMaster && lutRed && lutGreen && lutBlue) {
        const ri = clamp255(Math.round(r * 255));
        const gi = clamp255(Math.round(g * 255));
        const bi = clamp255(Math.round(b * 255));

        r = lutMaster[lutRed[ri]] * (1 / 255);
        g = lutMaster[lutGreen[gi]] * (1 / 255);
        b = lutMaster[lutBlue[bi]] * (1 / 255);

        if (sat !== 1 || vib !== 0) {
          const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
          const minC = r < g ? (r < b ? r : b) : g < b ? g : b;
          const curSat = maxC - minC;

          // Skin-tone protection factor for vibrance (attenuate boost where R > G > B)
          const isSkinLike = r > g && g > b ? 0.45 : 1.0;
          const effSat = sat + vib * (1 - curSat) * isSkinLike;

          r = luma + (r - luma) * effSat;
          g = luma + (g - luma) * effSat;
          b = luma + (b - luma) * effSat;
        }
      }

      // Node 4: Micro-clarity, Vignette, Film Grain
      if (useFilm) {
        if (clarity > 0) {
          const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          const midWeight = 4 * luma * (1 - luma);
          const boost = 1 + clarity * 0.35 * midWeight;
          r = (r - 0.5) * boost + 0.5;
          g = (g - 0.5) * boost + 0.5;
          b = (b - 0.5) * boost + 0.5;
        }
        if (vignette > 0) {
          const nx = (x - halfW) * invHalfW;
          const dist2 = nx * nx + ny2;
          const vig = 1 - vignette * 0.52 * Math.max(0, dist2 - 0.22);
          r *= vig;
          g *= vig;
          b *= vig;
        }
        if (grain > 0) {
          seed = (seed * 1664525 + 1013904223) | 0;
          const n = ((seed >> 16) & 0xff) / 255 - 0.5;
          const gAmount = n * grain * 0.09;
          r += gAmount;
          g += gAmount;
          b += gAmount;
        }
      }

      // Node 5: Selective Composition Masks (Power Windows / Brush Regions)
      if (activeMasks.length > 0) {
        const mx = x * invW;
        const my = y * invH;
        for (let mi = 0; mi < activeMasks.length; mi++) {
          const cm = activeMasks[mi];
          const w = evalCompiledMaskWeight(cm, mx, my);
          if (w <= 0.004) continue;

          if (cm.hasGradingEffect) {
            const adj = cm.mask.adjustments;
            if (adj.exposure !== 0) {
              const expGain = 1 + adj.exposure * 0.35 * w;
              const expLift = adj.exposure * 0.28 * w;
              r = r * expGain + expLift;
              g = g * expGain + expLift;
              b = b * expGain + expLift;
            }
            if (adj.shadows !== 0 || adj.highlights !== 0) {
              const luma = 0.2126 * clamp01(r) + 0.7152 * clamp01(g) + 0.0722 * clamp01(b);
              const sDelta = adj.shadows * 0.34 * (1 - luma) * (1 - luma) * w;
              const hDelta = adj.highlights * 0.34 * luma * luma * w;
              const delta = sDelta + hDelta;
              r += delta;
              g += delta;
              b += delta;
            }
            if (adj.contrast !== 0) {
              const mc = 1 + adj.contrast * w;
              r = (r - 0.5) * mc + 0.5;
              g = (g - 0.5) * mc + 0.5;
              b = (b - 0.5) * mc + 0.5;
            }
            if (adj.temperature !== 0) {
              const tShift = (adj.temperature / 50) * 0.16 * w;
              r += tShift;
              b -= tShift;
            }
            if (adj.saturation !== 0) {
              const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
              const ms = Math.max(0, 1 + adj.saturation * w);
              r = luma + (r - luma) * ms;
              g = luma + (g - luma) * ms;
              b = luma + (b - luma) * ms;
            }
          }

          if (rubylithMaskId === cm.mask.id) {
            const tintAlpha = w * 0.42;
            r = r * (1 - tintAlpha) + 0.9 * tintAlpha;
            g = g * (1 - tintAlpha) + 0.42 * tintAlpha;
            b = b * (1 - tintAlpha) + 0.12 * tintAlpha;
          }
        }
      }

      dst[idx] = clamp255(Math.round(r * 255));
      dst[idx + 1] = clamp255(Math.round(g * 255));
      dst[idx + 2] = clamp255(Math.round(b * 255));
      dst[idx + 3] = src[idx + 3];
    }
  }
}

/**
 * Formats seconds into SMPTE-like timecode HH:MM:SS:FF
 */
export function formatTimecode(seconds: number, fps = 30): string {
  const safe = Math.max(0, seconds);
  const totalFrames = Math.floor(safe * fps);
  const frames = totalFrames % fps;
  const totalSeconds = Math.floor(safe);
  const secs = totalSeconds % 60;
  const mins = Math.floor(totalSeconds / 60) % 60;
  const hrs = Math.floor(totalSeconds / 3600);

  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}:${pad(frames)}`;
}

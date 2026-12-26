import type {
  SubtitleAnimationPreset,
  SubtitleClip,
  SubtitleFooterBorderMode,
  SubtitleFooterShape,
  SubtitleOutAnimationPreset,
  SubtitleStylePreset,
} from '../types/studio';

export interface SubtitleStyleOption {
  id: SubtitleStylePreset;
  label: string;
  labelEn: string;
  defaultColor: string;
  defaultBgOpacity: number;
}

export const SUBTITLE_STYLE_OPTIONS: SubtitleStyleOption[] = [
  {
    id: 'classic-box',
    label: 'Caixa Clássica',
    labelEn: 'Classic Box',
    defaultColor: '#FFFFFF',
    defaultBgOpacity: 0.78,
  },
  {
    id: 'clean-outline',
    label: 'Contorno Limpo',
    labelEn: 'Clean Outline',
    defaultColor: '#FFFFFF',
    defaultBgOpacity: 0,
  },
  {
    id: 'yellow-cinema',
    label: 'Cinema Amarelo',
    labelEn: 'Yellow Cinema',
    defaultColor: '#FACC15',
    defaultBgOpacity: 0,
  },
  {
    id: 'social-pop',
    label: 'Social Reels',
    labelEn: 'Social Reels',
    defaultColor: '#ECEEF2',
    defaultBgOpacity: 0.85,
  },
];

export interface SubtitleFooterShapeOption {
  id: SubtitleFooterShape;
  label: string;
  labelEn: string;
  supportsAccent: boolean;
  defaultFooterColor: string;
  defaultAccentColor: string;
  defaultBgOpacity: number;
}

export const SUBTITLE_FOOTER_SHAPES: SubtitleFooterShapeOption[] = [
  {
    id: 'none',
    label: 'Sem Forma',
    labelEn: 'No Shape',
    supportsAccent: false,
    defaultFooterColor: '#0A0C10',
    defaultAccentColor: '#38BDF8',
    defaultBgOpacity: 0,
  },
  {
    id: 'rounded-pill',
    label: 'Pílula Suave',
    labelEn: 'Soft Pill',
    supportsAccent: false,
    defaultFooterColor: '#0A0C10',
    defaultAccentColor: '#E58E26',
    defaultBgOpacity: 0.78,
  },
  {
    id: 'full-banner',
    label: 'Faixa Rodapé',
    labelEn: 'Footer Banner',
    supportsAccent: true,
    defaultFooterColor: '#0A0C10',
    defaultAccentColor: '#38BDF8',
    defaultBgOpacity: 0.82,
  },
  {
    id: 'angled-ribbon',
    label: 'Fita Angular',
    labelEn: 'Angled Ribbon',
    supportsAccent: true,
    defaultFooterColor: '#111827',
    defaultAccentColor: '#E58E26',
    defaultBgOpacity: 0.86,
  },
  {
    id: 'notched-tech',
    label: 'Corte Tech',
    labelEn: 'Notched Tech',
    supportsAccent: true,
    defaultFooterColor: '#0B111E',
    defaultAccentColor: '#38BDF8',
    defaultBgOpacity: 0.86,
  },
  {
    id: 'accent-bar',
    label: 'Barra Lateral',
    labelEn: 'Accent Bar',
    supportsAccent: true,
    defaultFooterColor: '#0F172A',
    defaultAccentColor: '#E58E26',
    defaultBgOpacity: 0.86,
  },
  {
    id: 'speech-bubble',
    label: 'Balão Rodapé',
    labelEn: 'Speech Bubble',
    supportsAccent: true,
    defaultFooterColor: '#111827',
    defaultAccentColor: '#38BDF8',
    defaultBgOpacity: 0.85,
  },
  {
    id: 'gradient-fade',
    label: 'Degradê Cinema',
    labelEn: 'Cinema Scrim',
    supportsAccent: true,
    defaultFooterColor: '#05070B',
    defaultAccentColor: '#FACC15',
    defaultBgOpacity: 0.82,
  },
];

export interface SubtitleAnimationOption {
  id: SubtitleAnimationPreset;
  label: string;
  labelEn: string;
  shortTag: string;
  defaultDuration: number;
}

export const SUBTITLE_ANIMATION_OPTIONS: SubtitleAnimationOption[] = [
  {
    id: 'none',
    label: 'Estática',
    labelEn: 'Static',
    shortTag: '',
    defaultDuration: 0.35,
  },
  {
    id: 'fade-in',
    label: 'Fade-In',
    labelEn: 'Fade-In',
    shortTag: 'Fade',
    defaultDuration: 0.35,
  },
  {
    id: 'pop-up',
    label: 'Pop-Up',
    labelEn: 'Pop-Up',
    shortTag: 'Pop',
    defaultDuration: 0.35,
  },
  {
    id: 'float-up',
    label: 'Flutuar Subindo',
    labelEn: 'Float Up',
    shortTag: 'Float',
    defaultDuration: 0.4,
  },
  {
    id: 'drift-float',
    label: 'Flutuação Contínua',
    labelEn: 'Floating Drift',
    shortTag: 'Drift',
    defaultDuration: 0.45,
  },
];

export interface SubtitleOutAnimationOption {
  id: SubtitleOutAnimationPreset;
  label: string;
  labelEn: string;
  shortTag: string;
  defaultDuration: number;
}

export const SUBTITLE_OUT_ANIMATION_OPTIONS: SubtitleOutAnimationOption[] = [
  {
    id: 'none',
    label: 'Corte Seco',
    labelEn: 'Instant Cut',
    shortTag: '',
    defaultDuration: 0.35,
  },
  {
    id: 'fade-out',
    label: 'Fade-Out',
    labelEn: 'Fade-Out',
    shortTag: 'Fade-Out',
    defaultDuration: 0.35,
  },
  {
    id: 'slide-out-left',
    label: 'Slide Esq.',
    labelEn: 'Slide Left',
    shortTag: 'Slide-Esq',
    defaultDuration: 0.38,
  },
  {
    id: 'slide-out-right',
    label: 'Slide Dir.',
    labelEn: 'Slide Right',
    shortTag: 'Slide-Dir',
    defaultDuration: 0.38,
  },
  {
    id: 'slide-out-down',
    label: 'Descer',
    labelEn: 'Slide Down',
    shortTag: 'Descer',
    defaultDuration: 0.38,
  },
  {
    id: 'pop-down',
    label: 'Pop-Down',
    labelEn: 'Pop-Down',
    shortTag: 'Pop-Down',
    defaultDuration: 0.32,
  },
];

export interface SubtitleAnimationTransform {
  opacity: number;
  scale: number;
  offsetXMultiplier: number; // fraction of fontPx (positive = right, negative = left)
  offsetYMultiplier: number; // fraction of fontPx (positive = down, negative = up)
}

export function resolveEffectiveOutAnimation(sub: SubtitleClip): SubtitleOutAnimationPreset {
  if (sub.animationOut) return sub.animationOut;
  if (sub.animationIn && sub.animationIn !== 'none') return 'fade-out';
  return 'none';
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function easeOutCubic(t: number): number {
  const u = clamp01(t);
  return 1 - Math.pow(1 - u, 3);
}

function easeInQuad(t: number): number {
  const u = clamp01(t);
  return u * u;
}

function easeOutBack(t: number): number {
  const u = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
}

/**
 * Evaluates floating subtitle entrance, continuous drift, and exit transition at `currentTime`.
 */
export function evaluateSubtitleAnimation(
  sub: SubtitleClip,
  currentTime: number
): SubtitleAnimationTransform {
  const animIn: SubtitleAnimationPreset = sub.animationIn || 'none';
  const animOut: SubtitleOutAnimationPreset = resolveEffectiveOutAnimation(sub);

  if (animIn === 'none' && animOut === 'none') {
    return { opacity: 1, scale: 1, offsetXMultiplier: 0, offsetYMultiplier: 0 };
  }

  const safeDur = Math.max(0.1, sub.duration);
  const introDur = Math.max(0.1, Math.min(safeDur * 0.48, sub.animationDuration ?? 0.35));
  const outroDur = Math.max(0.1, Math.min(safeDur * 0.48, sub.animationOutDuration ?? 0.35));

  const elapsed = Math.max(0, currentTime - sub.startTime);
  const remaining = Math.max(0, sub.startTime + safeDur - currentTime);

  const inRaw = clamp01(elapsed / introDur);
  const inEased = easeOutCubic(inRaw);

  let inOpacity = 1;
  let inScale = 1;
  let dyIn = 0;

  switch (animIn) {
    case 'none':
      break;
    case 'fade-in':
      inOpacity = inEased;
      break;
    case 'pop-up': {
      const pop = easeOutBack(inRaw);
      inOpacity = clamp01(inRaw * 1.45);
      inScale = 0.72 + 0.28 * pop;
      dyIn = (1 - inEased) * 0.32;
      break;
    }
    case 'float-up':
      inOpacity = inEased;
      inScale = 0.95 + 0.05 * inEased;
      dyIn = (1 - inEased) * 0.95;
      break;
    case 'drift-float': {
      const hoverWave = Math.sin(elapsed * 3.1) * 0.18 * inEased;
      inOpacity = inEased;
      inScale = 0.96 + 0.04 * inEased;
      dyIn = (1 - inEased) * 0.7 + hoverWave;
      break;
    }
  }

  let outOpacity = 1;
  let outScale = 1;
  let dxOut = 0;
  let dyOut = 0;

  if (animOut !== 'none') {
    const exitProgress = 1 - clamp01(remaining / outroDur); // 0 before exit -> 1 at end
    const exitCurve = easeInQuad(exitProgress);
    const fadeCurve = clamp01(1 - Math.pow(exitProgress, 1.35));

    switch (animOut) {
      case 'fade-out':
        outOpacity = clamp01(1 - exitProgress);
        break;
      case 'slide-out-left':
        outOpacity = fadeCurve;
        dxOut = -exitCurve * 6.5;
        break;
      case 'slide-out-right':
        outOpacity = fadeCurve;
        dxOut = exitCurve * 6.5;
        break;
      case 'slide-out-down':
        outOpacity = fadeCurve;
        dyOut = exitCurve * 1.45;
        outScale = 1 - exitCurve * 0.05;
        break;
      case 'pop-down':
        outOpacity = clamp01(1 - Math.pow(exitProgress, 1.5));
        dyOut = exitCurve * 0.35;
        outScale = 1 - exitCurve * 0.32;
        break;
    }
  }

  return {
    opacity: clamp01(inOpacity * outOpacity),
    scale: inScale * outScale,
    offsetXMultiplier: dxOut || 0,
    offsetYMultiplier: (dyIn + dyOut) || 0,
  };
}

export function resolveEffectiveFooterShape(sub: SubtitleClip): SubtitleFooterShape {
  if (sub.footerShape) return sub.footerShape;
  if (sub.style === 'classic-box' || sub.style === 'social-pop') {
    return 'rounded-pill';
  }
  return 'none';
}

export function resolveEffectiveFooterRadius(
  sub: SubtitleClip,
  shape: SubtitleFooterShape,
  fontPx = 24
): number {
  if (typeof sub.footerRadius === 'number' && !Number.isNaN(sub.footerRadius)) {
    return Math.max(0, Math.min(28, sub.footerRadius));
  }
  switch (shape) {
    case 'rounded-pill':
      return Math.min(14, Math.round(fontPx * 0.42));
    case 'accent-bar':
      return Math.min(10, Math.round(fontPx * 0.3));
    case 'speech-bubble':
      return Math.min(14, Math.round(fontPx * 0.45));
    case 'notched-tech':
      return Math.min(16, Math.max(8, Math.round(fontPx * 0.42)));
    default:
      return 0;
  }
}

export function resolveEffectiveFooterBorderMode(
  sub: SubtitleClip,
  shape: SubtitleFooterShape
): SubtitleFooterBorderMode {
  if (sub.footerBorderMode) return sub.footerBorderMode;
  if (
    shape === 'notched-tech' ||
    shape === 'speech-bubble' ||
    (shape === 'rounded-pill' && sub.style === 'social-pop')
  ) {
    return 'solid';
  }
  return 'none';
}

export const DUAL_TONE_BORDER_PRESETS = [
  { id: 'sky-amber', label: 'Ciano → Âmbar', color1: '#38BDF8', color2: '#E58E26' },
  { id: 'rose-violet', label: 'Rosa → Violeta', color1: '#F43F5E', color2: '#8B5CF6' },
  { id: 'gold-emerald', label: 'Ouro → Esmeralda', color1: '#FACC15', color2: '#10B981' },
  { id: 'ice-indigo', label: 'Gelo → Índigo', color1: '#67E8F9', color2: '#6366F1' },
];

export function hexToRgba(hex: string | undefined, alpha: number): string {
  const safeAlpha = Math.max(0, Math.min(1, alpha));
  const raw = (hex || '#0A0C10').trim().replace('#', '');
  let r = 10;
  let g = 12;
  let b = 16;

  if (/^[0-9a-fA-F]{3}$/.test(raw)) {
    r = parseInt(raw[0] + raw[0], 16);
    g = parseInt(raw[1] + raw[1], 16);
    b = parseInt(raw[2] + raw[2], 16);
  } else if (/^[0-9a-fA-F]{6}$/.test(raw)) {
    r = parseInt(raw.slice(0, 2), 16);
    g = parseInt(raw.slice(2, 4), 16);
    b = parseInt(raw.slice(4, 6), 16);
  }

  return `rgba(${r}, ${g}, ${b}, ${safeAlpha.toFixed(3)})`;
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

interface FooterDrawMetrics {
  canvasW: number;
  canvasH: number;
  boxX: number;
  boxY: number;
  boxW: number;
  boxH: number;
  fontPx: number;
  position: SubtitleClip['position'];
  bgOpacity: number;
  footerColor: string;
  accentColor: string;
  isSocial: boolean;
  cornerRadius: number;
  blurPx: number;
  borderMode: SubtitleFooterBorderMode;
  borderColor1: string;
  borderColor2: string;
  borderWidth: number;
}

let cachedBlurCanvas: HTMLCanvasElement | null = null;

function applyClippedBackdropBlur(
  ctx: CanvasRenderingContext2D,
  traceClipPath: () => void,
  blurPx: number,
  opacityAlpha: number
): void {
  if (
    blurPx <= 0 ||
    typeof document === 'undefined' ||
    !ctx.canvas ||
    typeof ctx.clip !== 'function' ||
    typeof ctx.drawImage !== 'function'
  ) {
    return;
  }

  const cw = ctx.canvas.width;
  const ch = ctx.canvas.height;
  if (cw <= 0 || ch <= 0) return;

  if (!cachedBlurCanvas) {
    cachedBlurCanvas = document.createElement('canvas');
  }

  // Downsample 0.5x for fast silky Gaussian blur while preserving edge clarity
  const scale = 0.5;
  const bw = Math.max(1, Math.round(cw * scale));
  const bh = Math.max(1, Math.round(ch * scale));
  if (cachedBlurCanvas.width !== bw || cachedBlurCanvas.height !== bh) {
    cachedBlurCanvas.width = bw;
    cachedBlurCanvas.height = bh;
  }

  const bCtx = cachedBlurCanvas.getContext('2d');
  if (!bCtx) return;

  bCtx.save();
  bCtx.clearRect(0, 0, bw, bh);
  bCtx.filter = `blur(${Math.max(1, blurPx * scale).toFixed(1)}px)`;
  bCtx.drawImage(ctx.canvas, 0, 0, bw, bh);
  bCtx.restore();

  ctx.save();
  traceClipPath();
  ctx.clip();
  if (typeof ctx.setTransform === 'function') {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  ctx.globalAlpha = Math.max(0.25, Math.min(1, opacityAlpha));
  ctx.drawImage(cachedBlurCanvas, 0, 0, cw, ch);
  ctx.restore();
}

function createFooterBorderStrokeStyle(
  ctx: CanvasRenderingContext2D,
  m: FooterDrawMetrics,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  borderAlpha: number
): string | CanvasGradient {
  if (m.borderMode === 'gradient' && typeof ctx.createLinearGradient === 'function') {
    const grad = ctx.createLinearGradient(x1, y1, x2, y2);
    grad.addColorStop(0, hexToRgba(m.borderColor1, borderAlpha));
    grad.addColorStop(1, hexToRgba(m.borderColor2, borderAlpha));
    return grad;
  }
  return hexToRgba(m.borderColor1, borderAlpha);
}

function drawFooterShapeOnCanvas(
  ctx: CanvasRenderingContext2D,
  shape: SubtitleFooterShape,
  m: FooterDrawMetrics
): void {
  if (shape === 'none') return;
  if (m.bgOpacity <= 0.02 && m.borderMode === 'none' && m.blurPx <= 0) return;

  const fillCol = hexToRgba(m.footerColor, m.bgOpacity);
  const accentCol = hexToRgba(m.accentColor, Math.min(1, Math.max(0.65, m.bgOpacity)));
  const scaledBorderW = Math.max(1, Number((m.borderWidth * Math.max(0.75, m.fontPx / 24)).toFixed(2)));
  const borderAlpha = Math.min(1, Math.max(0.75, m.bgOpacity + 0.2));

  switch (shape) {
    case 'rounded-pill': {
      const radius = m.cornerRadius;
      const tracePill = () => traceRoundedRect(ctx, m.boxX, m.boxY, m.boxW, m.boxH, radius);

      applyClippedBackdropBlur(ctx, tracePill, m.blurPx, 1);

      if (m.bgOpacity > 0.02) {
        ctx.fillStyle = fillCol;
        tracePill();
        ctx.fill();
      }

      if (m.borderMode !== 'none') {
        tracePill();
        ctx.strokeStyle = createFooterBorderStrokeStyle(
          ctx,
          m,
          m.boxX,
          m.boxY,
          m.boxX + m.boxW,
          m.boxY + m.boxH,
          borderAlpha
        );
        ctx.lineWidth = scaledBorderW;
        ctx.stroke();
      }
      break;
    }

    case 'full-banner': {
      const padV = Math.round(m.fontPx * 0.2);
      const bandY = Math.max(0, m.boxY - padV);
      const bandH = Math.min(m.canvasH - bandY, m.boxH + padV * 2);
      const insetX = m.cornerRadius > 0 ? Math.min(m.canvasW * 0.04, m.cornerRadius * 0.9) : 0;
      const bandX = insetX;
      const bandW = m.canvasW - insetX * 2;
      const radius = Math.min(m.cornerRadius, bandH * 0.45);

      const traceBanner = () => {
        if (radius > 0) {
          traceRoundedRect(ctx, bandX, bandY, bandW, bandH, radius);
        } else {
          ctx.beginPath();
          ctx.rect(bandX, bandY, bandW, bandH);
          ctx.closePath();
        }
      };

      applyClippedBackdropBlur(ctx, traceBanner, m.blurPx, 1);

      if (m.bgOpacity > 0.02) {
        ctx.fillStyle = fillCol;
        if (radius > 0) {
          traceBanner();
          ctx.fill();
        } else {
          ctx.fillRect(bandX, bandY, bandW, bandH);
        }
      }

      // Crisp lower-third hairline rule
      if (radius === 0) {
        ctx.fillStyle =
          m.borderMode === 'gradient'
            ? createFooterBorderStrokeStyle(ctx, m, bandX, bandY, bandX + bandW, bandY, borderAlpha)
            : accentCol;
        const lineY = m.position === 'top' ? bandY + bandH - scaledBorderW : bandY;
        ctx.fillRect(bandX, lineY, bandW, Math.max(2, scaledBorderW));
      } else if (m.borderMode !== 'none') {
        traceBanner();
        ctx.strokeStyle = createFooterBorderStrokeStyle(
          ctx,
          m,
          bandX,
          bandY,
          bandX + bandW,
          bandY + bandH,
          borderAlpha
        );
        ctx.lineWidth = scaledBorderW;
        ctx.stroke();
      }
      break;
    }

    case 'angled-ribbon': {
      const skew = Math.max(10, Math.round(m.boxH * 0.28));
      const leftX = Math.max(8, m.boxX);
      const rightX = Math.min(m.canvasW - 8, m.boxX + m.boxW);
      const stripeW = Math.max(5, Math.round(m.fontPx * 0.22));
      const cornerSoftness = Math.min(12, Math.max(0, m.cornerRadius * 0.5));

      const traceRibbon = () => {
        ctx.beginPath();
        ctx.moveTo(leftX + skew, m.boxY);
        ctx.lineTo(rightX + skew * 0.45, m.boxY);
        ctx.lineTo(rightX - skew * 0.55, m.boxY + m.boxH);
        ctx.lineTo(leftX - skew * 0.35, m.boxY + m.boxH);
        ctx.closePath();
      };

      applyClippedBackdropBlur(ctx, traceRibbon, m.blurPx, 1);

      if (m.bgOpacity > 0.02) {
        ctx.save();
        if (cornerSoftness > 0) {
          ctx.lineJoin = 'round';
        }
        ctx.fillStyle = fillCol;
        traceRibbon();
        ctx.fill();
        ctx.restore();
      }

      // Dynamic angled accent slash on the left
      ctx.fillStyle = accentCol;
      ctx.beginPath();
      ctx.moveTo(leftX + skew - stripeW * 1.4, m.boxY);
      ctx.lineTo(leftX + skew + stripeW * 0.2, m.boxY);
      ctx.lineTo(leftX - skew * 0.35 + stripeW * 0.2, m.boxY + m.boxH);
      ctx.lineTo(leftX - skew * 0.35 - stripeW * 1.4, m.boxY + m.boxH);
      ctx.closePath();
      ctx.fill();

      if (m.borderMode !== 'none') {
        ctx.save();
        if (cornerSoftness > 0) {
          ctx.lineJoin = 'round';
        }
        traceRibbon();
        ctx.strokeStyle = createFooterBorderStrokeStyle(
          ctx,
          m,
          leftX - skew * 0.35,
          m.boxY,
          rightX + skew * 0.45,
          m.boxY + m.boxH,
          borderAlpha
        );
        ctx.lineWidth = scaledBorderW;
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'notched-tech': {
      const notch = Math.min(22, Math.max(4, m.cornerRadius > 0 ? m.cornerRadius : Math.round(m.boxH * 0.28)));
      const x1 = m.boxX;
      const y1 = m.boxY;
      const x2 = m.boxX + m.boxW;
      const y2 = m.boxY + m.boxH;

      const traceNotched = () => {
        ctx.beginPath();
        ctx.moveTo(x1 + notch, y1);
        ctx.lineTo(x2, y1);
        ctx.lineTo(x2, y2 - notch);
        ctx.lineTo(x2 - notch, y2);
        ctx.lineTo(x1, y2);
        ctx.lineTo(x1, y1 + notch);
        ctx.closePath();
      };

      applyClippedBackdropBlur(ctx, traceNotched, m.blurPx, 1);

      if (m.bgOpacity > 0.02) {
        ctx.fillStyle = fillCol;
        traceNotched();
        ctx.fill();
      }

      if (m.borderMode !== 'none') {
        traceNotched();
        ctx.strokeStyle = createFooterBorderStrokeStyle(ctx, m, x1, y1, x2, y2, borderAlpha);
        ctx.lineWidth = scaledBorderW;
        ctx.stroke();
      }
      break;
    }

    case 'accent-bar': {
      const accentW = Math.max(5, Math.round(m.fontPx * 0.24));
      const radius = m.cornerRadius;
      const traceAccentCard = () => traceRoundedRect(ctx, m.boxX, m.boxY, m.boxW, m.boxH, radius);

      applyClippedBackdropBlur(ctx, traceAccentCard, m.blurPx, 1);

      if (m.bgOpacity > 0.02) {
        ctx.fillStyle = fillCol;
        traceAccentCard();
        ctx.fill();
      }

      // Bold left accent stripe clipped neatly along the left edge
      ctx.fillStyle = accentCol;
      ctx.beginPath();
      ctx.moveTo(m.boxX + Math.min(radius, accentW), m.boxY);
      ctx.lineTo(m.boxX + accentW, m.boxY);
      ctx.lineTo(m.boxX + accentW, m.boxY + m.boxH);
      ctx.lineTo(m.boxX + Math.min(radius, accentW), m.boxY + m.boxH);
      ctx.quadraticCurveTo(m.boxX, m.boxY + m.boxH, m.boxX, m.boxY + m.boxH - radius);
      ctx.lineTo(m.boxX, m.boxY + radius);
      ctx.quadraticCurveTo(m.boxX, m.boxY, m.boxX + Math.min(radius, accentW), m.boxY);
      ctx.closePath();
      ctx.fill();

      if (m.borderMode !== 'none') {
        traceAccentCard();
        ctx.strokeStyle = createFooterBorderStrokeStyle(
          ctx,
          m,
          m.boxX,
          m.boxY,
          m.boxX + m.boxW,
          m.boxY + m.boxH,
          borderAlpha
        );
        ctx.lineWidth = scaledBorderW;
        ctx.stroke();
      }
      break;
    }

    case 'speech-bubble': {
      const radius = m.cornerRadius;
      const tailW = Math.max(12, Math.round(m.fontPx * 0.55));
      const tailH = Math.max(7, Math.round(m.fontPx * 0.34));
      const midX = m.boxX + m.boxW * 0.5;
      const pointUp = m.position === 'top';

      const traceBubble = () => {
        ctx.beginPath();
        if (pointUp) {
          ctx.moveTo(m.boxX + radius, m.boxY);
          ctx.lineTo(midX - tailW * 0.5, m.boxY);
          ctx.lineTo(midX, m.boxY - tailH);
          ctx.lineTo(midX + tailW * 0.5, m.boxY);
          ctx.lineTo(m.boxX + m.boxW - radius, m.boxY);
        } else {
          ctx.moveTo(m.boxX + radius, m.boxY);
          ctx.lineTo(m.boxX + m.boxW - radius, m.boxY);
        }
        ctx.quadraticCurveTo(m.boxX + m.boxW, m.boxY, m.boxX + m.boxW, m.boxY + radius);
        ctx.lineTo(m.boxX + m.boxW, m.boxY + m.boxH - radius);
        ctx.quadraticCurveTo(
          m.boxX + m.boxW,
          m.boxY + m.boxH,
          m.boxX + m.boxW - radius,
          m.boxY + m.boxH
        );
        if (!pointUp) {
          ctx.lineTo(midX + tailW * 0.5, m.boxY + m.boxH);
          ctx.lineTo(midX, m.boxY + m.boxH + tailH);
          ctx.lineTo(midX - tailW * 0.5, m.boxY + m.boxH);
        }
        ctx.lineTo(m.boxX + radius, m.boxY + m.boxH);
        ctx.quadraticCurveTo(m.boxX, m.boxY + m.boxH, m.boxX, m.boxY + m.boxH - radius);
        ctx.lineTo(m.boxX, m.boxY + radius);
        ctx.quadraticCurveTo(m.boxX, m.boxY, m.boxX + radius, m.boxY);
        ctx.closePath();
      };

      applyClippedBackdropBlur(ctx, traceBubble, m.blurPx, 1);

      if (m.bgOpacity > 0.02) {
        ctx.fillStyle = fillCol;
        traceBubble();
        ctx.fill();
      }

      if (m.borderMode !== 'none') {
        traceBubble();
        ctx.strokeStyle = createFooterBorderStrokeStyle(
          ctx,
          m,
          m.boxX,
          m.boxY,
          m.boxX + m.boxW,
          m.boxY + m.boxH,
          borderAlpha * 0.9
        );
        ctx.lineWidth = scaledBorderW;
        ctx.stroke();
      }
      break;
    }

    case 'gradient-fade': {
      const gradPadding = Math.round(m.fontPx * 1.4);
      const scrimYStart =
        m.position === 'top' ? 0 : Math.max(0, m.boxY - gradPadding);
      const scrimYEnd =
        m.position === 'bottom'
          ? m.canvasH
          : Math.min(m.canvasH, m.boxY + m.boxH + gradPadding);

      applyClippedBackdropBlur(
        ctx,
        () => {
          ctx.beginPath();
          ctx.rect(0, scrimYStart, m.canvasW, scrimYEnd - scrimYStart);
          ctx.closePath();
        },
        m.blurPx,
        0.85
      );

      if (m.bgOpacity > 0.02) {
        if (m.position === 'top') {
          const grad = ctx.createLinearGradient(0, 0, 0, scrimYEnd);
          grad.addColorStop(0, hexToRgba(m.footerColor, Math.min(0.95, m.bgOpacity * 1.05)));
          grad.addColorStop(0.65, hexToRgba(m.footerColor, m.bgOpacity * 0.72));
          grad.addColorStop(1, hexToRgba(m.footerColor, 0));
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, m.canvasW, scrimYEnd);
        } else if (m.position === 'middle') {
          const grad = ctx.createLinearGradient(0, scrimYStart, 0, scrimYEnd);
          grad.addColorStop(0, hexToRgba(m.footerColor, 0));
          grad.addColorStop(0.25, hexToRgba(m.footerColor, m.bgOpacity * 0.85));
          grad.addColorStop(0.75, hexToRgba(m.footerColor, m.bgOpacity * 0.85));
          grad.addColorStop(1, hexToRgba(m.footerColor, 0));
          ctx.fillStyle = grad;
          ctx.fillRect(0, scrimYStart, m.canvasW, scrimYEnd - scrimYStart);
        } else {
          const grad = ctx.createLinearGradient(0, scrimYStart, 0, m.canvasH);
          grad.addColorStop(0, hexToRgba(m.footerColor, 0));
          grad.addColorStop(0.35, hexToRgba(m.footerColor, m.bgOpacity * 0.75));
          grad.addColorStop(1, hexToRgba(m.footerColor, Math.min(0.95, m.bgOpacity * 1.05)));
          ctx.fillStyle = grad;
          ctx.fillRect(0, scrimYStart, m.canvasW, m.canvasH - scrimYStart);
        }
      }

      // Centered accent / gradient rule under/above subtitle text
      const ruleW = Math.min(m.boxW * 0.55, m.canvasW * 0.36);
      const ruleX = (m.canvasW - ruleW) * 0.5;
      const ruleY = m.position === 'top' ? m.boxY + m.boxH + 4 : m.boxY - 4;
      ctx.fillStyle =
        m.borderMode === 'gradient'
          ? createFooterBorderStrokeStyle(ctx, m, ruleX, ruleY, ruleX + ruleW, ruleY, borderAlpha)
          : hexToRgba(m.accentColor, 0.85);
      ctx.fillRect(ruleX, ruleY, ruleW, Math.max(2, scaledBorderW));
      break;
    }
  }
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = words[0];

    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }

  return lines.slice(0, 3);
}

/**
 * Renders active subtitles at `currentTime` onto a 2D canvas context.
 */
export function renderSubtitlesOnCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  subtitles: SubtitleClip[] | undefined,
  currentTime: number
): void {
  if (!subtitles || subtitles.length === 0) return;

  const activeSubs = subtitles.filter(
    (s) =>
      s.text.trim().length > 0 &&
      currentTime >= s.startTime &&
      currentTime <= s.startTime + s.duration
  );
  if (activeSubs.length === 0) return;

  for (const sub of activeSubs) {
    ctx.save();
    const scaleFactor = sub.fontSize === 'sm' ? 0.029 : sub.fontSize === 'lg' ? 0.043 : 0.035;
    const fontPx = Math.max(13, Math.round(Math.min(width, height * 1.4) * scaleFactor));
    const lineHeight = Math.round(fontPx * 1.32);

    const isSocial = sub.style === 'social-pop';
    ctx.font = isSocial
      ? `800 ${fontPx}px "Plus Jakarta Sans", sans-serif`
      : `600 ${fontPx}px "DM Sans", sans-serif`;

    const displayText = isSocial ? sub.text.toUpperCase() : sub.text;
    const maxLineW = width * 0.84;
    const lines = wrapTextLines(ctx, displayText, maxLineW);
    if (lines.length === 0) {
      ctx.restore();
      continue;
    }

    const effectiveShape = resolveEffectiveFooterShape(sub);
    const widestLine = Math.max(...lines.map((l) => ctx.measureText(l).width));
    const extraSidePad = effectiveShape === 'accent-bar' ? Math.round(fontPx * 0.35) : 0;
    const padX = Math.round(fontPx * 0.78) + extraSidePad;
    const padY = Math.round(fontPx * 0.38);
    const boxW = Math.min(width * 0.92, widestLine + padX * 2);
    const boxH = lines.length * lineHeight + padY * 2 - Math.round(fontPx * 0.18);

    let centerY = height * 0.86;
    if (sub.position === 'top') {
      centerY = height * 0.14 + boxH * 0.5;
    } else if (sub.position === 'middle') {
      centerY = height * 0.5;
    } else {
      centerY = height * 0.91 - boxH * 0.5;
    }

    const boxX = (width - boxW) * 0.5;
    const boxY = centerY - boxH * 0.5;

    const bgOpacity = Math.max(0, Math.min(0.95, sub.backgroundOpacity ?? 0));
    const shapePreset = SUBTITLE_FOOTER_SHAPES.find((s) => s.id === effectiveShape);
    const footerColor = sub.footerColor || shapePreset?.defaultFooterColor || '#0A0C10';
    const accentColor = sub.footerAccentColor || shapePreset?.defaultAccentColor || '#38BDF8';
    const cornerRadius = resolveEffectiveFooterRadius(sub, effectiveShape, fontPx);
    const blurPx = Math.max(0, Math.min(24, sub.footerBlur ?? 0));
    const borderMode = resolveEffectiveFooterBorderMode(sub, effectiveShape);
    const borderColor1 = sub.footerBorderColor || accentColor || '#38BDF8';
    const borderColor2 = sub.footerBorderColor2 || '#E58E26';
    const borderWidth = Math.max(1, Math.min(6, sub.footerBorderWidth ?? 2));

    const footerMetrics: FooterDrawMetrics = {
      canvasW: width,
      canvasH: height,
      boxX,
      boxY,
      boxW,
      boxH,
      fontPx,
      position: sub.position,
      bgOpacity,
      footerColor,
      accentColor,
      isSocial,
      cornerRadius,
      blurPx,
      borderMode,
      borderColor1,
      borderColor2,
      borderWidth,
    };

    const animTransform = evaluateSubtitleAnimation(sub, currentTime);
    const prevAlpha = typeof ctx.globalAlpha === 'number' ? ctx.globalAlpha : 1;
    ctx.globalAlpha = prevAlpha * clamp01(animTransform.opacity);

    const anchorX = width * 0.5;
    const offsetX = animTransform.offsetXMultiplier * fontPx;
    const offsetY = animTransform.offsetYMultiplier * fontPx;
    const isEdgeToEdgeBanner =
      effectiveShape === 'full-banner' || effectiveShape === 'gradient-fade';

    const applyCanvasTransform = (applyScale: boolean) => {
      if (typeof ctx.translate !== 'function' || typeof ctx.scale !== 'function') return;
      ctx.translate(anchorX + offsetX, centerY + offsetY);
      if (applyScale && animTransform.scale !== 1) {
        ctx.scale(animTransform.scale, animTransform.scale);
      }
      ctx.translate(-anchorX, -centerY);
    };

    if (isEdgeToEdgeBanner) {
      // Keep full-width banners anchored edge-to-edge while animating inner text pop/float
      if (typeof ctx.translate === 'function') {
        ctx.save();
        ctx.translate(0, offsetY * 0.4);
      }
      drawFooterShapeOnCanvas(ctx, effectiveShape, footerMetrics);
      if (typeof ctx.translate === 'function') {
        ctx.restore();
      }
      applyCanvasTransform(true);
    } else {
      applyCanvasTransform(true);
      drawFooterShapeOnCanvas(ctx, effectiveShape, footerMetrics);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const textCenterX =
      effectiveShape === 'accent-bar'
        ? width * 0.5 + Math.round(fontPx * 0.1)
        : width * 0.5;
    const firstLineY = centerY - ((lines.length - 1) * lineHeight) * 0.5;
    lines.forEach((line, idx) => {
      const ly = firstLineY + idx * lineHeight;

      if (sub.style === 'clean-outline' || sub.style === 'yellow-cinema' || isSocial) {
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.88)';
        ctx.lineWidth = Math.max(3, Math.round(fontPx * 0.2));
        ctx.strokeText(line, textCenterX, ly);
      }

      ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
      ctx.shadowBlur = 6;
      ctx.fillStyle = sub.color || '#FFFFFF';
      ctx.fillText(line, textCenterX, ly);
    });

    ctx.restore();
  }
}

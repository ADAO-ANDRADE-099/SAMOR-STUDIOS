import type {
  CustomTransitionConfig,
  TimelineClip,
  TransitionDirection,
  TransitionEasing,
  TransitionType,
} from '../types/studio';

export type TransitionCategory = 'basic' | 'advanced' | 'custom';

export interface TransitionOption {
  id: TransitionType;
  category: TransitionCategory;
  label: string;
  labelEn: string;
  shortLabel: string;
  description: string;
  descriptionEn: string;
  supportsIntensity?: boolean;
  supportsDirection?: boolean;
  supportsColor?: boolean;
}

export const DEFAULT_CUSTOM_TRANSITION: CustomTransitionConfig = {
  zoomAmount: 0.45,
  slideX: 0,
  slideY: 0,
  rotationDeg: 0,
  glitchAmount: 0.25,
  flashOpacity: 0.3,
  flashColor: '#FFFFFF',
};

export const TRANSITION_OPTIONS: TransitionOption[] = [
  {
    id: 'none',
    category: 'basic',
    label: 'Corte Seco',
    labelEn: 'Hard Cut',
    shortLabel: 'Corte',
    description: 'Mudança instantânea entre clipes sem transição.',
    descriptionEn: 'Instant switch between clips without transition.',
  },
  {
    id: 'dissolve',
    category: 'basic',
    label: 'Dissolução Cruzada',
    labelEn: 'Cross Dissolve',
    shortLabel: 'Dissolver',
    description: 'Fusão suave de transparência entre o clipe anterior e o atual.',
    descriptionEn: 'Smooth opacity blend between outgoing and incoming clips.',
  },
  {
    id: 'fade-black',
    category: 'basic',
    label: 'Fade to Black',
    labelEn: 'Fade to Black',
    shortLabel: 'Fade Preto',
    description: 'Escurece brevemente para o preto antes de revelar a próxima cena.',
    descriptionEn: 'Fades briefly to black before revealing the next scene.',
  },
  {
    id: 'dip-color',
    category: 'basic',
    label: 'Dip to Color',
    labelEn: 'Dip to Color',
    shortLabel: 'Dip Cor',
    description: 'Flash ou passagem rápida por uma cor sólida personalizável.',
    descriptionEn: 'Quick flash or pass through a customizable solid color.',
    supportsColor: true,
  },
  {
    id: 'slide-left',
    category: 'basic',
    label: 'Slide (Esquerda)',
    labelEn: 'Slide (Left)',
    shortLabel: 'Slide Esq.',
    description: 'O novo clipe desliza da direita empurrando a cena anterior.',
    descriptionEn: 'Incoming clip slides in from the right, pushing the previous shot.',
  },
  {
    id: 'slide-right',
    category: 'basic',
    label: 'Slide (Direita)',
    labelEn: 'Slide (Right)',
    shortLabel: 'Slide Dir.',
    description: 'O novo clipe desliza da esquerda empurrando a cena anterior.',
    descriptionEn: 'Incoming clip slides in from the left, pushing the previous shot.',
  },
  {
    id: 'wipe-left',
    category: 'basic',
    label: 'Wipe Horizontal',
    labelEn: 'Horizontal Wipe',
    shortLabel: 'Wipe',
    description: 'Cortina de revelação progressiva da esquerda para a direita.',
    descriptionEn: 'Progressive reveal curtain from left to right.',
  },
  {
    id: 'zoom-in',
    category: 'basic',
    label: 'Zoom Dinâmico',
    labelEn: 'Dynamic Zoom',
    shortLabel: 'Zoom',
    description: 'Aproximação dinâmica com crossfade ágil ideal para vlogs e Reels.',
    descriptionEn: 'Dynamic push-in crossfade ideal for vlogs and Reels.',
    supportsIntensity: true,
  },
  {
    id: 'cross-zoom',
    category: 'advanced',
    label: 'Cross Zoom',
    labelEn: 'Cross Zoom',
    shortLabel: 'CrossZoom',
    description: 'Impulso óptico de zoom acelerado com flash luminoso no corte.',
    descriptionEn: 'High-energy optical zoom punch with subtle midpoint exposure bloom.',
    supportsIntensity: true,
  },
  {
    id: 'glitch',
    category: 'advanced',
    label: 'Glitch Digital',
    labelEn: 'Digital Glitch',
    shortLabel: 'Glitch',
    description: 'Fatiamento horizontal, aberração cromática RGB e interferência digital.',
    descriptionEn: 'Horizontal slice tearing, RGB chromatic split, and digital interference.',
    supportsIntensity: true,
  },
  {
    id: 'whip-pan',
    category: 'advanced',
    label: 'Whip Pan (Chicote)',
    labelEn: 'Whip Pan',
    shortLabel: 'Whip Pan',
    description: 'Movimento rápido direcional com rastro de desfoque cinematográfico.',
    descriptionEn: 'High-velocity directional camera whip with motion-ghost trail.',
    supportsIntensity: true,
    supportsDirection: true,
  },
  {
    id: 'spin-blur',
    category: 'advanced',
    label: 'Giro Dinâmico (Spin)',
    labelEn: 'Spin Blur',
    shortLabel: 'Spin',
    description: 'Rotação dinâmica com rastro suave e preenchimento automático de bordas.',
    descriptionEn: 'Rotational spin transition with motion trail and auto edge-fill.',
    supportsIntensity: true,
    supportsDirection: true,
  },
  {
    id: 'film-burn',
    category: 'advanced',
    label: 'Film Burn / Light Leak',
    labelEn: 'Film Burn',
    shortLabel: 'FilmBurn',
    description: 'Queima orgânica de película e vazamento de luz quente entre cenas.',
    descriptionEn: 'Organic analog film burn and warm light leak sweep across the cut.',
    supportsIntensity: true,
    supportsColor: true,
  },
  {
    id: 'iris-circle',
    category: 'advanced',
    label: 'Íris Circular',
    labelEn: 'Circle Iris',
    shortLabel: 'Íris',
    description: 'Abertura circular expansiva ou fechamento focal com anel luminoso.',
    descriptionEn: 'Expanding or contracting circular iris reveal with subtle rim glow.',
    supportsIntensity: true,
    supportsDirection: true,
  },
  {
    id: 'custom',
    category: 'custom',
    label: 'Personalizada',
    labelEn: 'Custom Builder',
    shortLabel: 'Custom',
    description: 'Combine zoom, deslize, rotação, glitch RGB, flash de luz e curva.',
    descriptionEn: 'Combine zoom, slide X/Y, rotation, RGB glitch, light flash, and easing.',
    supportsIntensity: true,
    supportsColor: true,
  },
];

export function presetToCustomConfig(preset: TransitionType): CustomTransitionConfig {
  switch (preset) {
    case 'cross-zoom':
      return {
        zoomAmount: 0.85,
        slideX: 0,
        slideY: 0,
        rotationDeg: 0,
        glitchAmount: 0,
        flashOpacity: 0.35,
        flashColor: '#FFFFFF',
      };
    case 'glitch':
      return {
        zoomAmount: 0.12,
        slideX: 0.08,
        slideY: 0,
        rotationDeg: 0,
        glitchAmount: 0.9,
        flashOpacity: 0.15,
        flashColor: '#00F5D4',
      };
    case 'whip-pan':
      return {
        zoomAmount: 0.1,
        slideX: -1.0,
        slideY: 0,
        rotationDeg: 0,
        glitchAmount: 0,
        flashOpacity: 0.1,
        flashColor: '#FFFFFF',
      };
    case 'spin-blur':
      return {
        zoomAmount: 0.35,
        slideX: 0,
        slideY: 0,
        rotationDeg: 90,
        glitchAmount: 0,
        flashOpacity: 0.2,
        flashColor: '#FFFFFF',
      };
    case 'film-burn':
      return {
        zoomAmount: 0.15,
        slideX: 0,
        slideY: 0,
        rotationDeg: 0,
        glitchAmount: 0,
        flashOpacity: 0.8,
        flashColor: '#FF7B29',
      };
    default:
      return { ...DEFAULT_CUSTOM_TRANSITION };
  }
}

export function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function evaluateTransitionEasing(
  rawT: number,
  easing: TransitionEasing = 'ease-in-out'
): number {
  const x = Math.max(0, Math.min(1, rawT));
  if (easing === 'linear') return x;
  if (easing === 'expo-out') {
    return x < 0.5
      ? Math.pow(2, 10 * (2 * x - 1)) * 0.5
      : 1 - Math.pow(2, -10 * (2 * x - 1)) * 0.5;
  }
  if (easing === 'snap-bounce') {
    const c4 = (2 * Math.PI) / 4.2;
    if (x === 0 || x === 1) return x;
    return Math.min(1.06, Math.max(-0.04, 1 - Math.pow(2, -8 * x) * Math.cos(x * c4 * 1.4)));
  }
  return easeInOutCubic(x);
}

export interface DrawClipOptions {
  alpha?: number;
  translateX?: number;
  translateY?: number;
  extraScale?: number;
  rotationRad?: number;
}

export type DrawClipCallback = (
  ctx: CanvasRenderingContext2D,
  clip: TimelineClip,
  localTime: number,
  options?: DrawClipOptions
) => void;

function pseudoRand(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function drawGlitchComposite(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  activeClip: TimelineClip,
  prevClip: TimelineClip | undefined,
  localTime: number,
  rawT: number,
  intensity: number,
  drawClip: DrawClipCallback
) {
  const peak = Math.sin(rawT * Math.PI); // 0 -> 1 -> 0
  const amp = peak * intensity;
  const tick = Math.floor(rawT * 22);
  const prevLocal = prevClip ? Math.max(0, prevClip.duration - 0.04) : 0;

  // Rapid frame alternation near midpoint
  const useIncomingBase =
    rawT > 0.58 || (rawT > 0.36 && pseudoRand(tick * 3.1) > 0.48);

  if (useIncomingBase || !prevClip) {
    drawClip(ctx, activeClip, localTime, { alpha: 1, extraScale: 1 + amp * 0.04 });
  } else {
    drawClip(ctx, prevClip, prevLocal, { alpha: 1, extraScale: 1 + amp * 0.04 });
  }

  // Horizontal slice tearing strips
  const sliceCount = Math.max(4, Math.min(12, Math.round(6 * intensity)));
  const maxShift = width * 0.14 * amp;

  for (let i = 0; i < sliceCount; i++) {
    const r1 = pseudoRand(tick * 17 + i * 7.3);
    const r2 = pseudoRand(tick * 31 + i * 13.7);
    const r3 = pseudoRand(tick * 43 + i * 5.1);

    const bandY = Math.floor(r1 * height * 0.9);
    const bandH = Math.max(6, Math.floor((0.04 + r2 * 0.12) * height));
    const shiftX = (r3 - 0.5) * 2 * maxShift;
    const stripClip = r2 > 0.42 || !prevClip ? activeClip : prevClip;
    const stripTime = stripClip === activeClip ? localTime : prevLocal;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, bandY, width, bandH);
    ctx.clip();
    drawClip(ctx, stripClip, stripTime, {
      alpha: 0.92,
      translateX: shiftX,
      extraScale: 1 + amp * 0.06,
    });

    // RGB chromatic aberration edge tint inside glitch strip
    if (amp > 0.08 && typeof ctx.fillRect === 'function') {
      const prevComp = ctx.globalCompositeOperation;
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle =
        i % 2 === 0
          ? `rgba(0, 245, 212, ${(0.28 * amp).toFixed(3)})`
          : `rgba(255, 0, 110, ${(0.28 * amp).toFixed(3)})`;
      ctx.fillRect(0, bandY, width, Math.max(2, Math.floor(bandH * 0.35)));
      ctx.globalCompositeOperation = prevComp;
    }
    ctx.restore();
  }

  // Chromatic ghost pass + scanline pulse
  if (amp > 0.05) {
    const chromaShift = width * 0.032 * amp;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    drawClip(ctx, useIncomingBase || !prevClip ? activeClip : prevClip, useIncomingBase || !prevClip ? localTime : prevLocal, {
      alpha: 0.22 * amp,
      translateX: chromaShift,
    });
    drawClip(ctx, activeClip, localTime, {
      alpha: 0.22 * amp,
      translateX: -chromaShift,
    });
    ctx.restore();
  }
}

export function renderClipWithTransition(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  activeClip: TimelineClip,
  prevClip: TimelineClip | undefined,
  localTime: number,
  drawClip: DrawClipCallback
): void {
  const transType = activeClip.transitionIn;
  const transDur = Math.min(
    activeClip.duration * 0.9,
    Math.max(0, activeClip.transitionDuration || 0)
  );

  if (transType === 'none' || transDur <= 0 || localTime >= transDur) {
    drawClip(ctx, activeClip, localTime, { alpha: 1 });
    return;
  }

  const rawT = Math.max(0, Math.min(1, localTime / transDur));
  const easing: TransitionEasing = activeClip.transitionEasing || 'ease-in-out';
  const t = Math.max(0, Math.min(1, evaluateTransitionEasing(rawT, easing)));
  const intensity = Math.max(0.25, Math.min(2.0, activeClip.transitionIntensity ?? 1));
  const direction: TransitionDirection = activeClip.transitionDirection || 'left';
  const prevLocal = prevClip ? Math.max(0, prevClip.duration - 0.04) : 0;

  if (transType === 'dissolve') {
    if (prevClip) {
      drawClip(ctx, prevClip, prevLocal, { alpha: 1 });
    }
    drawClip(ctx, activeClip, localTime, { alpha: t });
    return;
  }

  if (transType === 'fade-black' || transType === 'dip-color') {
    const dipColor =
      transType === 'fade-black' ? '#000000' : activeClip.transitionColor || '#FFFFFF';
    if (rawT < 0.5) {
      const outProgress = rawT * 2;
      if (prevClip) {
        drawClip(ctx, prevClip, prevLocal, { alpha: 1 });
      }
      ctx.save();
      ctx.globalAlpha = outProgress;
      ctx.fillStyle = dipColor;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    } else {
      const inProgress = (rawT - 0.5) * 2;
      ctx.fillStyle = dipColor;
      ctx.fillRect(0, 0, width, height);
      drawClip(ctx, activeClip, localTime, { alpha: inProgress });
    }
    return;
  }

  if (transType === 'slide-left') {
    if (prevClip) {
      drawClip(ctx, prevClip, prevLocal, {
        alpha: 1,
        translateX: -t * width,
      });
    }
    drawClip(ctx, activeClip, localTime, {
      alpha: 1,
      translateX: (1 - t) * width,
    });
    return;
  }

  if (transType === 'slide-right') {
    if (prevClip) {
      drawClip(ctx, prevClip, prevLocal, {
        alpha: 1,
        translateX: t * width,
      });
    }
    drawClip(ctx, activeClip, localTime, {
      alpha: 1,
      translateX: -(1 - t) * width,
    });
    return;
  }

  if (transType === 'wipe-left') {
    if (prevClip) {
      drawClip(ctx, prevClip, prevLocal, { alpha: 1 });
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width * t, height);
    ctx.clip();
    drawClip(ctx, activeClip, localTime, { alpha: 1 });
    ctx.restore();
    return;
  }

  if (transType === 'zoom-in') {
    const zoomSpan = 0.28 * intensity;
    if (prevClip) {
      drawClip(ctx, prevClip, prevLocal, {
        alpha: 1 - t,
        extraScale: 1 + t * zoomSpan,
      });
    }
    drawClip(ctx, activeClip, localTime, {
      alpha: t,
      extraScale: 1 + zoomSpan * 0.65 * (1 - t),
    });
    return;
  }

  if (transType === 'cross-zoom') {
    const zoomPower = 0.85 * intensity;
    const outEase = Math.pow(rawT, 1.75);
    const inEase = 1 - Math.pow(1 - rawT, 2.2);
    const blendAlpha = evaluateTransitionEasing(
      Math.max(0, Math.min(1, (rawT - 0.18) / 0.64)),
      easing
    );

    if (prevClip) {
      drawClip(ctx, prevClip, prevLocal, {
        alpha: 1 - blendAlpha,
        extraScale: 1 + outEase * zoomPower,
      });
    }
    drawClip(ctx, activeClip, localTime, {
      alpha: Math.max(0.05, blendAlpha),
      extraScale: 1 + (1 - inEase) * (zoomPower * 0.62),
    });

    // Subtle optical glow burst right at the cut midpoint
    const flash = Math.sin(rawT * Math.PI);
    if (flash > 0.05) {
      ctx.save();
      const grad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        width * 0.05,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.72
      );
      grad.addColorStop(0, `rgba(255, 255, 255, ${(0.28 * flash * Math.min(1.4, intensity)).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
    return;
  }

  if (transType === 'glitch') {
    drawGlitchComposite(
      ctx,
      width,
      height,
      activeClip,
      prevClip,
      localTime,
      rawT,
      intensity,
      drawClip
    );
    return;
  }

  if (transType === 'whip-pan') {
    const whipT = evaluateTransitionEasing(rawT, activeClip.transitionEasing || 'expo-out');
    const dirX = direction === 'left' ? -1 : direction === 'right' ? 1 : 0;
    const dirY = direction === 'up' ? -1 : direction === 'down' ? 1 : 0;
    const velocity = Math.sin(rawT * Math.PI);
    const ghostTrail = 0.055 * intensity * velocity;

    if (prevClip) {
      drawClip(ctx, prevClip, prevLocal, {
        alpha: 1,
        translateX: dirX * whipT * width,
        translateY: dirY * whipT * height,
      });
      if (velocity > 0.12) {
        drawClip(ctx, prevClip, prevLocal, {
          alpha: 0.35 * velocity,
          translateX: dirX * (whipT - ghostTrail) * width,
          translateY: dirY * (whipT - ghostTrail) * height,
        });
      }
    }

    drawClip(ctx, activeClip, localTime, {
      alpha: 1,
      translateX: -dirX * (1 - whipT) * width,
      translateY: -dirY * (1 - whipT) * height,
    });
    if (velocity > 0.12) {
      drawClip(ctx, activeClip, localTime, {
        alpha: 0.32 * velocity,
        translateX: -dirX * (1 - whipT + ghostTrail) * width,
        translateY: -dirY * (1 - whipT + ghostTrail) * height,
      });
    }
    return;
  }

  if (transType === 'spin-blur') {
    const dirSign = direction === 'right' || direction === 'down' ? 1 : -1;
    const totalDeg = 95 * intensity * dirSign;
    const outRot = (t * totalDeg * Math.PI) / 180;
    const inRot = (-(1 - t) * totalDeg * Math.PI) / 180;
    const peak = Math.sin(rawT * Math.PI);

    if (prevClip && t < 0.72) {
      const outScale = 1 + Math.abs(Math.sin(outRot * 2)) * 0.45 + peak * 0.18 * intensity;
      drawClip(ctx, prevClip, prevLocal, {
        alpha: Math.max(0, 1 - t * 1.25),
        extraScale: outScale,
        rotationRad: outRot,
      });
    }

    const inScale = 1 + Math.abs(Math.sin(inRot * 2)) * 0.45 + peak * 0.18 * intensity;
    drawClip(ctx, activeClip, localTime, {
      alpha: Math.min(1, t * 1.25),
      extraScale: inScale,
      rotationRad: inRot,
    });
    return;
  }

  if (transType === 'film-burn') {
    if (prevClip) {
      drawClip(ctx, prevClip, prevLocal, { alpha: 1 });
    }
    drawClip(ctx, activeClip, localTime, { alpha: t });

    const burnPeak = Math.sin(rawT * Math.PI);
    const baseHex = activeClip.transitionColor || '#FF6B1A';
    const r = parseInt(baseHex.slice(1, 3), 16) || 255;
    const g = parseInt(baseHex.slice(3, 5), 16) || 107;
    const b = parseInt(baseHex.slice(5, 7), 16) || 26;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const cx = width * (0.2 + rawT * 0.65);
    const cy = height * (0.35 + Math.sin(rawT * Math.PI) * 0.25);
    const radius = Math.max(width, height) * (0.55 + 0.45 * burnPeak * intensity);
    const grad = ctx.createRadialGradient(cx, cy, width * 0.04, cx, cy, radius);
    grad.addColorStop(0, `rgba(255, 244, 214, ${(0.9 * burnPeak).toFixed(3)})`);
    grad.addColorStop(0.38, `rgba(${r}, ${g}, ${b}, ${(0.78 * burnPeak).toFixed(3)})`);
    grad.addColorStop(1, `rgba(${r}, ${Math.max(0, g - 60)}, 0, 0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
    return;
  }

  if (transType === 'iris-circle') {
    const maxRadius = Math.hypot(width * 0.5, height * 0.5) * 1.05;
    const reverse = direction === 'right' || direction === 'down';

    if (!reverse) {
      if (prevClip) {
        drawClip(ctx, prevClip, prevLocal, { alpha: 1 });
      }
      const radius = Math.max(1, maxRadius * t);
      ctx.save();
      ctx.beginPath();
      ctx.arc(width * 0.5, height * 0.5, radius, 0, Math.PI * 2);
      ctx.clip();
      drawClip(ctx, activeClip, localTime, { alpha: 1 });
      ctx.restore();

      if (t > 0.02 && t < 0.98) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(width * 0.5, height * 0.5, radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(229, 142, 38, ${(0.55 * (1 - t)).toFixed(3)})`;
        ctx.lineWidth = Math.max(2, width * 0.006 * intensity);
        ctx.stroke();
        ctx.restore();
      }
    } else {
      drawClip(ctx, activeClip, localTime, { alpha: 1 });
      if (prevClip && t < 0.98) {
        const radius = Math.max(1, maxRadius * (1 - t));
        ctx.save();
        ctx.beginPath();
        ctx.arc(width * 0.5, height * 0.5, radius, 0, Math.PI * 2);
        ctx.clip();
        drawClip(ctx, prevClip, prevLocal, { alpha: 1 });
        ctx.restore();
      }
    }
    return;
  }

  // Custom Combinable Transition
  if (transType === 'custom') {
    const cfg: CustomTransitionConfig = activeClip.transitionCustom || DEFAULT_CUSTOM_TRANSITION;
    const zoomAmp = cfg.zoomAmount * intensity;
    const rotRad = ((cfg.rotationDeg * intensity) * Math.PI) / 180;
    const peak = Math.sin(rawT * Math.PI);

    if (cfg.glitchAmount > 0.08 && peak > 0.15) {
      drawGlitchComposite(
        ctx,
        width,
        height,
        activeClip,
        prevClip,
        localTime,
        rawT,
        cfg.glitchAmount * intensity,
        drawClip
      );
    } else {
      if (prevClip) {
        const outRot = rotRad * t;
        const outScale = Math.max(
          0.45,
          1 + zoomAmp * t + Math.abs(Math.sin(outRot * 2)) * 0.42
        );
        drawClip(ctx, prevClip, prevLocal, {
          alpha: 1 - t,
          translateX: cfg.slideX * width * t,
          translateY: cfg.slideY * height * t,
          extraScale: outScale,
          rotationRad: outRot,
        });
      }

      const inRot = -rotRad * (1 - t);
      const inScale = Math.max(
        0.45,
        1 + zoomAmp * 0.6 * (1 - t) + Math.abs(Math.sin(inRot * 2)) * 0.42
      );
      drawClip(ctx, activeClip, localTime, {
        alpha: Math.max(0.08, t),
        translateX: -cfg.slideX * width * (1 - t),
        translateY: -cfg.slideY * height * (1 - t),
        extraScale: inScale,
        rotationRad: inRot,
      });
    }

    if (cfg.flashOpacity > 0.02 && peak > 0.04) {
      const hex = cfg.flashColor || activeClip.transitionColor || '#FFFFFF';
      const r = parseInt(hex.slice(1, 3), 16) || 255;
      const g = parseInt(hex.slice(3, 5), 16) || 255;
      const b = parseInt(hex.slice(5, 7), 16) || 255;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(cfg.flashOpacity * peak).toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  }
}

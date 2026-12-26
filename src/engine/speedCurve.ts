import type { SpeedCurvePoint, TimelineClip } from '../types/studio';

export const MIN_SPEED_MULT = 0.25;
export const MAX_SPEED_MULT = 4.0;

export interface SpeedRampPreset {
  id: string;
  label: string;
  description: string;
  points: SpeedCurvePoint[];
}

export const SPEED_RAMP_PRESETS: SpeedRampPreset[] = [
  {
    id: 'linear',
    label: 'Constante (1.0x)',
    description: 'Velocidade uniforme sem aceleração.',
    points: [
      { t: 0, speed: 1.0 },
      { t: 1, speed: 1.0 },
    ],
  },
  {
    id: 'montage',
    label: 'Montagem (2.4x → 0.4x → 2.4x)',
    description: 'Entrada rápida, câmera lenta dramática no centro e saída ágil.',
    points: [
      { t: 0, speed: 2.4 },
      { t: 0.25, speed: 2.2 },
      { t: 0.42, speed: 0.4 },
      { t: 0.62, speed: 0.4 },
      { t: 0.78, speed: 2.2 },
      { t: 1, speed: 2.4 },
    ],
  },
  {
    id: 'bullet-time',
    label: 'Bullet Time (Slow-Mo)',
    description: 'Desaceleração suave até 0.3x para destacar ação ou expressão.',
    points: [
      { t: 0, speed: 1.3 },
      { t: 0.28, speed: 0.3 },
      { t: 0.72, speed: 0.3 },
      { t: 1, speed: 1.3 },
    ],
  },
  {
    id: 'flash-in',
    label: 'Flash In (Entrada Rápida)',
    description: 'Começa acelerado em 3.2x e estabiliza em 1.0x.',
    points: [
      { t: 0, speed: 3.2 },
      { t: 0.32, speed: 1.0 },
      { t: 1, speed: 1.0 },
    ],
  },
  {
    id: 'flash-out',
    label: 'Flash Out (Saída Rápida)',
    description: 'Ritmo normal que acelera progressivamente até 3.2x no final.',
    points: [
      { t: 0, speed: 1.0 },
      { t: 0.68, speed: 1.0 },
      { t: 1, speed: 3.2 },
    ],
  },
];

export function hasActiveSpeedRamp(clip: TimelineClip): boolean {
  if (!clip.speedCurve || clip.speedCurve.length < 2) return false;
  const first = clip.speedCurve[0].speed;
  return clip.speedCurve.some((p) => Math.abs(p.speed - first) > 0.03) || Math.abs(first - clip.speed) > 0.03;
}

export function getNormalizedCurvePoints(clip: TimelineClip): SpeedCurvePoint[] {
  if (clip.speedCurve && clip.speedCurve.length >= 2) {
    return [...clip.speedCurve].sort((a, b) => a.t - b.t);
  }
  const base = Math.max(MIN_SPEED_MULT, Math.min(MAX_SPEED_MULT, clip.speed || 1));
  return [
    { t: 0, speed: base },
    { t: 1, speed: base },
  ];
}

/**
 * Evaluates instantaneous playback speed at normalized clip time tNorm (0..1)
 * using smooth cubic Hermite easing between sorted keyframes (monotonic, overshoot-free).
 */
export function evaluateSpeedAt(
  points: SpeedCurvePoint[] | undefined,
  tNorm: number,
  fallbackSpeed = 1
): number {
  if (!points || points.length === 0) {
    return fallbackSpeed;
  }
  if (points.length === 1) {
    return points[0].speed;
  }

  const sorted = [...points].sort((a, b) => a.t - b.t);
  const t = Math.max(0, Math.min(1, tNorm));

  if (t <= sorted[0].t) return sorted[0].speed;
  if (t >= sorted[sorted.length - 1].t) return sorted[sorted.length - 1].speed;

  for (let i = 0; i < sorted.length - 1; i++) {
    const p0 = sorted[i];
    const p1 = sorted[i + 1];
    if (t >= p0.t && t <= p1.t) {
      const span = p1.t - p0.t;
      if (span <= 0.0001) return p1.speed;
      const u = (t - p0.t) / span;
      // Smoothstep S-curve easing for organic non-linear acceleration/deceleration
      const eased = u * u * (3 - 2 * u);
      const val = p0.speed + (p1.speed - p0.speed) * eased;
      return Math.max(MIN_SPEED_MULT, Math.min(MAX_SPEED_MULT, val));
    }
  }
  return fallbackSpeed;
}

/**
 * Integrates source media time from 0 up to localTime (seconds inside timeline clip).
 */
export function integrateSourceTime(clip: TimelineClip, localTime: number): number {
  const clampedLocal = Math.max(0, Math.min(clip.duration, localTime));
  if (!clip.speedCurve || clip.speedCurve.length < 2 || clip.duration <= 0) {
    return clip.inPoint + clampedLocal * (clip.speed || 1);
  }

  const sorted = [...clip.speedCurve].sort((a, b) => a.t - b.t);
  const steps = 48;
  const endNorm = clampedLocal / clip.duration;
  const dtNorm = endNorm / steps;
  let accum = 0;

  for (let i = 0; i < steps; i++) {
    const midNorm = (i + 0.5) * dtNorm;
    const spd = evaluateSpeedAt(sorted, midNorm, clip.speed);
    accum += spd * dtNorm * clip.duration;
  }

  return clip.inPoint + accum;
}

export function getEffectiveSourceDuration(clip: TimelineClip): number {
  return Math.max(0, integrateSourceTime(clip, clip.duration) - clip.inPoint);
}

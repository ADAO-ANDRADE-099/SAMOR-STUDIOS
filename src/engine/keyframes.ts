import type {
  EffectKeyframe,
  KeyframeEasing,
  KeyframeProperty,
  TimelineClip,
} from '../types/studio';

export interface KeyframePropertyMeta {
  id: KeyframeProperty;
  label: string;
  labelEn: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  color: string;
  formatValue: (v: number) => string;
}

export const KEYFRAME_PROPERTIES: KeyframePropertyMeta[] = [
  {
    id: 'opacity',
    label: 'Opacidade',
    labelEn: 'Opacity',
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 1,
    color: '#38BDF8',
    formatValue: (v) => `${Math.round(v * 100)}%`,
  },
  {
    id: 'scale',
    label: 'Zoom (Escala)',
    labelEn: 'Zoom (Scale)',
    min: 0.7,
    max: 2.0,
    step: 0.01,
    defaultValue: 1.0,
    color: '#E58E26',
    formatValue: (v) => `${Math.round(v * 100)}%`,
  },
  {
    id: 'panX',
    label: 'Posição X',
    labelEn: 'Position X',
    min: -0.45,
    max: 0.45,
    step: 0.01,
    defaultValue: 0,
    color: '#34D399',
    formatValue: (v) => `${v >= 0 ? '+' : ''}${Math.round(v * 100)}%`,
  },
  {
    id: 'panY',
    label: 'Posição Y',
    labelEn: 'Position Y',
    min: -0.45,
    max: 0.45,
    step: 0.01,
    defaultValue: 0,
    color: '#A78BFA',
    formatValue: (v) => `${v >= 0 ? '+' : ''}${Math.round(v * 100)}%`,
  },
];

export function getPropertyMeta(prop: KeyframeProperty): KeyframePropertyMeta {
  return KEYFRAME_PROPERTIES.find((p) => p.id === prop) || KEYFRAME_PROPERTIES[0];
}

export function getPropertyKeyframes(
  clip: TimelineClip,
  prop: KeyframeProperty
): EffectKeyframe[] {
  return (clip.keyframes || [])
    .filter((k) => k.property === prop)
    .sort((a, b) => a.timeOffset - b.timeOffset);
}

export function removeKeyframesByProperty(
  existing: EffectKeyframe[],
  prop: KeyframeProperty
): EffectKeyframe[] {
  return existing.filter((k) => k.property !== prop);
}

export function getBasePropertyValue(clip: TimelineClip, prop: KeyframeProperty): number {
  switch (prop) {
    case 'opacity':
      return clip.opacity ?? 1;
    case 'scale':
      return clip.scale;
    case 'panX':
      return clip.panX;
    case 'panY':
      return clip.panY;
  }
}

export interface KeyframeEasingMeta {
  id: KeyframeEasing;
  label: string;
  labelEn: string;
  shortLabel: string;
}

export const KEYFRAME_EASINGS: KeyframeEasingMeta[] = [
  { id: 'ease-in-out', label: 'Suave (S)', labelEn: 'Smooth (S)', shortLabel: 'Ease' },
  { id: 'ease-in', label: 'Acelerar', labelEn: 'Ease In', shortLabel: 'In' },
  { id: 'ease-out', label: 'Desacelerar', labelEn: 'Ease Out', shortLabel: 'Out' },
  { id: 'expo-out', label: 'Impacto Expo', labelEn: 'Expo Snap', shortLabel: 'Expo' },
  { id: 'linear', label: 'Linear', labelEn: 'Linear', shortLabel: 'Lin' },
  { id: 'hold', label: 'Degrau (Hold)', labelEn: 'Step (Hold)', shortLabel: 'Hold' },
];

function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function evaluateKeyframeEasing(rawT: number, easing: KeyframeEasing = 'ease-in-out'): number {
  const t = Math.max(0, Math.min(1, rawT));
  switch (easing) {
    case 'linear':
      return t;
    case 'ease-in':
      return t * t * t;
    case 'ease-out':
      return 1 - Math.pow(1 - t, 3);
    case 'expo-out':
      return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
    case 'hold':
      return t >= 1 ? 1 : 0;
    case 'ease-in-out':
    default:
      return easeInOut(t);
  }
}

export function evaluateKeyframeProperty(
  clip: TimelineClip,
  prop: KeyframeProperty,
  localTime: number
): number {
  const base = getBasePropertyValue(clip, prop);
  const kfs = (clip.keyframes || [])
    .filter((k) => k.property === prop)
    .sort((a, b) => a.timeOffset - b.timeOffset);

  if (kfs.length === 0) return base;
  if (localTime <= kfs[0].timeOffset) return kfs[0].value;
  if (localTime >= kfs[kfs.length - 1].timeOffset) return kfs[kfs.length - 1].value;

  for (let i = 0; i < kfs.length - 1; i++) {
    const a = kfs[i];
    const b = kfs[i + 1];
    if (localTime >= a.timeOffset && localTime <= b.timeOffset) {
      const span = b.timeOffset - a.timeOffset;
      if (span <= 0.0001) return b.value;
      const rawT = Math.max(0, Math.min(1, (localTime - a.timeOffset) / span));
      const easing: KeyframeEasing = b.easing || a.easing || 'ease-in-out';
      const t = evaluateKeyframeEasing(rawT, easing);
      return a.value + (b.value - a.value) * t;
    }
  }

  return base;
}

export interface AnimatedTransformState {
  opacity: number;
  scale: number;
  panX: number;
  panY: number;
  hasScaleKeyframes: boolean;
}

export function evaluateClipAnimatedTransform(
  clip: TimelineClip,
  localTime: number
): AnimatedTransformState {
  const kfs = clip.keyframes || [];
  return {
    opacity: Math.max(0, Math.min(1, evaluateKeyframeProperty(clip, 'opacity', localTime))),
    scale: Math.max(0.5, Math.min(2.5, evaluateKeyframeProperty(clip, 'scale', localTime))),
    panX: evaluateKeyframeProperty(clip, 'panX', localTime),
    panY: evaluateKeyframeProperty(clip, 'panY', localTime),
    hasScaleKeyframes: kfs.some((k) => k.property === 'scale'),
  };
}

export function upsertKeyframeAtTime(
  existing: EffectKeyframe[],
  property: KeyframeProperty,
  timeOffset: number,
  value: number,
  easing: KeyframeEasing = 'ease-in-out',
  toleranceSec = 0.08
): { nextKeyframes: EffectKeyframe[]; activeId: string } {
  const clampedTime = Number(Math.max(0, timeOffset).toFixed(2));
  const hit = existing.find(
    (k) => k.property === property && Math.abs(k.timeOffset - clampedTime) <= toleranceSec
  );

  if (hit) {
    const nextKeyframes = existing.map((k) =>
      k.id === hit.id ? { ...k, value, easing } : k
    );
    return { nextKeyframes, activeId: hit.id };
  }

  const newKf: EffectKeyframe = {
    id: `kf_${property}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    timeOffset: clampedTime,
    property,
    value,
    easing,
  };
  const nextKeyframes = [...existing, newKf].sort((a, b) => a.timeOffset - b.timeOffset);
  return { nextKeyframes, activeId: newKf.id };
}

export interface KeyframePreset {
  id: string;
  label: string;
  labelEn: string;
  description: string;
  descriptionEn: string;
  build: (clip: TimelineClip) => EffectKeyframe[];
}

export const KEYFRAME_PRESETS: KeyframePreset[] = [
  {
    id: 'fade-in',
    label: 'Fade In',
    labelEn: 'Fade In',
    description: 'Entrada gradual de opacidade (0% → 100%)',
    descriptionEn: 'Smooth opacity fade-in (0% → 100%)',
    build: (clip) => {
      const d = Math.max(0.4, clip.duration);
      const fadeLen = Math.min(0.85, Number((d * 0.35).toFixed(2)));
      const stamp = Date.now();
      return [
        { id: `kf_p_${stamp}_1`, timeOffset: 0, property: 'opacity', value: 0, easing: 'ease-in-out' },
        { id: `kf_p_${stamp}_2`, timeOffset: fadeLen, property: 'opacity', value: 1, easing: 'ease-in-out' },
      ];
    },
  },
  {
    id: 'fade-in-out',
    label: 'Fade In / Out',
    labelEn: 'Fade In / Out',
    description: 'Entrada e saída suaves em opacidade',
    descriptionEn: 'Smooth opacity fade-in and fade-out',
    build: (clip) => {
      const d = Math.max(0.6, clip.duration);
      const fadeLen = Math.min(0.8, Number((d * 0.25).toFixed(2)));
      const stamp = Date.now();
      return [
        { id: `kf_p_${stamp}_1`, timeOffset: 0, property: 'opacity', value: 0, easing: 'ease-in-out' },
        { id: `kf_p_${stamp}_2`, timeOffset: fadeLen, property: 'opacity', value: 1, easing: 'ease-in-out' },
        { id: `kf_p_${stamp}_3`, timeOffset: Number((d - fadeLen).toFixed(2)), property: 'opacity', value: 1, easing: 'ease-in-out' },
        { id: `kf_p_${stamp}_4`, timeOffset: Number(d.toFixed(2)), property: 'opacity', value: 0, easing: 'ease-in-out' },
      ];
    },
  },
  {
    id: 'slow-zoom-in',
    label: 'Zoom In Suave',
    labelEn: 'Smooth Zoom In',
    description: 'Aproximação contínua cinematográfica (100% → 128%)',
    descriptionEn: 'Continuous cinematic push-in (100% → 128%)',
    build: (clip) => {
      const d = Math.max(0.6, clip.duration);
      const stamp = Date.now();
      return [
        { id: `kf_p_${stamp}_1`, timeOffset: 0, property: 'scale', value: 1.0, easing: 'ease-in-out' },
        { id: `kf_p_${stamp}_2`, timeOffset: Number(d.toFixed(2)), property: 'scale', value: 1.28, easing: 'ease-in-out' },
      ];
    },
  },
  {
    id: 'zoom-out',
    label: 'Zoom Out',
    labelEn: 'Zoom Out',
    description: 'Afastamento suave de enquadramento (128% → 100%)',
    descriptionEn: 'Smooth pull-back framing (128% → 100%)',
    build: (clip) => {
      const d = Math.max(0.6, clip.duration);
      const stamp = Date.now();
      return [
        { id: `kf_p_${stamp}_1`, timeOffset: 0, property: 'scale', value: 1.28, easing: 'ease-in-out' },
        { id: `kf_p_${stamp}_2`, timeOffset: Number(d.toFixed(2)), property: 'scale', value: 1.0, easing: 'ease-in-out' },
      ];
    },
  },
  {
    id: 'punch-zoom',
    label: 'Punch-In',
    labelEn: 'Punch-In',
    description: 'Zoom rápido de impacto no meio do clipe',
    descriptionEn: 'Quick impact zoom punch mid-clip',
    build: (clip) => {
      const d = Math.max(0.8, clip.duration);
      const mid = Number((d * 0.38).toFixed(2));
      const hit = Number((d * 0.55).toFixed(2));
      const stamp = Date.now();
      return [
        { id: `kf_p_${stamp}_1`, timeOffset: 0, property: 'scale', value: 1.0, easing: 'ease-in-out' },
        { id: `kf_p_${stamp}_2`, timeOffset: mid, property: 'scale', value: 1.04, easing: 'ease-in-out' },
        { id: `kf_p_${stamp}_3`, timeOffset: hit, property: 'scale', value: 1.38, easing: 'ease-in-out' },
        { id: `kf_p_${stamp}_4`, timeOffset: Number(d.toFixed(2)), property: 'scale', value: 1.25, easing: 'ease-in-out' },
      ];
    },
  },
  {
    id: 'pan-reveal',
    label: 'Pan + Zoom',
    labelEn: 'Pan + Zoom',
    description: 'Movimento lateral combinado com escala',
    descriptionEn: 'Lateral pan movement combined with zoom',
    build: (clip) => {
      const d = Math.max(0.6, clip.duration);
      const stamp = Date.now();
      return [
        { id: `kf_p_${stamp}_1`, timeOffset: 0, property: 'scale', value: 1.22, easing: 'ease-in-out' },
        { id: `kf_p_${stamp}_2`, timeOffset: Number(d.toFixed(2)), property: 'scale', value: 1.28, easing: 'ease-in-out' },
        { id: `kf_p_${stamp}_3`, timeOffset: 0, property: 'panX', value: -0.08, easing: 'ease-in-out' },
        { id: `kf_p_${stamp}_4`, timeOffset: Number(d.toFixed(2)), property: 'panX', value: 0.08, easing: 'ease-in-out' },
      ];
    },
  },
  {
    id: 'cinema-fade-zoom',
    label: 'Fade + Zoom',
    labelEn: 'Fade + Zoom',
    description: 'Entrada suave de opacidade com aproximação contínua',
    descriptionEn: 'Smooth opacity fade-in paired with gentle zoom push-in',
    build: (clip) => {
      const d = Math.max(0.6, clip.duration);
      const fadeLen = Math.min(0.85, Number((d * 0.28).toFixed(2)));
      const stamp = Date.now();
      return [
        { id: `kf_p_${stamp}_1`, timeOffset: 0, property: 'opacity', value: 0, easing: 'ease-out' },
        { id: `kf_p_${stamp}_2`, timeOffset: fadeLen, property: 'opacity', value: 1, easing: 'ease-out' },
        { id: `kf_p_${stamp}_3`, timeOffset: 0, property: 'scale', value: 1.0, easing: 'ease-in-out' },
        { id: `kf_p_${stamp}_4`, timeOffset: Number(d.toFixed(2)), property: 'scale', value: 1.22, easing: 'ease-in-out' },
      ];
    },
  },
];

let batchUidSeq = 0;
function makeBatchKfId(prop: KeyframeProperty, clipIdx: number): string {
  batchUidSeq += 1;
  return `kf_b_${prop}_${clipIdx}_${Date.now().toString(36)}_${batchUidSeq}`;
}

/**
 * Clones keyframes from a source clip and scales their time offsets proportionally
 * so they fit any target clip duration cleanly.
 */
export function cloneKeyframesScaledToClip(
  sourceKeyframes: EffectKeyframe[],
  sourceDuration: number,
  targetDuration: number,
  properties?: KeyframeProperty[],
  clipIndex = 0
): EffectKeyframe[] {
  const safeSource = Math.max(0.2, sourceDuration);
  const safeTarget = Math.max(0.2, targetDuration);
  const allowed = properties ? new Set(properties) : null;

  return sourceKeyframes
    .filter((k) => !allowed || allowed.has(k.property))
    .map((k) => ({
      id: makeBatchKfId(k.property, clipIndex),
      timeOffset: Number(
        Math.max(0, Math.min(safeTarget, (k.timeOffset / safeSource) * safeTarget)).toFixed(2)
      ),
      property: k.property,
      value: k.value,
      easing: k.easing || 'ease-in-out',
    }))
    .sort((a, b) => a.timeOffset - b.timeOffset);
}

/**
 * Copies selected properties' keyframes from one source clip onto every clip on the timeline.
 */
export function copyClipKeyframesToAllClips(
  sourceClip: TimelineClip,
  clips: TimelineClip[],
  properties: KeyframeProperty[],
  scaleByDuration = true
): TimelineClip[] {
  const sourceKfs = (sourceClip.keyframes || []).filter((k) => properties.includes(k.property));
  const propSet = new Set(properties);

  return clips.map((clip, idx) => {
    const keptOtherProps = (clip.keyframes || []).filter((k) => !propSet.has(k.property));
    const cloned =
      clip.id === sourceClip.id
        ? sourceKfs
        : scaleByDuration
        ? cloneKeyframesScaledToClip(sourceKfs, sourceClip.duration, clip.duration, properties, idx)
        : sourceKfs
            .map((k) => ({
              ...k,
              id: makeBatchKfId(k.property, idx),
              timeOffset: Number(Math.min(Math.max(0.2, clip.duration), k.timeOffset).toFixed(2)),
            }))
            .sort((a, b) => a.timeOffset - b.timeOffset);

    return {
      ...clip,
      keyframes: [...keptOtherProps, ...cloned].sort((a, b) => a.timeOffset - b.timeOffset),
    };
  });
}

/**
 * Applies a keyframe preset across all timeline clips, optionally alternating zoom direction
 * (Zoom In on even clips, Zoom Out on odd clips) for dynamic multi-clip rhythm.
 */
export function applyKeyframePresetToAllClips(
  clips: TimelineClip[],
  presetId: string,
  options?: { alternatingZoom?: boolean }
): TimelineClip[] {
  const alternating = Boolean(options?.alternatingZoom && presetId === 'alternating-zoom');
  const zoomInPreset = KEYFRAME_PRESETS.find((p) => p.id === 'slow-zoom-in');
  const zoomOutPreset = KEYFRAME_PRESETS.find((p) => p.id === 'zoom-out');
  const basePreset = KEYFRAME_PRESETS.find((p) => p.id === presetId);

  return clips.map((clip, idx) => {
    const chosenPreset = alternating
      ? idx % 2 === 0
        ? zoomInPreset
        : zoomOutPreset
      : basePreset;
    if (!chosenPreset) return clip;

    const rawBuilt = chosenPreset.build(clip);
    const built = rawBuilt.map((k) => ({
      ...k,
      id: makeBatchKfId(k.property, idx),
    }));
    const touchedProps = new Set(built.map((k) => k.property));
    const keptOthers = (clip.keyframes || []).filter((k) => !touchedProps.has(k.property));

    return {
      ...clip,
      keyframes: [...keptOthers, ...built].sort((a, b) => a.timeOffset - b.timeOffset),
    };
  });
}

/**
 * Builds a 2-point or 3-point envelope (start -> optional mid peak -> end) for Opacity or Zoom.
 */
export function buildCustomEnvelopeKeyframes(
  clipDuration: number,
  property: 'opacity' | 'scale',
  startValue: number,
  midValue: number | null,
  endValue: number,
  easing: KeyframeEasing = 'ease-in-out',
  clipIndex = 0
): EffectKeyframe[] {
  const d = Math.max(0.2, Number(clipDuration.toFixed(2)));
  const points: EffectKeyframe[] = [
    {
      id: makeBatchKfId(property, clipIndex),
      timeOffset: 0,
      property,
      value: startValue,
      easing,
    },
  ];
  if (midValue !== null) {
    points.push({
      id: makeBatchKfId(property, clipIndex),
      timeOffset: Number((d * 0.5).toFixed(2)),
      property,
      value: midValue,
      easing,
    });
  }
  points.push({
    id: makeBatchKfId(property, clipIndex),
    timeOffset: d,
    property,
    value: endValue,
    easing,
  });
  return points;
}

/**
 * Applies a custom 2- or 3-point Opacity or Zoom envelope to every clip on the timeline.
 */
export function applyCustomEnvelopeToAllClips(
  clips: TimelineClip[],
  property: 'opacity' | 'scale',
  startValue: number,
  midValue: number | null,
  endValue: number,
  easing: KeyframeEasing = 'ease-in-out'
): TimelineClip[] {
  return clips.map((clip, idx) => {
    const built = buildCustomEnvelopeKeyframes(
      clip.duration,
      property,
      startValue,
      midValue,
      endValue,
      easing,
      idx
    );
    const keptOthers = (clip.keyframes || []).filter((k) => k.property !== property);
    return {
      ...clip,
      keyframes: [...keptOthers, ...built].sort((a, b) => a.timeOffset - b.timeOffset),
    };
  });
}

/**
 * Clears keyframes for specific properties (or all properties) across all timeline clips.
 */
export function clearKeyframesAcrossClips(
  clips: TimelineClip[],
  properties?: KeyframeProperty[]
): TimelineClip[] {
  const targetSet = properties ? new Set(properties) : null;
  return clips.map((clip) => {
    const nextKeyframes = targetSet
      ? (clip.keyframes || []).filter((k) => !targetSet.has(k.property))
      : [];
    const resetOpacity = !targetSet || targetSet.has('opacity');
    return {
      ...clip,
      keyframes: nextKeyframes,
      ...(resetOpacity ? { opacity: 1 } : {}),
    };
  });
}

export function countTotalKeyframes(
  clips: TimelineClip[],
  property?: KeyframeProperty
): number {
  return clips.reduce((sum, clip) => {
    const kfs = clip.keyframes || [];
    if (!property) return sum + kfs.length;
    return sum + kfs.filter((k) => k.property === property).length;
  }, 0);
}


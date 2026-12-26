import type { AudioFadeCurve, TimelineClip } from '../types/studio';

export const DEFAULT_CUT_AUDIO_FADE_SEC = 0.2;

export interface ResolvedClipAudioFades {
  fadeInSec: number;
  fadeOutSec: number;
  curve: AudioFadeCurve;
  isAutoIn: boolean;
  isAutoOut: boolean;
  isEnabled: boolean;
}

export const AUDIO_FADE_CURVES: Array<{
  id: AudioFadeCurve;
  label: string;
  labelEn: string;
}> = [
  { id: 'equal-power', label: 'Equal Power', labelEn: 'Equal Power' },
  { id: 's-curve', label: 'Curva S', labelEn: 'S-Curve' },
  { id: 'linear', label: 'Linear', labelEn: 'Linear' },
];

/**
 * Computes automatic or manually overridden audio fade-in / fade-out durations
 * for a clip on the timeline, synchronized with visual transitions when enabled.
 */
export function resolveClipAudioFades(
  clips: TimelineClip[],
  clipIndex: number,
  projectAutoAudioFades = true,
  defaultCutFadeSec = DEFAULT_CUT_AUDIO_FADE_SEC
): ResolvedClipAudioFades {
  const clip = clips[clipIndex];
  if (!clip) {
    return {
      fadeInSec: 0,
      fadeOutSec: 0,
      curve: 'equal-power',
      isAutoIn: false,
      isAutoOut: false,
      isEnabled: false,
    };
  }

  const nextClip = clipIndex >= 0 && clipIndex + 1 < clips.length ? clips[clipIndex + 1] : undefined;
  const clipAutoAllowed = projectAutoAudioFades && clip.audioAutoFade !== false;
  const curve: AudioFadeCurve = clip.audioFadeCurve || 'equal-power';

  let fadeInSec = 0;
  let isAutoIn = false;
  if (clip.audioFadeIn !== undefined) {
    fadeInSec = Math.max(0, clip.audioFadeIn);
  } else if (clipAutoAllowed) {
    isAutoIn = true;
    if (clipIndex > 0 && clip.transitionIn && clip.transitionIn !== 'none') {
      fadeInSec = Math.max(0.15, clip.transitionDuration || 0.4);
    } else {
      fadeInSec = Math.max(0, defaultCutFadeSec);
    }
  }

  let fadeOutSec = 0;
  let isAutoOut = false;
  if (clip.audioFadeOut !== undefined) {
    fadeOutSec = Math.max(0, clip.audioFadeOut);
  } else if (clipAutoAllowed) {
    isAutoOut = true;
    if (nextClip && nextClip.transitionIn && nextClip.transitionIn !== 'none') {
      fadeOutSec = Math.max(0.15, nextClip.transitionDuration || 0.4);
    } else {
      fadeOutSec = Math.max(0, defaultCutFadeSec);
    }
  }

  const maxTotal = Math.max(0, clip.duration * 0.92);
  const sum = fadeInSec + fadeOutSec;
  if (sum > maxTotal && sum > 0) {
    const ratio = maxTotal / sum;
    fadeInSec *= ratio;
    fadeOutSec *= ratio;
  }

  fadeInSec = Number(fadeInSec.toFixed(2));
  fadeOutSec = Number(fadeOutSec.toFixed(2));

  return {
    fadeInSec,
    fadeOutSec,
    curve,
    isAutoIn,
    isAutoOut,
    isEnabled: fadeInSec > 0.005 || fadeOutSec > 0.005,
  };
}

export function evaluateFadeShape(progress: number, curve: AudioFadeCurve = 'equal-power'): number {
  const u = Math.max(0, Math.min(1, progress));
  switch (curve) {
    case 'linear':
      return u;
    case 's-curve':
      return u * u * (3 - 2 * u);
    case 'equal-power':
    default:
      return Math.sin(u * Math.PI * 0.5);
  }
}

/**
 * Returns the normalized [0..1] fade multiplier at `localTime` within a clip of `clipDuration`.
 */
export function evaluateAudioFadeGain(
  localTime: number,
  clipDuration: number,
  fadeInSec: number,
  fadeOutSec: number,
  curve: AudioFadeCurve = 'equal-power'
): number {
  if (clipDuration <= 0) return 1;
  const t = Math.max(0, Math.min(clipDuration, localTime));
  let mult = 1;

  if (fadeInSec > 0.001 && t < fadeInSec) {
    mult *= evaluateFadeShape(t / fadeInSec, curve);
  }

  if (fadeOutSec > 0.001 && t > clipDuration - fadeOutSec) {
    const outProgress = (clipDuration - t) / fadeOutSec;
    mult *= evaluateFadeShape(outProgress, curve);
  }

  return Math.max(0, Math.min(1, mult));
}

/**
 * Schedules sample-accurate Web Audio GainNode automation for fade-in and fade-out
 * starting from `localStartOffsetSec` at AudioContext time `startCtxTime`.
 */
export function scheduleAudioGainEnvelope(
  gainParam: AudioParam,
  nowCtxTime: number,
  startCtxTime: number,
  baseGain: number,
  clipDuration: number,
  localStartOffsetSec: number,
  fadeInSec: number,
  fadeOutSec: number,
  curve: AudioFadeCurve = 'equal-power'
): void {
  const safeBase = Math.max(0, Math.min(1.5, baseGain));
  const safeOffset = Math.max(0, Math.min(clipDuration, localStartOffsetSec));

  try {
    gainParam.cancelScheduledValues(nowCtxTime);
  } catch {
    // ignore if unsupported
  }

  const initialGain =
    safeBase *
    evaluateAudioFadeGain(safeOffset, clipDuration, fadeInSec, fadeOutSec, curve);
  gainParam.setValueAtTime(initialGain, startCtxTime);

  const sampleCurve = (
    fromLocal: number,
    toLocal: number,
    ctxStart: number,
    ctxDur: number
  ) => {
    if (ctxDur <= 0.015) {
      const endGain =
        safeBase *
        evaluateAudioFadeGain(toLocal, clipDuration, fadeInSec, fadeOutSec, curve);
      gainParam.linearRampToValueAtTime(endGain, ctxStart + Math.max(0.005, ctxDur));
      return;
    }

    const steps = 16;
    const arr = new Float32Array(steps);
    for (let i = 0; i < steps; i++) {
      const frac = i / (steps - 1);
      const tLocal = fromLocal + (toLocal - fromLocal) * frac;
      arr[i] =
        safeBase *
        evaluateAudioFadeGain(tLocal, clipDuration, fadeInSec, fadeOutSec, curve);
    }
    try {
      gainParam.setValueCurveAtTime(arr, ctxStart, ctxDur);
    } catch {
      gainParam.linearRampToValueAtTime(arr[steps - 1], ctxStart + ctxDur);
    }
  };

  let cursorLocal = safeOffset;
  let cursorCtx = startCtxTime;

  // Fade-In window remaining
  if (fadeInSec > 0.005 && cursorLocal < fadeInSec - 0.005) {
    const fadeOutBoundary = clipDuration - fadeOutSec;
    const fadeInEndLocal = Math.min(fadeInSec, Math.max(cursorLocal + 0.005, fadeOutBoundary - 0.004));
    const fadeInDur = fadeInEndLocal - cursorLocal;
    if (fadeInDur > 0.005) {
      sampleCurve(cursorLocal, fadeInEndLocal, cursorCtx, fadeInDur);
      cursorCtx += fadeInDur + 0.002;
      cursorLocal = fadeInEndLocal + 0.002;
    }
  }

  // Fade-Out window
  const fadeOutStartLocal = Math.max(cursorLocal, clipDuration - fadeOutSec);
  if (fadeOutSec > 0.005 && fadeOutStartLocal < clipDuration - 0.005) {
    const waitToFadeOut = fadeOutStartLocal - cursorLocal;
    const fadeOutCtxStart = cursorCtx + Math.max(0, waitToFadeOut);
    const fadeOutDur = clipDuration - fadeOutStartLocal;
    if (waitToFadeOut > 0.005) {
      const plateauGain =
        safeBase *
        evaluateAudioFadeGain(fadeOutStartLocal, clipDuration, fadeInSec, fadeOutSec, curve);
      gainParam.setValueAtTime(plateauGain, fadeOutCtxStart);
    }
    if (fadeOutDur > 0.005) {
      sampleCurve(fadeOutStartLocal, clipDuration, fadeOutCtxStart, fadeOutDur);
    }
  }
}

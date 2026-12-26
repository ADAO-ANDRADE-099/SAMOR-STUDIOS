import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { SubtitleClip, TimelineClip } from '../../types/studio';
import {
  buildCurveLUT,
  computeAutoWhiteBalanceFromPixel,
  createDefaultGrade,
  formatTimecode,
} from '../colorEngine';
import {
  applyCustomEnvelopeToAllClips,
  applyKeyframePresetToAllClips,
  clearKeyframesAcrossClips,
  cloneKeyframesScaledToClip,
  copyClipKeyframesToAllClips,
  countTotalKeyframes,
  evaluateClipAnimatedTransform,
  evaluateKeyframeEasing,
  evaluateKeyframeProperty,
  getPropertyKeyframes,
  KEYFRAME_PRESETS,
  removeKeyframesByProperty,
  upsertKeyframeAtTime,
} from '../keyframes';
import {
  buildQuickSilenceRemovalPlan,
  computeKeptSpeechIntervals,
  detectSilentSegments,
  linearToDbfs,
  selectBestSilenceTargetClip,
  type DecodedAudioEnvelope,
} from '../silenceDetection';
import {
  evaluateSpeedAt,
  getEffectiveSourceDuration,
  integrateSourceTime,
} from '../speedCurve';
import {
  evaluateTransitionEasing,
  presetToCustomConfig,
  renderClipWithTransition,
  type DrawClipOptions,
} from '../transitionRenderer';
import {
  findSfxPreset,
  generateSfxSamples,
  PRELOADED_SFX_LIBRARY,
} from '../sfxLibrary';
import {
  evaluateSubtitleAnimation,
  hexToRgba,
  renderSubtitlesOnCanvas,
  resolveEffectiveFooterBorderMode,
  resolveEffectiveFooterRadius,
  resolveEffectiveFooterShape,
  resolveEffectiveOutAnimation,
  SUBTITLE_ANIMATION_OPTIONS,
  SUBTITLE_FOOTER_SHAPES,
  SUBTITLE_OUT_ANIMATION_OPTIONS,
} from '../subtitleRenderer';
import {
  DEFAULT_CUT_AUDIO_FADE_SEC,
  evaluateAudioFadeGain,
  evaluateFadeShape,
  resolveClipAudioFades,
  scheduleAudioGainEnvelope,
} from '../audioFades';
import {
  formatBytes,
  parseAndValidateProjectBackup,
  sanitizeProjectFileName,
  serializeProjectBackup,
} from '../localStorageDb';

function makeMockClip(overrides: Partial<TimelineClip> = {}): TimelineClip {
  return {
    id: 'clip_test_1',
    mediaId: 'asset_1',
    name: 'Test Clip',
    src: '/api/media/test.mp4',
    type: 'video',
    duration: 10,
    inPoint: 2,
    startTime: 0,
    volume: 1,
    speed: 1,
    scale: 1,
    panX: 0,
    panY: 0,
    opacity: 1,
    transitionIn: 'none',
    transitionDuration: 0,
    grade: createDefaultGrade(),
    ...overrides,
  };
}

describe('speedCurve engine', () => {
  it('evaluates fallback and clamped speeds accurately', () => {
    assert.equal(evaluateSpeedAt(undefined, 0.5, 1.5), 1.5);
    assert.equal(evaluateSpeedAt([{ t: 0, speed: 2.0 }], 0.5, 1), 2.0);

    const points = [
      { t: 0, speed: 1.0 },
      { t: 1, speed: 3.0 },
    ];
    assert.equal(evaluateSpeedAt(points, -0.2, 1), 1.0);
    assert.equal(evaluateSpeedAt(points, 1.2, 1), 3.0);
    // Midpoint of smoothstep S-curve between 1.0 and 3.0 is exactly 2.0
    assert.ok(Math.abs(evaluateSpeedAt(points, 0.5, 1) - 2.0) < 0.001);
  });

  it('integrates source time for constant speed and speed ramps', () => {
    const constantClip = makeMockClip({ inPoint: 2, duration: 5, speed: 1.5 });
    assert.equal(integrateSourceTime(constantClip, 0), 2);
    assert.equal(integrateSourceTime(constantClip, 4), 8);
    assert.equal(getEffectiveSourceDuration(constantClip), 7.5);

    const rampClip = makeMockClip({
      inPoint: 1,
      duration: 4,
      speed: 1,
      speedCurve: [
        { t: 0, speed: 1.0 },
        { t: 1, speed: 3.0 },
      ],
    });
    // Symmetric smoothstep ramp from 1x to 3x averages 2x across 4s -> 8s source span
    const effective = getEffectiveSourceDuration(rampClip);
    assert.ok(Math.abs(effective - 8.0) < 0.05, `expected ~8.0, got ${effective}`);
    assert.ok(Math.abs(integrateSourceTime(rampClip, 4) - 9.0) < 0.05);
  });
});

describe('keyframes engine', () => {
  it('evaluates linear and ease-in-out interpolation and clamps bounds', () => {
    const linearClip = makeMockClip({
      keyframes: [
        { id: 'k1', timeOffset: 1, property: 'opacity', value: 0, easing: 'linear' },
        { id: 'k2', timeOffset: 3, property: 'opacity', value: 1, easing: 'linear' },
      ],
    });

    assert.equal(evaluateKeyframeProperty(linearClip, 'opacity', 0), 0);
    assert.ok(Math.abs(evaluateKeyframeProperty(linearClip, 'opacity', 2) - 0.5) < 0.001);
    assert.equal(evaluateKeyframeProperty(linearClip, 'opacity', 5), 1);

    const easedClip = makeMockClip({
      keyframes: [
        { id: 'k1', timeOffset: 0, property: 'scale', value: 1.0, easing: 'ease-in-out' },
        { id: 'k2', timeOffset: 4, property: 'scale', value: 2.0, easing: 'ease-in-out' },
      ],
    });
    // At t=1 (u=0.25), cubic ease-in-out = 4 * 0.25^3 = 0.0625 -> value 1.0625
    assert.ok(Math.abs(evaluateKeyframeProperty(easedClip, 'scale', 1) - 1.0625) < 0.001);

    const transform = evaluateClipAnimatedTransform(easedClip, 4);
    assert.equal(transform.scale, 2.0);
    assert.equal(transform.hasScaleKeyframes, true);
  });

  it('upserts nearby keyframes within tolerance instead of duplicating', () => {
    const first = upsertKeyframeAtTime([], 'opacity', 1.25, 0.4, 'linear', 0.08);
    assert.equal(first.nextKeyframes.length, 1);

    const updated = upsertKeyframeAtTime(first.nextKeyframes, 'opacity', 1.29, 0.85, 'linear', 0.08);
    assert.equal(updated.nextKeyframes.length, 1);
    assert.equal(updated.nextKeyframes[0].value, 0.85);
    assert.equal(updated.activeId, first.activeId);
  });

  it('builds opacity & zoom presets, filters by property, and removes per-property keyframes cleanly', () => {
    const clip = makeMockClip({ duration: 4 });
    const fadeInPreset = KEYFRAME_PRESETS.find((p) => p.id === 'fade-in');
    const zoomOutPreset = KEYFRAME_PRESETS.find((p) => p.id === 'zoom-out');
    assert.ok(fadeInPreset);
    assert.ok(zoomOutPreset);

    const combined = [...fadeInPreset.build(clip), ...zoomOutPreset.build(clip)];
    const animatedClip = makeMockClip({ duration: 4, keyframes: combined });

    assert.equal(getPropertyKeyframes(animatedClip, 'opacity').length, 2);
    assert.equal(getPropertyKeyframes(animatedClip, 'scale').length, 2);

    const atStart = evaluateClipAnimatedTransform(animatedClip, 0);
    assert.equal(atStart.opacity, 0);
    assert.equal(atStart.scale, 1.28);
    assert.equal(atStart.hasScaleKeyframes, true);

    const atEnd = evaluateClipAnimatedTransform(animatedClip, 4);
    assert.equal(atEnd.opacity, 1);
    assert.equal(atEnd.scale, 1.0);

    const onlyScale = removeKeyframesByProperty(combined, 'opacity');
    assert.equal(onlyScale.length, 2);
    assert.ok(onlyScale.every((k) => k.property === 'scale'));
  });

  it('evaluates all 6 keyframe easings including expo-out and step hold', () => {
    assert.equal(evaluateKeyframeEasing(0.5, 'ease-in'), 0.125);
    assert.equal(evaluateKeyframeEasing(0.5, 'ease-out'), 0.875);
    assert.ok(evaluateKeyframeEasing(0.2, 'expo-out') > 0.7);
    assert.equal(evaluateKeyframeEasing(0.95, 'hold'), 0);
    assert.equal(evaluateKeyframeEasing(1, 'hold'), 1);

    const stepClip = makeMockClip({
      duration: 4,
      keyframes: [
        { id: 'h1', timeOffset: 0, property: 'scale', value: 1.0, easing: 'hold' },
        { id: 'h2', timeOffset: 2, property: 'scale', value: 1.5, easing: 'hold' },
      ],
    });
    assert.equal(evaluateKeyframeProperty(stepClip, 'scale', 1.8), 1.0);
    assert.equal(evaluateKeyframeProperty(stepClip, 'scale', 2.0), 1.5);
  });

  it('applies presets, custom envelopes, proportional copy, and batch clear across all timeline clips', () => {
    const c1 = makeMockClip({ id: 'c1', duration: 4 });
    const c2 = makeMockClip({ id: 'c2', duration: 8 });
    const c3 = makeMockClip({ id: 'c3', duration: 6 });

    // Proportional cloning scales 0..4s to 0..8s
    const scaled = cloneKeyframesScaledToClip(
      [
        { id: 's1', timeOffset: 0, property: 'opacity', value: 0 },
        { id: 's2', timeOffset: 2, property: 'opacity', value: 1 },
      ],
      4,
      8
    );
    assert.equal(scaled[1].timeOffset, 4);

    // Alternating zoom across all clips (even: 1->1.28, odd: 1.28->1)
    const alt = applyKeyframePresetToAllClips([c1, c2, c3], 'alternating-zoom', {
      alternatingZoom: true,
    });
    assert.equal(evaluateKeyframeProperty(alt[0], 'scale', 0), 1.0);
    assert.equal(evaluateKeyframeProperty(alt[1], 'scale', 0), 1.28);
    assert.equal(evaluateKeyframeProperty(alt[2], 'scale', 0), 1.0);

    // Custom 3-point opacity envelope across all clips
    const withEnvelope = applyCustomEnvelopeToAllClips(alt, 'opacity', 0, 1, 0.2, 'ease-out');
    assert.equal(countTotalKeyframes(withEnvelope, 'opacity'), 9);
    assert.ok(Math.abs(evaluateKeyframeProperty(withEnvelope[1], 'opacity', 4) - 1) < 0.001);

    // Copy only opacity from clip 1 to all clips cleanly preserving scale keyframes
    const copied = copyClipKeyframesToAllClips(
      {
        ...c1,
        keyframes: [
          { id: 'op1', timeOffset: 0, property: 'opacity', value: 0.5 },
          { id: 'op2', timeOffset: 4, property: 'opacity', value: 1.0 },
        ],
      },
      withEnvelope,
      ['opacity'],
      true
    );
    assert.equal(getPropertyKeyframes(copied[1], 'opacity')[1].timeOffset, 8);
    assert.equal(getPropertyKeyframes(copied[1], 'scale').length, 2);

    // Selective clear removes opacity across all clips while retaining zoom
    const clearedOp = clearKeyframesAcrossClips(copied, ['opacity']);
    assert.equal(countTotalKeyframes(clearedOp, 'opacity'), 0);
    assert.equal(countTotalKeyframes(clearedOp, 'scale'), 6);
  });
});

describe('silenceDetection engine', () => {
  it('converts linear amplitude to dBFS with floor and ceiling clamping', () => {
    assert.equal(linearToDbfs(0), -60);
    assert.equal(linearToDbfs(1), 0);
    assert.ok(Math.abs(linearToDbfs(0.1) - (-20)) < 0.01);
  });

  it('detects silent segments above minDuration, applies padding, and computes kept speech intervals', () => {
    // 10s envelope at 1 sample/sec for deterministic assertions
    const samples = [
      { timeOffsetSec: 0, rmsDb: -12, peakLinear: 0.3 }, // speech
      { timeOffsetSec: 1, rmsDb: -10, peakLinear: 0.4 }, // speech
      { timeOffsetSec: 2, rmsDb: -50, peakLinear: 0.003 }, // silence 2..6 (4s)
      { timeOffsetSec: 3, rmsDb: -52, peakLinear: 0.002 },
      { timeOffsetSec: 4, rmsDb: -48, peakLinear: 0.004 },
      { timeOffsetSec: 5, rmsDb: -55, peakLinear: 0.001 },
      { timeOffsetSec: 6, rmsDb: -11, peakLinear: 0.35 }, // speech
      { timeOffsetSec: 7, rmsDb: -50, peakLinear: 0.003 }, // short 1s silence (< minSilenceSec 1.5s)
      { timeOffsetSec: 8, rmsDb: -12, peakLinear: 0.3 }, // speech
      { timeOffsetSec: 9, rmsDb: -14, peakLinear: 0.25 }, // speech
    ];

    const envelope: DecodedAudioEnvelope = {
      samples,
      durationSec: 10,
      maxPeakDb: -10,
      minFloorDb: -55,
      hasRealAudio: true,
    };

    const silences = detectSilentSegments(envelope, -36, 1.5, 0.25);
    assert.equal(silences.length, 1);
    assert.equal(silences[0].startSec, 2.25);
    assert.equal(silences[0].endSec, 5.75);
    assert.equal(silences[0].durationSec, 3.5);

    const kept = computeKeptSpeechIntervals(10, silences);
    assert.deepEqual(kept, [
      { startSec: 0, endSec: 2.25 },
      { startSec: 5.75, endSec: 10 },
    ]);
  });

  it('resolves best target clip and builds quick silence removal plan for one-click shortcut', () => {
    const imgClip = makeMockClip({ id: 'img_1', type: 'image', startTime: 0, duration: 4 });
    const vidClip1 = makeMockClip({ id: 'vid_1', type: 'video', startTime: 4, duration: 6 });
    const vidClip2 = makeMockClip({ id: 'vid_2', type: 'video', startTime: 10, duration: 6 });

    assert.equal(selectBestSilenceTargetClip([], null, 0), null);
    assert.equal(selectBestSilenceTargetClip([imgClip, vidClip1, vidClip2], 'vid_2', 0)?.id, 'vid_2');
    assert.equal(selectBestSilenceTargetClip([imgClip, vidClip1, vidClip2], 'img_1', 11)?.id, 'vid_2');
    assert.equal(selectBestSilenceTargetClip([imgClip, vidClip1, vidClip2], null, 1)?.id, 'vid_1');
    assert.equal(selectBestSilenceTargetClip([imgClip], null, 1)?.id, 'img_1');

    const envelope: DecodedAudioEnvelope = {
      samples: [
        { timeOffsetSec: 0, rmsDb: -12, peakLinear: 0.4 },
        { timeOffsetSec: 1, rmsDb: -50, peakLinear: 0.002 },
        { timeOffsetSec: 2, rmsDb: -52, peakLinear: 0.002 },
        { timeOffsetSec: 3, rmsDb: -14, peakLinear: 0.35 },
      ],
      durationSec: 4,
      maxPeakDb: -12,
      minFloorDb: -52,
      hasRealAudio: true,
    };

    const plan = buildQuickSilenceRemovalPlan(envelope, 4);
    assert.equal(plan.canAutoRemove, true);
    assert.equal(plan.silences.length, 1);
    assert.equal(plan.totalRemovedSec, 1.8);
    assert.deepEqual(plan.keptIntervals, [
      { startSec: 0, endSec: 1.1 },
      { startSec: 2.9, endSec: 4 },
    ]);

    const loudEnvelope: DecodedAudioEnvelope = {
      samples: [
        { timeOffsetSec: 0, rmsDb: -10, peakLinear: 0.5 },
        { timeOffsetSec: 1, rmsDb: -12, peakLinear: 0.4 },
      ],
      durationSec: 2,
      maxPeakDb: -10,
      minFloorDb: -12,
      hasRealAudio: true,
    };
    const emptyPlan = buildQuickSilenceRemovalPlan(loudEnvelope, 2);
    assert.equal(emptyPlan.canAutoRemove, false);
    assert.equal(emptyPlan.silences.length, 0);
  });
});

describe('colorEngine utilities', () => {
  it('builds a 256-entry identity LUT for default curve points', () => {
    const lut = buildCurveLUT([
      { x: 0, y: 0 },
      { x: 1, y: 1 },
    ]);
    assert.equal(lut.length, 256);
    assert.equal(lut[0], 0);
    assert.equal(lut[128], 128);
    assert.equal(lut[255], 255);
  });

  it('computes neutral white balance deltas correctly', () => {
    const neutral = computeAutoWhiteBalanceFromPixel(128, 128, 128);
    assert.deepEqual(neutral, { temperature: 0, tint: 0 });

    const warmSample = computeAutoWhiteBalanceFromPixel(210, 150, 90);
    assert.ok(warmSample.temperature < 0, 'warm pixel should cool temperature');

    const greenSample = computeAutoWhiteBalanceFromPixel(110, 190, 110);
    assert.ok(greenSample.tint > 0, 'greenish pixel should shift tint positive');
  });

  it('formats SMPTE timecodes accurately', () => {
    assert.equal(formatTimecode(0, 30), '00:00:00:00');
    assert.equal(formatTimecode(65.5, 30), '00:01:05:15');
    assert.equal(formatTimecode(-3, 24), '00:00:00:00');
  });
});

function createMockCanvasCtx() {
  let clippedCount = 0;
  let fillRectCount = 0;
  const ctx = {
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    save() {},
    restore() {},
    beginPath() {},
    rect() {},
    arc() {},
    stroke() {},
    clip() {
      clippedCount += 1;
    },
    fillRect() {
      fillRectCount += 1;
    },
    createRadialGradient() {
      return { addColorStop() {} };
    },
  } as unknown as CanvasRenderingContext2D;
  return {
    ctx,
    getStats: () => ({ clippedCount, fillRectCount }),
  };
}

describe('transitionRenderer engine', () => {
  it('evaluates transition easing curves across boundaries', () => {
    assert.equal(evaluateTransitionEasing(0, 'linear'), 0);
    assert.equal(evaluateTransitionEasing(1, 'linear'), 1);
    assert.equal(evaluateTransitionEasing(0.5, 'linear'), 0.5);
    assert.equal(evaluateTransitionEasing(0.5, 'ease-in-out'), 0.5);
    assert.ok(evaluateTransitionEasing(0.25, 'expo-out') < 0.15);
    assert.equal(evaluateTransitionEasing(1, 'snap-bounce'), 1);
  });

  it('respects transition duration boundary and renders cross-zoom scaling', () => {
    const prevClip = makeMockClip({ id: 'prev', duration: 5 });
    const nextClip = makeMockClip({
      id: 'next',
      duration: 4,
      transitionIn: 'cross-zoom',
      transitionDuration: 0.8,
      transitionIntensity: 1.2,
    });

    const mockPast = createMockCanvasCtx();
    const pastCalls: Array<{ id: string; opts?: DrawClipOptions }> = [];
    renderClipWithTransition(mockPast.ctx, 1280, 720, nextClip, prevClip, 0.85, (_c, clip, _t, opts) => {
      pastCalls.push({ id: clip.id, opts });
    });
    assert.equal(pastCalls.length, 1);
    assert.equal(pastCalls[0].id, 'next');
    assert.equal(pastCalls[0].opts?.extraScale, undefined);

    const mockMid = createMockCanvasCtx();
    const midCalls: Array<{ id: string; opts?: DrawClipOptions }> = [];
    renderClipWithTransition(mockMid.ctx, 1280, 720, nextClip, prevClip, 0.4, (_c, clip, _t, opts) => {
      midCalls.push({ id: clip.id, opts });
    });
    assert.equal(midCalls.length, 2);
    assert.ok((midCalls[0].opts?.extraScale ?? 1) > 1.15);
    assert.ok((midCalls[1].opts?.extraScale ?? 1) > 1.05);
    assert.ok(mockMid.getStats().fillRectCount >= 1);
  });

  it('renders glitch horizontal slices and custom multi-axis transition parameters', () => {
    const prevClip = makeMockClip({ id: 'prev', duration: 5 });
    const glitchClip = makeMockClip({
      id: 'glitch',
      duration: 5,
      transitionIn: 'glitch',
      transitionDuration: 0.6,
      transitionIntensity: 1.5,
    });

    const mockGlitch = createMockCanvasCtx();
    const glitchCalls: Array<{ id: string; opts?: DrawClipOptions }> = [];
    renderClipWithTransition(mockGlitch.ctx, 1280, 720, glitchClip, prevClip, 0.3, (_c, clip, _t, opts) => {
      glitchCalls.push({ id: clip.id, opts });
    });
    assert.ok(mockGlitch.getStats().clippedCount >= 6);
    assert.ok(glitchCalls.some((c) => Math.abs(c.opts?.translateX ?? 0) > 1));

    const customCfg = presetToCustomConfig('spin-blur');
    const customClip = makeMockClip({
      id: 'custom',
      duration: 5,
      transitionIn: 'custom',
      transitionDuration: 1.0,
      transitionCustom: { ...customCfg, slideX: 0.5, rotationDeg: 90, flashOpacity: 0.5 },
    });

    const mockCustom = createMockCanvasCtx();
    const customCalls: Array<{ id: string; opts?: DrawClipOptions }> = [];
    renderClipWithTransition(mockCustom.ctx, 1000, 500, customClip, prevClip, 0.5, (_c, clip, _t, opts) => {
      customCalls.push({ id: clip.id, opts });
    });
    assert.equal(customCalls.length, 2);
    assert.ok(Math.abs(customCalls[0].opts?.rotationRad ?? 0) > 0.2);
    assert.ok(Math.abs(customCalls[0].opts?.translateX ?? 0) > 100);
    assert.ok(mockCustom.getStats().fillRectCount >= 1);
  });
});

describe('sfxLibrary engine', () => {
  it('provides preloaded presets across transitions, whooshes, and clicks', () => {
    const categories = new Set(PRELOADED_SFX_LIBRARY.map((item) => item.category));
    assert.ok(categories.has('transitions'));
    assert.ok(categories.has('whooshes'));
    assert.ok(categories.has('clicks'));
    assert.ok(PRELOADED_SFX_LIBRARY.length >= 9);

    const found = findSfxPreset('sfx_whoosh_fast');
    assert.ok(found);
    assert.equal(found.category, 'whooshes');
    assert.equal(findSfxPreset('non_existent_sfx'), undefined);
  });

  it('generates clamped, non-silent stereo PCM samples with clean fade edges', () => {
    for (const preset of PRELOADED_SFX_LIBRARY) {
      const sampleRate = 22050;
      const { left, right, durationSec } = generateSfxSamples(preset.id, sampleRate);
      assert.equal(durationSec, preset.duration);
      assert.equal(left.length, right.length);
      assert.equal(left.length, Math.floor(preset.duration * sampleRate));

      let maxAbs = 0;
      for (let i = 0; i < left.length; i++) {
        assert.ok(left[i] >= -1 && left[i] <= 1, `${preset.id} left sample out of bounds`);
        assert.ok(right[i] >= -1 && right[i] <= 1, `${preset.id} right sample out of bounds`);
        maxAbs = Math.max(maxAbs, Math.abs(left[i]), Math.abs(right[i]));
      }
      assert.ok(maxAbs > 0.05, `${preset.id} should produce audible non-zero samples`);
      assert.equal(Math.abs(left[0]), 0);
      assert.equal(Math.abs(right[0]), 0);
      assert.ok(Math.abs(left[left.length - 1]) < 0.05);
      assert.ok(Math.abs(right[right.length - 1]) < 0.05);
    }
  });
});

function createSubtitleMockCtx() {
  let fillCount = 0;
  let strokeCount = 0;
  let fillRectCount = 0;
  let fillTextCount = 0;
  let gradientStops = 0;
  let translateCount = 0;
  let scaleCount = 0;
  const ctx = {
    globalAlpha: 1,
    font: '',
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineJoin: 'miter',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    shadowColor: 'transparent',
    shadowBlur: 0,
    save() {},
    restore() {},
    translate() {
      translateCount += 1;
    },
    scale() {
      scaleCount += 1;
    },
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    fill() {
      fillCount += 1;
    },
    stroke() {
      strokeCount += 1;
    },
    fillRect() {
      fillRectCount += 1;
    },
    measureText(text: string) {
      return { width: text.length * 10 };
    },
    fillText() {
      fillTextCount += 1;
    },
    strokeText() {},
    createLinearGradient() {
      return {
        addColorStop() {
          gradientStops += 1;
        },
      };
    },
  } as unknown as CanvasRenderingContext2D;
  return {
    ctx,
    getStats: () => ({
      fillCount,
      strokeCount,
      fillRectCount,
      fillTextCount,
      gradientStops,
      translateCount,
      scaleCount,
      lastGlobalAlpha: ctx.globalAlpha,
    }),
  };
}

describe('subtitleRenderer footer shapes', () => {
  it('resolves legacy subtitle footer shapes cleanly and parses hex colors', () => {
    const legacyClassic: SubtitleClip = {
      id: 's1',
      text: 'Test',
      startTime: 0,
      duration: 2,
      position: 'bottom',
      style: 'classic-box',
      color: '#FFFFFF',
      backgroundOpacity: 0.72,
      fontSize: 'md',
    };
    assert.equal(resolveEffectiveFooterShape(legacyClassic), 'rounded-pill');

    const legacyOutline: SubtitleClip = {
      ...legacyClassic,
      style: 'clean-outline',
      backgroundOpacity: 0,
    };
    assert.equal(resolveEffectiveFooterShape(legacyOutline), 'none');

    const explicitShape: SubtitleClip = {
      ...legacyOutline,
      footerShape: 'notched-tech',
    };
    assert.equal(resolveEffectiveFooterShape(explicitShape), 'notched-tech');

    assert.equal(hexToRgba('#0F172A', 0.8), 'rgba(15, 23, 42, 0.800)');
    assert.equal(hexToRgba('#FFF', 0.5), 'rgba(255, 255, 255, 0.500)');
  });

  it('renders every footer shape preset onto Canvas2D without errors', () => {
    assert.equal(SUBTITLE_FOOTER_SHAPES.length, 8);

    for (const shapeOpt of SUBTITLE_FOOTER_SHAPES) {
      const mock = createSubtitleMockCtx();
      const sub: SubtitleClip = {
        id: `sub_${shapeOpt.id}`,
        text: 'Legenda de teste no rodapé',
        startTime: 1,
        duration: 3,
        position: 'bottom',
        style: 'classic-box',
        color: '#FFFFFF',
        backgroundOpacity: shapeOpt.id === 'none' ? 0 : 0.85,
        fontSize: 'md',
        footerShape: shapeOpt.id,
        footerColor: shapeOpt.defaultFooterColor,
        footerAccentColor: shapeOpt.defaultAccentColor,
      };

      renderSubtitlesOnCanvas(mock.ctx, 1280, 720, [sub], 2.0);
      const stats = mock.getStats();
      assert.equal(stats.fillTextCount, 1, `${shapeOpt.id} should draw subtitle text`);

      if (shapeOpt.id === 'none') {
        assert.equal(stats.fillCount, 0);
        assert.equal(stats.fillRectCount, 0);
      } else if (shapeOpt.id === 'gradient-fade') {
        assert.ok(stats.gradientStops >= 3);
        assert.ok(stats.fillRectCount >= 2);
      } else if (shapeOpt.id === 'full-banner') {
        assert.ok(stats.fillRectCount >= 2);
      } else {
        assert.ok(stats.fillCount >= 1, `${shapeOpt.id} should fill its vector shape`);
      }
    }
  });

  it('evaluates floating subtitle animations (fade-in, pop-up, float-up, drift-float) across time', () => {
    assert.equal(SUBTITLE_ANIMATION_OPTIONS.length, 5);

    const baseSub: SubtitleClip = {
      id: 'sub_anim',
      text: 'Texto animado',
      startTime: 2.0,
      duration: 3.0,
      position: 'bottom',
      style: 'classic-box',
      color: '#FFFFFF',
      backgroundOpacity: 0.8,
      fontSize: 'md',
      animationDuration: 0.4,
    };

    const staticTf = evaluateSubtitleAnimation({ ...baseSub, animationIn: 'none' }, 2.0);
    assert.deepEqual(staticTf, {
      opacity: 1,
      scale: 1,
      offsetXMultiplier: 0,
      offsetYMultiplier: 0,
    });

    const fadeStart = evaluateSubtitleAnimation({ ...baseSub, animationIn: 'fade-in' }, 2.0);
    const fadeMid = evaluateSubtitleAnimation({ ...baseSub, animationIn: 'fade-in' }, 3.5);
    assert.equal(fadeStart.opacity, 0);
    assert.equal(fadeMid.opacity, 1);

    const popStart = evaluateSubtitleAnimation({ ...baseSub, animationIn: 'pop-up' }, 2.0);
    const popOvershoot = evaluateSubtitleAnimation({ ...baseSub, animationIn: 'pop-up' }, 2.28);
    const popSettled = evaluateSubtitleAnimation({ ...baseSub, animationIn: 'pop-up' }, 3.5);
    assert.ok(popStart.scale < 0.8);
    assert.ok(popOvershoot.scale > 1.0, 'pop-up should overshoot gently before settling');
    assert.equal(popSettled.scale, 1);

    const floatStart = evaluateSubtitleAnimation({ ...baseSub, animationIn: 'float-up' }, 2.0);
    const floatSettled = evaluateSubtitleAnimation({ ...baseSub, animationIn: 'float-up' }, 3.5);
    assert.ok(floatStart.offsetYMultiplier > 0.5, 'float-up starts below resting line');
    assert.equal(floatSettled.offsetYMultiplier, 0);

    const driftA = evaluateSubtitleAnimation({ ...baseSub, animationIn: 'drift-float' }, 3.0);
    const driftB = evaluateSubtitleAnimation({ ...baseSub, animationIn: 'drift-float' }, 3.6);
    assert.notEqual(driftA.offsetYMultiplier, driftB.offsetYMultiplier);

    const mock = createSubtitleMockCtx();
    renderSubtitlesOnCanvas(
      mock.ctx,
      1280,
      720,
      [{ ...baseSub, animationIn: 'pop-up', footerShape: 'rounded-pill' }],
      2.2
    );
    const stats = mock.getStats();
    assert.ok(stats.translateCount >= 2);
    assert.equal(stats.scaleCount, 1);
    assert.ok(stats.lastGlobalAlpha > 0 && stats.lastGlobalAlpha <= 1);
  });

  it('evaluates subtitle exit transitions (fade-out, slide-out, pop-down) at clip end', () => {
    assert.equal(SUBTITLE_OUT_ANIMATION_OPTIONS.length, 6);

    const subBase: SubtitleClip = {
      id: 'sub_out',
      text: 'Saída animada',
      startTime: 1.0,
      duration: 4.0, // ends at 5.0
      position: 'bottom',
      style: 'classic-box',
      color: '#FFFFFF',
      backgroundOpacity: 0.8,
      fontSize: 'md',
      animationIn: 'none',
      animationOutDuration: 0.5,
    };

    assert.equal(resolveEffectiveOutAnimation(subBase), 'none');
    assert.equal(
      resolveEffectiveOutAnimation({ ...subBase, animationIn: 'fade-in' }),
      'fade-out'
    );
    assert.equal(
      resolveEffectiveOutAnimation({ ...subBase, animationOut: 'slide-out-left' }),
      'slide-out-left'
    );

    // Midpoint (t=3.0) should stay completely steady before exit starts at t=4.5
    const midFade = evaluateSubtitleAnimation({ ...subBase, animationOut: 'fade-out' }, 3.0);
    assert.equal(midFade.opacity, 1);
    assert.equal(midFade.offsetXMultiplier, 0);

    // Halfway through fade-out (t=4.75 -> remaining 0.25 / 0.5 = 0.5)
    const halfFade = evaluateSubtitleAnimation({ ...subBase, animationOut: 'fade-out' }, 4.75);
    assert.ok(Math.abs(halfFade.opacity - 0.5) < 0.01);

    const endFade = evaluateSubtitleAnimation({ ...subBase, animationOut: 'fade-out' }, 5.0);
    assert.equal(endFade.opacity, 0);

    // Slide-out left moves negative X, slide-out right moves positive X
    const slideLeftEnd = evaluateSubtitleAnimation(
      { ...subBase, animationOut: 'slide-out-left' },
      4.9
    );
    const slideRightEnd = evaluateSubtitleAnimation(
      { ...subBase, animationOut: 'slide-out-right' },
      4.9
    );
    assert.ok(slideLeftEnd.offsetXMultiplier < -2);
    assert.ok(slideRightEnd.offsetXMultiplier > 2);
    assert.ok(slideLeftEnd.opacity < 0.5);

    // Slide-out down moves positive Y; pop-down shrinks scale below 1
    const slideDown = evaluateSubtitleAnimation(
      { ...subBase, animationOut: 'slide-out-down' },
      4.9
    );
    assert.ok(slideDown.offsetYMultiplier > 0.5);

    const popDown = evaluateSubtitleAnimation({ ...subBase, animationOut: 'pop-down' }, 4.95);
    assert.ok(popDown.scale < 0.8);
    assert.ok(popDown.opacity < 0.3);
  });

  it('resolves custom corner rounding, border modes, and renders dual-tone gradient borders', () => {
    const baseSub: SubtitleClip = {
      id: 'sub_border',
      text: 'Borda gradiente dupla',
      startTime: 0,
      duration: 3,
      position: 'bottom',
      style: 'classic-box',
      color: '#FFFFFF',
      backgroundOpacity: 0.78,
      fontSize: 'md',
      footerShape: 'rounded-pill',
    };

    assert.equal(resolveEffectiveFooterRadius(baseSub, 'rounded-pill', 24), 10);
    assert.equal(
      resolveEffectiveFooterRadius({ ...baseSub, footerRadius: 42 }, 'rounded-pill', 24),
      28
    );
    assert.equal(
      resolveEffectiveFooterRadius({ ...baseSub, footerRadius: -5 }, 'rounded-pill', 24),
      0
    );

    assert.equal(resolveEffectiveFooterBorderMode(baseSub, 'rounded-pill'), 'none');
    assert.equal(resolveEffectiveFooterBorderMode(baseSub, 'notched-tech'), 'solid');
    assert.equal(
      resolveEffectiveFooterBorderMode({ ...baseSub, footerBorderMode: 'gradient' }, 'rounded-pill'),
      'gradient'
    );

    const mock = createSubtitleMockCtx();
    renderSubtitlesOnCanvas(
      mock.ctx,
      1280,
      720,
      [
        {
          ...baseSub,
          footerRadius: 20,
          footerBlur: 12,
          footerBorderMode: 'gradient',
          footerBorderColor: '#38BDF8',
          footerBorderColor2: '#E58E26',
          footerBorderWidth: 3,
        },
      ],
      1.0
    );
    const stats = mock.getStats();
    assert.equal(stats.fillCount, 1);
    assert.equal(stats.strokeCount, 1);
    assert.equal(stats.gradientStops, 2);
  });
});

describe('audioFades engine', () => {
  it('automatically resolves fade-in and fade-out durations synchronized with clip transitions', () => {
    const clip1 = makeMockClip({ id: 'c1', duration: 6, transitionIn: 'none' });
    const clip2 = makeMockClip({
      id: 'c2',
      duration: 5,
      transitionIn: 'cross-zoom',
      transitionDuration: 0.8,
    });
    const clip3 = makeMockClip({
      id: 'c3',
      duration: 1.0,
      transitionIn: 'glitch',
      transitionDuration: 0.7,
    });
    const clips = [clip1, clip2, clip3];

    // Clip 1: default cut fade-in, fade-out synced to clip2's 0.8s transition!
    const f1 = resolveClipAudioFades(clips, 0, true);
    assert.equal(f1.fadeInSec, DEFAULT_CUT_AUDIO_FADE_SEC);
    assert.equal(f1.fadeOutSec, 0.8);
    assert.equal(f1.isAutoIn, true);
    assert.equal(f1.isAutoOut, true);
    assert.equal(f1.curve, 'equal-power');

    // Clip 2: fade-in synced to its 0.8s transition, fade-out synced to clip3's 0.7s transition!
    const f2 = resolveClipAudioFades(clips, 1, true);
    assert.equal(f2.fadeInSec, 0.8);
    assert.equal(f2.fadeOutSec, 0.7);

    // Clip 3 (1.0s): clamps fadeIn + fadeOut <= 0.92s proportionally
    const f3 = resolveClipAudioFades(clips, 2, true);
    assert.ok(f3.fadeInSec + f3.fadeOutSec <= 0.921);

    // Disabled globally
    const fOff = resolveClipAudioFades(clips, 1, false);
    assert.equal(fOff.isEnabled, false);
    assert.equal(fOff.fadeInSec, 0);
    assert.equal(fOff.fadeOutSec, 0);

    // Manual override respected even when global auto is on
    const customClip = makeMockClip({
      id: 'c_man',
      duration: 5,
      audioFadeIn: 1.25,
      audioFadeOut: 0,
      audioFadeCurve: 's-curve',
    });
    const fMan = resolveClipAudioFades([customClip], 0, true);
    assert.equal(fMan.fadeInSec, 1.25);
    assert.equal(fMan.fadeOutSec, 0);
    assert.equal(fMan.isAutoIn, false);
    assert.equal(fMan.curve, 's-curve');
  });

  it('evaluates equal-power, s-curve, and linear fade gain envelopes accurately', () => {
    assert.ok(Math.abs(evaluateFadeShape(0.5, 'equal-power') - Math.SQRT1_2) < 0.001);
    assert.equal(evaluateFadeShape(0.5, 's-curve'), 0.5);
    assert.equal(evaluateFadeShape(0.25, 'linear'), 0.25);

    // Mid-clip stays at 1.0; fade-in and fade-out taper cleanly to 0 at edges
    assert.equal(evaluateAudioFadeGain(0, 6, 0.8, 0.8, 'equal-power'), 0);
    assert.equal(evaluateAudioFadeGain(3, 6, 0.8, 0.8, 'equal-power'), 1);
    assert.equal(evaluateAudioFadeGain(6, 6, 0.8, 0.8, 'equal-power'), 0);
    assert.ok(Math.abs(evaluateAudioFadeGain(0.4, 6, 0.8, 0.8, 'linear') - 0.5) < 0.001);
    assert.ok(Math.abs(evaluateAudioFadeGain(5.6, 6, 0.8, 0.8, 'linear') - 0.5) < 0.001);
  });

  it('schedules non-overlapping Web Audio GainNode curves for fade-in and fade-out', () => {
    const calls: Array<{ type: string; time: number; dur?: number; values?: Float32Array }> = [];
    const mockParam = {
      value: 1,
      cancelScheduledValues(t: number) {
        calls.push({ type: 'cancel', time: t });
      },
      setValueAtTime(_v: number, t: number) {
        calls.push({ type: 'set', time: t });
      },
      linearRampToValueAtTime(_v: number, t: number) {
        calls.push({ type: 'ramp', time: t });
      },
      setValueCurveAtTime(values: Float32Array, t: number, dur: number) {
        calls.push({ type: 'curve', time: t, dur, values });
      },
    } as unknown as AudioParam;

    scheduleAudioGainEnvelope(mockParam, 10, 10, 0.9, 5, 0, 0.8, 0.8, 'equal-power');

    const curveCalls = calls.filter((c) => c.type === 'curve');
    assert.equal(curveCalls.length, 2);
    // Fade-in starts near 0 and climbs to 0.9
    assert.ok((curveCalls[0].values?.[0] ?? 1) < 0.05);
    assert.ok((curveCalls[0].values?.[15] ?? 0) > 0.85);
    // Fade-out starts near 0.9 and tapers to 0
    assert.ok((curveCalls[1].values?.[0] ?? 0) > 0.85);
    assert.ok((curveCalls[1].values?.[15] ?? 1) < 0.05);
    // Strictly non-overlapping AudioParam time windows
    assert.ok(
      curveCalls[0].time + (curveCalls[0].dur ?? 0) < curveCalls[1].time,
      'fade-in curve window must end strictly before fade-out curve starts'
    );
  });
});

describe('localStorageDb backup & helpers', () => {
  it('serializes a lightweight JSON project backup stripping ephemeral blob URLs and roundtrips cleanly', () => {
    const clip = makeMockClip({
      id: 'clip_local_1',
      mediaId: 'vid_local_1',
      name: 'viagem-praia.mp4',
      src: 'blob:http://localhost:3000/abc-123',
      duration: 8.5,
      keyframes: [
        { id: 'kf1', timeOffset: 0, property: 'opacity', value: 0, easing: 'ease-in-out' },
        { id: 'kf2', timeOffset: 2, property: 'opacity', value: 1, easing: 'ease-in-out' },
      ],
    });
    const project = {
      id: 'proj_test',
      name: 'Edição Pessoal Verão',
      aspectRatio: '9:16' as const,
      fps: 30,
      clips: [clip],
      textOverlays: [],
      subtitles: [],
      audioClips: [
        {
          id: 'aud_1',
          name: 'trilha.mp3',
          mood: 'Local',
          startTime: 0,
          duration: 8.5,
          volume: 0.7,
          waveformSeed: 12,
          src: 'blob:http://localhost:3000/audio-999',
        },
      ],
      updatedAt: '2026-12-26T00:00:00.000Z',
    };
    const assets = [
      {
        id: 'vid_local_1',
        name: 'viagem-praia.mp4',
        type: 'video' as const,
        src: 'blob:http://localhost:3000/abc-123',
        duration: 8.5,
        width: 1080,
        height: 1920,
        cameraProfile: 'Local',
        fps: 30,
      },
    ];
    const audioTracks = [
      {
        id: 'aud_1',
        name: 'trilha.mp3',
        mood: 'Local',
        duration: 8.5,
        seed: 12,
        src: 'blob:http://localhost:3000/audio-999',
      },
    ];

    const json = serializeProjectBackup(project, assets, audioTracks);
    assert.ok(!json.includes('blob:http'), 'serialized JSON must not leak ephemeral blob URLs');
    assert.ok(json.includes('local-media://vid_local_1'));
    assert.ok(json.includes('local-audio://aud_1'));

    const parsed = parseAndValidateProjectBackup(json);
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      assert.equal(parsed.backup.project.name, 'Edição Pessoal Verão');
      assert.equal(parsed.backup.project.clips[0].keyframes?.length, 2);
      assert.equal(parsed.backup.mediaManifest.length, 2);
    }
  });

  it('rejects empty, malformed, or unrelated JSON files safely', () => {
    assert.equal(parseAndValidateProjectBackup('').ok, false);
    assert.equal(parseAndValidateProjectBackup('{invalid json').ok, false);
    assert.equal(parseAndValidateProjectBackup('{"hello":"world"}').ok, false);
  });

  it('formats byte sizes and sanitizes accented project filenames', () => {
    assert.equal(formatBytes(0), '0 B');
    assert.equal(formatBytes(512), '512 B');
    assert.equal(formatBytes(1024 * 1024 * 2.5), '2.5 MB');
    assert.equal(
      sanitizeProjectFileName('Edição Vídeo São Paulo! 2026', 'json'),
      'edicao-video-sao-paulo-2026.json'
    );
  });
});






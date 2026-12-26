export type WorkspaceTab = 'edit' | 'color' | 'deliver' | 'cloud';

export type AspectRatioPreset = '16:9' | '9:16' | '4:5' | '1:1';

export type ScopeType = 'parade' | 'waveform' | 'vectorscope' | 'histogram';

export interface ColorWheelOffset {
  r: number; // -1 to 1
  g: number; // -1 to 1
  b: number; // -1 to 1
  luma: number; // -1 to 1
}

export interface CurvePoint {
  x: number; // 0 to 1
  y: number; // 0 to 1
}

export interface ToneCurves {
  master: CurvePoint[];
  red: CurvePoint[];
  green: CurvePoint[];
  blue: CurvePoint[];
}

export interface NodeToggles {
  exposure: boolean;
  balance: boolean;
  curvesAndLut: boolean;
  filmEffects: boolean;
}

export type SelectiveMaskShape = 'ellipse' | 'rect' | 'brush';

export interface SelectiveMaskPoint {
  x: number; // normalized 0 to 1
  y: number; // normalized 0 to 1
}

export interface SelectiveMaskAdjustments {
  exposure: number; // -1 to 1 (0 neutral)
  contrast: number; // -0.5 to 0.5 (0 neutral)
  temperature: number; // -50 to 50 (0 neutral)
  saturation: number; // -1 to 1 (0 neutral)
  highlights: number; // -0.5 to 0.5 (0 neutral)
  shadows: number; // -0.5 to 0.5 (0 neutral)
}

export interface SelectiveColorMask {
  id: string;
  name: string;
  shape: SelectiveMaskShape;
  enabled: boolean;
  inverted: boolean;
  x: number; // normalized center X (0 to 1)
  y: number; // normalized center Y (0 to 1)
  rx: number; // normalized half-width (0.03 to 0.85)
  ry: number; // normalized half-height (0.03 to 0.85)
  feather: number; // 0 to 1
  opacity: number; // 0 to 1
  points?: SelectiveMaskPoint[];
  brushRadius?: number; // normalized radius (0.02 to 0.25)
  adjustments: SelectiveMaskAdjustments;
}

export interface ColorGrade {
  presetId: string;
  presetName: string;
  lift: ColorWheelOffset;
  gamma: ColorWheelOffset;
  gain: ColorWheelOffset;
  offset: ColorWheelOffset;
  temperature: number; // -100 to 100
  tint: number; // -100 to 100
  contrast: number; // 0.5 to 1.8 (1.0 neutral)
  pivot: number; // 0.15 to 0.85 (0.5 neutral)
  saturation: number; // 0 to 2.0 (1.0 neutral)
  vibrance: number; // -1 to 1 (0 neutral)
  highlights: number; // -1 to 1 (0 neutral)
  shadows: number; // -1 to 1 (0 neutral)
  clarity: number; // 0 to 1
  vignette: number; // 0 to 1
  filmGrain: number; // 0 to 1
  curves: ToneCurves;
  nodes: NodeToggles;
  masks?: SelectiveColorMask[];
}

export interface MultiCamAngle {
  id: string;
  label: string;
  mediaId: string;
  name: string;
  type: 'image' | 'video';
  src: string;
  duration: number;
  syncOffsetSec: number;
  confidence: number;
  waveformPeaks: number[];
}

export interface MultiCamAngleSwitch {
  timeOffset: number; // seconds relative to clip startTime
  angleIndex: number;
}

export interface MultiCamMetadata {
  audioTrackName: string;
  audioTrackSrc?: string;
  audioDuration: number;
  audioWaveformPeaks: number[];
  activeAngleIndex: number;
  angleSwitches?: MultiCamAngleSwitch[];
  angles: MultiCamAngle[];
  syncSummaryPt: string;
}

export interface AudioPoolTrack {
  id: string;
  name: string;
  mood: string;
  duration: number;
  seed: number;
  src?: string;
}

export interface MediaAsset {
  id: string;
  name: string;
  type: 'image' | 'video';
  src: string;
  duration: number; // seconds
  width: number;
  height: number;
  cameraProfile: string;
  fps: number;
  isBuiltIn?: boolean;
  multiCam?: MultiCamMetadata;
}

export type TransitionType =
  | 'none'
  | 'dissolve'
  | 'fade-black'
  | 'dip-color'
  | 'slide-left'
  | 'slide-right'
  | 'wipe-left'
  | 'zoom-in'
  | 'cross-zoom'
  | 'glitch'
  | 'whip-pan'
  | 'spin-blur'
  | 'film-burn'
  | 'iris-circle'
  | 'custom';

export type TransitionEasing = 'ease-in-out' | 'expo-out' | 'snap-bounce' | 'linear';
export type TransitionDirection = 'left' | 'right' | 'up' | 'down';

export interface CustomTransitionConfig {
  zoomAmount: number; // -0.5 to 1.2
  slideX: number; // -1 to 1
  slideY: number; // -1 to 1
  rotationDeg: number; // -180 to 180
  glitchAmount: number; // 0 to 1
  flashOpacity: number; // 0 to 1
  flashColor: string; // hex
}

export interface SpeedCurvePoint {
  t: number; // normalized 0 to 1 along clip timeline duration
  speed: number; // 0.25 to 4.0 multiplier
}

export type KeyframeProperty = 'opacity' | 'scale' | 'panX' | 'panY';
export type KeyframeEasing =
  | 'linear'
  | 'ease-in-out'
  | 'ease-in'
  | 'ease-out'
  | 'expo-out'
  | 'hold';

export interface EffectKeyframe {
  id: string;
  timeOffset: number; // seconds relative to clip startTime (0 .. clip.duration)
  property: KeyframeProperty;
  value: number;
  easing?: KeyframeEasing;
}

export type AudioFadeCurve = 'equal-power' | 's-curve' | 'linear';

export interface TimelineClip {
  id: string;
  mediaId: string;
  name: string;
  type: 'image' | 'video';
  src: string;
  startTime: number; // position on timeline in seconds
  duration: number; // duration on timeline in seconds
  inPoint: number; // trim start in source media in seconds
  speed: number; // 0.5, 1, 1.5, 2
  speedCurve?: SpeedCurvePoint[];
  scale: number; // 1.0 to 2.0
  opacity?: number; // 0 to 1 (default 1)
  panX: number; // -0.5 to 0.5
  panY: number; // -0.5 to 0.5
  keyframes?: EffectKeyframe[];
  multiCam?: MultiCamMetadata;
  transitionIn: TransitionType;
  transitionDuration: number; // seconds
  transitionColor?: string; // hex color for dip-color / film-burn / custom
  transitionIntensity?: number; // 0.25 to 2.0
  transitionEasing?: TransitionEasing;
  transitionDirection?: TransitionDirection;
  transitionCustom?: CustomTransitionConfig;
  volume: number; // 0 to 1.5
  highPassEnabled?: boolean;
  noiseReduction?: number; // 0 to 1
  audioAutoFade?: boolean; // default true: auto-match transition fade-in/out
  audioFadeIn?: number; // manual fade-in override in seconds
  audioFadeOut?: number; // manual fade-out override in seconds
  audioFadeCurve?: AudioFadeCurve; // default 'equal-power'
  grade: ColorGrade;
}

export interface TextOverlayClip {
  id: string;
  text: string;
  subtext?: string;
  startTime: number;
  duration: number;
  position: 'bottom-left' | 'bottom-center' | 'center' | 'top-center';
  style: 'editorial' | 'bold-social' | 'lower-third';
  color: string;
  fontSize: number;
}

export type SubtitleStylePreset =
  | 'classic-box'
  | 'clean-outline'
  | 'yellow-cinema'
  | 'social-pop';

export type SubtitleFooterShape =
  | 'none'
  | 'rounded-pill'
  | 'full-banner'
  | 'angled-ribbon'
  | 'notched-tech'
  | 'accent-bar'
  | 'speech-bubble'
  | 'gradient-fade';

export type SubtitleAnimationPreset =
  | 'none'
  | 'fade-in'
  | 'pop-up'
  | 'float-up'
  | 'drift-float';

export type SubtitleOutAnimationPreset =
  | 'none'
  | 'fade-out'
  | 'slide-out-left'
  | 'slide-out-right'
  | 'slide-out-down'
  | 'pop-down';

export type SubtitleFooterBorderMode = 'none' | 'solid' | 'gradient';

export interface SubtitleClip {
  id: string;
  text: string;
  startTime: number;
  duration: number;
  position: 'bottom' | 'middle' | 'top';
  style: SubtitleStylePreset;
  color: string;
  backgroundOpacity: number; // 0 to 0.95
  fontSize: 'sm' | 'md' | 'lg';
  footerShape?: SubtitleFooterShape;
  footerColor?: string;
  footerAccentColor?: string;
  footerRadius?: number; // 0 to 28 px
  footerBlur?: number; // 0 to 24 px backdrop blur
  footerBorderMode?: SubtitleFooterBorderMode;
  footerBorderColor?: string;
  footerBorderColor2?: string;
  footerBorderWidth?: number; // 1 to 6 px
  animationIn?: SubtitleAnimationPreset;
  animationDuration?: number; // seconds (0.15 to 1.0)
  animationOut?: SubtitleOutAnimationPreset;
  animationOutDuration?: number; // seconds (0.15 to 1.0)
}

export type SfxCategory = 'transitions' | 'whooshes' | 'clicks';

export interface AudioTrackClip {
  id: string;
  name: string;
  mood: string;
  startTime: number;
  duration: number;
  volume: number;
  waveformSeed: number;
  src?: string;
  kind?: 'music' | 'sfx';
  sfxId?: string;
  sfxCategory?: SfxCategory;
  fadeIn?: number;
  fadeOut?: number;
}

export interface ProjectState {
  id: string;
  name: string;
  aspectRatio: AspectRatioPreset;
  fps: number;
  clips: TimelineClip[];
  textOverlays: TextOverlayClip[];
  subtitles?: SubtitleClip[];
  audioClips: AudioTrackClip[];
  autoAudioFades?: boolean; // default true
  autoAudioFadeDuration?: number; // default micro-fade for hard cuts in seconds
  updatedAt: string;
  cloudSyncedAt?: string;
}

export interface CloudProjectSummary {
  id: string;
  name: string;
  aspectRatio: AspectRatioPreset;
  fps: number;
  clipCount: number;
  totalDuration: number;
  thumbnailDataUrl?: string;
  updatedAt: string;
  project: ProjectState;
}

export interface CloudLutPreset {
  id: string;
  name: string;
  author: string;
  category: string;
  grade: ColorGrade;
  createdAt: string;
}

export interface ReviewComment {
  id: string;
  author: string;
  timecode: string;
  timeSeconds: number;
  text: string;
  createdAt: string;
}

export interface CloudReviewSession {
  shareId: string;
  ownerId?: string;
  projectId: string;
  projectName: string;
  aspectRatio: AspectRatioPreset;
  duration: number;
  snapshotDataUrl: string;
  gradeSummary: string;
  status?: 'active' | 'approved';
  visibility?: 'private' | 'shared';
  comments: ReviewComment[];
  createdAt: string;
}

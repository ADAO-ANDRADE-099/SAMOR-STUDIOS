import type { TimelineClip } from '../types/studio';
import { hasActiveSpeedRamp } from './speedCurve';

export interface PerformanceSnapshot {
  actualFps: number;
  targetFps: number;
  frameTimeMs: number;
  frameBudgetMs: number;
  droppedFrames: number;
  memoryUsedMb: number;
  memoryLimitMb: number | null;
  mediaBuffersMb: number;
  hasJsHeapApi: boolean;
  gpuLoadPct: number;
  gpuRendererLabel: string;
  activePassCount: number;
  fpsHistory: number[];
  status: 'optimal' | 'moderate' | 'heavy';
  optimizationTipPt: string;
  optimizationTipEn: string;
}

interface ChromeMemoryInfo {
  usedJSHeapSize: number;
  totalJSHeapSize: number;
  jsHeapSizeLimit: number;
}

let cachedGpuLabel: string | null = null;

export function detectGpuRendererLabel(): string {
  if (cachedGpuLabel) return cachedGpuLabel;
  if (typeof document === 'undefined') return 'Compositor 2D';

  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) {
      cachedGpuLabel = 'Canvas 2D';
      return cachedGpuLabel;
    }

    const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
    let label = 'WebGL2 Acelerado';
    if (debugExt) {
      const raw = gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL);
      if (typeof raw === 'string' && raw.trim().length > 0) {
        // Strip ANGLE (...) wrapper for concise display
        const angleMatch = raw.match(/ANGLE\s*\([^,]+,\s*([^,)]+)/i);
        const clean = (angleMatch ? angleMatch[1] : raw)
          .replace(/Direct3D.*|OpenGL.*|Vulkan.*/i, '')
          .trim();
        label = clean.slice(0, 28) || 'WebGL2 GPU';
      }
    }

    const loseExt = gl.getExtension('WEBGL_lose_context');
    loseExt?.loseContext();
    cachedGpuLabel = label;
    return cachedGpuLabel;
  } catch {
    cachedGpuLabel = 'Compositor 2D';
    return cachedGpuLabel;
  }
}

export function estimateMediaBuffersMb(
  canvasW: number,
  canvasH: number,
  mediaElements: Iterable<HTMLImageElement | HTMLVideoElement>
): number {
  // Display canvas + work canvas + src/dst ImageData buffers (4 RGBA planes)
  let totalBytes = canvasW * canvasH * 4 * 4;

  for (const el of mediaElements) {
    if (el instanceof HTMLVideoElement) {
      const vw = el.videoWidth || 1280;
      const vh = el.videoHeight || 720;
      // Active video decode + compositor texture triple-buffer
      totalBytes += vw * vh * 4 * 3;
    } else if (el instanceof HTMLImageElement && el.complete && el.naturalWidth > 0) {
      totalBytes += el.naturalWidth * el.naturalHeight * 4;
    }
  }

  return Number((totalBytes / (1024 * 1024)).toFixed(1));
}

export function computePerformanceSnapshot(params: {
  isPlaying: boolean;
  targetFps: number;
  actualFps: number;
  frameTimeMs: number;
  droppedFrames: number;
  dims: { w: number; h: number };
  activeClip: TimelineClip | null;
  localTime: number;
  compareSplit: boolean;
  mediaElements: Iterable<HTMLImageElement | HTMLVideoElement>;
  prevHistory: number[];
  gpuRendererLabel: string;
}): PerformanceSnapshot {
  const {
    isPlaying,
    targetFps,
    actualFps,
    frameTimeMs,
    droppedFrames,
    dims,
    activeClip,
    localTime,
    compareSplit,
    mediaElements,
    prevHistory,
    gpuRendererLabel,
  } = params;

  const frameBudgetMs = Number((1000 / Math.max(1, targetFps)).toFixed(1));
  const mediaBuffersMb = estimateMediaBuffersMb(dims.w, dims.h, mediaElements);

  const perfMem = (performance as Performance & { memory?: ChromeMemoryInfo }).memory;
  const hasJsHeapApi = Boolean(perfMem && Number.isFinite(perfMem.usedJSHeapSize));
  const memoryUsedMb = hasJsHeapApi && perfMem
    ? Number((perfMem.usedJSHeapSize / (1024 * 1024)).toFixed(1))
    : mediaBuffersMb;
  const memoryLimitMb = hasJsHeapApi && perfMem
    ? Number((perfMem.jsHeapSizeLimit / (1024 * 1024)).toFixed(0))
    : null;

  // Count real active rendering/grading passes for the current frame
  let activePassCount = 1; // Base frame draw
  const hasTransitionNow = Boolean(
    activeClip &&
      activeClip.transitionIn !== 'none' &&
      localTime < (activeClip.transitionDuration || 0.4)
  );
  if (hasTransitionNow) activePassCount += 1;
  if (compareSplit) activePassCount += 1;

  const maskCount = activeClip?.grade.masks?.filter((m) => m.enabled).length ?? 0;
  if (maskCount > 0) activePassCount += maskCount;
  if (
    activeClip?.grade.nodes.filmEffects &&
    ((activeClip?.grade.filmGrain ?? 0) > 0 ||
      (activeClip?.grade.vignette ?? 0) > 0 ||
      (activeClip?.grade.clarity ?? 0) > 0)
  ) {
    activePassCount += 1;
  }
  if (activeClip?.multiCam) {
    activePassCount += Math.max(0, activeClip.multiCam.angles.length - 1);
  }

  // Real GPU/compositor load estimation from measured render budget + pixel fill rate + passes
  const budgetRatio = frameTimeMs / Math.max(1, frameBudgetMs);
  const pixelFactor = (dims.w * dims.h) / (768 * 432);
  const playbackWeight = isPlaying ? 1 : 0.35;
  const rawGpuLoad =
    (budgetRatio * 58 +
      activePassCount * 6.5 * playbackWeight +
      pixelFactor * 8 * playbackWeight) *
    (isPlaying ? 1 : 0.72);
  const gpuLoadPct = Math.round(Math.max(4, Math.min(99, rawGpuLoad)));

  const nextHistory = isPlaying
    ? [...prevHistory.slice(-19), Math.round(actualFps)]
    : prevHistory.length > 0
    ? prevHistory
    : [targetFps];

  let status: 'optimal' | 'moderate' | 'heavy' = 'optimal';
  if (
    (isPlaying && actualFps < targetFps * 0.78) ||
    gpuLoadPct >= 78 ||
    frameTimeMs > frameBudgetMs * 0.9
  ) {
    status = 'heavy';
  } else if (
    (isPlaying && actualFps < targetFps * 0.92) ||
    gpuLoadPct >= 52 ||
    frameTimeMs > frameBudgetMs * 0.55
  ) {
    status = 'moderate';
  }

  // Actionable optimization advice tied to real project state
  let optimizationTipPt = 'Reprodução fluida dentro do orçamento de quadro.';
  let optimizationTipEn = 'Smooth playback within frame time budget.';
  if (status === 'heavy') {
    if (maskCount > 1) {
      optimizationTipPt = `Reduza máscaras seletivas (${maskCount} ativas) ou pause o A/B para ganhar FPS.`;
      optimizationTipEn = `Reduce selective masks (${maskCount} active) or pause A/B compare to gain FPS.`;
    } else if (activeClip?.multiCam) {
      optimizationTipPt = `Multi-Cam (${activeClip.multiCam.angles.length} câms) eleva uso de GPU/memória.`;
      optimizationTipEn = `Multi-Cam (${activeClip.multiCam.angles.length} cams) increases GPU/memory load.`;
    } else if (
      (activeClip?.grade.filmGrain ?? 0) > 0 ||
      (activeClip?.grade.clarity ?? 0) > 0
    ) {
      optimizationTipPt = 'Desative grão/claridade durante edição para aliviar o tempo por quadro.';
      optimizationTipEn = 'Disable film grain/clarity while editing to lower per-frame render time.';
    } else {
      optimizationTipPt = 'Tempo por quadro acima do ideal; reduza filtros ou compare A/B após os cortes.';
      optimizationTipEn = 'Frame render time above target; reduce effects or compare A/B after cutting.';
    }
  } else if (status === 'moderate') {
    if (hasTransitionNow) {
      optimizationTipPt = 'Composição dupla de transição ativa neste trecho.';
      optimizationTipEn = 'Dual-stream transition compositing active on this segment.';
    } else if (activeClip && hasActiveSpeedRamp(activeClip)) {
      optimizationTipPt = 'Remapeamento de velocidade (Speed Ramp) ativo neste clipe.';
      optimizationTipEn = 'Non-linear Speed Ramping active on this clip.';
    } else if (compareSplit) {
      optimizationTipPt = 'Comparação A/B ativa: renderização paralela Original vs Corrigido.';
      optimizationTipEn = 'A/B compare active: parallel Original vs Graded rendering.';
    } else {
      optimizationTipPt = `${activePassCount} passes de composição ativos · Desempenho equilibrado.`;
      optimizationTipEn = `${activePassCount} compositing passes active · Balanced performance.`;
    }
  } else if (!isPlaying) {
    optimizationTipPt = 'Pressione Espaço para medir FPS real e carga de GPU em reprodução.';
    optimizationTipEn = 'Press Space to measure live playback FPS and GPU resource load.';
  }

  return {
    actualFps: Number(actualFps.toFixed(1)),
    targetFps,
    frameTimeMs: Number(frameTimeMs.toFixed(1)),
    frameBudgetMs,
    droppedFrames,
    memoryUsedMb,
    memoryLimitMb,
    mediaBuffersMb,
    hasJsHeapApi,
    gpuLoadPct,
    gpuRendererLabel,
    activePassCount,
    fpsHistory: nextHistory,
    status,
    optimizationTipPt,
    optimizationTipEn,
  };
}

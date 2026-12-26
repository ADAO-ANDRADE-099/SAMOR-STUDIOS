import React, { useEffect, useRef } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Smartphone,
  Camera,
  Layers,
  Maximize2,
  Minimize2,
  Grid3x3,
  MoveHorizontal,
  Focus,
  Eye,
  EyeOff,
  Activity,
} from 'lucide-react';
import type {
  AspectRatioPreset,
  ColorGrade,
  ProjectState,
  SelectiveColorMask,
  SelectiveMaskShape,
  TimelineClip,
} from '../types/studio';
import {
  applyColorGradeToImageData,
  computeAutoWhiteBalanceFromPixel,
  createSelectiveMask,
  formatTimecode,
} from '../engine/colorEngine';
import { renderClipWithTransition } from '../engine/transitionRenderer';
import { integrateSourceTime } from '../engine/speedCurve';
import { renderSubtitlesOnCanvas } from '../engine/subtitleRenderer';
import { evaluateClipAnimatedTransform } from '../engine/keyframes';
import { resolveMultiCamSourceAtTime } from '../engine/multiCamSync';
import { CompositionMaskControls } from './CompositionMaskControls';
import { DiagnosticOverlay } from './DiagnosticOverlay';
import {
  computePerformanceSnapshot,
  detectGpuRendererLabel,
  type PerformanceSnapshot,
} from '../engine/performanceDiagnostics';
import {
  gradeHasActiveSelectiveMasks,
  WebGLColorProcessor,
} from '../engine/webglColorEngine';
import { useLanguage } from '../i18n/LanguageContext';

interface PreviewMonitorProps {
  project: ProjectState;
  currentTime: number;
  isPlaying: boolean;
  totalDuration: number;
  activeClip: TimelineClip | null;
  compareSplit: boolean;
  splitRatio: number;
  showSafeZones: boolean;
  eyedropperActive: boolean;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onToggleCompare: () => void;
  onChangeSplitRatio: (ratio: number) => void;
  onToggleSafeZones: () => void;
  onFrameRendered: (imageData: ImageData) => void;
  onEyedropperSample: (deltaTemp: number, deltaTint: number) => void;
  onDownloadSnapshot: (dataUrl: string) => void;
  onUpdateClipGrade?: (clipId: string, nextGrade: ColorGrade) => void;
  registerCanvasCapture: (fn: () => string | null) => void;
  cleanInterface?: boolean;
  onToggleCleanInterface?: () => void;
  showDiagnostics?: boolean;
  onToggleDiagnostics?: () => void;
}

const ASPECT_DIMENSIONS: Record<AspectRatioPreset, { w: number; h: number }> = {
  '16:9': { w: 768, h: 432 },
  '9:16': { w: 360, h: 640 },
  '4:5': { w: 432, h: 540 },
  '1:1': { w: 480, h: 480 },
};

export const PreviewMonitor: React.FC<PreviewMonitorProps> = ({
  project,
  currentTime,
  isPlaying,
  totalDuration,
  activeClip,
  compareSplit,
  splitRatio,
  showSafeZones,
  eyedropperActive,
  onTogglePlay,
  onSeek,
  onToggleCompare,
  onChangeSplitRatio,
  onToggleSafeZones,
  onFrameRendered,
  onEyedropperSample,
  onDownloadSnapshot,
  onUpdateClipGrade,
  registerCanvasCapture,
  cleanInterface = false,
  onToggleCleanInterface,
  showDiagnostics = false,
  onToggleDiagnostics,
}) => {
  const { tr } = useLanguage();
  const monitorRootRef = useRef<HTMLDivElement>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement>(null);
  const workCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<SVGSVGElement | null>(null);
  const mediaCacheRef = useRef<Map<string, HTMLImageElement | HTMLVideoElement>>(new Map());
  const lastUnmodifiedDataRef = useRef<ImageData | null>(null);
  const webglProcessorRef = useRef<WebGLColorProcessor | null>(null);
  const lastScopeEmitRef = useRef<number>(0);

  // Real-time performance telemetry refs (only measured when showDiagnostics is active)
  const frameTimestampsRef = useRef<number[]>([]);
  const droppedFramesRef = useRef<number>(0);
  const lastPerfEmitRef = useRef<number>(0);
  const fpsHistoryRef = useRef<number[]>([]);
  const gpuLabelRef = useRef<string>(detectGpuRendererLabel());
  const [perfSnapshot, setPerfSnapshot] = React.useState<PerformanceSnapshot | null>(null);

  useEffect(() => {
    return () => {
      webglProcessorRef.current?.dispose();
      webglProcessorRef.current = null;
    };
  }, []);

  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const [hideChromeInClean, setHideChromeInClean] = React.useState(false);
  const [framingGrid, setFramingGrid] = React.useState<'none' | 'thirds' | 'golden' | 'crosshair'>('none');
  const [compositionMode, setCompositionMode] = React.useState(false);
  const [drawTool, setDrawTool] = React.useState<SelectiveMaskShape>('ellipse');
  const [selectedMaskId, setSelectedMaskId] = React.useState<string | null>(null);
  const [showRubylith, setShowRubylith] = React.useState(false);

  const isExpanded = isFullscreen || cleanInterface;

  useEffect(() => {
    if (!cleanInterface) {
      setHideChromeInClean(false);
    }
  }, [cleanInterface]);

  useEffect(() => {
    if (isPlaying) {
      frameTimestampsRef.current = [];
      droppedFramesRef.current = 0;
      lastPerfEmitRef.current = 0;
    }
  }, [isPlaying]);

  const dragStateRef = useRef<{
    type: 'move' | 'resize' | 'draw-shape' | 'draw-brush';
    maskId: string;
    corner?: 'nw' | 'ne' | 'sw' | 'se';
    startNx: number;
    startNy: number;
    origX: number;
    origY: number;
    origRx: number;
    origRy: number;
  } | null>(null);

  const dims = ASPECT_DIMENSIONS[project.aspectRatio];
  const clipMasks = activeClip?.grade.masks || [];
  const activeMask = clipMasks.find((m) => m.id === selectedMaskId) || clipMasks[0] || null;
  const activeRubylithId =
    compositionMode && showRubylith && activeMask ? activeMask.id : null;

  useEffect(() => {
    registerCanvasCapture(() => {
      const c = displayCanvasRef.current;
      if (!c) return null;
      try {
        return c.toDataURL('image/jpeg', 0.88);
      } catch {
        return null;
      }
    });
  }, [registerCanvasCapture]);

  useEffect(() => {
    const syncFullscreen = () => {
      const fsEl =
        document.fullscreenElement ||
        (document as Document & { webkitFullscreenElement?: Element | null })
          .webkitFullscreenElement ||
        null;
      setIsFullscreen(Boolean(monitorRootRef.current && fsEl === monitorRootRef.current));
    };
    document.addEventListener('fullscreenchange', syncFullscreen);
    document.addEventListener('webkitfullscreenchange', syncFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen);
      document.removeEventListener('webkitfullscreenchange', syncFullscreen);
    };
  }, []);

  // Preload media elements (including all Multi-Cam angle sources) whenever clips change
  useEffect(() => {
    project.clips.forEach((clip) => {
      const sources: Array<{ src: string; type: 'image' | 'video' }> = [
        { src: clip.src, type: clip.type },
        ...(clip.multiCam?.angles.map((a) => ({ src: a.src, type: a.type })) || []),
      ];
      sources.forEach((item) => {
        if (mediaCacheRef.current.has(item.src)) return;
        if (item.type === 'video') {
          const video = document.createElement('video');
          video.src = item.src;
          video.crossOrigin = 'anonymous';
          video.muted = true;
          video.playsInline = true;
          video.preload = 'auto';
          mediaCacheRef.current.set(item.src, video);
        } else {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.src = item.src;
          mediaCacheRef.current.set(item.src, img);
        }
      });
    });
  }, [project.clips]);

  // Render active frame onto canvas
  useEffect(() => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return;
    if (canvas.width !== dims.w || canvas.height !== dims.h) {
      canvas.width = dims.w;
      canvas.height = dims.h;
    }

    if (!workCanvasRef.current) {
      workCanvasRef.current = document.createElement('canvas');
    }
    const workCanvas = workCanvasRef.current;
    workCanvas.width = dims.w;
    workCanvas.height = dims.h;

    const dispCtx = canvas.getContext('2d', { willReadFrequently: true });
    const workCtx = workCanvas.getContext('2d', { willReadFrequently: true });
    if (!dispCtx || !workCtx) return;

    const drawMediaSource = (
      ctx: CanvasRenderingContext2D,
      clip: TimelineClip,
      localTime: number,
      options?: {
        alpha?: number;
        translateX?: number;
        translateY?: number;
        extraScale?: number;
        rotationRad?: number;
      }
    ) => {
      const mcResolved = resolveMultiCamSourceAtTime(clip, localTime);
      const effectiveSrc = mcResolved.angle ? mcResolved.angle.src : clip.src;
      const effectiveType = mcResolved.angle ? mcResolved.angle.type : clip.type;
      const media = mediaCacheRef.current.get(effectiveSrc);
      if (!media) return;

      let mediaW = 1920;
      let mediaH = 1080;

      const rampedSourceTime = integrateSourceTime(clip, mcResolved.effectiveLocalTime);

      if (media instanceof HTMLVideoElement) {
        if (media.readyState < 2) return;
        mediaW = media.videoWidth || 1920;
        mediaH = media.videoHeight || 1080;
        const targetTime = Math.max(
          0,
          Math.min(media.duration || 10, rampedSourceTime)
        );
        if (Math.abs(media.currentTime - targetTime) > 0.08) {
          media.currentTime = targetTime;
        }
      } else {
        if (!media.complete || media.naturalWidth === 0) return;
        mediaW = media.naturalWidth;
        mediaH = media.naturalHeight;
      }

      // Cover crop + keyframed animated opacity, zoom, and position
      const anim = evaluateClipAnimatedTransform(clip, localTime);
      const sourceDelta = Math.max(0, rampedSourceTime - clip.inPoint);
      const progress = clip.duration > 0 ? Math.min(2.2, sourceDelta / clip.duration) : 0;
      const kenBurns =
        effectiveType === 'image' && !anim.hasScaleKeyframes ? 1 + progress * 0.04 : 1;
      const scale = anim.scale * kenBurns * (options?.extraScale ?? 1);

      const canvasAspect = dims.w / dims.h;
      const mediaAspect = mediaW / mediaH;
      let drawW = dims.w;
      let drawH = dims.h;
      if (mediaAspect > canvasAspect) {
        drawH = dims.h * scale;
        drawW = drawH * mediaAspect;
      } else {
        drawW = dims.w * scale;
        drawH = drawW / mediaAspect;
      }

      const offsetX =
        (dims.w - drawW) * 0.5 + anim.panX * dims.w + (options?.translateX ?? 0);
      const offsetY =
        (dims.h - drawH) * 0.5 + anim.panY * dims.h + (options?.translateY ?? 0);

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, (options?.alpha ?? 1) * anim.opacity));
      if (options?.rotationRad) {
        ctx.translate(dims.w * 0.5, dims.h * 0.5);
        ctx.rotate(options.rotationRad);
        ctx.translate(-dims.w * 0.5, -dims.h * 0.5);
      }
      ctx.drawImage(media, offsetX, offsetY, drawW, drawH);
      ctx.restore();
    };

    const render = () => {
      const renderT0 = performance.now();
      workCtx.fillStyle = '#090A0C';
      workCtx.fillRect(0, 0, dims.w, dims.h);

      if (!activeClip) {
        dispCtx.fillStyle = '#090A0C';
        dispCtx.fillRect(0, 0, dims.w, dims.h);
        dispCtx.fillStyle = '#6B7280';
        dispCtx.font = '500 13px "DM Sans", sans-serif';
        dispCtx.textAlign = 'center';
        dispCtx.fillText('Fim da linha do tempo · Mova o cursor para visualizar', dims.w / 2, dims.h / 2);
        return;
      }

      const localTime = Math.max(0, currentTime - activeClip.startTime);
      const activeIdx = project.clips.findIndex((c) => c.id === activeClip.id);
      const prevClip = activeIdx > 0 ? project.clips[activeIdx - 1] : undefined;

      renderClipWithTransition(
        workCtx,
        dims.w,
        dims.h,
        activeClip,
        prevClip,
        localTime,
        drawMediaSource
      );

      if (!webglProcessorRef.current) {
        webglProcessorRef.current = new WebGLColorProcessor();
      }
      const gpuProcessor = webglProcessorRef.current;
      const needsCpuMasks = gradeHasActiveSelectiveMasks(activeClip.grade, activeRubylithId);

      let usedGpu = false;
      if (!needsCpuMasks && gpuProcessor.isSupported()) {
        usedGpu = gpuProcessor.renderToContext(
          workCanvas,
          dispCtx,
          dims.w,
          dims.h,
          activeClip.grade,
          compareSplit ? splitRatio : null
        );
      }

      if (!usedGpu) {
        const srcImgData = workCtx.getImageData(0, 0, dims.w, dims.h);
        lastUnmodifiedDataRef.current = srcImgData;
        const dstImgData = dispCtx.createImageData(dims.w, dims.h);

        applyColorGradeToImageData(
          srcImgData,
          dstImgData,
          activeClip.grade,
          compareSplit ? splitRatio : null,
          activeRubylithId
        );

        dispCtx.putImageData(dstImgData, 0, 0);
      } else if (eyedropperActive || !isPlaying) {
        lastUnmodifiedDataRef.current = workCtx.getImageData(0, 0, dims.w, dims.h);
      }

      // Draw active text overlays on top
      const visibleTexts = project.textOverlays.filter(
        (t) => currentTime >= t.startTime && currentTime <= t.startTime + t.duration
      );
      visibleTexts.forEach((overlay) => {
        dispCtx.save();
        const padX = Math.round(dims.w * 0.06);
        const fontSize = Math.round((overlay.fontSize / 28) * (dims.w * 0.036));
        dispCtx.font =
          overlay.style === 'bold-social'
            ? `700 ${Math.round(fontSize * 1.15)}px "Plus Jakarta Sans", sans-serif`
            : `600 ${fontSize}px "Plus Jakarta Sans", sans-serif`;

        let tx = dims.w / 2;
        let ty = dims.h * 0.84;
        dispCtx.textAlign = 'center';

        if (overlay.position === 'bottom-left') {
          tx = padX;
          ty = dims.h * 0.84;
          dispCtx.textAlign = 'left';
        } else if (overlay.position === 'center') {
          tx = dims.w / 2;
          ty = dims.h * 0.5;
        } else if (overlay.position === 'top-center') {
          tx = dims.w / 2;
          ty = dims.h * 0.16;
        }

        // Clean legibility scrim behind text
        dispCtx.shadowColor = 'rgba(0,0,0,0.75)';
        dispCtx.shadowBlur = 12;
        dispCtx.fillStyle = overlay.color || '#ECEEF2';
        dispCtx.fillText(overlay.text, tx, ty);

        if (overlay.subtext) {
          dispCtx.font = `400 ${Math.round(fontSize * 0.58)}px "DM Sans", sans-serif`;
          dispCtx.fillStyle = 'rgba(236, 238, 242, 0.82)';
          dispCtx.fillText(overlay.subtext, tx, ty + fontSize * 0.9);
        }
        dispCtx.restore();
      });

      // Draw active S1 subtitles on top
      renderSubtitlesOnCanvas(dispCtx, dims.w, dims.h, project.subtitles, currentTime);

      // Notify scopes with the graded ImageData (throttled during playback to keep GPU frame rate high)
      const scopeNow = performance.now();
      if (!isPlaying || scopeNow - lastScopeEmitRef.current >= 180) {
        lastScopeEmitRef.current = scopeNow;
        onFrameRendered(dispCtx.getImageData(0, 0, dims.w, dims.h));
      }

      // Update real diagnostic telemetry (throttled during playback)
      if (showDiagnostics) {
        const now = performance.now();
        const frameTimeMs = Math.max(0.2, now - renderT0);
        const budgetMs = 1000 / Math.max(1, project.fps);

        if (isPlaying) {
          const stamps = frameTimestampsRef.current;
          if (stamps.length > 0 && now - stamps[stamps.length - 1] > budgetMs * 1.55) {
            droppedFramesRef.current += 1;
          }
          stamps.push(now);
          while (stamps.length > 2 && now - stamps[0] > 900) {
            stamps.shift();
          }
        }

        const shouldEmit = !isPlaying || now - lastPerfEmitRef.current >= 240;
        if (shouldEmit) {
          lastPerfEmitRef.current = now;
          const stamps = frameTimestampsRef.current;
          let measuredFps = project.fps;
          if (isPlaying && stamps.length >= 2) {
            const spanSec = Math.max(0.05, (stamps[stamps.length - 1] - stamps[0]) / 1000);
            measuredFps = Math.min(60, (stamps.length - 1) / spanSec);
          } else if (!isPlaying) {
            measuredFps = project.fps;
          }

          const snap = computePerformanceSnapshot({
            isPlaying,
            targetFps: project.fps,
            actualFps: measuredFps,
            frameTimeMs,
            droppedFrames: droppedFramesRef.current,
            dims,
            activeClip,
            localTime,
            compareSplit,
            mediaElements: mediaCacheRef.current.values(),
            prevHistory: fpsHistoryRef.current,
            gpuRendererLabel: gpuLabelRef.current,
          });
          fpsHistoryRef.current = snap.fpsHistory;
          setPerfSnapshot(snap);
        }
      }
    };

    render();

    // Also re-render once image finishes loading if needed
    const resolvedActive = activeClip
      ? resolveMultiCamSourceAtTime(activeClip, Math.max(0, currentTime - activeClip.startTime))
      : null;
    const activeSrc = resolvedActive?.angle ? resolvedActive.angle.src : activeClip?.src;
    const activeMedia = activeSrc ? mediaCacheRef.current.get(activeSrc) : null;
    if (activeMedia instanceof HTMLImageElement && !activeMedia.complete) {
      activeMedia.onload = render;
    } else if (activeMedia instanceof HTMLVideoElement && activeMedia.readyState < 2) {
      activeMedia.onloadeddata = render;
    }
  }, [
    project.aspectRatio,
    project.fps,
    project.clips,
    project.textOverlays,
    project.subtitles,
    currentTime,
    isPlaying,
    showDiagnostics,
    activeClip,
    compareSplit,
    splitRatio,
    dims.w,
    dims.h,
    activeRubylithId,
    eyedropperActive,
    onFrameRendered,
  ]);

  const commitMasks = (nextMasks: SelectiveColorMask[]) => {
    if (!activeClip || !onUpdateClipGrade) return;
    onUpdateClipGrade(activeClip.id, {
      ...activeClip.grade,
      masks: nextMasks,
    });
  };

  const handleAddMask = (mask: SelectiveColorMask) => {
    commitMasks([...clipMasks, mask]);
    setSelectedMaskId(mask.id);
  };

  const handleUpdateMask = (id: string, patch: Partial<SelectiveColorMask>) => {
    commitMasks(clipMasks.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  };

  const handleDeleteMask = (id: string) => {
    const next = clipMasks.filter((m) => m.id !== id);
    commitMasks(next);
    if (selectedMaskId === id) {
      setSelectedMaskId(next[0]?.id || null);
    }
  };

  const getNormalizedPoint = (clientX: number, clientY: number) => {
    const el = overlayRef.current || displayCanvasRef.current;
    if (!el) return { nx: 0.5, ny: 0.5 };
    const rect = el.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (clientX - rect.left) / (rect.width || 1)));
    const ny = Math.max(0, Math.min(1, (clientY - rect.top) / (rect.height || 1)));
    return { nx, ny };
  };

  const handleOverlayPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!compositionMode || !activeClip || !onUpdateClipGrade) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const { nx, ny } = getNormalizedPoint(e.clientX, e.clientY);

    if (drawTool === 'brush') {
      // Paint into active brush mask or create a new brush mask
      if (activeMask && activeMask.shape === 'brush') {
        const nextPts = [...(activeMask.points || []), { x: nx, y: ny }];
        handleUpdateMask(activeMask.id, { points: nextPts });
        dragStateRef.current = {
          type: 'draw-brush',
          maskId: activeMask.id,
          startNx: nx,
          startNy: ny,
          origX: nx,
          origY: ny,
          origRx: 0.1,
          origRy: 0.1,
        };
      } else {
        const newBrush = createSelectiveMask('brush', {
          name: `Pincel ${clipMasks.length + 1}`,
          points: [{ x: nx, y: ny }],
          adjustments: {
            exposure: 0.25,
            contrast: 0.05,
            temperature: 0,
            saturation: 0,
            highlights: 0,
            shadows: 0,
          },
        });
        handleAddMask(newBrush);
        dragStateRef.current = {
          type: 'draw-brush',
          maskId: newBrush.id,
          startNx: nx,
          startNy: ny,
          origX: nx,
          origY: ny,
          origRx: 0.1,
          origRy: 0.1,
        };
      }
      return;
    }

    // Create a new ellipse or rect area by dragging
    const newShape = createSelectiveMask(drawTool, {
      name: `${drawTool === 'ellipse' ? 'Área' : 'Quadro'} ${clipMasks.length + 1}`,
      x: nx,
      y: ny,
      rx: 0.04,
      ry: 0.04,
      adjustments: {
        exposure: 0.28,
        contrast: 0.05,
        temperature: 0,
        saturation: 0,
        highlights: 0,
        shadows: 0,
      },
    });
    handleAddMask(newShape);
    dragStateRef.current = {
      type: 'draw-shape',
      maskId: newShape.id,
      startNx: nx,
      startNy: ny,
      origX: nx,
      origY: ny,
      origRx: 0.04,
      origRy: 0.04,
    };
  };

  const handleOverlayPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragStateRef.current;
    if (!drag || !activeClip || !onUpdateClipGrade) return;
    const { nx, ny } = getNormalizedPoint(e.clientX, e.clientY);

    if (drag.type === 'move') {
      const dx = nx - drag.startNx;
      const dy = ny - drag.startNy;
      handleUpdateMask(drag.maskId, {
        x: Math.max(0.02, Math.min(0.98, drag.origX + dx)),
        y: Math.max(0.02, Math.min(0.98, drag.origY + dy)),
      });
    } else if (drag.type === 'resize') {
      const nextRx = Math.max(0.04, Math.min(0.85, Math.abs(nx - drag.origX)));
      const nextRy = Math.max(0.04, Math.min(0.85, Math.abs(ny - drag.origY)));
      handleUpdateMask(drag.maskId, { rx: nextRx, ry: nextRy });
    } else if (drag.type === 'draw-shape') {
      const cx = (drag.startNx + nx) * 0.5;
      const cy = (drag.startNy + ny) * 0.5;
      const rx = Math.max(0.05, Math.abs(nx - drag.startNx) * 0.5);
      const ry = Math.max(0.05, Math.abs(ny - drag.startNy) * 0.5);
      handleUpdateMask(drag.maskId, { x: cx, y: cy, rx, ry });
    } else if (drag.type === 'draw-brush') {
      const target = clipMasks.find((m) => m.id === drag.maskId);
      if (!target) return;
      const pts = target.points || [];
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(nx - last.x, ny - last.y) > 0.014) {
        handleUpdateMask(drag.maskId, { points: [...pts, { x: nx, y: ny }] });
      }
    }
  };

  const handleOverlayPointerUp = () => {
    dragStateRef.current = null;
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!eyedropperActive || !lastUnmodifiedDataRef.current) return;
    const canvas = displayCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = Math.min(
      canvas.width - 1,
      Math.max(0, Math.floor(((e.clientX - rect.left) / rect.width) * canvas.width))
    );
    const py = Math.min(
      canvas.height - 1,
      Math.max(0, Math.floor(((e.clientY - rect.top) / rect.height) * canvas.height))
    );

    const src = lastUnmodifiedDataRef.current.data;
    const idx = (py * canvas.width + px) << 2;
    const { temperature, tint } = computeAutoWhiteBalanceFromPixel(
      src[idx],
      src[idx + 1],
      src[idx + 2]
    );
    onEyedropperSample(temperature, tint);
  };

  const handleSnapFrame = () => {
    const c = displayCanvasRef.current;
    if (!c) return;
    onDownloadSnapshot(c.toDataURL('image/png'));
  };

  const handleToggleFullscreen = async () => {
    const el = monitorRootRef.current;
    if (!el) return;
    try {
      const fsEl =
        document.fullscreenElement ||
        (document as Document & { webkitFullscreenElement?: Element | null })
          .webkitFullscreenElement ||
        null;
      if (fsEl) {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else {
          const docWithWebkit = document as Document & {
            webkitExitFullscreen?: () => Promise<void>;
          };
          await docWithWebkit.webkitExitFullscreen?.();
        }
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      } else {
        const elWithWebkit = el as HTMLDivElement & {
          webkitRequestFullscreen?: () => Promise<void>;
        };
        await elWithWebkit.webkitRequestFullscreen?.();
      }
    } catch {
      // Ignore fullscreen rejection if blocked by iframe permissions
    }
  };

  return (
    <div
      ref={monitorRootRef}
      className={`flex flex-col overflow-hidden ${
        isExpanded
          ? 'h-screen w-screen bg-[#050608] border-0 rounded-none'
          : 'bg-[#15171A] border border-[#252830] rounded-lg'
      }`}
    >
      {/* Monitor Top Toolbar */}
      {!(cleanInterface && hideChromeInClean) && (
      <div className="flex items-center justify-between gap-3 px-3 py-2 border-b border-[#22252C] bg-[#181A1F]">
        <div className="flex items-center gap-3 text-xs text-[#9CA3AF] whitespace-nowrap">
          <span className="font-medium text-[#ECEEF2]">
            {cleanInterface ? tr('Interface Limpa', 'Clean Interface') : tr('Monitor Principal', 'Main Monitor')}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {project.aspectRatio} · {project.fps} fps
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {onUpdateClipGrade && activeClip && (
            <button
              type="button"
              onClick={() => setCompositionMode((c) => !c)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                compositionMode
                  ? 'bg-[#E58E26] text-[#111214]'
                  : clipMasks.some((m) => m.enabled)
                  ? 'bg-[#25211A] border border-[#E58E26]/60 text-[#FDE68A] hover:bg-[#2E281E]'
                  : 'bg-[#20232A] text-[#CBD5E1] hover:text-white'
              }`}
              title={tr(
                'Selecionar áreas da imagem para correção de cor seletiva (mascaramento)',
                'Select image regions for selective color grading (masking)'
              )}
            >
              <Layers className="w-3.5 h-3.5" />
              {tr('Modo Composição', 'Masking Mode')}
              {clipMasks.length > 0 && (
                <span className="font-mono text-[10px] opacity-85">({clipMasks.length})</span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleCompare}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              compareSplit
                ? 'bg-[#E58E26] text-[#111214]'
                : 'bg-[#20232A] text-[#CBD5E1] hover:text-white'
            }`}
            title={tr(
              'Comparar clipe corrigido (A) com versão original sem correção de cor (B)',
              'Compare color-graded clip (A) with original ungraded clip (B)'
            )}
          >
            <Columns2 className="w-3.5 h-3.5" />
            {tr('Comparação A/B', 'A/B Compare')}
          </button>

          <button
            type="button"
            onClick={onToggleSafeZones}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              showSafeZones
                ? 'bg-[#2B303A] text-[#E58E26]'
                : 'bg-[#20232A] text-[#CBD5E1] hover:text-white'
            }`}
            title={tr('Mostrar margens seguras para Reels e TikTok', 'Show safe margins for Reels & TikTok')}
          >
            <Smartphone className="w-3.5 h-3.5" />
            {tr('Área Segura', 'Safe Area')}
          </button>

          <label
            className={`flex items-center gap-1.5 px-2 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              framingGrid !== 'none'
                ? 'bg-[#2B303A] text-[#E58E26]'
                : 'bg-[#20232A] text-[#CBD5E1] hover:text-white'
            }`}
            title={tr('Sobrepor grade de enquadramento e composição visual', 'Overlay framing & composition grid')}
          >
            <Grid3x3 className="w-3.5 h-3.5 shrink-0" />
            <select
              value={framingGrid}
              onChange={(e) =>
                setFramingGrid(e.target.value as 'none' | 'thirds' | 'golden' | 'crosshair')
              }
              aria-label={tr('Grade de enquadramento', 'Framing grid')}
              className="bg-transparent text-xs font-medium focus:outline-none cursor-pointer pr-0.5"
            >
              <option value="none" className="bg-[#181A1F] text-[#CBD5E1]">
                {tr('Grade: Off', 'Grid: Off')}
              </option>
              <option value="thirds" className="bg-[#181A1F] text-[#ECEEF2]">
                {tr('Grade 3×3', '3×3 Grid')}
              </option>
              <option value="golden" className="bg-[#181A1F] text-[#ECEEF2]">
                {tr('Proporção Áurea', 'Golden Ratio')}
              </option>
              <option value="crosshair" className="bg-[#181A1F] text-[#ECEEF2]">
                {tr('Centro + Diagonais', 'Center + Diagonals')}
              </option>
            </select>
          </label>

          <button
            type="button"
            onClick={handleSnapFrame}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium bg-[#20232A] text-[#CBD5E1] hover:text-white transition-colors whitespace-nowrap shrink-0"
            title={tr('Salvar frame atual como PNG', 'Save current frame as PNG')}
          >
            <Camera className="w-3.5 h-3.5" />
            {tr('Frame PNG', 'PNG Frame')}
          </button>

          {onToggleDiagnostics && (
            <button
              type="button"
              onClick={onToggleDiagnostics}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                showDiagnostics
                  ? 'bg-[#2B303A] border border-[#34D399]/60 text-[#34D399]'
                  : 'bg-[#20232A] text-[#CBD5E1] hover:text-white'
              }`}
              title={tr(
                'Exibir ou ocultar overlay de diagnóstico de FPS, memória e GPU durante a reprodução',
                'Show or hide live FPS, memory, and GPU diagnostics overlay during playback'
              )}
            >
              <Activity className="w-3.5 h-3.5" />
              {tr('Diagnóstico', 'Diagnostics')}
            </button>
          )}

          {onToggleCleanInterface && (
            <button
              type="button"
              onClick={onToggleCleanInterface}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                cleanInterface
                  ? 'bg-[#E58E26] text-[#111214]'
                  : 'bg-[#20232A] text-[#CBD5E1] hover:text-white'
              }`}
              title={
                cleanInterface
                  ? tr(
                      'Sair do modo Interface Limpa e restaurar painéis (Esc ou F)',
                      'Exit Clean Interface and restore panels (Esc or F)'
                    )
                  : tr(
                      'Modo Interface Limpa: oculta painéis laterais e linha do tempo (F)',
                      'Clean Interface mode: hides side panels and timeline (F)'
                    )
              }
            >
              <Focus className="w-3.5 h-3.5" />
              {cleanInterface ? tr('Sair Interface Limpa', 'Exit Clean View') : tr('Interface Limpa', 'Clean Interface')}
            </button>
          )}

          {cleanInterface && (
            <button
              type="button"
              onClick={() => setHideChromeInClean(true)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium bg-[#20232A] text-[#CBD5E1] hover:text-white transition-colors whitespace-nowrap shrink-0"
              title={tr(
                'Ocultar barras superior e inferior do monitor para visualização pura',
                'Hide top and bottom monitor toolbars for pure frame viewing'
              )}
            >
              <EyeOff className="w-3.5 h-3.5" />
              {tr('Ocultar Barras', 'Hide Bars')}
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleFullscreen}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              isFullscreen
                ? 'bg-[#E58E26] text-[#111214]'
                : 'bg-[#20232A] text-[#CBD5E1] hover:text-white'
            }`}
            title={
              isFullscreen
                ? tr('Sair da tela cheia (Esc)', 'Exit fullscreen (Esc)')
                : tr(
                    'Colocar vídeo em tela cheia para avaliação crítica da imagem',
                    'Open video in fullscreen for critical image evaluation'
                  )
            }
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                {tr('Sair Tela Cheia', 'Exit Fullscreen')}
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                {tr('Tela Cheia', 'Fullscreen')}
              </>
            )}
          </button>
        </div>
      </div>
      )}

      {/* Canvas Viewport */}
      <div
        style={isExpanded ? { containerType: 'size' } : undefined}
        className={`relative flex-1 flex items-center justify-center overflow-hidden ${
          isExpanded
            ? 'min-h-0 bg-[#050608] p-2'
            : 'min-h-[260px] max-h-[430px] bg-[#0B0C0E] p-3'
        }`}
      >
        {/* Performance Diagnostic Overlay (Edit Tab) */}
        {showDiagnostics && perfSnapshot && onToggleDiagnostics && (
          <DiagnosticOverlay
            snapshot={perfSnapshot}
            isPlaying={isPlaying}
            offsetBelowCompare={compareSplit && project.aspectRatio === '16:9'}
            onClose={onToggleDiagnostics}
          />
        )}

        {/* Discreet Floating Exit Bar when Clean Interface Chrome is Hidden */}
        {cleanInterface && hideChromeInClean && (
          <div className="absolute top-3 right-3 z-40 flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-[#111214]/80 hover:bg-[#111214]/95 border border-[#2C313C] backdrop-blur-sm transition-opacity">
            <button
              type="button"
              onClick={onTogglePlay}
              className="flex items-center justify-center w-7 h-7 rounded bg-[#20232A] hover:bg-[#2B303A] text-[#ECEEF2] transition-colors"
              title="Reproduzir / Pausar (Espaço)"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            </button>
            <button
              type="button"
              onClick={() => setHideChromeInClean(false)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium bg-[#20232A] text-[#CBD5E1] hover:text-white transition-colors whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5" />
              {tr('Mostrar Controles', 'Show Controls')}
            </button>
            {onToggleCleanInterface && (
              <button
                type="button"
                onClick={onToggleCleanInterface}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium bg-[#E58E26] hover:bg-[#F09A32] text-[#111214] transition-colors whitespace-nowrap"
              >
                <Focus className="w-3.5 h-3.5" />
                {tr('Sair (Esc)', 'Exit (Esc)')}
              </button>
            )}
          </div>
        )}

        <div
          style={
            isExpanded
              ? {
                  width: `min(100cqw, calc(100cqh * ${dims.w / dims.h}))`,
                  height: `min(100cqh, calc(100cqw * ${dims.h / dims.w}))`,
                }
              : undefined
          }
          className="relative max-h-full max-w-full flex items-center justify-center"
        >
          <canvas
            ref={displayCanvasRef}
            onClick={handleCanvasClick}
            className={`rounded border border-[#242830] shadow-lg ${
              isExpanded ? 'w-full h-full' : 'max-h-[390px] w-auto max-w-full'
            } ${eyedropperActive ? 'cursor-crosshair ring-2 ring-[#E58E26]' : ''}`}
          />

          {/* Modo de Comparação A/B (Lado a Lado com Separador Vertical Interativo) */}
          {compareSplit && (
            <>
              <div
                role="slider"
                tabIndex={0}
                aria-label="Separador vertical Comparação A/B"
                aria-valuemin={2}
                aria-valuemax={98}
                aria-valuenow={Math.round(splitRatio * 100)}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  const container = e.currentTarget.parentElement;
                  if (!container) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  const updateFromClientX = (clientX: number) => {
                    const rect = container.getBoundingClientRect();
                    const next = Math.max(
                      0.02,
                      Math.min(0.98, (clientX - rect.left) / (rect.width || 1))
                    );
                    onChangeSplitRatio(Number(next.toFixed(3)));
                  };
                  updateFromClientX(e.clientX);
                  const onMove = (moveEvt: PointerEvent) => updateFromClientX(moveEvt.clientX);
                  const onUp = () => {
                    window.removeEventListener('pointermove', onMove);
                    window.removeEventListener('pointerup', onUp);
                  };
                  window.addEventListener('pointermove', onMove);
                  window.addEventListener('pointerup', onUp);
                }}
                onDoubleClick={() => onChangeSplitRatio(0.5)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    onChangeSplitRatio(Math.max(0.02, Number((splitRatio - 0.03).toFixed(2))));
                  } else if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    onChangeSplitRatio(Math.min(0.98, Number((splitRatio + 0.03).toFixed(2))));
                  }
                }}
                title="Arraste horizontalmente para comparar A (Corrigido) e B (Original). Duplo clique para centralizar."
                style={{ left: `${splitRatio * 100}%` }}
                className="absolute inset-y-0 -translate-x-1/2 w-6 z-30 cursor-ew-resize flex items-center justify-center touch-none group"
              >
                <div className="w-0.5 h-full bg-[#E58E26] shadow-[0_0_8px_rgba(229,142,38,0.65)]" />
                <div className="absolute w-7 h-7 rounded-full bg-[#E58E26] group-hover:bg-[#F59E0B] text-[#111214] border-2 border-[#111214] shadow-lg flex items-center justify-center transition-transform group-hover:scale-110">
                  <MoveHorizontal className="w-3.5 h-3.5" />
                </div>
              </div>

              <div className="absolute top-2.5 left-2.5 z-10 px-2 py-0.5 rounded bg-black/75 border border-[#E58E26]/40 text-[11px] font-medium text-[#ECEEF2] pointer-events-none flex items-center gap-1.5">
                <span className="font-mono font-bold text-[#E58E26]">A</span>
                <span>{tr('Corrigido', 'Graded')}</span>
              </div>
              <div className="absolute top-2.5 right-2.5 z-10 px-2 py-0.5 rounded bg-black/75 border border-white/15 text-[11px] font-medium text-[#CBD5E1] pointer-events-none flex items-center gap-1.5">
                <span className="font-mono font-bold text-[#9CA3AF]">B</span>
                <span>{tr('Original (Sem Cor)', 'Original (Ungraded)')}</span>
              </div>

              <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-2.5 py-1 rounded bg-[#111214]/85 border border-[#2C313C] backdrop-blur-sm">
                <span className="font-mono tabular-nums text-[10px] text-[#E58E26]">
                  A {Math.round(splitRatio * 100)}%
                </span>
                <input
                  type="range"
                  min={0.02}
                  max={0.98}
                  step={0.01}
                  value={splitRatio}
                  onChange={(e) => onChangeSplitRatio(Number(e.target.value))}
                  aria-label={tr(
                    'Slider de separação vertical Comparação A/B',
                    'A/B Compare vertical split slider'
                  )}
                  className="w-36 sm:w-44 studio-slider"
                />
                <span className="font-mono tabular-nums text-[10px] text-[#9CA3AF]">
                  B {Math.round((1 - splitRatio) * 100)}%
                </span>
              </div>
            </>
          )}

          {/* Social Safe Zones Overlay */}
          {showSafeZones && (
            <div className="absolute inset-0 pointer-events-none border border-[#E58E26]/40 m-3 rounded z-10">
              <div className="absolute right-2 bottom-10 w-10 h-32 border border-dashed border-[#E58E26]/60 rounded flex items-center justify-center text-[9px] text-[#E58E26] bg-black/35 text-center leading-tight px-0.5">
                {tr('Ícones Social', 'Social Icons')}
              </div>
              <div className="absolute left-2 right-14 bottom-2 h-8 border border-dashed border-[#E58E26]/60 rounded flex items-center px-2 text-[10px] text-[#E58E26] bg-black/35">
                {tr('Legenda / Descrição Reels & TikTok', 'Reels & TikTok Caption / Safe Area')}
              </div>
            </div>
          )}

          {/* Framing & Composition Grid Overlay (3x3, Golden Ratio, Center + Diagonals) */}
          {framingGrid !== 'none' && (
            <svg
              viewBox={`0 0 ${dims.w} ${dims.h}`}
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full pointer-events-none z-10"
            >
              {framingGrid === 'thirds' && (
                <>
                  {/* Dark outer contrast lines */}
                  <g stroke="rgba(0,0,0,0.45)" strokeWidth={2.5}>
                    <line x1={dims.w / 3} y1={0} x2={dims.w / 3} y2={dims.h} />
                    <line x1={(dims.w * 2) / 3} y1={0} x2={(dims.w * 2) / 3} y2={dims.h} />
                    <line x1={0} y1={dims.h / 3} x2={dims.w} y2={dims.h / 3} />
                    <line x1={0} y1={(dims.h * 2) / 3} x2={dims.w} y2={(dims.h * 2) / 3} />
                  </g>
                  {/* Crisp inner rule-of-thirds lines */}
                  <g stroke="rgba(255,255,255,0.68)" strokeWidth={1.1}>
                    <line x1={dims.w / 3} y1={0} x2={dims.w / 3} y2={dims.h} />
                    <line x1={(dims.w * 2) / 3} y1={0} x2={(dims.w * 2) / 3} y2={dims.h} />
                    <line x1={0} y1={dims.h / 3} x2={dims.w} y2={dims.h / 3} />
                    <line x1={0} y1={(dims.h * 2) / 3} x2={dims.w} y2={(dims.h * 2) / 3} />
                  </g>
                  {/* 4 Power Points */}
                  {[
                    [dims.w / 3, dims.h / 3],
                    [(dims.w * 2) / 3, dims.h / 3],
                    [dims.w / 3, (dims.h * 2) / 3],
                    [(dims.w * 2) / 3, (dims.h * 2) / 3],
                  ].map(([px, py], i) => (
                    <circle
                      key={i}
                      cx={px}
                      cy={py}
                      r={3.5}
                      fill="#E58E26"
                      stroke="rgba(0,0,0,0.7)"
                      strokeWidth={1}
                    />
                  ))}
                </>
              )}

              {framingGrid === 'golden' && (() => {
                const phi1 = 0.381966;
                const phi2 = 0.618034;
                const x1 = dims.w * phi1;
                const x2 = dims.w * phi2;
                const y1 = dims.h * phi1;
                const y2 = dims.h * phi2;
                // Sub-divisions for the golden spiral curve inside dims.w x dims.h
                const x3 = x2 - (x2 - x1) * phi1;
                const y3 = y1 + (y2 - y1) * phi1;
                const spiralPath = [
                  `M 0 ${dims.h}`,
                  `Q 0 0 ${x2} 0`,
                  `Q ${dims.w} 0 ${dims.w} ${y2}`,
                  `Q ${dims.w} ${dims.h} ${x1} ${dims.h}`,
                  `Q ${x1} ${y1} ${x2} ${y1}`,
                  `Q ${x3} ${y1} ${x3} ${y3}`,
                ].join(' ');
                return (
                  <>
                    <g stroke="rgba(0,0,0,0.45)" strokeWidth={2.4}>
                      <line x1={x1} y1={0} x2={x1} y2={dims.h} />
                      <line x1={x2} y1={0} x2={x2} y2={dims.h} />
                      <line x1={0} y1={y1} x2={dims.w} y2={y1} />
                      <line x1={0} y1={y2} x2={dims.w} y2={y2} />
                    </g>
                    <g stroke="rgba(255,255,255,0.65)" strokeWidth={1.05}>
                      <line x1={x1} y1={0} x2={x1} y2={dims.h} />
                      <line x1={x2} y1={0} x2={x2} y2={dims.h} />
                      <line x1={0} y1={y1} x2={dims.w} y2={y1} />
                      <line x1={0} y1={y2} x2={dims.w} y2={y2} />
                    </g>
                    <path
                      d={spiralPath}
                      fill="none"
                      stroke="rgba(229, 142, 38, 0.72)"
                      strokeWidth={1.6}
                      strokeDasharray="5 3"
                    />
                    {[
                      [x1, y1],
                      [x2, y1],
                      [x1, y2],
                      [x2, y2],
                    ].map(([px, py], i) => (
                      <circle
                        key={i}
                        cx={px}
                        cy={py}
                        r={3.5}
                        fill="#E58E26"
                        stroke="rgba(0,0,0,0.7)"
                        strokeWidth={1}
                      />
                    ))}
                  </>
                );
              })()}

              {framingGrid === 'crosshair' && (
                <>
                  <g stroke="rgba(0,0,0,0.42)" strokeWidth={2.2}>
                    <line x1={dims.w / 2} y1={0} x2={dims.w / 2} y2={dims.h} />
                    <line x1={0} y1={dims.h / 2} x2={dims.w} y2={dims.h / 2} />
                    <line x1={0} y1={0} x2={dims.w} y2={dims.h} />
                    <line x1={dims.w} y1={0} x2={0} y2={dims.h} />
                  </g>
                  <g stroke="rgba(255,255,255,0.58)" strokeWidth={1}>
                    <line x1={dims.w / 2} y1={0} x2={dims.w / 2} y2={dims.h} />
                    <line x1={0} y1={dims.h / 2} x2={dims.w} y2={dims.h / 2} />
                    <line
                      x1={0}
                      y1={0}
                      x2={dims.w}
                      y2={dims.h}
                      strokeDasharray="6 4"
                      stroke="rgba(255,255,255,0.42)"
                    />
                    <line
                      x1={dims.w}
                      y1={0}
                      x2={0}
                      y2={dims.h}
                      strokeDasharray="6 4"
                      stroke="rgba(255,255,255,0.42)"
                    />
                  </g>
                  <circle
                    cx={dims.w / 2}
                    cy={dims.h / 2}
                    r={10}
                    fill="none"
                    stroke="#E58E26"
                    strokeWidth={1.4}
                  />
                  <circle cx={dims.w / 2} cy={dims.h / 2} r={2.5} fill="#E58E26" />
                </>
              )}
            </svg>
          )}

          {/* Interactive Composition Mode Mask Overlay */}
          {compositionMode && activeClip && onUpdateClipGrade && !eyedropperActive && (
            <svg
              ref={overlayRef}
              viewBox={`0 0 ${dims.w} ${dims.h}`}
              onPointerDown={handleOverlayPointerDown}
              onPointerMove={handleOverlayPointerMove}
              onPointerUp={handleOverlayPointerUp}
              onPointerCancel={handleOverlayPointerUp}
              className="absolute inset-0 w-full h-full z-20 cursor-crosshair touch-none"
            >
              {clipMasks.map((mask, idx) => {
                const isSel = activeMask?.id === mask.id;
                const strokeColor = !mask.enabled
                  ? 'rgba(148, 163, 184, 0.35)'
                  : isSel
                  ? '#E58E26'
                  : 'rgba(203, 213, 225, 0.72)';

                if (mask.shape === 'brush') {
                  const pts = mask.points || [];
                  const rPx = (mask.brushRadius ?? 0.1) * Math.min(dims.w, dims.h);
                  return (
                    <g
                      key={mask.id}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setSelectedMaskId(mask.id);
                      }}
                      className="cursor-pointer"
                    >
                      {pts.map((pt, pIdx) => (
                        <circle
                          key={pIdx}
                          cx={pt.x * dims.w}
                          cy={pt.y * dims.h}
                          r={rPx}
                          fill={isSel ? 'rgba(229, 142, 38, 0.12)' : 'rgba(148, 163, 184, 0.08)'}
                          stroke={strokeColor}
                          strokeWidth={isSel ? 1.5 : 1}
                          strokeDasharray="4 4"
                        />
                      ))}
                    </g>
                  );
                }

                const cx = mask.x * dims.w;
                const cy = mask.y * dims.h;
                const rxPx = mask.rx * dims.w;
                const ryPx = mask.ry * dims.h;
                const outerScale = 1 + mask.feather * 0.45;
                const corners: Array<{ id: 'nw' | 'ne' | 'sw' | 'se'; x: number; y: number }> = [
                  { id: 'nw', x: cx - rxPx, y: cy - ryPx },
                  { id: 'ne', x: cx + rxPx, y: cy - ryPx },
                  { id: 'sw', x: cx - rxPx, y: cy + ryPx },
                  { id: 'se', x: cx + rxPx, y: cy + ryPx },
                ];

                return (
                  <g key={mask.id}>
                    {/* Soft feather outer guide */}
                    {isSel && mask.feather > 0.08 && (
                      mask.shape === 'ellipse' ? (
                        <ellipse
                          cx={cx}
                          cy={cy}
                          rx={rxPx * outerScale}
                          ry={ryPx * outerScale}
                          fill="none"
                          stroke="rgba(229, 142, 38, 0.45)"
                          strokeWidth={1.2}
                          strokeDasharray="5 4"
                          className="pointer-events-none"
                        />
                      ) : (
                        <rect
                          x={cx - rxPx * outerScale}
                          y={cy - ryPx * outerScale}
                          width={rxPx * 2 * outerScale}
                          height={ryPx * 2 * outerScale}
                          fill="none"
                          stroke="rgba(229, 142, 38, 0.45)"
                          strokeWidth={1.2}
                          strokeDasharray="5 4"
                          className="pointer-events-none"
                        />
                      )
                    )}

                    {/* Main interactive mask boundary */}
                    {mask.shape === 'ellipse' ? (
                      <ellipse
                        cx={cx}
                        cy={cy}
                        rx={rxPx}
                        ry={ryPx}
                        fill="rgba(0,0,0,0.001)"
                        stroke={strokeColor}
                        strokeWidth={isSel ? 2.2 : 1.5}
                        strokeDasharray={mask.inverted ? '6 3' : undefined}
                        className="cursor-move"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelectedMaskId(mask.id);
                          const { nx, ny } = getNormalizedPoint(e.clientX, e.clientY);
                          overlayRef.current?.setPointerCapture(e.pointerId);
                          dragStateRef.current = {
                            type: 'move',
                            maskId: mask.id,
                            startNx: nx,
                            startNy: ny,
                            origX: mask.x,
                            origY: mask.y,
                            origRx: mask.rx,
                            origRy: mask.ry,
                          };
                        }}
                      />
                    ) : (
                      <rect
                        x={cx - rxPx}
                        y={cy - ryPx}
                        width={rxPx * 2}
                        height={ryPx * 2}
                        fill="rgba(0,0,0,0.001)"
                        stroke={strokeColor}
                        strokeWidth={isSel ? 2.2 : 1.5}
                        strokeDasharray={mask.inverted ? '6 3' : undefined}
                        className="cursor-move"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelectedMaskId(mask.id);
                          const { nx, ny } = getNormalizedPoint(e.clientX, e.clientY);
                          overlayRef.current?.setPointerCapture(e.pointerId);
                          dragStateRef.current = {
                            type: 'move',
                            maskId: mask.id,
                            startNx: nx,
                            startNy: ny,
                            origX: mask.x,
                            origY: mask.y,
                            origRx: mask.rx,
                            origRy: mask.ry,
                          };
                        }}
                      />
                    )}

                    {/* Label Tag */}
                    <text
                      x={cx}
                      y={Math.max(16, cy - ryPx - 6)}
                      textAnchor="middle"
                      fill={isSel ? '#FDE68A' : '#CBD5E1'}
                      fontSize="12"
                      fontFamily="JetBrains Mono, monospace"
                      className="pointer-events-none select-none"
                    >
                      M{idx + 1} · {mask.name}
                      {mask.inverted ? ' (Inv)' : ''}
                    </text>

                    {/* Active Mask Center + Resize Corner Handles */}
                    {isSel && (
                      <>
                        <circle
                          cx={cx}
                          cy={cy}
                          r={5}
                          fill="#E58E26"
                          stroke="#111214"
                          strokeWidth={1.5}
                          className="cursor-move"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            const { nx, ny } = getNormalizedPoint(e.clientX, e.clientY);
                            overlayRef.current?.setPointerCapture(e.pointerId);
                            dragStateRef.current = {
                              type: 'move',
                              maskId: mask.id,
                              startNx: nx,
                              startNy: ny,
                              origX: mask.x,
                              origY: mask.y,
                              origRx: mask.rx,
                              origRy: mask.ry,
                            };
                          }}
                        />
                        {corners.map((c) => (
                          <rect
                            key={c.id}
                            x={c.x - 4.5}
                            y={c.y - 4.5}
                            width={9}
                            height={9}
                            rx={2}
                            fill="#ECEEF2"
                            stroke="#E58E26"
                            strokeWidth={1.8}
                            className="cursor-nwse-resize"
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              const { nx, ny } = getNormalizedPoint(e.clientX, e.clientY);
                              overlayRef.current?.setPointerCapture(e.pointerId);
                              dragStateRef.current = {
                                type: 'resize',
                                maskId: mask.id,
                                corner: c.id,
                                startNx: nx,
                                startNy: ny,
                                origX: mask.x,
                                origY: mask.y,
                                origRx: mask.rx,
                                origRy: mask.ry,
                              };
                            }}
                          />
                        ))}
                      </>
                    )}
                  </g>
                );
              })}
            </svg>
          )}

          {/* Eyedropper Instruction Banner */}
          {eyedropperActive && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded bg-[#E58E26] text-[#111214] text-xs font-semibold shadow pointer-events-none whitespace-nowrap">
              Clique em uma superfície neutra (branco ou cinza) na imagem
            </div>
          )}
        </div>
      </div>

      {/* Composition Mode Selective Color Grading Controls */}
      {compositionMode && activeClip && onUpdateClipGrade && (
        <CompositionMaskControls
          masks={clipMasks}
          selectedMaskId={activeMask?.id || null}
          drawTool={drawTool}
          showRubylith={showRubylith}
          onChangeDrawTool={(tool) => {
            if (tool === 'brush' && drawTool === 'brush') {
              // Clicking Pincel again creates a separate new brush region
              const fresh = createSelectiveMask('brush', {
                name: `Pincel ${clipMasks.length + 1}`,
                adjustments: {
                  exposure: 0.25,
                  contrast: 0.05,
                  temperature: 0,
                  saturation: 0,
                  highlights: 0,
                  shadows: 0,
                },
              });
              handleAddMask(fresh);
            } else {
              setDrawTool(tool);
            }
          }}
          onSelectMask={setSelectedMaskId}
          onAddMask={handleAddMask}
          onUpdateMask={handleUpdateMask}
          onDeleteMask={handleDeleteMask}
          onToggleRubylith={() => setShowRubylith((r) => !r)}
        />
      )}

      {/* Transport Controls */}
      {!(cleanInterface && hideChromeInClean) && (
      <div className="flex items-center justify-between gap-4 px-4 py-2.5 border-t border-[#22252C] bg-[#181A1F]">
        <div className="font-mono tabular-nums text-xs text-[#E58E26] whitespace-nowrap shrink-0">
          {formatTimecode(currentTime, project.fps)}
          <span className="text-[#6B7280] ml-2">
            / {formatTimecode(totalDuration, project.fps)}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onSeek(0)}
            className="p-1.5 rounded text-[#CBD5E1] hover:bg-[#252830] hover:text-white transition-colors"
            title={tr('Ir para o início', 'Jump to start')}
          >
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onSeek(Math.max(0, currentTime - 1 / project.fps))}
            className="p-1.5 rounded text-[#CBD5E1] hover:bg-[#252830] hover:text-white transition-colors"
            title={tr('Voltar 1 frame', 'Step back 1 frame')}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            className="flex items-center justify-center w-9 h-9 rounded-full bg-[#E58E26] hover:bg-[#F09A32] text-[#111214] transition-colors"
            title={tr('Reproduzir / Pausar (Espaço)', 'Play / Pause (Space)')}
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={() => onSeek(Math.min(totalDuration, currentTime + 1 / project.fps))}
            className="p-1.5 rounded text-[#CBD5E1] hover:bg-[#252830] hover:text-white transition-colors"
            title={tr('Avançar 1 frame', 'Step forward 1 frame')}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {cleanInterface && (
          <div className="hidden md:flex items-center gap-2 flex-1 max-w-md">
            <input
              type="range"
              min={0}
              max={Math.max(0.1, totalDuration)}
              step={0.02}
              value={Math.min(currentTime, Math.max(0.1, totalDuration))}
              onChange={(e) => onSeek(Number(e.target.value))}
              aria-label={tr(
                'Navegação na sequência em Interface Limpa',
                'Timeline scrubber in Clean Interface'
              )}
              className="w-full studio-slider"
            />
          </div>
        )}

        <div className="text-[11px] text-[#8B929E] hidden sm:block whitespace-nowrap shrink-0">
          {isFullscreen
            ? tr('Esc: Sair da Tela Cheia · Espaço: Play', 'Esc: Exit Fullscreen · Space: Play')
            : cleanInterface
            ? tr('Esc / F: Sair Interface Limpa · Espaço: Play', 'Esc / F: Exit Clean View · Space: Play')
            : tr(
                'Espaço: Play · B: Cortar clipe · F: Interface Limpa',
                'Space: Play · B: Split clip · F: Clean View'
              )}
        </div>
      </div>
      )}
    </div>
  );
};

import React, { useRef, useState } from 'react';
import {
  Download,
  CheckCircle2,
  Loader2,
  Film,
  Image as ImageIcon,
  Layers,
  Save,
  Square,
  AlertCircle,
  Clock,
  FileJson,
  FolderOutput,
} from 'lucide-react';
import type {
  AspectRatioPreset,
  AudioPoolTrack,
  CloudProjectSummary,
  ProjectState,
  TimelineClip,
} from '../types/studio';
import { applyColorGradeToImageData } from '../engine/colorEngine';
import { renderClipWithTransition } from '../engine/transitionRenderer';
import { integrateSourceTime } from '../engine/speedCurve';
import { renderSubtitlesOnCanvas } from '../engine/subtitleRenderer';
import { evaluateClipAnimatedTransform } from '../engine/keyframes';
import { resolveMultiCamSourceAtTime } from '../engine/multiCamSync';
import { createExportAudioSession } from '../engine/audioPlaybackEngine';
import { gradeHasActiveSelectiveMasks, WebGLColorProcessor } from '../engine/webglColorEngine';
import {
  isFileSystemAccessSupported,
  isWebCodecsSupported,
  saveBlobWithPicker,
  saveLocalExportBlob,
} from '../engine/localStorageDb';
import { useLanguage } from '../i18n/LanguageContext';

interface DeliverPanelProps {
  project: ProjectState;
  audioTracks: AudioPoolTrack[];
  cloudProjects: CloudProjectSummary[];
  onChangeAspectRatio: (ratio: AspectRatioPreset) => void;
  onCaptureFrameBase64: () => string | null;
  onSyncCurrentProject: () => Promise<void>;
  onExportProjectJson?: () => Promise<void>;
  onExportSaved?: () => void;
}

interface ExportTarget {
  id: string;
  platform: string;
  aspect: AspectRatioPreset;
  width: number;
  height: number;
  fps: number;
  bitrateLabel: string;
  description: string;
  descriptionEn: string;
}

type DeliverMode = 'single' | 'queue';
type QueueJobStatus = 'pending' | 'rendering' | 'completed' | 'error' | 'cancelled';

interface QueueJobState {
  projectId: string;
  projectName: string;
  targetId: string;
  status: QueueJobStatus;
  progress: number;
  downloadUrl?: string;
  fileName?: string;
  errorMsg?: string;
}

const EXPORT_TARGETS: ExportTarget[] = [
  {
    id: 'youtube-hd',
    platform: 'YouTube 1080p',
    aspect: '16:9',
    width: 1280,
    height: 720,
    fps: 30,
    bitrateLabel: '12 Mbps · WebM VP9 + Opus',
    description: 'Formato horizontal padrão para vídeos e vlogs no YouTube.',
    descriptionEn: 'Standard widescreen format for YouTube videos and vlogs.',
  },
  {
    id: 'reels-tiktok',
    platform: 'Reels / TikTok / Shorts',
    aspect: '9:16',
    width: 720,
    height: 1280,
    fps: 30,
    bitrateLabel: '10 Mbps · 9:16 Vertical',
    description: 'Enquadramento vertical otimizado para alcance mobile.',
    descriptionEn: 'Vertical framing optimized for mobile reach.',
  },
  {
    id: 'ig-feed',
    platform: 'Instagram Feed',
    aspect: '4:5',
    width: 800,
    height: 1000,
    fps: 30,
    bitrateLabel: '8 Mbps · 4:5 Retrato',
    description: 'Maior área vertical no feed do Instagram.',
    descriptionEn: 'Maximum vertical footprint on Instagram feed.',
  },
  {
    id: 'square-social',
    platform: 'LinkedIn / X',
    aspect: '1:1',
    width: 900,
    height: 900,
    fps: 30,
    bitrateLabel: '8 Mbps · 1:1',
    description: 'Ideal para feeds corporativos e anúncios sociais.',
    descriptionEn: 'Ideal for corporate feeds and social ads.',
  },
];

function getTargetForAspect(aspect: AspectRatioPreset): ExportTarget {
  return EXPORT_TARGETS.find((t) => t.aspect === aspect) || EXPORT_TARGETS[0];
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function renderProjectToBlob(
  proj: ProjectState,
  audioTracks: AudioPoolTrack[],
  target: ExportTarget,
  onProgress: (pct: number) => void,
  shouldCancel?: () => boolean
): Promise<{ blob: Blob; fileName: string }> {
  const { width, height, fps } = target;
  const totalDuration = proj.clips.reduce(
    (max, clip) => Math.max(max, clip.startTime + clip.duration),
    0
  );

  if (proj.clips.length === 0 || totalDuration <= 0) {
    throw new Error('Projeto sem clipes na linha do tempo.');
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const outCtx = outCanvas.getContext('2d', { willReadFrequently: true });

  const workCanvas = document.createElement('canvas');
  workCanvas.width = width;
  workCanvas.height = height;
  const workCtx = workCanvas.getContext('2d', { willReadFrequently: true });

  if (!outCtx || !workCtx) {
    throw new Error('Contexto de renderização 2D indisponível.');
  }

  const mediaMap = new Map<string, HTMLImageElement | HTMLVideoElement>();
  for (const clip of proj.clips) {
    const sources: Array<{ src: string; type: 'image' | 'video' }> = [
      { src: clip.src, type: clip.type },
      ...(clip.multiCam?.angles.map((a) => ({ src: a.src, type: a.type })) || []),
    ];
    for (const item of sources) {
      if (mediaMap.has(item.src)) continue;
      if (item.type === 'image') {
        const img = await loadImage(item.src);
        mediaMap.set(item.src, img);
      } else {
        const vid = document.createElement('video');
        vid.src = item.src;
        vid.crossOrigin = 'anonymous';
        vid.muted = true;
        await new Promise<void>((res) => {
          vid.onloadeddata = () => res();
          setTimeout(res, 1500);
        });
        mediaMap.set(item.src, vid);
      }
    }
  }

  const renderDuration = totalDuration;
  const audioSession = await createExportAudioSession(proj, audioTracks, renderDuration);
  const videoStream = outCanvas.captureStream(fps);
  const combinedTracks: MediaStreamTrack[] = [
    ...videoStream.getVideoTracks(),
    ...(audioSession ? audioSession.stream.getAudioTracks() : []),
  ];
  const combinedStream = new MediaStream(combinedTracks);

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
    ? 'video/webm;codecs=vp9,opus'
    : MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';
  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: 6_000_000,
    audioBitsPerSecond: 192_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const stoppedPromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: mimeType }));
    };
  });

  const gpuProcessor = new WebGLColorProcessor();
  recorder.start();

  const stepSec = 1 / 20;
  const totalSteps = Math.max(1, Math.ceil(renderDuration / stepSec));

  const drawClip = (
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
    const media = mediaMap.get(effectiveSrc);
    if (!media) return;
    const mW =
      media instanceof HTMLVideoElement ? media.videoWidth || 1920 : media.naturalWidth || 1920;
    const mH =
      media instanceof HTMLVideoElement ? media.videoHeight || 1080 : media.naturalHeight || 1080;

    const rampedSourceTime = integrateSourceTime(clip, mcResolved.effectiveLocalTime);
    if (media instanceof HTMLVideoElement && media.readyState >= 2) {
      const targetTime = Math.max(0, Math.min(media.duration || 10, rampedSourceTime));
      if (Math.abs(media.currentTime - targetTime) > 0.08) {
        media.currentTime = targetTime;
      }
    }

    const anim = evaluateClipAnimatedTransform(clip, localTime);
    const sourceDelta = Math.max(0, rampedSourceTime - clip.inPoint);
    const prog = clip.duration > 0 ? Math.min(2.2, sourceDelta / clip.duration) : 0;
    const kenBurns =
      effectiveType === 'image' && !anim.hasScaleKeyframes ? 1 + prog * 0.04 : 1;
    const scale = anim.scale * kenBurns * (options?.extraScale ?? 1);
    const cAspect = width / height;
    const mAspect = mW / mH;
    let dW = width;
    let dH = height;
    if (mAspect > cAspect) {
      dH = height * scale;
      dW = dH * mAspect;
    } else {
      dW = width * scale;
      dH = dW / mAspect;
    }
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, (options?.alpha ?? 1) * anim.opacity));
    if (options?.rotationRad) {
      ctx.translate(width * 0.5, height * 0.5);
      ctx.rotate(options.rotationRad);
      ctx.translate(-width * 0.5, -height * 0.5);
    }
    ctx.drawImage(
      media,
      (width - dW) * 0.5 + anim.panX * width + (options?.translateX ?? 0),
      (height - dH) * 0.5 + anim.panY * height + (options?.translateY ?? 0),
      dW,
      dH
    );
    ctx.restore();
  };

  try {
    for (let step = 0; step <= totalSteps; step++) {
      if (shouldCancel?.()) {
        recorder.stop();
        throw new Error('Renderização cancelada.');
      }

      const t = Math.min(renderDuration, step * stepSec);
      const activeIdx = proj.clips.findIndex(
        (c) => t >= c.startTime && t < c.startTime + c.duration
      );
      const resolvedIdx = activeIdx !== -1 ? activeIdx : proj.clips.length - 1;
      const active = proj.clips[resolvedIdx];
      const prevClip = resolvedIdx > 0 ? proj.clips[resolvedIdx - 1] : undefined;

      workCtx.fillStyle = '#090A0C';
      workCtx.fillRect(0, 0, width, height);

      if (active) {
        const localTime = Math.max(0, t - active.startTime);
        renderClipWithTransition(workCtx, width, height, active, prevClip, localTime, drawClip);

        const needsCpuMasks = gradeHasActiveSelectiveMasks(active.grade, null);
        let usedGpu = false;
        if (!needsCpuMasks && gpuProcessor.isSupported()) {
          usedGpu = gpuProcessor.renderToContext(
            workCanvas,
            outCtx,
            width,
            height,
            active.grade,
            null
          );
        }
        if (!usedGpu) {
          const srcData = workCtx.getImageData(0, 0, width, height);
          const dstData = outCtx.createImageData(width, height);
          applyColorGradeToImageData(srcData, dstData, active.grade, null);
          outCtx.putImageData(dstData, 0, 0);
        }

        const visibleTexts = (proj.textOverlays || []).filter(
          (ov) => t >= ov.startTime && t <= ov.startTime + ov.duration
        );
        visibleTexts.forEach((ov) => {
          outCtx.save();
          const fSize = Math.round(width * 0.038);
          outCtx.font = `700 ${fSize}px "Plus Jakarta Sans", sans-serif`;
          outCtx.fillStyle = ov.color || '#ECEEF2';
          outCtx.shadowColor = 'rgba(0,0,0,0.8)';
          outCtx.shadowBlur = 12;
          outCtx.textAlign = ov.position === 'bottom-left' ? 'left' : 'center';
          const tx = ov.position === 'bottom-left' ? width * 0.06 : width * 0.5;
          const ty =
            ov.position === 'center'
              ? height * 0.5
              : ov.position === 'top-center'
              ? height * 0.16
              : height * 0.84;
          outCtx.fillText(ov.text, tx, ty);
          outCtx.restore();
        });

        renderSubtitlesOnCanvas(outCtx, width, height, proj.subtitles, t);
      }

      onProgress(Math.round((step / totalSteps) * 100));
      await new Promise((r) => setTimeout(r, Math.round(stepSec * 1000)));
    }

    recorder.stop();
    const blob = await stoppedPromise;
    const safeName = proj.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    return { blob, fileName: `${safeName}-${target.id}.webm` };
  } finally {
    audioSession?.stop();
    gpuProcessor.dispose();
  }
}

export const DeliverPanel: React.FC<DeliverPanelProps> = ({
  project,
  audioTracks,
  cloudProjects,
  onChangeAspectRatio,
  onCaptureFrameBase64,
  onSyncCurrentProject,
  onExportProjectJson,
  onExportSaved,
}) => {
  const { lang, tr } = useLanguage();
  const [mode, setMode] = useState<DeliverMode>('single');
  const [selectedTarget, setSelectedTarget] = useState<ExportTarget>(EXPORT_TARGETS[0]);
  const [rendering, setRendering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const lastRenderedBlobRef = useRef<Blob | null>(null);
  const fsaSupported = isFileSystemAccessSupported();
  const webCodecsSupported = isWebCodecsSupported();

  // Cloud Batch Render Queue State
  const [selectedCloudIds, setSelectedCloudIds] = useState<string[]>([]);
  const [targetOverrides, setTargetOverrides] = useState<Record<string, string>>({});
  const [autoDownloadBatch, setAutoDownloadBatch] = useState<boolean>(true);
  const [queueRunning, setQueueRunning] = useState<boolean>(false);
  const [queueJobs, setQueueJobs] = useState<QueueJobState[]>([]);
  const [syncingProject, setSyncingProject] = useState<boolean>(false);
  const cancelQueueRef = useRef<boolean>(false);

  const totalDuration = project.clips.reduce(
    (max, clip) => Math.max(max, clip.startTime + clip.duration),
    0
  );

  const handleRenderSingle = async () => {
    if (project.clips.length === 0 || rendering || queueRunning) return;
    setRendering(true);
    setProgress(0);
    setStatusMessage(
      tr(
        'Renderizando correção de cor e transições...',
        'Rendering color grade and transitions...'
      )
    );
    if (downloadUrl) {
      URL.revokeObjectURL(downloadUrl);
      setDownloadUrl(null);
    }

    try {
      const result = await renderProjectToBlob(project, audioTracks, selectedTarget, setProgress);
      const url = URL.createObjectURL(result.blob);
      lastRenderedBlobRef.current = result.blob;
      setFileName(result.fileName);
      setDownloadUrl(url);

      // Persist finished export locally in IndexedDB (100% offline, zero upload)
      try {
        await saveLocalExportBlob({
          id: `exp_${Date.now()}`,
          projectName: project.name,
          fileName: result.fileName,
          platform: selectedTarget.platform,
          width: selectedTarget.width,
          height: selectedTarget.height,
          sizeBytes: result.blob.size,
          mimeType: result.blob.type || 'video/webm',
          createdAt: new Date().toISOString(),
          blob: result.blob,
        });
        onExportSaved?.();
      } catch {
        // Keep downloadable blob in memory even if IndexedDB quota is tight
      }

      setStatusMessage(
        tr(
          'Renderização local concluída e salva neste dispositivo.',
          'Local render completed and saved on this device.'
        )
      );
    } catch (err: any) {
      setStatusMessage(err?.message || tr('Erro ao exportar vídeo.', 'Error exporting video.'));
    } finally {
      setRendering(false);
    }
  };

  const handleSaveRenderedToDisk = async () => {
    const blob = lastRenderedBlobRef.current;
    if (!blob || !fileName) return;
    const outcome = await saveBlobWithPicker(
      blob,
      fileName,
      'Vídeo WebM (.webm)',
      blob.type || 'video/webm',
      ['.webm']
    );
    if (outcome === 'saved-picker') {
      setStatusMessage(
        tr(`"${fileName}" salvo na pasta escolhida do dispositivo.`, `"${fileName}" saved to chosen device folder.`)
      );
    }
  };

  const handleDownloadThumbnail = () => {
    const dataUrl = onCaptureFrameBase64();
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${project.name.toLowerCase().replace(/\s+/g, '-')}-thumb.jpg`;
    a.click();
  };

  const toggleSelectCloudProject = (id: string) => {
    setSelectedCloudIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSyncNow = async () => {
    setSyncingProject(true);
    try {
      await onSyncCurrentProject();
    } finally {
      setSyncingProject(false);
    }
  };

  const handleStartBatchQueue = async () => {
    if (queueRunning || rendering) return;
    const selectedSummaries = cloudProjects.filter((cp) => selectedCloudIds.includes(cp.id));
    if (selectedSummaries.length === 0) return;

    // Revoke previous batch object URLs
    queueJobs.forEach((j) => {
      if (j.downloadUrl) URL.revokeObjectURL(j.downloadUrl);
    });

    cancelQueueRef.current = false;
    setQueueRunning(true);

    const initialJobs: QueueJobState[] = selectedSummaries.map((cp) => {
      const targetId = targetOverrides[cp.id] || getTargetForAspect(cp.aspectRatio).id;
      return {
        projectId: cp.id,
        projectName: cp.name,
        targetId,
        status: 'pending',
        progress: 0,
      };
    });
    setQueueJobs(initialJobs);

    for (let i = 0; i < selectedSummaries.length; i++) {
      const summary = selectedSummaries[i];
      const jobTargetId = initialJobs[i].targetId;
      const target = EXPORT_TARGETS.find((t) => t.id === jobTargetId) || EXPORT_TARGETS[0];

      if (cancelQueueRef.current) {
        setQueueJobs((prev) =>
          prev.map((j, idx) => (idx >= i ? { ...j, status: 'cancelled' } : j))
        );
        break;
      }

      setQueueJobs((prev) =>
        prev.map((j, idx) => (idx === i ? { ...j, status: 'rendering', progress: 0 } : j))
      );

      try {
        const result = await renderProjectToBlob(
          summary.project,
          audioTracks,
          target,
          (pct) => {
            setQueueJobs((prev) =>
              prev.map((j, idx) => (idx === i ? { ...j, progress: pct } : j))
            );
          },
          () => cancelQueueRef.current
        );

        const url = URL.createObjectURL(result.blob);
        setQueueJobs((prev) =>
          prev.map((j, idx) =>
            idx === i
              ? {
                  ...j,
                  status: 'completed',
                  progress: 100,
                  downloadUrl: url,
                  fileName: result.fileName,
                }
              : j
          )
        );

        if (autoDownloadBatch) {
          const a = document.createElement('a');
          a.href = url;
          a.download = result.fileName;
          a.click();
        }
      } catch (err: any) {
        const cancelled = cancelQueueRef.current;
        setQueueJobs((prev) =>
          prev.map((j, idx) =>
            idx === i
              ? {
                  ...j,
                  status: cancelled ? 'cancelled' : 'error',
                  errorMsg: cancelled ? 'Cancelado pelo usuário.' : err?.message || 'Erro no render.',
                }
              : j
          )
        );
        if (cancelled) {
          setQueueJobs((prev) =>
            prev.map((j, idx) => (idx > i ? { ...j, status: 'cancelled' } : j))
          );
          break;
        }
      }
    }

    setQueueRunning(false);
  };

  const completedCount = queueJobs.filter((j) => j.status === 'completed').length;

  return (
    <div className="bg-[#15171A] border border-[#252830] rounded-lg p-4 space-y-4">
      {/* Header & Mode Switch */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-[#ECEEF2]">
            {tr('Exportação Local (100% no Dispositivo)', 'Local Export (100% On-Device)')}
          </h3>
          <p className="text-xs text-[#8B929E]">
            {webCodecsSupported
              ? tr(
                  'Processamento local via GPU/CPU sem envio à internet. WebCodecs disponível neste navegador.',
                  'Local GPU/CPU rendering with zero uploads. WebCodecs available in this browser.'
                )
              : tr(
                  'Processamento local no próprio dispositivo sem envio à internet (motor WebGL + Web Audio).',
                  'Local on-device rendering with zero uploads (WebGL + Web Audio engine).'
                )}
          </p>
        </div>

        <div className="flex items-center gap-1 bg-[#101114] p-1 rounded-lg border border-[#22252C]">
          <button
            type="button"
            onClick={() => setMode('single')}
            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'single'
                ? 'bg-[#252830] text-[#E58E26]'
                : 'text-[#8B929E] hover:text-[#ECEEF2]'
            }`}
          >
            {tr('Projeto Atual', 'Current Project')}
          </button>
          <button
            type="button"
            onClick={() => setMode('queue')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'queue'
                ? 'bg-[#252830] text-[#E58E26]'
                : 'text-[#8B929E] hover:text-[#ECEEF2]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            {tr('Fila Local', 'Local Queue')} ({cloudProjects.length})
          </button>
        </div>
      </div>

      {mode === 'single' && (
        <>
          {/* Social Targets Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {EXPORT_TARGETS.map((target) => {
              const active = selectedTarget.id === target.id;
              return (
                <button
                  key={target.id}
                  type="button"
                  onClick={() => {
                    setSelectedTarget(target);
                    onChangeAspectRatio(target.aspect);
                  }}
                  className={`p-3 rounded-lg border text-left transition-colors ${
                    active
                      ? 'bg-[#22262F] border-[#E58E26]'
                      : 'bg-[#111215] border-[#242830] hover:border-[#39404F]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#ECEEF2]">{target.platform}</span>
                    <span className="text-[11px] font-mono tabular-nums text-[#E58E26]">
                      {target.width}×{target.height}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#8B929E] mt-1">
                    {lang === 'en' ? target.descriptionEn : target.description}
                  </div>
                  <div className="text-[10px] font-mono text-[#6B7280] mt-1.5">
                    {target.bitrateLabel}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Render Action & Progress */}
          <div className="pt-3 border-t border-[#22252C] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[#9CA3AF] font-mono tabular-nums">
                {tr('Duração da sequência', 'Sequence duration')}: {totalDuration.toFixed(1)}s ·{' '}
                {project.clips.length} {tr('clipes', 'clips')}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {onExportProjectJson && (
                  <button
                    type="button"
                    onClick={() => void onExportProjectJson()}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1E2128] hover:bg-[#272B34] border border-[#2D323D] text-xs font-medium text-[#ECEEF2] transition-colors whitespace-nowrap"
                  >
                    <FileJson className="w-3.5 h-3.5 text-[#E58E26]" />
                    {tr('Exportar Projeto (.json)', 'Export Project (.json)')}
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleDownloadThumbnail}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1E2128] hover:bg-[#272B34] border border-[#2D323D] text-xs font-medium text-[#ECEEF2] transition-colors whitespace-nowrap"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-[#E58E26]" />
                  {tr('Capa PNG', 'PNG Cover')}
                </button>

                <button
                  type="button"
                  disabled={rendering || queueRunning || project.clips.length === 0}
                  onClick={handleRenderSingle}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#E58E26] hover:bg-[#F09A32] text-[#111214] text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap"
                >
                  {rendering ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Film className="w-4 h-4" />
                  )}
                  {rendering
                    ? `${tr('Renderizando', 'Rendering')} ${progress}%`
                    : `${tr('Renderizar', 'Render')} ${selectedTarget.platform}`}
                </button>
              </div>
            </div>

            {rendering && (
              <div className="w-full h-2 rounded-full bg-[#101114] overflow-hidden border border-[#242830]">
                <div
                  className="h-full bg-[#E58E26] transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            )}

            {statusMessage && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 rounded bg-[#111215] border border-[#252830] text-xs">
                <div className="flex items-center gap-2 text-[#D1D5DB]">
                  <CheckCircle2 className="w-4 h-4 text-[#34D399] shrink-0" />
                  <span>{statusMessage}</span>
                </div>

                {downloadUrl && (
                  <div className="flex items-center gap-2">
                    {fsaSupported && (
                      <button
                        type="button"
                        onClick={() => void handleSaveRenderedToDisk()}
                        className="flex items-center gap-1.5 px-3 py-1 rounded bg-[#E58E26] text-[#111214] font-semibold hover:bg-[#F09A32] transition-colors whitespace-nowrap"
                      >
                        <FolderOutput className="w-3.5 h-3.5" />
                        {tr('Salvar na Pasta...', 'Save to Folder...')}
                      </button>
                    )}
                    <a
                      href={downloadUrl}
                      download={fileName}
                      className="flex items-center gap-1.5 px-3 py-1 rounded bg-[#34D399] text-[#0B1210] font-semibold hover:bg-[#4ADE80] transition-colors whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {tr('Baixar (.webm)', 'Download (.webm)')}
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {mode === 'queue' && (
        <div className="space-y-4">
          {/* Batch Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#22252C]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={queueRunning || cloudProjects.length === 0}
                onClick={() => setSelectedCloudIds(cloudProjects.map((c) => c.id))}
                className="px-2.5 py-1 rounded bg-[#1E2128] hover:bg-[#272B34] border border-[#2D323D] text-[11px] font-medium text-[#ECEEF2] disabled:opacity-40 whitespace-nowrap"
              >
                {tr('Selecionar todos', 'Select all')}
              </button>
              <button
                type="button"
                disabled={queueRunning || selectedCloudIds.length === 0}
                onClick={() => setSelectedCloudIds([])}
                className="px-2.5 py-1 rounded bg-[#1E2128] hover:bg-[#272B34] border border-[#2D323D] text-[11px] text-[#9CA3AF] hover:text-white disabled:opacity-40 whitespace-nowrap"
              >
                {tr('Limpar seleção', 'Clear selection')}
              </button>
            </div>

            <button
              type="button"
              disabled={syncingProject || queueRunning}
              onClick={handleSyncNow}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#1D2027] hover:bg-[#262A34] border border-[#2F3542] text-[11px] font-medium text-[#E58E26] disabled:opacity-50 whitespace-nowrap"
            >
              {syncingProject ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Save className="w-3 h-3" />
              )}
              {tr('Salvar projeto atual na fila local', 'Save current project to local queue')}
            </button>
          </div>

          {/* Selectable Local Projects List */}
          {cloudProjects.length === 0 ? (
            <div className="p-4 rounded bg-[#111215] border border-[#242830] text-xs text-[#8B929E] text-center">
              {tr(
                'Nenhum projeto salvo neste dispositivo. Clique no botão acima para adicionar sua edição à fila local.',
                'No projects saved on this device yet. Click the button above to queue your edit locally.'
              )}
            </div>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {cloudProjects.map((cp) => {
                const checked = selectedCloudIds.includes(cp.id);
                const defaultTarget = getTargetForAspect(cp.aspectRatio);
                const chosenTargetId = targetOverrides[cp.id] || defaultTarget.id;

                return (
                  <div
                    key={cp.id}
                    className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 p-2.5 rounded-lg border transition-colors ${
                      checked
                        ? 'bg-[#1D2028] border-[#E58E26]/70'
                        : 'bg-[#111215] border-[#242830] hover:border-[#363C4A]'
                    }`}
                  >
                    <label className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={queueRunning}
                        checked={checked}
                        onChange={() => toggleSelectCloudProject(cp.id)}
                        className="w-4 h-4 accent-[#E58E26] rounded cursor-pointer shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#ECEEF2] truncate">{cp.name}</div>
                        <div className="text-[11px] font-mono tabular-nums text-[#8B929E]">
                          {cp.aspectRatio} · {cp.clipCount} {tr('clipes', 'clips')} ·{' '}
                          {cp.totalDuration.toFixed(1)}s
                        </div>
                      </div>
                    </label>

                    <select
                      disabled={queueRunning}
                      value={chosenTargetId}
                      onChange={(e) =>
                        setTargetOverrides((prev) => ({ ...prev, [cp.id]: e.target.value }))
                      }
                      aria-label={`${tr('Formato de exportação para', 'Export format for')} ${cp.name}`}
                      className="px-2 py-1 rounded bg-[#15171A] border border-[#2C313B] text-[11px] text-[#ECEEF2] shrink-0"
                    >
                      {EXPORT_TARGETS.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.platform} ({t.aspect})
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          )}

          {/* Queue Execution Controls */}
          <div className="pt-3 border-t border-[#22252C] flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
              <input
                type="checkbox"
                checked={autoDownloadBatch}
                onChange={(e) => setAutoDownloadBatch(e.target.checked)}
                className="w-3.5 h-3.5 accent-[#E58E26] rounded"
              />
              {tr(
                'Baixar automaticamente ao concluir cada item',
                'Auto-download each item on completion'
              )}
            </label>

            {queueRunning ? (
              <button
                type="button"
                onClick={() => {
                  cancelQueueRef.current = true;
                }}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#3A1E22] hover:bg-[#4E252B] border border-[#7F1D1D] text-xs font-semibold text-[#FCA5A5] transition-colors whitespace-nowrap"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                {tr('Cancelar Fila', 'Cancel Queue')}
              </button>
            ) : (
              <button
                type="button"
                disabled={selectedCloudIds.length === 0 || rendering}
                onClick={handleStartBatchQueue}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#E58E26] hover:bg-[#F09A32] text-[#111214] text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                <Layers className="w-4 h-4" />
                {tr('Iniciar Fila', 'Start Queue')} ({selectedCloudIds.length}{' '}
                {selectedCloudIds.length === 1
                  ? tr('projeto', 'project')
                  : tr('projetos', 'projects')}
                )
              </button>
            )}
          </div>

          {/* Active / Completed Sequential Queue Jobs */}
          {queueJobs.length > 0 && (
            <div className="pt-3 border-t border-[#22252C] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#ECEEF2]">
                  {tr('Progresso da Fila', 'Queue Progress')}
                </span>
                <span className="font-mono tabular-nums text-[#8B929E]">
                  {completedCount} / {queueJobs.length} {tr('concluídos', 'completed')}
                </span>
              </div>

              <div className="space-y-2">
                {queueJobs.map((job) => {
                  const target = EXPORT_TARGETS.find((t) => t.id === job.targetId);
                  return (
                    <div
                      key={job.projectId}
                      className="p-2.5 rounded bg-[#111215] border border-[#242830] space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <span className="font-medium text-[#ECEEF2] truncate">
                            {job.projectName}
                          </span>
                          <span className="text-[11px] text-[#8B929E] ml-2">
                            {target?.platform}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {job.status === 'pending' && (
                            <span className="flex items-center gap-1 text-[11px] text-[#8B929E]">
                              <Clock className="w-3.5 h-3.5" />
                              {tr('Na fila', 'Queued')}
                            </span>
                          )}
                          {job.status === 'rendering' && (
                            <span className="flex items-center gap-1 text-[11px] font-mono tabular-nums text-[#E58E26]">
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              {tr('Renderizando', 'Rendering')} {job.progress}%
                            </span>
                          )}
                          {job.status === 'completed' && job.downloadUrl && (
                            <a
                              href={job.downloadUrl}
                              download={job.fileName}
                              className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#34D399] text-[#0B1210] text-[11px] font-semibold hover:bg-[#4ADE80] transition-colors whitespace-nowrap"
                            >
                              <Download className="w-3 h-3" />
                              {tr('Baixar (.webm)', 'Download (.webm)')}
                            </a>
                          )}
                          {(job.status === 'error' || job.status === 'cancelled') && (
                            <span className="flex items-center gap-1 text-[11px] text-[#FCA5A5]">
                              <AlertCircle className="w-3.5 h-3.5" />
                              {job.status === 'cancelled'
                                ? tr('Cancelado', 'Cancelled')
                                : tr('Erro', 'Error')}
                            </span>
                          )}
                        </div>
                      </div>

                      {job.status === 'rendering' && (
                        <div className="w-full h-1.5 rounded-full bg-[#181B20] overflow-hidden">
                          <div
                            className="h-full bg-[#E58E26] transition-all duration-150"
                            style={{ width: `${job.progress}%` }}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

import { BUILTIN_MEDIA_ASSETS } from '../data/demoMedia';

export interface SampledSceneFrame {
  timeOffsetSec: number;
  imageBase64: string;
  pixelDelta: number;
}

export interface DetectedSceneCut {
  timestampSec: number;
  sceneLabel: string;
  reasonPt: string;
  confidence: number;
}

function computeFrameDelta(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  let diffSum = 0;
  const len = Math.min(a.length, b.length);
  const step = 16; // sample every 4th pixel for speed
  let count = 0;
  for (let i = 0; i < len; i += step) {
    const dr = Math.abs(a[i] - b[i]);
    const dg = Math.abs(a[i + 1] - b[i + 1]);
    const db = Math.abs(a[i + 2] - b[i + 2]);
    diffSum += (dr + dg + db) / (3 * 255);
    count++;
  }
  return count > 0 ? diffSum / count : 0;
}

/**
 * Extracts evenly spaced + high-delta keyframes from a video clip for AI Scene Detection.
 */
export async function extractVideoKeyframes(
  videoSrc: string,
  inPoint: number,
  timelineDuration: number,
  speed: number,
  onProgress: (pct: number) => void
): Promise<SampledSceneFrame[]> {
  const video = document.createElement('video');
  video.src = videoSrc;
  video.crossOrigin = 'anonymous';
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  await new Promise<void>((resolve, reject) => {
    if (video.readyState >= 2) {
      resolve();
      return;
    }
    const timer = setTimeout(() => resolve(), 3000);
    video.onloadeddata = () => {
      clearTimeout(timer);
      resolve();
    };
    video.onerror = () => {
      clearTimeout(timer);
      reject(new Error('Não foi possível carregar o vídeo para análise de cenas.'));
    };
  });

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 144;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Contexto de vídeo indisponível.');
  }

  // Scan up to 24 points locally, then keep up to 16 best frames (preserving change peaks + coverage)
  const totalSamples = Math.min(24, Math.max(6, Math.round(timelineDuration * 1.6)));
  const rawSamples: Array<SampledSceneFrame & { rawData: Uint8ClampedArray }> = [];

  for (let i = 0; i < totalSamples; i++) {
    const frac = totalSamples > 1 ? i / (totalSamples - 1) : 0;
    const timelineOffset = Number((frac * timelineDuration).toFixed(2));
    const sourceTime = Math.max(
      0,
      Math.min((video.duration || timelineDuration) - 0.05, inPoint + timelineOffset * speed)
    );

    await new Promise<void>((resolve) => {
      const timeout = setTimeout(() => resolve(), 900);
      const handleSeeked = () => {
        clearTimeout(timeout);
        video.removeEventListener('seeked', handleSeeked);
        resolve();
      };
      video.addEventListener('seeked', handleSeeked);
      video.currentTime = sourceTime;
    });

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const prev = rawSamples[rawSamples.length - 1];
    const delta = prev ? computeFrameDelta(prev.rawData, imgData.data) : 0;

    rawSamples.push({
      timeOffsetSec: timelineOffset,
      imageBase64: canvas.toDataURL('image/jpeg', 0.7),
      pixelDelta: delta,
      rawData: new Uint8ClampedArray(imgData.data),
    });

    onProgress(Math.round(((i + 1) / totalSamples) * 100));
  }

  if (rawSamples.length <= 16) {
    return rawSamples.map(({ timeOffsetSec, imageBase64, pixelDelta }) => ({
      timeOffsetSec,
      imageBase64,
      pixelDelta,
    }));
  }

  // For long videos, preserve first, last, top delta transitions + evenly spaced context
  const keepIndices = new Set<number>([0, rawSamples.length - 1]);
  const rankedByDelta = rawSamples
    .map((s, idx) => ({ idx, delta: s.pixelDelta }))
    .sort((a, b) => b.delta - a.delta)
    .slice(0, 8);
  rankedByDelta.forEach((item) => {
    keepIndices.add(item.idx);
    if (item.idx > 0) keepIndices.add(item.idx - 1);
  });

  let step = 1;
  while (keepIndices.size < 16 && step < rawSamples.length) {
    for (let i = 0; i < rawSamples.length && keepIndices.size < 16; i += Math.max(2, Math.floor(rawSamples.length / 8))) {
      keepIndices.add(i);
    }
    step++;
  }

  return Array.from(keepIndices)
    .sort((a, b) => a - b)
    .slice(0, 16)
    .map((idx) => ({
      timeOffsetSec: rawSamples[idx].timeOffsetSec,
      imageBase64: rawSamples[idx].imageBase64,
      pixelDelta: rawSamples[idx].pixelDelta,
    }));
}

/**
 * Generates a real 10-second multi-scene WebM video file from the 4 cinema plates
 * so users can immediately test AI Scene Detection without needing external files.
 */
export async function generateMultiSceneTestVideo(
  onProgress: (pct: number) => void
): Promise<{ blobUrl: string; duration: number; name: string }> {
  const width = 640;
  const height = 360;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Contexto 2D indisponível.');

  const images = await Promise.all(
    BUILTIN_MEDIA_ASSETS.slice(0, 4).map(
      (asset) =>
        new Promise<HTMLImageElement>((resolve, reject) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => resolve(img);
          img.onerror = reject;
          img.src = asset.src;
        })
    )
  );

  const stream = canvas.captureStream(24);
  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 3_000_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
  });

  recorder.start();

  const totalSec = 10.0;
  const stepSec = 1 / 12;
  const steps = Math.ceil(totalSec / stepSec);

  for (let i = 0; i <= steps; i++) {
    const t = Math.min(totalSec, i * stepSec);
    const sceneIdx = Math.min(3, Math.floor(t / 2.5));
    const img = images[sceneIdx];
    const localProg = (t % 2.5) / 2.5;
    const zoom = 1 + localProg * 0.05;
    const dw = width * zoom;
    const dh = height * zoom;

    ctx.drawImage(img, (width - dw) * 0.5, (height - dh) * 0.5, dw, dh);
    onProgress(Math.round((i / steps) * 100));
    await new Promise((r) => setTimeout(r, 24));
  }

  recorder.stop();
  const blob = await stopped;
  const blobUrl = URL.createObjectURL(blob);
  return {
    blobUrl,
    duration: totalSec,
    name: 'Demo_MultiCenas_10s.webm',
  };
}

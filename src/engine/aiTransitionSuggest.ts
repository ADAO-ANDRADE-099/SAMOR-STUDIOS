import type { TimelineClip, TransitionType } from '../types/studio';

export interface AiTransitionSuggestion {
  transition: TransitionType;
  duration: number;
  dipColor?: string;
  visualMatchSummaryPt: string;
  reasonPt: string;
  confidence: number;
  prevFramePreviewUrl: string;
  nextFramePreviewUrl: string;
}

/**
 * Captures a representative frame from either the tail ('end') or head ('start')
 * of a TimelineClip as a compact JPEG data URL for Gemini Vision comparison.
 */
async function captureClipBoundaryFrame(
  clip: TimelineClip,
  edge: 'start' | 'end'
): Promise<string> {
  const width = 320;
  const height = 180;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexto 2D indisponível para captura de quadro.');
  }

  ctx.fillStyle = '#090A0C';
  ctx.fillRect(0, 0, width, height);

  if (clip.type === 'image') {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Falha ao carregar imagem de ${clip.name}.`));
      el.src = clip.src;
    });

    const mAspect = (img.naturalWidth || 16) / (img.naturalHeight || 9);
    const cAspect = width / height;
    let dW = width;
    let dH = height;
    if (mAspect > cAspect) {
      dH = height * clip.scale;
      dW = dH * mAspect;
    } else {
      dW = width * clip.scale;
      dH = dW / mAspect;
    }
    ctx.drawImage(img, (width - dW) * 0.5, (height - dH) * 0.5, dW, dH);
    return canvas.toDataURL('image/jpeg', 0.8);
  }

  // Video clip: seek to start or end boundary
  const video = document.createElement('video');
  video.src = clip.src;
  video.crossOrigin = 'anonymous';
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  await new Promise<void>((resolve, reject) => {
    if (video.readyState >= 2) {
      resolve();
      return;
    }
    const timer = setTimeout(() => resolve(), 2500);
    video.onloadeddata = () => {
      clearTimeout(timer);
      resolve();
    };
    video.onerror = () => {
      clearTimeout(timer);
      reject(new Error(`Não foi possível carregar vídeo de ${clip.name}.`));
    };
  });

  const maxVidDur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : clip.duration;
  const targetTime =
    edge === 'start'
      ? Math.max(0, Math.min(maxVidDur - 0.05, clip.inPoint + 0.05))
      : Math.max(0, Math.min(maxVidDur - 0.05, clip.inPoint + clip.duration * clip.speed - 0.1));

  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => resolve(), 900);
    const onSeeked = () => {
      clearTimeout(timer);
      video.removeEventListener('seeked', onSeeked);
      resolve();
    };
    video.addEventListener('seeked', onSeeked);
    video.currentTime = targetTime;
  });

  const mW = video.videoWidth || 16;
  const mH = video.videoHeight || 9;
  const mAspect = mW / mH;
  const cAspect = width / height;
  let dW = width;
  let dH = height;
  if (mAspect > cAspect) {
    dH = height * clip.scale;
    dW = dH * mAspect;
  } else {
    dW = width * clip.scale;
    dH = dW / mAspect;
  }
  ctx.drawImage(video, (width - dW) * 0.5, (height - dH) * 0.5, dW, dH);
  return canvas.toDataURL('image/jpeg', 0.8);
}

export async function suggestTransitionWithAI(
  prevClip: TimelineClip,
  nextClip: TimelineClip,
  lang: 'pt' | 'en' = 'pt'
): Promise<AiTransitionSuggestion> {
  const [prevFramePreviewUrl, nextFramePreviewUrl] = await Promise.all([
    captureClipBoundaryFrame(prevClip, 'end'),
    captureClipBoundaryFrame(nextClip, 'start'),
  ]);

  const maxDurationSec = Math.min(1.6, Math.max(0.4, Number((nextClip.duration * 0.65).toFixed(1))));

  const res = await fetch('/api/ai/suggest-transition', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prevClipName: prevClip.name,
      nextClipName: nextClip.name,
      prevFrameBase64: prevFramePreviewUrl,
      nextFrameBase64: nextFramePreviewUrl,
      maxDurationSec,
      lang,
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(
      data?.error ||
        (lang === 'en'
          ? 'Failed to analyze transition with AI.'
          : 'Falha ao analisar transição com IA.')
    );
  }

  return {
    ...data.suggestion,
    prevFramePreviewUrl,
    nextFramePreviewUrl,
  };
}

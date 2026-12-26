import type { TimelineClip } from '../types/studio';

export const DEFAULT_SILENCE_THRESHOLD_DB = -34;
export const DEFAULT_MIN_SILENCE_SEC = 0.45;
export const DEFAULT_SILENCE_PADDING_SEC = 0.1;

export interface AudioEnvelopeSample {
  timeOffsetSec: number;
  rmsDb: number;
  peakLinear: number;
}

export interface SilenceSegment {
  id: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  avgDb: number;
}

export interface SpeechKeepInterval {
  startSec: number;
  endSec: number;
}

export interface DecodedAudioEnvelope {
  samples: AudioEnvelopeSample[];
  durationSec: number;
  maxPeakDb: number;
  minFloorDb: number;
  hasRealAudio: boolean;
}

export function linearToDbfs(amp: number): number {
  if (amp <= 0.0005) return -60;
  return Math.max(-60, Math.min(0, 20 * Math.log10(amp)));
}

/**
 * Decodes real PCM audio from a video clip via Web Audio API and computes
 * an RMS dBFS envelope over the clip's timeline duration.
 */
export async function analyzeClipAudioEnvelope(
  videoSrc: string,
  inPoint: number,
  timelineDuration: number,
  speed: number,
  clipVolume: number,
  onProgress?: (pct: number) => void
): Promise<DecodedAudioEnvelope> {
  onProgress?.(10);
  const res = await fetch(videoSrc);
  if (!res.ok) {
    throw new Error('Não foi possível ler o arquivo de áudio do clipe.');
  }
  const arr = await res.arrayBuffer();
  onProgress?.(35);

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();

  try {
    const audioBuf = await ctx.decodeAudioData(arr);
    onProgress?.(65);

    const sampleRate = audioBuf.sampleRate;
    const channelCount = audioBuf.numberOfChannels;
    const totalSamples = audioBuf.length;

    const startSample = Math.max(0, Math.min(totalSamples - 1, Math.floor(inPoint * sampleRate)));
    const sourceSpanSec = Math.max(0.2, timelineDuration * Math.max(0.25, speed));
    const endSample = Math.max(
      startSample + 1,
      Math.min(totalSamples, Math.floor((inPoint + sourceSpanSec) * sampleRate))
    );
    const spanSamples = endSample - startSample;

    // Sample up to 240 windows across the clip (~40-60ms resolution for typical clips)
    const numWindows = Math.min(240, Math.max(48, Math.round(timelineDuration * 20)));
    const windowSize = Math.max(1, Math.floor(spanSamples / numWindows));
    const samples: AudioEnvelopeSample[] = [];
    const volScale = Math.max(0.05, clipVolume);

    const channels: Float32Array[] = [];
    for (let ch = 0; ch < channelCount; ch++) {
      channels.push(audioBuf.getChannelData(ch));
    }

    let maxPeakDb = -60;
    let minFloorDb = 0;

    for (let w = 0; w < numWindows; w++) {
      const wStart = startSample + w * windowSize;
      const wEnd = Math.min(endSample, wStart + windowSize);
      const stride = Math.max(1, Math.floor((wEnd - wStart) / 160));

      let sumSq = 0;
      let peak = 0;
      let count = 0;

      for (let i = wStart; i < wEnd; i += stride) {
        let mono = 0;
        for (let ch = 0; ch < channelCount; ch++) {
          mono += channels[ch][i];
        }
        mono /= channelCount;
        const abs = Math.abs(mono) * volScale;
        if (abs > peak) peak = abs;
        sumSq += abs * abs;
        count++;
      }

      const rms = Math.sqrt(sumSq / Math.max(1, count));
      const rmsDb = Number(linearToDbfs(rms).toFixed(1));
      if (rmsDb > maxPeakDb) maxPeakDb = rmsDb;
      if (rmsDb < minFloorDb) minFloorDb = rmsDb;

      const timeOffsetSec = Number(((w / numWindows) * timelineDuration).toFixed(3));
      samples.push({
        timeOffsetSec,
        rmsDb,
        peakLinear: Math.min(1, peak),
      });
    }

    onProgress?.(100);
    return {
      samples,
      durationSec: timelineDuration,
      maxPeakDb,
      minFloorDb,
      hasRealAudio: true,
    };
  } catch {
    throw new Error(
      'Este vídeo não possui faixa de áudio decodificável para análise de silêncio.'
    );
  } finally {
    ctx.close().catch(() => {});
  }
}

/**
 * Finds contiguous silent segments below `thresholdDb` lasting at least `minSilenceSec`,
 * leaving a `paddingSec` safety buffer around spoken/active edges.
 */
export function detectSilentSegments(
  envelope: DecodedAudioEnvelope,
  thresholdDb: number,
  minSilenceSec: number,
  paddingSec: number
): SilenceSegment[] {
  const { samples, durationSec } = envelope;
  if (samples.length === 0 || durationSec <= 0) return [];

  const stepSec = durationSec / samples.length;
  const rawSegments: Array<{ startIdx: number; endIdx: number }> = [];
  let runStart: number | null = null;

  for (let i = 0; i < samples.length; i++) {
    const isSilent = samples[i].rmsDb < thresholdDb;
    if (isSilent && runStart === null) {
      runStart = i;
    } else if (!isSilent && runStart !== null) {
      rawSegments.push({ startIdx: runStart, endIdx: i });
      runStart = null;
    }
  }
  if (runStart !== null) {
    rawSegments.push({ startIdx: runStart, endIdx: samples.length });
  }

  const result: SilenceSegment[] = [];
  rawSegments.forEach((seg, idx) => {
    const rawStart = seg.startIdx * stepSec;
    const rawEnd = seg.endIdx * stepSec;
    const rawDur = rawEnd - rawStart;

    if (rawDur < minSilenceSec) return;

    // Apply safety padding inward so active audio transients aren't clipped
    const trimStart = seg.startIdx === 0 ? 0 : rawStart + paddingSec;
    const trimEnd = seg.endIdx === samples.length ? durationSec : rawEnd - paddingSec;
    const trimmedDur = trimEnd - trimStart;

    if (trimmedDur < Math.max(0.2, minSilenceSec * 0.45)) return;

    let dbSum = 0;
    let count = 0;
    for (let i = seg.startIdx; i < seg.endIdx; i++) {
      dbSum += samples[i].rmsDb;
      count++;
    }

    result.push({
      id: `sil_${idx}_${Math.round(trimStart * 100)}`,
      startSec: Number(trimStart.toFixed(2)),
      endSec: Number(trimEnd.toFixed(2)),
      durationSec: Number(trimmedDur.toFixed(2)),
      avgDb: Number((dbSum / Math.max(1, count)).toFixed(1)),
    });
  });

  return result;
}

/**
 * Computes the remaining kept intervals once selected silence segments are removed.
 */
export function computeKeptSpeechIntervals(
  durationSec: number,
  silencesToRemove: SilenceSegment[]
): SpeechKeepInterval[] {
  if (silencesToRemove.length === 0) {
    return [{ startSec: 0, endSec: Number(durationSec.toFixed(2)) }];
  }

  const sorted = [...silencesToRemove].sort((a, b) => a.startSec - b.startSec);
  const kept: SpeechKeepInterval[] = [];
  let cursor = 0;

  for (const sil of sorted) {
    const start = Math.max(cursor, sil.startSec);
    if (start - cursor >= 0.22) {
      kept.push({
        startSec: Number(cursor.toFixed(2)),
        endSec: Number(start.toFixed(2)),
      });
    }
    cursor = Math.max(cursor, sil.endSec);
  }

  if (durationSec - cursor >= 0.22) {
    kept.push({
      startSec: Number(cursor.toFixed(2)),
      endSec: Number(durationSec.toFixed(2)),
    });
  }

  return kept;
}

export interface QuickSilenceRemovalPlan {
  silences: SilenceSegment[];
  keptIntervals: SpeechKeepInterval[];
  totalRemovedSec: number;
  canAutoRemove: boolean;
}

/**
 * Resolves the most intuitive clip to analyze when triggering quick silence removal
 * from the timeline top bar: selected video clip > video clip under playhead >
 * first video clip on the track > selected non-video clip > first clip.
 */
export function selectBestSilenceTargetClip(
  clips: TimelineClip[],
  selectedClipId: string | null,
  currentTime: number
): TimelineClip | null {
  if (clips.length === 0) return null;

  const selected = selectedClipId ? clips.find((c) => c.id === selectedClipId) || null : null;
  if (selected?.type === 'video') return selected;

  const videoAtCursor = clips.find(
    (c) =>
      c.type === 'video' &&
      currentTime >= c.startTime &&
      currentTime <= c.startTime + c.duration
  );
  if (videoAtCursor) return videoAtCursor;

  const firstVideo = clips.find((c) => c.type === 'video');
  if (firstVideo) return firstVideo;

  return selected || clips[0];
}

/**
 * Computes silence segments and remaining speech intervals for one-click auto removal.
 */
export function buildQuickSilenceRemovalPlan(
  envelope: DecodedAudioEnvelope,
  clipDurationSec: number,
  thresholdDb = DEFAULT_SILENCE_THRESHOLD_DB,
  minSilenceSec = DEFAULT_MIN_SILENCE_SEC,
  paddingSec = DEFAULT_SILENCE_PADDING_SEC
): QuickSilenceRemovalPlan {
  const silences = detectSilentSegments(envelope, thresholdDb, minSilenceSec, paddingSec);
  const keptIntervals =
    silences.length > 0 ? computeKeptSpeechIntervals(clipDurationSec, silences) : [];
  const totalRemovedSec = Number(
    silences.reduce((sum, s) => sum + s.durationSec, 0).toFixed(2)
  );
  return {
    silences,
    keptIntervals,
    totalRemovedSec,
    canAutoRemove: silences.length > 0 && keptIntervals.length > 0,
  };
}

/**
 * Generates an 8-second real WebM video containing a genuine PCM audio track with
 * spoken-cadence bursts separated by 3 distinct silent pauses so users can immediately
 * test Smart Silence Removal without importing an external file.
 */
export async function generateSpeechWithSilencesDemoVideo(
  onProgress: (pct: number) => void
): Promise<{ blobUrl: string; duration: number; name: string }> {
  const width = 640;
  const height = 360;
  const totalSec = 8.0;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Contexto 2D indisponível.');

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume();
  }

  const dest = audioCtx.createMediaStreamDestination();
  const masterGain = audioCtx.createGain();
  masterGain.gain.value = 0.0005;
  masterGain.connect(dest);

  // Harmonic voice-like synthesizer
  const osc1 = audioCtx.createOscillator();
  const osc2 = audioCtx.createOscillator();
  const osc3 = audioCtx.createOscillator();
  osc1.type = 'triangle';
  osc2.type = 'sine';
  osc3.type = 'sine';
  osc1.frequency.value = 175;
  osc2.frequency.value = 350;
  osc3.frequency.value = 525;

  const g2 = audioCtx.createGain();
  const g3 = audioCtx.createGain();
  g2.gain.value = 0.45;
  g3.gain.value = 0.22;

  osc1.connect(masterGain);
  osc2.connect(g2);
  g2.connect(masterGain);
  osc3.connect(g3);
  g3.connect(masterGain);

  const activeTalkWindows: Array<[number, number, string]> = [
    [0.15, 1.55, 'Bloco 01 · Introdução do Vídeo'],
    [2.75, 4.15, 'Bloco 02 · Explicação Técnica'],
    [5.45, 6.55, 'Bloco 03 · Demonstração Prática'],
    [7.35, 7.9, 'Bloco 04 · Encerramento'],
  ];

  const isTalkingAt = (t: number) =>
    activeTalkWindows.find(([s, e]) => t >= s && t <= e) || null;

  const videoStream = canvas.captureStream(24);
  const combinedStream = new MediaStream([
    ...videoStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);

  const preferredMimes = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  const mimeType =
    preferredMimes.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';

  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: 2_400_000,
    audioBitsPerSecond: 128_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
  });

  // Schedule exact audio gain envelope in AudioContext time
  const startAudioTime = audioCtx.currentTime + 0.05;
  osc1.start(startAudioTime);
  osc2.start(startAudioTime);
  osc3.start(startAudioTime);

  masterGain.gain.setValueAtTime(0.0005, startAudioTime);
  for (const [s, e] of activeTalkWindows) {
    masterGain.gain.setValueAtTime(0.0005, startAudioTime + s - 0.03);
    masterGain.gain.linearRampToValueAtTime(0.32, startAudioTime + s + 0.03);
    // Gentle speech syllable modulation
    for (let st = s + 0.15; st < e - 0.1; st += 0.22) {
      masterGain.gain.linearRampToValueAtTime(0.18, startAudioTime + st);
      masterGain.gain.linearRampToValueAtTime(0.36, startAudioTime + st + 0.1);
    }
    masterGain.gain.setValueAtTime(0.28, startAudioTime + e - 0.03);
    masterGain.gain.linearRampToValueAtTime(0.0005, startAudioTime + e + 0.03);
  }

  recorder.start(200);

  const fps = 24;
  const frameIntervalMs = 1000 / fps;
  const totalFrames = Math.round(totalSec * fps);

  for (let f = 0; f <= totalFrames; f++) {
    const t = f / fps;
    const talk = isTalkingAt(t);

    // Studio slate background
    ctx.fillStyle = talk ? '#141A22' : '#111215';
    ctx.fillRect(0, 0, width, height);

    // Subtle decorative studio framing grid
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    ctx.strokeRect(24, 24, width - 48, height - 48);

    // Animated voice meter visual in the video frames
    const bars = 28;
    const barW = 12;
    const gap = 5;
    const totalW = bars * barW + (bars - 1) * gap;
    const startX = (width - totalW) / 2;

    for (let b = 0; b < bars; b++) {
      const env = talk
        ? 0.25 + 0.65 * Math.abs(Math.sin(t * 9 + b * 0.6))
        : 0.03;
      const barH = Math.max(4, env * 110);
      ctx.fillStyle = talk ? '#34D399' : '#3F4451';
      ctx.fillRect(startX + b * (barW + gap), height / 2 - barH / 2 - 12, barW, barH);
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = talk ? '#ECEEF2' : '#F87171';
    ctx.font = '600 20px sans-serif';
    ctx.fillText(
      talk ? talk[2] : 'Pausa Silenciosa (Sem Fala)',
      width / 2,
      height / 2 + 84
    );

    ctx.fillStyle = '#8B929E';
    ctx.font = '13px monospace';
    ctx.fillText(`${t.toFixed(2)}s / ${totalSec.toFixed(1)}s`, width / 2, height - 36);

    onProgress(Math.round((f / totalFrames) * 100));
    await new Promise((r) => setTimeout(r, frameIntervalMs));
  }

  recorder.stop();
  osc1.stop();
  osc2.stop();
  osc3.stop();
  const blob = await stopped;
  audioCtx.close().catch(() => {});

  return {
    blobUrl: URL.createObjectURL(blob),
    duration: totalSec,
    name: 'Demo_Fala_Com_Silencios_8s.webm',
  };
}

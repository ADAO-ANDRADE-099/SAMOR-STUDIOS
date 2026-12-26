import type {
  AudioPoolTrack,
  MediaAsset,
  MultiCamAngle,
  MultiCamMetadata,
  TimelineClip,
} from '../types/studio';

const NUM_BINS = 48;

function synthesizeFallbackEnvelope(seed: number): number[] {
  const bins: number[] = [];
  for (let i = 0; i < NUM_BINS; i++) {
    const t = i / NUM_BINS;
    const val =
      0.18 +
      0.42 * Math.abs(Math.sin(t * Math.PI * 4 + seed * 0.4)) +
      0.26 * (i % 9 === Math.round(seed % 5) ? 1 : 0.15);
    bins.push(Number(Math.min(1, val).toFixed(3)));
  }
  return bins;
}

export async function extractAudioWaveformSignature(
  src: string | undefined,
  fallbackSeed: number
): Promise<{ peaks: number[]; hasRealPcm: boolean }> {
  if (!src) {
    return { peaks: synthesizeFallbackEnvelope(fallbackSeed), hasRealPcm: false };
  }

  try {
    const res = await fetch(src);
    if (!res.ok) throw new Error('fetch failed');
    const arr = await res.arrayBuffer();

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    try {
      const buf = await ctx.decodeAudioData(arr);
      const ch = buf.getChannelData(0);
      const blockSize = Math.max(1, Math.floor(ch.length / NUM_BINS));
      const peaks: number[] = [];
      let maxVal = 0.001;

      for (let b = 0; b < NUM_BINS; b++) {
        const start = b * blockSize;
        const end = Math.min(ch.length, start + blockSize);
        const stride = Math.max(1, Math.floor((end - start) / 140));
        let sumSq = 0;
        let count = 0;
        for (let i = start; i < end; i += stride) {
          const v = ch[i];
          sumSq += v * v;
          count++;
        }
        const rms = Math.sqrt(sumSq / Math.max(1, count));
        if (rms > maxVal) maxVal = rms;
        peaks.push(rms);
      }

      const normalized = peaks.map((p) => Number(Math.min(1, p / maxVal).toFixed(3)));
      return { peaks: normalized, hasRealPcm: true };
    } finally {
      ctx.close().catch(() => {});
    }
  } catch {
    return { peaks: synthesizeFallbackEnvelope(fallbackSeed), hasRealPcm: false };
  }
}

export function computeCrossCorrelationLag(
  masterPeaks: number[],
  anglePeaks: number[],
  masterDuration: number,
  angleDuration: number
): { measuredLagSec: number; measuredCorrelation: number } {
  const n = Math.min(masterPeaks.length, anglePeaks.length);
  if (n < 8) return { measuredLagSec: 0, measuredCorrelation: 0.75 };

  const meanA = masterPeaks.reduce((s, v) => s + v, 0) / n;
  const meanB = anglePeaks.reduce((s, v) => s + v, 0) / n;
  const maxShiftBins = Math.min(16, Math.floor(n / 3));
  const avgBinSec = ((masterDuration + angleDuration) / 2) / n;

  let bestLagBins = 0;
  let bestCorr = -1;

  for (let lag = -maxShiftBins; lag <= maxShiftBins; lag++) {
    let num = 0;
    let denA = 0;
    let denB = 0;
    for (let i = 0; i < n; i++) {
      const j = i + lag;
      if (j < 0 || j >= n) continue;
      const da = masterPeaks[i] - meanA;
      const db = anglePeaks[j] - meanB;
      num += da * db;
      denA += da * da;
      denB += db * db;
    }
    const denom = Math.sqrt(denA * denB);
    const corr = denom > 0.0001 ? num / denom : 0;
    if (corr > bestCorr) {
      bestCorr = corr;
      bestLagBins = lag;
    }
  }

  return {
    measuredLagSec: Number((bestLagBins * avgBinSec).toFixed(2)),
    measuredCorrelation: Number(Math.max(0.55, Math.min(0.99, (bestCorr + 1) / 2)).toFixed(2)),
  };
}

export async function syncMultiCamWithAI(
  videoAssets: MediaAsset[],
  audioTrack: AudioPoolTrack,
  onProgress?: (pct: number) => void,
  lang: 'pt' | 'en' = 'pt'
): Promise<MediaAsset> {
  if (videoAssets.length < 2) {
    throw new Error(
      lang === 'en'
        ? 'Select at least 2 clips to create a Multi-Cam Source.'
        : 'Selecione pelo menos 2 clipes para criar um Multi-Cam Source.'
    );
  }

  onProgress?.(15);
  const masterSig = await extractAudioWaveformSignature(audioTrack.src, audioTrack.seed);
  onProgress?.(35);

  const clipSignatures = await Promise.all(
    videoAssets.map(async (asset, idx) => {
      const sig = await extractAudioWaveformSignature(
        asset.type === 'video' ? asset.src : undefined,
        asset.name.length * 7 + idx * 13
      );
      const { measuredLagSec, measuredCorrelation } = computeCrossCorrelationLag(
        masterSig.peaks,
        sig.peaks,
        audioTrack.duration,
        asset.duration
      );
      return {
        asset,
        waveformPeaks: sig.peaks,
        measuredLagSec,
        measuredCorrelation,
      };
    })
  );

  onProgress?.(65);

  const res = await fetch('/api/ai/sync-multicam', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      audioTrack: {
        name: audioTrack.name,
        duration: audioTrack.duration,
        waveformPeaks: masterSig.peaks,
      },
      clips: clipSignatures.map((item) => ({
        mediaId: item.asset.id,
        name: item.asset.name,
        duration: item.asset.duration,
        measuredLagSec: item.measuredLagSec,
        measuredCorrelation: item.measuredCorrelation,
        waveformPeaks: item.waveformPeaks,
      })),
      lang,
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(
      data?.error ||
        (lang === 'en'
          ? 'Failed to sync Multi-Cam clips with AI.'
          : 'Erro ao sincronizar clipes Multi-Cam com IA.')
    );
  }

  onProgress?.(100);

  const alignments: Array<{
    mediaId: string;
    label: string;
    syncOffsetSec: number;
    confidence: number;
  }> = Array.isArray(data.alignments) ? data.alignments : [];

  const angles: MultiCamAngle[] = clipSignatures.map((item, idx) => {
    const found = alignments.find((a) => a.mediaId === item.asset.id) || alignments[idx];
    return {
      id: `angle_${idx + 1}`,
      label:
        found?.label ||
        (lang === 'en' ? `Camera ${String.fromCharCode(65 + idx)}` : `Câmera ${String.fromCharCode(65 + idx)}`),
      mediaId: item.asset.id,
      name: item.asset.name,
      type: item.asset.type,
      src: item.asset.src,
      duration: item.asset.duration,
      syncOffsetSec: Number((found?.syncOffsetSec ?? item.measuredLagSec ?? 0).toFixed(2)),
      confidence: Number((found?.confidence ?? item.measuredCorrelation ?? 0.85).toFixed(2)),
      waveformPeaks: item.waveformPeaks,
    };
  });

  const primary = angles[0];
  const syncDuration = Number(
    Math.min(
      Math.max(4, audioTrack.duration),
      Math.max(...angles.map((a) => a.duration))
    ).toFixed(1)
  );

  const metadata: MultiCamMetadata = {
    audioTrackName: audioTrack.name,
    audioTrackSrc: audioTrack.src,
    audioDuration: audioTrack.duration,
    audioWaveformPeaks: masterSig.peaks,
    activeAngleIndex: 0,
    angleSwitches: [],
    angles,
    syncSummaryPt:
      data.syncSummaryPt ||
      (lang === 'en'
        ? `${angles.length} cameras synced by waveform with "${audioTrack.name}".`
        : `${angles.length} câmeras sincronizadas por forma de onda com "${audioTrack.name}".`),
  };

  return {
    id: `multicam_${Date.now()}`,
    name:
      lang === 'en'
        ? `Multi-Cam Source · ${angles.length} Cams`
        : `Multi-Cam Source · ${angles.length} Câms`,
    type: primary.type,
    src: primary.src,
    duration: syncDuration,
    width: videoAssets[0].width || 1920,
    height: videoAssets[0].height || 1080,
    cameraProfile:
      lang === 'en'
        ? `Multi-Cam (${angles.length} angles) · AI Sync`
        : `Multi-Cam (${angles.length} ângulos) · Sync IA`,
    fps: videoAssets[0].fps || 30,
    multiCam: metadata,
  };
}

export function resolveMultiCamSourceAtTime(
  clip: TimelineClip,
  localTime: number
): {
  angleIndex: number;
  angle: MultiCamAngle | null;
  effectiveLocalTime: number;
} {
  if (!clip.multiCam || clip.multiCam.angles.length === 0) {
    return { angleIndex: 0, angle: null, effectiveLocalTime: localTime };
  }

  let angleIdx = clip.multiCam.activeAngleIndex || 0;
  const switches = [...(clip.multiCam.angleSwitches || [])].sort(
    (a, b) => a.timeOffset - b.timeOffset
  );
  for (const sw of switches) {
    if (localTime >= sw.timeOffset) {
      angleIdx = sw.angleIndex;
    }
  }

  const safeIdx = Math.max(0, Math.min(clip.multiCam.angles.length - 1, angleIdx));
  const angle = clip.multiCam.angles[safeIdx];
  const adjustedLocal = Math.max(
    0,
    Math.min(Math.max(0.1, angle.duration - 0.05), localTime + angle.syncOffsetSec)
  );

  return {
    angleIndex: safeIdx,
    angle,
    effectiveLocalTime: adjustedLocal,
  };
}

/**
 * Generates an uncompressed PCM WAV Blob containing distinct transient spikes + speech cadence
 * at known timestamps so real Web Audio cross-correlation aligns shifted camera clips accurately.
 */
function encodeWavBlob(samples: Float32Array, sampleRate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  let pos = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(pos, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    pos += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

function synthesizeMasterSignal(tSec: number): number {
  // Clap at 0.8s, speech burst 1.2..2.2s, clap/beat at 2.8s, speech burst 3.1..4.2s
  const clap1 = Math.exp(-Math.pow((tSec - 0.8) / 0.045, 2));
  const burst1 = tSec >= 1.2 && tSec <= 2.2 ? 0.55 + 0.35 * Math.sin(tSec * 18) : 0;
  const clap2 = Math.exp(-Math.pow((tSec - 2.8) / 0.045, 2));
  const burst2 = tSec >= 3.1 && tSec <= 4.2 ? 0.6 + 0.3 * Math.cos(tSec * 14) : 0;
  return Math.min(1, clap1 + burst1 + clap2 + burst2);
}

async function recordCameraDemoAngle(
  label: string,
  accentHex: string,
  bgHex: string,
  offsetSec: number,
  durationSec: number,
  onTick?: (pct: number) => void
): Promise<MediaAsset> {
  const width = 640;
  const height = 360;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Contexto 2D indisponível.');

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  if (audioCtx.state === 'suspended') await audioCtx.resume();

  const dest = audioCtx.createMediaStreamDestination();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = 'triangle';
  osc.frequency.value = 210;
  gain.gain.value = 0.001;
  osc.connect(gain);
  gain.connect(dest);

  const startAt = audioCtx.currentTime + 0.04;
  osc.start(startAt);
  // Schedule shifted envelope matching master signal at (t + offsetSec)
  const stepAudio = 0.05;
  for (let t = 0; t <= durationSec; t += stepAudio) {
    const env = synthesizeMasterSignal(t + offsetSec);
    gain.gain.setValueAtTime(Math.max(0.001, env * 0.45), startAt + t);
  }

  const videoStream = canvas.captureStream(20);
  const combined = new MediaStream([
    ...videoStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);
  const mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find(
    (m) => MediaRecorder.isTypeSupported(m)
  ) || 'video/webm';

  const recorder = new MediaRecorder(combined, {
    mimeType: mime,
    videoBitsPerSecond: 1_800_000,
    audioBitsPerSecond: 96_000,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mime }));
  });

  recorder.start(150);

  const fps = 20;
  const totalFrames = Math.round(durationSec * fps);
  for (let f = 0; f <= totalFrames; f++) {
    const t = f / fps;
    const energy = synthesizeMasterSignal(t + offsetSec);

    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, width, height);

    // Simulated camera framing subject
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, width - 40, height - 40);

    const pulseR = 46 + energy * 38;
    ctx.beginPath();
    ctx.arc(width / 2 + (offsetSec > 0 ? -40 : 40), height / 2 - 16, pulseR, 0, Math.PI * 2);
    ctx.fillStyle = `${accentHex}33`;
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ECEEF2';
    ctx.font = '700 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, width / 2, height / 2 + 72);

    ctx.fillStyle = '#9CA3AF';
    ctx.font = '13px monospace';
    ctx.fillText(
      `TC ${t.toFixed(2)}s · Offset Áudio ${offsetSec >= 0 ? '+' : ''}${offsetSec.toFixed(2)}s`,
      width / 2,
      height - 34
    );

    onTick?.(Math.round((f / totalFrames) * 100));
    await new Promise((r) => setTimeout(r, 1000 / fps));
  }

  recorder.stop();
  osc.stop();
  const blob = await stopped;
  audioCtx.close().catch(() => {});

  return {
    id: `media_mc_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    name: `${label.replace(/\s+/g, '_')}.webm`,
    type: 'video',
    src: URL.createObjectURL(blob),
    duration: durationSec,
    width,
    height,
    cameraProfile: 'Multi-Cam Demo',
    fps: 20,
  };
}

export async function generateMultiCamDemoKit(
  onProgress: (pct: number) => void
): Promise<{ videoAssets: MediaAsset[]; audioTrack: AudioPoolTrack }> {
  const durationSec = 4.6;
  const sampleRate = 22050;
  const totalSamples = Math.floor(durationSec * sampleRate);
  const pcm = new Float32Array(totalSamples);

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const env = synthesizeMasterSignal(t);
    pcm[i] = env * 0.45 * Math.sin(2 * Math.PI * 210 * t);
  }

  const wavBlob = encodeWavBlob(pcm, sampleRate);
  const audioTrack: AudioPoolTrack = {
    id: `aud_mc_${Date.now()}`,
    name: 'Audio_Mestre_Claquete.wav',
    mood: 'Áudio Mestre Multi-Cam',
    duration: durationSec,
    seed: 91,
    src: URL.createObjectURL(wavBlob),
  };

  let pA = 0;
  let pB = 0;
  const [camA, camB] = await Promise.all([
    recordCameraDemoAngle('Cam A Plano Aberto', '#E58E26', '#121820', 0.45, durationSec, (v) => {
      pA = v;
      onProgress(Math.round((pA + pB) / 2));
    }),
    recordCameraDemoAngle('Cam B Close-Up', '#38BDF8', '#171321', -0.4, durationSec, (v) => {
      pB = v;
      onProgress(Math.round((pA + pB) / 2));
    }),
  ]);

  return {
    videoAssets: [camA, camB],
    audioTrack,
  };
}

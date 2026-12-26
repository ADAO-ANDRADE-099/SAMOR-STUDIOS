import type { AudioPoolTrack, ProjectState, TimelineClip } from '../types/studio';
import { resolveClipAudioFades, scheduleAudioGainEnvelope } from './audioFades';
import { resolveMultiCamSourceAtTime } from './multiCamSync';
import { buildSfxAudioBuffer } from './sfxLibrary';

const decodedBufferCache = new Map<string, AudioBuffer>();
const pendingDecodes = new Map<string, Promise<AudioBuffer | null>>();

function getAudioContextClass(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

/**
 * Generates a warm, musical ambient stereo AudioBuffer for built-in soundtrack tracks
 * so built-in tracks produce real mixable audio both during playback and video export.
 */
export function synthesizeAmbientTrackBuffer(
  ctx: BaseAudioContext,
  seed: number,
  durationSec = 15
): AudioBuffer {
  const sampleRate = ctx.sampleRate || 44100;
  const totalSamples = Math.max(1, Math.floor(durationSec * sampleRate));
  const buffer = ctx.createBuffer(2, totalSamples, sampleRate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);

  // Choose musical chord based on track seed
  const chords = [
    [196.0, 246.94, 293.66, 392.0], // Gmaj7 (warm documentary)
    [220.0, 261.63, 329.63, 392.0], // Am7 (lo-fi studio)
    [174.61, 220.0, 261.63, 349.23], // Fmaj7 (aerial / ambient)
  ];
  const chord = chords[Math.abs(seed) % chords.length];
  const pulseHz = seed > 30 ? 0.5 : seed > 20 ? 1.0 : 0.75;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const fadeIn = Math.min(1, t / 0.8);
    const fadeOut = Math.min(1, (durationSec - t) / 0.8);
    const env = fadeIn * fadeOut * (0.65 + 0.35 * Math.sin(2 * Math.PI * pulseHz * t));

    let sL = 0;
    let sR = 0;
    for (let k = 0; k < chord.length; k++) {
      const f = chord[k];
      const detune = (k % 2 === 0 ? 1 : -1) * 0.0025 * f;
      const wL = Math.sin(2 * Math.PI * (f + detune) * t);
      const wR = Math.sin(2 * Math.PI * (f - detune) * t);
      const weight = k === 0 ? 0.34 : 0.18;
      sL += wL * weight;
      sR += wR * weight;
    }

    left[i] = Math.max(-0.9, Math.min(0.9, sL * env * 0.32));
    right[i] = Math.max(-0.9, Math.min(0.9, sR * env * 0.32));
  }

  return buffer;
}

/**
 * Fetches and decodes an audio or video URL into a cached AudioBuffer.
 * Returns null gracefully for images or silent/un-decodable media.
 */
export async function loadAudioBufferForSource(
  src: string,
  ctx: BaseAudioContext
): Promise<AudioBuffer | null> {
  if (!src) return null;
  const cached = decodedBufferCache.get(src);
  if (cached) return cached;

  const inflight = pendingDecodes.get(src);
  if (inflight) return inflight;

  const promise = (async () => {
    try {
      const res = await fetch(src);
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      const buf = await ctx.decodeAudioData(arr);
      decodedBufferCache.set(src, buf);
      return buf;
    } catch {
      return null;
    } finally {
      pendingDecodes.delete(src);
    }
  })();

  pendingDecodes.set(src, promise);
  return promise;
}

export function getCachedAudioBuffer(src: string): AudioBuffer | null {
  return decodedBufferCache.get(src) || null;
}

/**
 * Resolves the audio buffer for a soundtrack track (real uploaded file or synthesized built-in loop).
 */
export async function resolveSoundtrackBuffer(
  track: { src?: string; waveformSeed: number; duration: number },
  ctx: BaseAudioContext
): Promise<AudioBuffer> {
  if (track.src) {
    const decoded = await loadAudioBufferForSource(track.src, ctx);
    if (decoded) return decoded;
  }
  const synthKey = `synth_${track.waveformSeed}_${Math.round(track.duration)}`;
  const cached = decodedBufferCache.get(synthKey);
  if (cached) return cached;
  const buf = synthesizeAmbientTrackBuffer(ctx, track.waveformSeed, Math.max(8, track.duration));
  decodedBufferCache.set(synthKey, buf);
  return buf;
}

export interface ExportAudioSession {
  stream: MediaStream;
  stop: () => void;
}

/**
 * Creates a real-time Web Audio mix stream (all video clip audio + soundtrack A1)
 * attached to a MediaStreamAudioDestinationNode for MediaRecorder export.
 */
export async function createExportAudioSession(
  project: ProjectState,
  audioTracks: AudioPoolTrack[],
  totalDuration: number
): Promise<ExportAudioSession | null> {
  const AudioCtx = getAudioContextClass();
  if (!AudioCtx) return null;

  const ctx = new AudioCtx();
  if (ctx.state === 'suspended') {
    await ctx.resume().catch(() => {});
  }
  const dest = ctx.createMediaStreamDestination();
  const activeSources: AudioBufferSourceNode[] = [];
  const startAt = ctx.currentTime + 0.05;

  // 1. Schedule video clip audio segments with automatic transition fade-in / fade-out
  const autoFadesEnabled = project.autoAudioFades !== false;
  for (let i = 0; i < project.clips.length; i++) {
    const clip = project.clips[i];
    if (clip.type !== 'video' || clip.volume <= 0.01) continue;
    const mc = resolveMultiCamSourceAtTime(clip, 0);
    const audioSrc = clip.multiCam?.audioTrackSrc || (mc.angle ? mc.angle.src : clip.src);
    const buf = await loadAudioBufferForSource(audioSrc, ctx);
    if (!buf) continue;

    const source = ctx.createBufferSource();
    source.buffer = buf;
    source.playbackRate.value = Math.max(0.25, Math.min(4, clip.speed || 1));

    const filter = ctx.createBiquadFilter();
    filter.type = clip.highPassEnabled ? 'highpass' : 'allpass';
    filter.frequency.value = 110;

    const gain = ctx.createGain();
    const nrAtten = 1 - (clip.noiseReduction ?? 0) * 0.15;
    const baseGain = Math.max(0, Math.min(1.5, clip.volume * nrAtten));
    const fades = resolveClipAudioFades(
      project.clips,
      i,
      autoFadesEnabled,
      project.autoAudioFadeDuration
    );

    const offset = Math.max(0, Math.min(buf.duration - 0.05, clip.inPoint || 0));
    const playDur = Math.max(
      0.05,
      Math.min(clip.duration, (buf.duration - offset) / source.playbackRate.value)
    );
    const clipCtxStart = startAt + clip.startTime;

    scheduleAudioGainEnvelope(
      gain.gain,
      ctx.currentTime,
      clipCtxStart,
      baseGain,
      playDur,
      0,
      fades.fadeInSec,
      fades.fadeOutSec,
      fades.curve
    );

    source.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    source.start(clipCtxStart, offset, playDur);
    activeSources.push(source);
  }

  // 2. Schedule A1 Music Soundtrack (with smooth intro/outro fade when auto-fades enabled)
  const mainTrackClip = project.audioClips.find((a) => a.kind !== 'sfx');
  if (mainTrackClip && mainTrackClip.volume > 0.01) {
    const matchedPool = audioTracks.find((t) => t.name === mainTrackClip.name);
    const buf = await resolveSoundtrackBuffer(
      {
        src: mainTrackClip.src || matchedPool?.src,
        waveformSeed: mainTrackClip.waveformSeed,
        duration: Math.max(totalDuration, mainTrackClip.duration),
      },
      ctx
    );

    const source = ctx.createBufferSource();
    source.buffer = buf;
    source.loop = true;

    const gain = ctx.createGain();
    const baseGain = Math.max(0, Math.min(1, mainTrackClip.volume * 0.55));
    const musicStart = Math.max(0, mainTrackClip.startTime);
    const musicDur = Math.max(0.1, totalDuration - musicStart);
    const fadeIn = mainTrackClip.fadeIn ?? (autoFadesEnabled ? Math.min(0.8, musicDur * 0.25) : 0);
    const fadeOut = mainTrackClip.fadeOut ?? (autoFadesEnabled ? Math.min(1.0, musicDur * 0.25) : 0);

    scheduleAudioGainEnvelope(
      gain.gain,
      ctx.currentTime,
      startAt + musicStart,
      baseGain,
      musicDur,
      0,
      fadeIn,
      fadeOut,
      'equal-power'
    );

    source.connect(gain);
    gain.connect(dest);

    source.start(startAt + musicStart, 0, Math.max(0.1, totalDuration));
    activeSources.push(source);
  }

  // 3. Schedule A2 Preloaded Sound Effects (SFX)
  const sfxClips = project.audioClips.filter((a) => a.kind === 'sfx' && a.volume > 0.01);
  for (const sfx of sfxClips) {
    if (sfx.startTime >= totalDuration) continue;
    const buf = sfx.src
      ? (await loadAudioBufferForSource(sfx.src, ctx)) ||
        buildSfxAudioBuffer(ctx, sfx.sfxId || 'sfx_whoosh_fast', sfx.duration)
      : buildSfxAudioBuffer(ctx, sfx.sfxId || 'sfx_whoosh_fast', sfx.duration);

    const source = ctx.createBufferSource();
    source.buffer = buf;

    const gain = ctx.createGain();
    const baseGain = Math.max(0, Math.min(1.5, sfx.volume * 0.9));
    const clipDur = Math.max(
      0.05,
      Math.min(buf.duration, totalDuration - Math.max(0, sfx.startTime))
    );
    const sfxCtxStart = startAt + Math.max(0, sfx.startTime);
    const fadeIn = sfx.fadeIn ?? (autoFadesEnabled ? Math.min(0.06, clipDur * 0.15) : 0);
    const fadeOut = sfx.fadeOut ?? (autoFadesEnabled ? Math.min(0.12, clipDur * 0.25) : 0);

    scheduleAudioGainEnvelope(
      gain.gain,
      ctx.currentTime,
      sfxCtxStart,
      baseGain,
      clipDur,
      0,
      fadeIn,
      fadeOut,
      'equal-power'
    );

    source.connect(gain);
    gain.connect(dest);

    source.start(sfxCtxStart, 0, clipDur);
    activeSources.push(source);
  }

  return {
    stream: dest.stream,
    stop: () => {
      activeSources.forEach((s) => {
        try {
          s.stop();
          s.disconnect();
        } catch {
          // ignore already stopped
        }
      });
      ctx.close().catch(() => {});
    },
  };
}

/**
 * Pre-decodes audio for a clip or audio track in the background so playback starts instantaneously.
 */
export async function preloadClipAudio(clip: TimelineClip, ctx: BaseAudioContext): Promise<void> {
  if (clip.type !== 'video') return;
  await loadAudioBufferForSource(clip.src, ctx);
  if (clip.multiCam?.audioTrackSrc) {
    await loadAudioBufferForSource(clip.multiCam.audioTrackSrc, ctx);
  }
}

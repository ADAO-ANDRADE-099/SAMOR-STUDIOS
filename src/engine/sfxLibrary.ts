import type { SfxCategory } from '../types/studio';

export interface SfxPresetItem {
  id: string;
  category: SfxCategory;
  name: string;
  nameEn: string;
  description: string;
  descriptionEn: string;
  duration: number; // seconds
  waveformSeed: number;
  waveformPeaks: number[];
}

export const PRELOADED_SFX_LIBRARY: SfxPresetItem[] = [
  // Transitions
  {
    id: 'sfx_trans_cinematic_hit',
    category: 'transitions',
    name: 'Impacto Sub Cinematográfico',
    nameEn: 'Cinematic Sub Hit',
    description: 'Grave profundo com ataque seco para cortes de impacto.',
    descriptionEn: 'Deep sub-bass drop with punchy transient for dramatic cuts.',
    duration: 1.4,
    waveformSeed: 101,
    waveformPeaks: [0.98, 0.88, 0.72, 0.58, 0.44, 0.34, 0.25, 0.18, 0.12, 0.08, 0.05, 0.02],
  },
  {
    id: 'sfx_trans_riser',
    category: 'transitions',
    name: 'Riser Crescente',
    nameEn: 'Tension Riser',
    description: 'Subida gradual de tensão para preparar uma mudança de cena.',
    descriptionEn: 'Ascending pitch & air sweep building up to a cut.',
    duration: 1.8,
    waveformSeed: 102,
    waveformPeaks: [0.06, 0.1, 0.16, 0.22, 0.31, 0.42, 0.54, 0.67, 0.8, 0.92, 0.96, 0.2],
  },
  {
    id: 'sfx_trans_glitch',
    category: 'transitions',
    name: 'Glitch Digital Burst',
    nameEn: 'Digital Glitch Burst',
    description: 'Estalo elétrico e interferência FM sincronizada com glitch visual.',
    descriptionEn: 'Electric FM stutter burst synced for digital glitch cuts.',
    duration: 0.7,
    waveformSeed: 103,
    waveformPeaks: [0.85, 0.32, 0.95, 0.25, 0.88, 0.48, 0.78, 0.22, 0.6, 0.3, 0.15, 0.05],
  },
  {
    id: 'sfx_trans_film_burn',
    category: 'transitions',
    name: 'Film Burn Analógico',
    nameEn: 'Analog Film Burn',
    description: 'Textura quente de película e brilho suave para light leaks.',
    descriptionEn: 'Warm analog crackle and swell for film burn transitions.',
    duration: 1.1,
    waveformSeed: 104,
    waveformPeaks: [0.18, 0.36, 0.62, 0.84, 0.91, 0.76, 0.65, 0.48, 0.34, 0.22, 0.12, 0.04],
  },
  // Whooshes
  {
    id: 'sfx_whoosh_fast',
    category: 'whooshes',
    name: 'Whoosh Whip Rápido',
    nameEn: 'Fast Whip Whoosh',
    description: 'Passagem veloz esquerda-direita ideal para Whip Pan e Cross Zoom.',
    descriptionEn: 'High-velocity stereo air whip for Whip Pan and Cross Zoom.',
    duration: 0.6,
    waveformSeed: 201,
    waveformPeaks: [0.14, 0.42, 0.78, 0.96, 0.85, 0.55, 0.3, 0.16, 0.09, 0.05, 0.03, 0.01],
  },
  {
    id: 'sfx_whoosh_deep',
    category: 'whooshes',
    name: 'Whoosh Cinematográfico',
    nameEn: 'Deep Cinema Whoosh',
    description: 'Varredura ampla com peso nos graves para transições dramáticas.',
    descriptionEn: 'Wide resonant air sweep with sub weight for big transitions.',
    duration: 1.1,
    waveformSeed: 202,
    waveformPeaks: [0.08, 0.24, 0.48, 0.76, 0.95, 0.88, 0.68, 0.45, 0.28, 0.15, 0.08, 0.03],
  },
  {
    id: 'sfx_whoosh_air',
    category: 'whooshes',
    name: 'Brisa Suave (Swish)',
    nameEn: 'Soft Air Swish',
    description: 'Deslize aéreo leve e limpo para legendas e slides.',
    descriptionEn: 'Light airy swish for smooth slides and lower-thirds.',
    duration: 0.8,
    waveformSeed: 203,
    waveformPeaks: [0.1, 0.28, 0.56, 0.78, 0.72, 0.5, 0.32, 0.18, 0.1, 0.05, 0.02, 0.01],
  },
  {
    id: 'sfx_whoosh_reverse',
    category: 'whooshes',
    name: 'Whoosh Reverso (Sucção)',
    nameEn: 'Reverse Suck-In Whoosh',
    description: 'Sucção reversa que termina seca exatamente no frame do corte.',
    descriptionEn: 'Reverse suction sweep ending cleanly right on the edit point.',
    duration: 0.9,
    waveformSeed: 204,
    waveformPeaks: [0.04, 0.08, 0.14, 0.22, 0.33, 0.46, 0.62, 0.79, 0.96, 0.84, 0.25, 0.04],
  },
  // Clicks & UI
  {
    id: 'sfx_click_mechanical',
    category: 'clicks',
    name: 'Clique Mecânico Tátil',
    nameEn: 'Tactile Mechanical Click',
    description: 'Clique curto e definido para marcadores e destaques visuais.',
    descriptionEn: 'Crisp mechanical click for markers and visual callouts.',
    duration: 0.25,
    waveformSeed: 301,
    waveformPeaks: [0.98, 0.52, 0.18, 0.08, 0.04, 0.02, 0.01, 0.01, 0, 0, 0, 0],
  },
  {
    id: 'sfx_click_pop',
    category: 'clicks',
    name: 'Pop Social (Bolha)',
    nameEn: 'Social Pop',
    description: 'Pop limpo e moderno para entrada de textos e legendas.',
    descriptionEn: 'Clean pitch-drop pop for social titles and captions.',
    duration: 0.22,
    waveformSeed: 302,
    waveformPeaks: [0.92, 0.68, 0.28, 0.1, 0.04, 0.02, 0.01, 0, 0, 0, 0, 0],
  },
  {
    id: 'sfx_click_ui_confirm',
    category: 'clicks',
    name: 'Toque Cristalino (Ping)',
    nameEn: 'Glass UI Ping',
    description: 'Toque harmônico suave ideal para notificações e destaques.',
    descriptionEn: 'Gentle harmonic glass tap ideal for callouts and highlights.',
    duration: 0.45,
    waveformSeed: 303,
    waveformPeaks: [0.95, 0.7, 0.52, 0.36, 0.24, 0.16, 0.1, 0.06, 0.03, 0.02, 0.01, 0],
  },
  {
    id: 'sfx_click_camera_snap',
    category: 'clicks',
    name: 'Obturador DSLR (Snap)',
    nameEn: 'DSLR Shutter Snap',
    description: 'Duplo estalo clássico de câmera fotográfica para freeze frames.',
    descriptionEn: 'Classic double DSLR camera shutter click for freeze frames.',
    duration: 0.35,
    waveformSeed: 304,
    waveformPeaks: [0.96, 0.35, 0.12, 0.88, 0.42, 0.16, 0.07, 0.03, 0.01, 0, 0, 0],
  },
];

export function findSfxPreset(sfxId?: string): SfxPresetItem | undefined {
  if (!sfxId) return undefined;
  return PRELOADED_SFX_LIBRARY.find((item) => item.id === sfxId);
}

function pseudoNoise(index: number, seed: number): number {
  const x = Math.sin((index + 1) * 12.9898 + seed * 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

/**
 * Generates deterministic, broadcast-clean stereo PCM samples for any preloaded SFX preset.
 * Pure function so it can be verified directly in unit tests as well as Web Audio playback/export.
 */
export function generateSfxSamples(
  sfxId: string,
  sampleRate = 44100,
  overrideDuration?: number
): { left: Float32Array; right: Float32Array; durationSec: number } {
  const preset = findSfxPreset(sfxId) || PRELOADED_SFX_LIBRARY[0];
  const durationSec = Math.max(0.15, overrideDuration ?? preset.duration);
  const totalSamples = Math.max(1, Math.floor(durationSec * sampleRate));
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  let lpL = 0;
  let lpR = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const u = t / durationSec;
    const fadeIn = Math.min(1, t / 0.004);
    const fadeOut = Math.min(1, (durationSec - t) / 0.012);
    const edgeGuard = fadeIn * fadeOut;

    let sL = 0;
    let sR = 0;

    if (preset.id === 'sfx_trans_cinematic_hit') {
      const freq = 145 * Math.exp(-3.4 * t) + 36;
      const sub = Math.sin(2 * Math.PI * freq * t) * Math.exp(-2.3 * t);
      const transient = pseudoNoise(i, 11) * Math.exp(-38 * t) * 0.6;
      const body = sub * 0.85 + transient;
      sL = body;
      sR = body * 0.98 + Math.sin(2 * Math.PI * (freq * 1.01) * t) * Math.exp(-2.6 * t) * 0.12;
    } else if (preset.id === 'sfx_trans_riser') {
      const env = Math.pow(u, 2.2) * (u < 0.94 ? 1 : Math.max(0, (1 - u) / 0.06));
      const freq = 90 + Math.pow(u, 2.1) * 780;
      const tone = Math.sin(2 * Math.PI * freq * t) * 0.45 + Math.sin(2 * Math.PI * freq * 1.5 * t) * 0.18;
      const nL = pseudoNoise(i, 21);
      const nR = pseudoNoise(i, 22);
      const alpha = 0.04 + u * 0.35;
      lpL = lpL + alpha * (nL - lpL);
      lpR = lpR + alpha * (nR - lpR);
      sL = (tone + lpL * 0.7) * env * 0.72;
      sR = (tone + lpR * 0.7) * env * 0.72;
    } else if (preset.id === 'sfx_trans_glitch') {
      const gate = Math.floor(u * 14) % 2 === 0 ? 1 : 0.25;
      const env = Math.sin(u * Math.PI) * gate;
      const carrier = 240 + Math.floor(u * 10) * 170;
      const mod = Math.sin(2 * Math.PI * 520 * t) * 3.5;
      const fm = Math.sin(2 * Math.PI * carrier * t + mod);
      const crushed = Math.round(fm * 5) / 5;
      sL = (crushed * 0.55 + pseudoNoise(i, 31) * 0.35) * env * 0.75;
      sR = (crushed * 0.55 + pseudoNoise(i, 32) * 0.35) * env * 0.75;
    } else if (preset.id === 'sfx_trans_film_burn') {
      const env = Math.sin(u * Math.PI);
      const nL = pseudoNoise(i, 41);
      const nR = pseudoNoise(i, 42);
      lpL = lpL + 0.08 * (nL - lpL);
      lpR = lpR + 0.08 * (nR - lpR);
      const crackleL = Math.abs(nL) > 0.95 ? nL * 0.55 : 0;
      const crackleR = Math.abs(nR) > 0.95 ? nR * 0.55 : 0;
      const warmHum = Math.sin(2 * Math.PI * 115 * t) * 0.22;
      sL = (lpL * 0.75 + crackleL + warmHum) * env * 0.7;
      sR = (lpR * 0.75 + crackleR + warmHum) * env * 0.7;
    } else if (preset.id === 'sfx_whoosh_fast' || preset.id === 'sfx_whoosh_deep' || preset.id === 'sfx_whoosh_air') {
      const bell = Math.pow(Math.sin(u * Math.PI), 1.35);
      const cutoff = preset.id === 'sfx_whoosh_air' ? 0.28 : preset.id === 'sfx_whoosh_deep' ? 0.09 : 0.18;
      const nL = pseudoNoise(i, preset.waveformSeed);
      const nR = pseudoNoise(i, preset.waveformSeed + 7);
      const dynAlpha = Math.min(0.65, cutoff * (0.4 + 1.4 * bell));
      lpL = lpL + dynAlpha * (nL - lpL);
      lpR = lpR + dynAlpha * (nR - lpR);
      const panL = Math.cos(u * Math.PI * 0.5);
      const panR = Math.sin(u * Math.PI * 0.5);
      const subBoost = preset.id === 'sfx_whoosh_deep' ? Math.sin(2 * Math.PI * (72 - 22 * u) * t) * 0.38 : 0;
      sL = (lpL * 0.9 * (0.45 + 0.65 * panL) + subBoost) * bell * 0.85;
      sR = (lpR * 0.9 * (0.45 + 0.65 * panR) + subBoost) * bell * 0.85;
    } else if (preset.id === 'sfx_whoosh_reverse') {
      const env = Math.pow(u, 2.6) * (u < 0.95 ? 1 : Math.max(0, (1 - u) / 0.05));
      const nL = pseudoNoise(i, 51);
      const nR = pseudoNoise(i, 52);
      const alpha = 0.05 + u * 0.32;
      lpL = lpL + alpha * (nL - lpL);
      lpR = lpR + alpha * (nR - lpR);
      const tone = Math.sin(2 * Math.PI * (140 + u * 340) * t) * 0.25;
      sL = (lpL * 0.95 + tone) * env * 0.82;
      sR = (lpR * 0.95 + tone) * env * 0.82;
    } else if (preset.id === 'sfx_click_mechanical') {
      const env = Math.exp(-52 * t);
      const ping = Math.sin(2 * Math.PI * 1850 * t) * 0.45 + Math.sin(2 * Math.PI * 3400 * t) * 0.28;
      const snap = pseudoNoise(i, 61) * 0.55;
      sL = (ping + snap) * env * 0.9;
      sR = (ping + pseudoNoise(i, 62) * 0.55) * env * 0.9;
    } else if (preset.id === 'sfx_click_pop') {
      const freq = 580 * Math.exp(-26 * t) + 140;
      const env = Math.exp(-24 * t);
      const pop = Math.sin(2 * Math.PI * freq * t);
      sL = pop * env * 0.85;
      sR = pop * env * 0.85;
    } else if (preset.id === 'sfx_click_ui_confirm') {
      const env = Math.exp(-9.5 * t);
      const tone =
        Math.sin(2 * Math.PI * 1046.5 * t) * 0.55 +
        Math.sin(2 * Math.PI * 1567.98 * t) * 0.3 +
        Math.sin(2 * Math.PI * 2093.0 * t) * 0.14;
      sL = tone * env * 0.72;
      sR = tone * env * 0.72;
    } else {
      // sfx_click_camera_snap (double shutter click)
      const firstEnv = Math.exp(-58 * t);
      const t2 = t - 0.085;
      const secondEnv = t2 >= 0 ? Math.exp(-52 * t2) * 0.88 : 0;
      const click1 = (pseudoNoise(i, 71) * 0.65 + Math.sin(2 * Math.PI * 2100 * t) * 0.35) * firstEnv;
      const click2 =
        t2 >= 0
          ? (pseudoNoise(i, 73) * 0.6 + Math.sin(2 * Math.PI * 1700 * t2) * 0.4) * secondEnv
          : 0;
      sL = (click1 + click2) * 0.88;
      sR = (click1 + click2) * 0.88;
    }

    left[i] = Math.max(-0.95, Math.min(0.95, sL * edgeGuard));
    right[i] = Math.max(-0.95, Math.min(0.95, sR * edgeGuard));
  }

  return { left, right, durationSec };
}

const sfxBufferCache = new Map<string, AudioBuffer>();

export function buildSfxAudioBuffer(
  ctx: BaseAudioContext,
  sfxId: string,
  overrideDuration?: number
): AudioBuffer {
  const key = `${sfxId}_${Math.round(ctx.sampleRate)}_${overrideDuration ?? 'def'}`;
  const cached = sfxBufferCache.get(key);
  if (cached) return cached;

  const { left, right } = generateSfxSamples(sfxId, ctx.sampleRate || 44100, overrideDuration);
  const buffer = ctx.createBuffer(2, left.length, ctx.sampleRate || 44100);
  buffer.getChannelData(0).set(left);
  buffer.getChannelData(1).set(right);
  sfxBufferCache.set(key, buffer);
  return buffer;
}

let previewAudioCtx: AudioContext | null = null;
let activePreviewSource: AudioBufferSourceNode | null = null;

export async function auditionSfxPreset(sfxId: string): Promise<void> {
  if (typeof window === 'undefined') return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  if (!previewAudioCtx) {
    previewAudioCtx = new AudioCtx();
  }
  if (previewAudioCtx.state === 'suspended') {
    await previewAudioCtx.resume().catch(() => {});
  }
  if (activePreviewSource) {
    try {
      activePreviewSource.stop();
      activePreviewSource.disconnect();
    } catch {
      // ignore
    }
    activePreviewSource = null;
  }

  const buf = buildSfxAudioBuffer(previewAudioCtx, sfxId);
  const src = previewAudioCtx.createBufferSource();
  src.buffer = buf;
  const gain = previewAudioCtx.createGain();
  gain.gain.value = 0.85;
  src.connect(gain);
  gain.connect(previewAudioCtx.destination);
  src.onended = () => {
    if (activePreviewSource === src) activePreviewSource = null;
  };
  src.start();
  activePreviewSource = src;
}

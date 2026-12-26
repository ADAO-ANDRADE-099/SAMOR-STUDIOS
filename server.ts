import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), '.cloud-data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const STORE_FILE = path.join(DATA_DIR, 'store.json');

const ALLOWED_MEDIA_MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/wave': 'wav',
  'audio/ogg': 'ogg',
  'audio/webm': 'weba',
  'audio/mp4': 'm4a',
  'audio/aac': 'aac',
};

interface StoreData {
  projects: Record<string, any>;
  luts: Record<string, any>;
  shares: Record<string, any>;
}

function ensureStore(): StoreData {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_FILE)) {
    const now = new Date().toISOString();
    const neutralCurves = {
      master: [
        { x: 0, y: 0 },
        { x: 0.25, y: 0.25 },
        { x: 0.75, y: 0.75 },
        { x: 1, y: 1 },
      ],
      red: [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
      ],
      green: [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
      ],
      blue: [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
      ],
    };
    const neutralNodes = {
      exposure: true,
      balance: true,
      curvesAndLut: true,
      filmEffects: true,
    };

    const projA = {
      id: 'proj_cloud_alpes',
      name: 'Reels Viagem Alpes',
      aspectRatio: '9:16',
      fps: 30,
      clips: [
        {
          id: 'c_alpes_1',
          mediaId: 'media_alpine_drone',
          name: 'A004_DroneAlpes_4K.mov',
          type: 'image',
          src: '/src/assets/images/clip_alpine_mist_1796057301895.jpg',
          startTime: 0,
          duration: 3.5,
          inPoint: 0,
          speed: 1,
          scale: 1.05,
          panX: 0,
          panY: 0,
          transitionIn: 'fade-black',
          transitionDuration: 0.4,
          volume: 1,
          grade: {
            presetId: 'teal-orange',
            presetName: 'Teal & Orange Pro',
            lift: { r: -0.06, g: 0.02, b: 0.06, luma: -0.02 },
            gamma: { r: 0.03, g: 0, b: -0.02, luma: 0.02 },
            gain: { r: 0.06, g: 0.02, b: -0.05, luma: 0.02 },
            offset: { r: 0, g: 0, b: 0, luma: 0 },
            temperature: 10,
            tint: -2,
            contrast: 1.14,
            pivot: 0.48,
            saturation: 1.1,
            vibrance: 0.16,
            highlights: -0.1,
            shadows: 0.06,
            clarity: 0.15,
            vignette: 0.16,
            filmGrain: 0.08,
            curves: neutralCurves,
            nodes: neutralNodes,
          },
        },
        {
          id: 'c_alpes_2',
          mediaId: 'media_golden_street',
          name: 'A001_HoraDourada_35mm.mov',
          type: 'image',
          src: '/src/assets/images/clip_golden_cinema_1796057301196.jpg',
          startTime: 3.5,
          duration: 3.5,
          inPoint: 0,
          speed: 1,
          scale: 1.04,
          panX: 0,
          panY: 0,
          transitionIn: 'dissolve',
          transitionDuration: 0.5,
          volume: 1,
          grade: {
            presetId: 'ai-skin-warm',
            presetName: 'Pele Natural Quente',
            lift: { r: -0.01, g: 0, b: 0.02, luma: 0 },
            gamma: { r: 0.04, g: 0.01, b: -0.03, luma: 0.03 },
            gain: { r: 0.02, g: 0.01, b: -0.01, luma: 0 },
            offset: { r: 0, g: 0, b: 0, luma: 0 },
            temperature: 10,
            tint: 3,
            contrast: 1.06,
            pivot: 0.48,
            saturation: 1.02,
            vibrance: 0.16,
            highlights: -0.08,
            shadows: 0.1,
            clarity: 0,
            vignette: 0,
            filmGrain: 0,
            curves: neutralCurves,
            nodes: neutralNodes,
          },
        },
      ],
      textOverlays: [
        {
          id: 'txt_alpes_1',
          text: 'Amanhecer nos Alpes',
          startTime: 0.4,
          duration: 2.6,
          position: 'center',
          style: 'bold-social',
          color: '#ECEEF2',
          fontSize: 30,
        },
      ],
      audioClips: [],
      updatedAt: now,
      cloudSyncedAt: now,
    };

    const projB = {
      id: 'proj_cloud_estudio',
      name: 'Review Setup Estúdio',
      aspectRatio: '16:9',
      fps: 30,
      clips: [
        {
          id: 'c_est_1',
          mediaId: 'media_creator_studio',
          name: 'A002_EstudioCreator_Key.mov',
          type: 'image',
          src: '/src/assets/images/clip_creator_studio_1796057301736.jpg',
          startTime: 0,
          duration: 4.0,
          inPoint: 0,
          speed: 1,
          scale: 1.02,
          panX: 0,
          panY: 0,
          transitionIn: 'none',
          transitionDuration: 0.4,
          volume: 1,
          grade: {
            presetId: 'vlog-crisp',
            presetName: 'Vlog Claro & Nítido',
            lift: { r: 0, g: 0, b: 0, luma: 0 },
            gamma: { r: 0.01, g: 0, b: -0.01, luma: 0.04 },
            gain: { r: 0.01, g: 0.01, b: 0, luma: 0.04 },
            offset: { r: 0, g: 0, b: 0, luma: 0 },
            temperature: 4,
            tint: 0,
            contrast: 1.12,
            pivot: 0.5,
            saturation: 1.08,
            vibrance: 0.2,
            highlights: -0.06,
            shadows: 0.14,
            clarity: 0.25,
            vignette: 0,
            filmGrain: 0,
            curves: neutralCurves,
            nodes: neutralNodes,
          },
        },
        {
          id: 'c_est_2',
          mediaId: 'media_neon_rain',
          name: 'A003_NoiteChuva_50mm.mov',
          type: 'image',
          src: '/src/assets/images/clip_neon_night_1796057301103.jpg',
          startTime: 4.0,
          duration: 3.5,
          inPoint: 0,
          speed: 1,
          scale: 1.04,
          panX: 0,
          panY: 0,
          transitionIn: 'slide-left',
          transitionDuration: 0.5,
          volume: 1,
          grade: {
            presetId: 'kodak-2383',
            presetName: 'Kodak 2383 Cinema',
            lift: { r: -0.02, g: 0.01, b: 0.04, luma: -0.03 },
            gamma: { r: 0.03, g: 0.01, b: -0.02, luma: 0.01 },
            gain: { r: 0.05, g: 0.02, b: -0.04, luma: 0.02 },
            offset: { r: 0, g: 0, b: 0, luma: 0 },
            temperature: 8,
            tint: 2,
            contrast: 1.18,
            pivot: 0.46,
            saturation: 1.06,
            vibrance: 0.12,
            highlights: -0.14,
            shadows: -0.06,
            clarity: 0,
            vignette: 0.22,
            filmGrain: 0.12,
            curves: neutralCurves,
            nodes: neutralNodes,
          },
        },
      ],
      textOverlays: [],
      audioClips: [],
      updatedAt: now,
      cloudSyncedAt: now,
    };

    const initialData: StoreData = {
      projects: {
        [projA.id]: {
          id: projA.id,
          name: projA.name,
          aspectRatio: projA.aspectRatio,
          fps: projA.fps,
          clipCount: projA.clips.length,
          totalDuration: 7.0,
          updatedAt: now,
          project: projA,
        },
        [projB.id]: {
          id: projB.id,
          name: projB.name,
          aspectRatio: projB.aspectRatio,
          fps: projB.fps,
          clipCount: projB.clips.length,
          totalDuration: 7.5,
          updatedAt: now,
          project: projB,
        },
      },
      luts: {},
      shares: {},
    };
    fs.writeFileSync(STORE_FILE, JSON.stringify(initialData, null, 2), 'utf-8');
    return initialData;
  }
  try {
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return {
      projects: parsed.projects || {},
      luts: parsed.luts || {},
      shares: parsed.shares || {},
    };
  } catch {
    return { projects: {}, luts: {}, shares: {} };
  }
}

function writeStore(data: StoreData): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${STORE_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpFile, STORE_FILE);
}

function createRateLimiter(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, number[]>();
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const history = (buckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (history.length >= maxRequests) {
      res.status(429).json({
        error: 'Muitas solicitações em sequência. Aguarde alguns segundos antes de tentar novamente.',
      });
      return;
    }
    history.push(now);
    buckets.set(key, history);
    if (buckets.size > 500) {
      for (const [k, list] of buckets.entries()) {
        if (list.every((ts) => now - ts >= windowMs)) {
          buckets.delete(k);
        }
      }
    }
    next();
  };
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  const aiRateLimit = createRateLimiter(30, 60_000);
  const uploadRateLimit = createRateLimiter(25, 60_000);

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(getGeminiClient()),
      storageReady: true,
      timestamp: new Date().toISOString(),
    });
  });

  // Persistent Media Upload Endpoint (raw binary stream up to 30MB with strict MIME & path confinement)
  app.post(
    '/api/media/upload',
    uploadRateLimit,
    express.raw({ type: '*/*', limit: '30mb' }),
    (req, res) => {
      const contentType = String(req.headers['content-type'] || '')
        .split(';')[0]
        .trim()
        .toLowerCase();
      const ext = ALLOWED_MEDIA_MIME_EXT[contentType];
      if (!ext) {
        res.status(415).json({ error: 'Formato de mídia não suportado.' });
        return;
      }

      const bodyBuf = req.body;
      if (!Buffer.isBuffer(bodyBuf) || bodyBuf.length === 0) {
        res.status(400).json({ error: 'Arquivo vazio.' });
        return;
      }

      if (!fs.existsSync(UPLOADS_DIR)) {
        fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      }

      const fileName = `media_${crypto.randomBytes(8).toString('hex')}.${ext}`;
      const targetPath = path.resolve(UPLOADS_DIR, fileName);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Caminho inválido.' });
        return;
      }

      fs.writeFileSync(targetPath, bodyBuf);
      res.json({
        url: `/api/media/${fileName}`,
        size: bodyBuf.length,
        mimeType: contentType,
      });
    }
  );

  // Persistent Media Read Endpoint (with path traversal confinement)
  app.get('/api/media/:filename', (req, res) => {
    const safeBase = path.basename(String(req.params.filename || ''));
    if (!/^[a-zA-Z0-9_.-]+$/.test(safeBase)) {
      res.status(400).json({ error: 'Nome de arquivo inválido.' });
      return;
    }
    const targetPath = path.resolve(UPLOADS_DIR, safeBase);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'Mídia não encontrada.' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(targetPath);
  });

  app.use(express.json({ limit: '15mb' }));
  app.use('/api/ai', aiRateLimit);

  // AI Color Correction Endpoint (Gemini Vision)
  app.post('/api/ai/auto-color', async (req, res) => {
    const { imageBase64, mode, currentGrade, lang } = req.body || {};
    const isEn = lang === 'en';
    if (!imageBase64 || typeof imageBase64 !== 'string') {
      res.status(400).json({
        error: isEn
          ? 'Base64 video frame is required for analysis.'
          : 'Frame de vídeo em base64 é obrigatório para análise.',
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Chave GEMINI_API_KEY não configurada no painel Settings > Secrets.',
      });
      return;
    }

    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
    const modePromptMap: Record<string, string> = {
      'skin-balance':
        'Foque exclusivamente em equilibrar tons de pele humanos (alinhando à linha de tom de pele no vetorscópio, evitando pele avermelhada, amarelada ou esverdeada), mantendo exposição natural e contraste suave nos meios-tons.',
      'auto-white-balance':
        'Foque em corrigir automaticamente o balanço de branco (temperature e tint) neutralizando dominantes de cor (tungstênio alaranjado, fluorescente verde/magenta, sombra azulada excessiva) para branco e cinza verdadeiros.',
      'cinema-quick':
        'Faça uma correção completa rápida para criadores de conteúdo: equilibre o balanço de branco, proteja e valorize os tons de pele, recupere realces/sombras e aplique contraste cinematográfico limpo e saturação natural.',
    };

    const taskInstruction = modePromptMap[String(mode)] || modePromptMap['cinema-quick'];

    const systemInstruction = isEn
      ? `You are a senior professional colorist specializing in DaVinci Resolve.
Analyze the submitted video frame and return precise, subtle numeric primary color correction adjustments in JSON.
Safe limits to prevent artificial clipping:
- temperature: number between -45 and 45 (negative cools/blue, positive warms/amber)
- tint: number between -40 and 40 (negative adds green against magenta, positive adds magenta against green)
- contrast: number between 0.85 and 1.35 (1.0 is neutral)
- pivot: number between 0.35 and 0.65 (0.5 is neutral)
- saturation: number between 0.80 and 1.30 (1.0 is neutral)
- vibrance: number between -0.25 and 0.45 (0 is neutral, protects skin tones)
- highlights: number between -0.45 and 0.35 (0 is neutral)
- shadows: number between -0.35 and 0.45 (0 is neutral)
- gammaR, gammaG, gammaB, gammaLuma: subtle numbers between -0.15 and 0.15 to balance midtones and skin
- liftLuma: number between -0.12 and 0.12 for black point
- gainLuma: number between -0.15 and 0.15 for white point
- diagnosisPt: short summary in English (max 18 words) explaining what was detected and adjusted.
- detectedLighting: short lighting description in English (e.g., "Golden natural light", "Indoor tungsten", "Cool mixed light").
- skinToneStatus: short skin tone description in English (e.g., "Balanced skin (+subtle warmth)", "No dominant skin").`
      : `Você é um colorista profissional sênior especialista em DaVinci Resolve.
Analise o frame de vídeo enviado e retorne ajustes numéricos precisos e sutis para correção primária de cor em JSON.
Limites seguros para evitar exageros artificiais:
- temperature: número entre -45 e 45 (negativo esfria/azul, positivo aquece/âmbar)
- tint: número entre -40 e 40 (negativo corrige magenta adicionando verde, positivo corrige esverdeado adicionando magenta)
- contrast: número entre 0.85 e 1.35 (1.0 é neutro)
- pivot: número entre 0.35 e 0.65 (0.5 é neutro)
- saturation: número entre 0.80 e 1.30 (1.0 é neutro)
- vibrance: número entre -0.25 e 0.45 (0 é neutro, protege tons de pele)
- highlights: número entre -0.45 e 0.35 (0 é neutro)
- shadows: número entre -0.35 e 0.45 (0 é neutro)
- gammaR, gammaG, gammaB, gammaLuma: números sutis entre -0.15 e 0.15 para equilibrar meios-tons e pele
- liftLuma: número entre -0.12 e 0.12 para ponto preto
- gainLuma: número entre -0.15 e 0.15 para ponto branco
- diagnosisPt: resumo curto em português (máximo 18 palavras) explicando o que foi detectado na imagem e o ajuste feito.
- detectedLighting: descrição curta em português da iluminação detectada (ex: "Luz natural dourada", "Tungstênio interno", "Luz mista fria").
- skinToneStatus: descrição curta em português (ex: "Pele equilibrada (+calor sutil)", "Sem pele predominante").`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: 'image/jpeg',
                data: cleanBase64,
              },
            },
            {
              text: `${taskInstruction}\n\nEstado atual resumido: temp=${currentGrade?.temperature ?? 0}, tint=${currentGrade?.tint ?? 0}, contrast=${currentGrade?.contrast ?? 1}. Retorne os novos valores calibrados absolutos para este frame.`,
            },
          ],
        },
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              temperature: { type: Type.NUMBER },
              tint: { type: Type.NUMBER },
              contrast: { type: Type.NUMBER },
              pivot: { type: Type.NUMBER },
              saturation: { type: Type.NUMBER },
              vibrance: { type: Type.NUMBER },
              highlights: { type: Type.NUMBER },
              shadows: { type: Type.NUMBER },
              gammaR: { type: Type.NUMBER },
              gammaG: { type: Type.NUMBER },
              gammaB: { type: Type.NUMBER },
              gammaLuma: { type: Type.NUMBER },
              liftLuma: { type: Type.NUMBER },
              gainLuma: { type: Type.NUMBER },
              diagnosisPt: { type: Type.STRING },
              detectedLighting: { type: Type.STRING },
              skinToneStatus: { type: Type.STRING },
            },
            required: [
              'temperature',
              'tint',
              'contrast',
              'pivot',
              'saturation',
              'vibrance',
              'highlights',
              'shadows',
              'gammaR',
              'gammaG',
              'gammaB',
              'gammaLuma',
              'liftLuma',
              'gainLuma',
              'diagnosisPt',
              'detectedLighting',
              'skinToneStatus',
            ],
          },
        },
      });

      const rawText = (response.text || '{}').trim();
      const parsed = JSON.parse(rawText);
      res.json({ adjustment: parsed });
    } catch (err: any) {
      const status = err?.status || 500;
      const msg = err?.message || 'Erro ao analisar frame com Gemini.';
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: msg });
    }
  });

  // AI Scene Detection Endpoint (Gemini Vision multimodal frame-sequence analysis)
  app.post('/api/ai/detect-scenes', async (req, res) => {
    const { clipName, clipDurationSec, frames, lang } = req.body || {};
    const isEn = lang === 'en';
    if (!Array.isArray(frames) || frames.length < 2) {
      res.status(400).json({
        error: isEn
          ? 'At least 2 frames are required to detect scene cuts.'
          : 'Pelo menos 2 quadros são necessários para detectar cenas.',
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: isEn
          ? 'GEMINI_API_KEY is not configured in Settings > Secrets.'
          : 'Chave GEMINI_API_KEY não configurada no painel Settings > Secrets.',
      });
      return;
    }

    const dur = Number(clipDurationSec || 10);
    const parts: any[] = [];
    const safeFrames = frames.slice(0, 18);

    for (const f of safeFrames) {
      const clean = String(f.imageBase64 || '').replace(/^data:image\/\w+;base64,/, '');
      if (!clean) continue;
      parts.push({
        text: `Quadro em t=${Number(f.timeOffsetSec || 0).toFixed(2)}s (variação visual medida=${Number(
          f.pixelDelta || 0
        ).toFixed(3)})`,
      });
      parts.push({
        inlineData: {
          mimeType: 'image/jpeg',
          data: clean,
        },
      });
    }

    parts.push({
      text: `Analise esta sequência de quadros do vídeo "${String(
        clipName || 'Clipe'
      )}" (duração total ${dur.toFixed(2)}s). Identifique exclusivamente as mudanças reais de cena, troca de ambiente, mudança brusca de ângulo/enquadramento ou corte editorial entre dois quadros consecutivos. Ignore movimentos suaves de câmera dentro da mesma cena. Para cada mudança de cena detectada, informe o timestampSec exato do corte (entre os dois quadros onde ocorreu a mudança, dentro de 0.35s a ${(
        dur - 0.35
      ).toFixed(2)}s).`,
    });

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          systemInstruction: isEn
            ? 'You are a video editing assistant specializing in shot logging and automatic scene cut detection. Return strict JSON with detected cuts, writing summaryPt, sceneLabel, and reasonPt in English.'
            : 'Você é um assistente de edição de vídeo especialista em decupagem e detecção automática de cortes de cena. Retorne JSON estrito com os cortes detectados em português.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summaryPt: { type: Type.STRING },
              cuts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    timestampSec: { type: Type.NUMBER },
                    sceneLabel: { type: Type.STRING },
                    reasonPt: { type: Type.STRING },
                    confidence: { type: Type.NUMBER },
                  },
                  required: ['timestampSec', 'sceneLabel', 'reasonPt', 'confidence'],
                },
              },
            },
            required: ['summaryPt', 'cuts'],
          },
        },
      });

      const rawText = (response.text || '{}').trim();
      const parsed = JSON.parse(rawText);
      const rawCuts = Array.isArray(parsed.cuts) ? parsed.cuts : [];

      const sanitizedCuts: any[] = [];
      const sorted = [...rawCuts]
        .filter((c) => Number.isFinite(c.timestampSec))
        .sort((a, b) => Number(a.timestampSec) - Number(b.timestampSec));

      for (const c of sorted) {
        const ts = Number(Number(c.timestampSec).toFixed(2));
        if (ts <= 0.35 || ts >= dur - 0.35) continue;
        const last = sanitizedCuts[sanitizedCuts.length - 1];
        if (last && ts - last.timestampSec < 0.45) continue;
        sanitizedCuts.push({
          timestampSec: ts,
          sceneLabel: String(c.sceneLabel || `Cena ${sanitizedCuts.length + 2}`),
          reasonPt: String(c.reasonPt || 'Mudança de conteúdo visual'),
          confidence: Math.max(0.1, Math.min(1, Number(c.confidence || 0.85))),
        });
      }

      res.json({
        summaryPt: parsed.summaryPt || `${sanitizedCuts.length} cortes de cena identificados.`,
        cuts: sanitizedCuts,
      });
    } catch (err: any) {
      const status = err?.status || 500;
      const msg = err?.message || 'Erro ao detectar cenas com Gemini.';
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: msg });
    }
  });

  // AI Transition Suggestion Endpoint (Gemini Vision comparing adjacent clip frames)
  app.post('/api/ai/suggest-transition', async (req, res) => {
    const {
      prevClipName,
      nextClipName,
      prevFrameBase64,
      nextFrameBase64,
      maxDurationSec,
      lang,
    } = req.body || {};
    const isEn = lang === 'en';

    if (
      !prevFrameBase64 ||
      !nextFrameBase64 ||
      typeof prevFrameBase64 !== 'string' ||
      typeof nextFrameBase64 !== 'string'
    ) {
      res.status(400).json({
        error: isEn
          ? 'Base64 frames of both adjacent clips are required.'
          : 'Quadros em base64 dos dois clipes adjacentes são obrigatórios.',
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: isEn
          ? 'GEMINI_API_KEY is not configured in Settings > Secrets.'
          : 'Chave GEMINI_API_KEY não configurada no painel Settings > Secrets.',
      });
      return;
    }

    const cleanPrev = prevFrameBase64.replace(/^data:image\/\w+;base64,/, '');
    const cleanNext = nextFrameBase64.replace(/^data:image\/\w+;base64,/, '');
    const maxDur = Math.max(0.4, Math.min(1.8, Number(maxDurationSec || 1.2)));

    const VALID_TRANSITIONS = new Set([
      'none',
      'dissolve',
      'fade-black',
      'dip-color',
      'slide-left',
      'slide-right',
      'wipe-left',
      'zoom-in',
      'cross-zoom',
      'glitch',
      'whip-pan',
      'spin-blur',
      'film-burn',
      'iris-circle',
    ]);

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              text: `Quadro final do Clipe Anterior ("${String(prevClipName || 'Clipe A')}"):`,
            },
            {
              inlineData: {
                mimeType: 'image/jpeg',
                data: cleanPrev,
              },
            },
            {
              text: `Quadro inicial do Clipe Seguinte ("${String(nextClipName || 'Clipe B')}"):`,
            },
            {
              inlineData: {
                mimeType: 'image/jpeg',
                data: cleanNext,
              },
            },
            {
              text: `Compare as características visuais (paleta de cores, luminância, contraste de iluminação, tipo de plano/enquadramento e ritmo) entre o final do Clipe Anterior e o início do Clipe Seguinte.
Escolha a melhor transição dentre exatamente estas opções:
- "none": Corte Seco (Hard Cut) — melhor quando há continuidade de ritmo, corte em ação ou contraste intencional em ritmo dinâmico.
- "dissolve": Dissolução Cruzada — melhor para passagem suave de tempo, mudança gradual de atmosfera ou conexão emocional entre ambientes próximos.
- "fade-black": Fade to Black — melhor quando há grande mudança de cena/horário (ex: dia externo para noite escura ou encerramento de capítulo).
- "dip-color": Dip to Color — flash luminoso ou passagem estilizada quando ambos têm tons vibrantes/quentes ou energia de vlog.
- "slide-left": Slide Esquerda — bom para sequência geográfica/narrativa ágil ou comparação lateral de cenas.
- "slide-right": Slide Direita — bom para retorno ou transição dinâmica em estilo social/review.
- "wipe-left": Wipe Horizontal — revelação progressiva quando a composição geométrica favorece varredura.
- "zoom-in": Zoom Dinâmico — transição energética ideal para ritmo acelerado entre planos compatíveis.
- "cross-zoom": Cross Zoom — impulso óptico acelerado com flash sutil para vlogs dinâmicos, música ou transições de alto impacto.
- "glitch": Glitch Digital — corte estilizado com aberração cromática RGB e fatiamento para cenas noturnas, neon, tecnologia ou ritmo urbano.
- "whip-pan": Whip Pan — chicote lateral de alta velocidade quando há forte mudança de locação ou energia.
- "spin-blur": Giro Dinâmico — transição rotacional criativa para planos com geometria compatível.
- "film-burn": Film Burn — vazamento quente de película ideal para cenas douradas, retrô ou externas ensolaradas.
- "iris-circle": Íris Circular — revelação focal centralizada para destaque de assunto ou cena de abertura.

Para recommendedDuration, informe 0 se for "none", ou entre 0.3 e ${maxDur.toFixed(1)} segundos caso contrário.`,
            },
          ],
        },
        config: {
          systemInstruction: isEn
            ? 'You are a senior film editor specializing in pacing and visual continuity. Analyze both adjacent frames and return the ideal transition recommendation in strict JSON, writing visualMatchSummaryPt and reasonPt in English.'
            : 'Você é um montador cinematográfico sênior especialista em ritmo e continuidade visual. Analise os dois quadros adjacentes e retorne a recomendação de transição ideal em JSON estrito em português.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              recommendedTransition: { type: Type.STRING },
              recommendedDuration: { type: Type.NUMBER },
              dipColor: { type: Type.STRING },
              visualMatchSummaryPt: { type: Type.STRING },
              reasonPt: { type: Type.STRING },
              confidence: { type: Type.NUMBER },
            },
            required: [
              'recommendedTransition',
              'recommendedDuration',
              'visualMatchSummaryPt',
              'reasonPt',
              'confidence',
            ],
          },
        },
      });

      const rawText = (response.text || '{}').trim();
      const parsed = JSON.parse(rawText);
      const transition = VALID_TRANSITIONS.has(parsed.recommendedTransition)
        ? parsed.recommendedTransition
        : 'dissolve';

      const duration =
        transition === 'none'
          ? 0.4
          : Math.max(0.2, Math.min(maxDur, Number(Number(parsed.recommendedDuration || 0.5).toFixed(1))));

      res.json({
        suggestion: {
          transition,
          duration,
          dipColor: typeof parsed.dipColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(parsed.dipColor)
            ? parsed.dipColor
            : '#FFFFFF',
          visualMatchSummaryPt: String(
            parsed.visualMatchSummaryPt || 'Análise de contraste, paleta e enquadramento entre os clipes.'
          ),
          reasonPt: String(
            parsed.reasonPt || 'Transição selecionada para equilibrar continuidade visual e ritmo.'
          ),
          confidence: Math.max(0.5, Math.min(0.99, Number(parsed.confidence || 0.88))),
        },
      });
    } catch (err: any) {
      const status = err?.status || 500;
      const msg = err?.message || 'Erro ao sugerir transição com Gemini.';
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: msg });
    }
  });

  // AI Multi-Cam Audio Waveform Synchronization Endpoint
  app.post('/api/ai/sync-multicam', async (req, res) => {
    const { audioTrack, clips, lang } = req.body || {};
    const isEn = lang === 'en';
    if (!audioTrack || !Array.isArray(clips) || clips.length < 2) {
      res.status(400).json({
        error: isEn
          ? 'Select at least 2 video clips and 1 audio track for Multi-Cam synchronization.'
          : 'Selecione pelo menos 2 clipes de vídeo e 1 faixa de áudio para sincronização Multi-Cam.',
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: isEn
          ? 'GEMINI_API_KEY is not configured in Settings > Secrets.'
          : 'Chave GEMINI_API_KEY não configurada no painel Settings > Secrets.',
      });
      return;
    }

    try {
      const clipSummaries = clips.map((c: any, idx: number) => ({
        mediaId: String(c.mediaId),
        name: String(c.name || `Câmera ${idx + 1}`),
        durationSec: Number(c.duration || 5),
        measuredLagSec: Number(c.measuredLagSec || 0),
        measuredCorrelation: Number(c.measuredCorrelation || 0.75),
        waveformBins: Array.isArray(c.waveformPeaks)
          ? c.waveformPeaks.slice(0, 48).map((v: number) => Number(Number(v).toFixed(2)))
          : [],
      }));

      const masterBins = Array.isArray(audioTrack.waveformPeaks)
        ? audioTrack.waveformPeaks.slice(0, 48).map((v: number) => Number(Number(v).toFixed(2)))
        : [];

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Faixa de Áudio Mestre ("${String(audioTrack.name)}", duração ${Number(
          audioTrack.duration || 8
        ).toFixed(2)}s):
Envelope de picos (48 amostras 0..1): ${JSON.stringify(masterBins)}

Clipes de Câmera selecionados para sincronizar contra o áudio mestre:
${JSON.stringify(clipSummaries, null, 2)}

Analise os envelopes de forma de onda (picos de transientes, pausas e energia) e os desvios pré-medidos por correlação cruzada (measuredLagSec / measuredCorrelation).
Para cada clipe, confirme ou refine o syncOffsetSec (entre -3.0 e +3.0 segundos) necessário para alinhar sua forma de onda à faixa de áudio mestre, atribua um rótulo limpo (ex: "Câmera A", "Câmera B", "Câmera C"), informe a confiança (0.5 a 0.99) e gere um resumo curto explicando o alinhamento encontrado.`,
        config: {
          systemInstruction: isEn
            ? 'You are a post-production audio engineer specializing in Multi-Cam waveform sync. Return strict JSON, writing syncSummaryPt and camera labels ("Camera A", "Camera B") in English.'
            : 'Você é um engenheiro de pós-produção especialista em sincronização Multi-Cam por forma de onda de áudio (waveform sync / timecode alignment). Retorne JSON estrito.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              syncSummaryPt: { type: Type.STRING },
              alignments: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    mediaId: { type: Type.STRING },
                    label: { type: Type.STRING },
                    syncOffsetSec: { type: Type.NUMBER },
                    confidence: { type: Type.NUMBER },
                  },
                  required: ['mediaId', 'label', 'syncOffsetSec', 'confidence'],
                },
              },
            },
            required: ['syncSummaryPt', 'alignments'],
          },
        },
      });

      const rawText = (response.text || '{}').trim();
      const parsed = JSON.parse(rawText);
      const rawAlignments = Array.isArray(parsed.alignments) ? parsed.alignments : [];

      const alignments = clipSummaries.map((c: any, idx: number) => {
        const found = rawAlignments.find((a: any) => a.mediaId === c.mediaId) || rawAlignments[idx];
        const rawOffset = Number(found?.syncOffsetSec ?? c.measuredLagSec ?? 0);
        const clampedOffset = Math.max(-3.5, Math.min(3.5, Number(rawOffset.toFixed(2))));
        return {
          mediaId: c.mediaId,
          label: String(found?.label || `Câmera ${String.fromCharCode(65 + idx)}`),
          syncOffsetSec: clampedOffset,
          confidence: Math.max(0.55, Math.min(0.99, Number(found?.confidence ?? c.measuredCorrelation ?? 0.85))),
        };
      });

      res.json({
        syncSummaryPt: String(
          parsed.syncSummaryPt ||
            `${alignments.length} câmeras alinhadas por assinatura de picos de áudio com "${String(
              audioTrack.name
            )}".`
        ),
        alignments,
      });
    } catch (err: any) {
      const status = err?.status || 500;
      const msg = err?.message || 'Erro ao sincronizar Multi-Cam com Gemini.';
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: msg });
    }
  });

  // Cloud Projects API
  app.get('/api/cloud/projects', (_req, res) => {
    const store = ensureStore();
    const list = Object.values(store.projects).sort(
      (a: any, b: any) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    res.json({ projects: list });
  });

  app.get('/api/cloud/projects/:id', (req, res) => {
    const store = ensureStore();
    const item = store.projects[req.params.id];
    if (!item) {
      res.status(404).json({ error: 'Projeto não encontrado na nuvem.' });
      return;
    }
    res.json({ project: item });
  });

  app.post('/api/cloud/projects', (req, res) => {
    const { project, thumbnailDataUrl } = req.body || {};
    if (!project || !project.id || !project.name) {
      res.status(400).json({ error: 'Dados do projeto inválidos.' });
      return;
    }

    const now = new Date().toISOString();
    const clips = Array.isArray(project.clips) ? project.clips : [];
    const totalDuration = clips.reduce((max: number, clip: any) => {
      const end = Number(clip.startTime || 0) + Number(clip.duration || 0);
      return Math.max(max, end);
    }, 0);

    const syncedProject = {
      ...project,
      updatedAt: now,
      cloudSyncedAt: now,
    };

    const summary = {
      id: project.id,
      name: project.name,
      aspectRatio: project.aspectRatio || '16:9',
      fps: project.fps || 30,
      clipCount: clips.length,
      totalDuration,
      thumbnailDataUrl: thumbnailDataUrl || undefined,
      updatedAt: now,
      project: syncedProject,
    };

    const store = ensureStore();
    store.projects[project.id] = summary;
    writeStore(store);

    res.json({ saved: summary });
  });

  app.delete('/api/cloud/projects/:id', (req, res) => {
    const store = ensureStore();
    if (!store.projects[req.params.id]) {
      res.status(404).json({ error: 'Projeto não encontrado.' });
      return;
    }
    delete store.projects[req.params.id];
    writeStore(store);
    res.json({ ok: true });
  });

  // Cloud LUTs / Looks API
  app.get('/api/cloud/luts', (_req, res) => {
    const store = ensureStore();
    const list = Object.values(store.luts).sort(
      (a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    res.json({ luts: list });
  });

  app.post('/api/cloud/luts', (req, res) => {
    const { name, author, category, grade } = req.body || {};
    if (!name || !grade) {
      res.status(400).json({ error: 'Nome e configuração de cor são obrigatórios.' });
      return;
    }
    const id = `lut_${crypto.randomBytes(4).toString('hex')}`;
    const entry = {
      id,
      name: String(name).trim(),
      author: String(author || 'Criador').trim(),
      category: String(category || 'Personalizado').trim(),
      grade,
      createdAt: new Date().toISOString(),
    };
    const store = ensureStore();
    store.luts[id] = entry;
    writeStore(store);
    res.json({ lut: entry });
  });

  app.delete('/api/cloud/luts/:id', (req, res) => {
    const store = ensureStore();
    if (!store.luts[req.params.id]) {
      res.status(404).json({ error: 'Preset não encontrado.' });
      return;
    }
    delete store.luts[req.params.id];
    writeStore(store);
    res.json({ ok: true });
  });

  // Cloud Review Share Links API
  app.post('/api/cloud/share', (req, res) => {
    const { projectId, projectName, aspectRatio, duration, snapshotDataUrl, gradeSummary } = req.body || {};
    if (!projectName || !snapshotDataUrl) {
      res.status(400).json({ error: 'Nome do projeto e frame de prévia são obrigatórios.' });
      return;
    }
    const shareId = crypto.randomBytes(4).toString('hex');
    const session = {
      shareId,
      projectId: projectId || 'proj_local',
      projectName,
      aspectRatio: aspectRatio || '16:9',
      duration: Number(duration || 0),
      snapshotDataUrl,
      gradeSummary: gradeSummary || 'Rec.709 Personalizado',
      status: 'active',
      visibility: 'shared',
      comments: [],
      createdAt: new Date().toISOString(),
    };
    const store = ensureStore();
    store.shares[shareId] = session;
    writeStore(store);
    res.json({ session });
  });

  app.get('/api/cloud/share/:shareId', (req, res) => {
    const store = ensureStore();
    const session = store.shares[req.params.shareId];
    if (!session) {
      res.status(404).json({ error: 'Link de revisão não encontrado.' });
      return;
    }
    res.json({ session });
  });

  app.post('/api/cloud/share/:shareId/approve', (req, res) => {
    const store = ensureStore();
    const session = store.shares[req.params.shareId];
    if (!session) {
      res.status(404).json({ error: 'Sessão de revisão não encontrada.' });
      return;
    }
    session.status = 'approved';
    writeStore(store);
    res.json({ session });
  });

  app.post('/api/cloud/share/:shareId/comments', (req, res) => {
    const store = ensureStore();
    const session = store.shares[req.params.shareId];
    if (!session) {
      res.status(404).json({ error: 'Sessão de revisão não encontrada.' });
      return;
    }
    if (session.status === 'approved') {
      res.status(409).json({ error: 'Sessão de revisão já foi aprovada e encerrada.' });
      return;
    }
    const { author, timecode, timeSeconds, text } = req.body || {};
    if (!text || !String(text).trim()) {
      res.status(400).json({ error: 'Comentário vazio.' });
      return;
    }
    const comment = {
      id: `cmt_${crypto.randomBytes(4).toString('hex')}`,
      author: String(author || 'Revisor').trim(),
      timecode: String(timecode || '00:00:00:00'),
      timeSeconds: Number(timeSeconds || 0),
      text: String(text).trim(),
      createdAt: new Date().toISOString(),
    };
    session.comments.push(comment);
    writeStore(store);
    res.json({ comment, session });
  });

  function readAdSenseEnv() {
    let dotEnvVars: Record<string, string> = {};
    const dotEnvPath = path.resolve(process.cwd(), '.env');
    if (fs.existsSync(dotEnvPath)) {
      try {
        dotEnvVars = dotenv.parse(fs.readFileSync(dotEnvPath, 'utf-8'));
      } catch {
        dotEnvVars = {};
      }
    }
    const pick = (...keys: string[]) => {
      for (const k of keys) {
        const val = String(process.env[k] || dotEnvVars[k] || '').trim();
        if (val) return val;
      }
      return '';
    };
    const rawClient = pick('VITE_ADSENSE_CLIENT_ID', 'ADSENSE_CLIENT_ID');
    const pubMatch = rawClient.match(/^(?:ca-)?(pub-\d{10,20})$/);
    const clientId = pubMatch ? `ca-${pubMatch[1]}` : '';
    const pubId = pubMatch ? pubMatch[1] : '';

    const sanitizeSlot = (val: string) => (/^\d{6,20}$/.test(val) ? val : '');
    const slots = {
      sidebar: sanitizeSlot(pick('VITE_ADSENSE_SLOT_SIDEBAR', 'ADSENSE_SLOT_SIDEBAR')),
      deliver: sanitizeSlot(pick('VITE_ADSENSE_SLOT_DELIVER', 'ADSENSE_SLOT_DELIVER')),
      cloud: sanitizeSlot(pick('VITE_ADSENSE_SLOT_CLOUD', 'ADSENSE_SLOT_CLOUD')),
    };

    return { clientId, pubId, slots };
  }

  // Dynamic Google AdSense runtime config endpoint (supports .env & Cloud Run runtime Secrets)
  app.get('/api/adsense-config', (_req, res) => {
    const { clientId, slots } = readAdSenseEnv();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      configured: Boolean(clientId),
      clientId,
      slots,
    });
  });

  // Google AdSense ads.txt verification endpoint
  app.get('/ads.txt', (_req, res) => {
    const { pubId } = readAdSenseEnv();
    res.type('text/plain');
    if (!pubId) {
      res.status(404).send('# AdSense publisher ID not configured.');
      return;
    }
    res.send(`google.com, ${pubId}, DIRECT, f08c47fec0942fa0\n`);
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AJ_D'ANDRADE STUDIOS server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

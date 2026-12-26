import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Focus, Globe, Sparkles } from 'lucide-react';
import { useLanguage } from './i18n/LanguageContext';
import type {
  AspectRatioPreset,
  AudioPoolTrack,
  AudioTrackClip,
  CloudLutPreset,
  CloudProjectSummary,
  CloudReviewSession,
  ColorGrade,
  MediaAsset,
  ProjectState,
  ScopeType,
  SubtitleClip,
  TextOverlayClip,
  TimelineClip,
  WorkspaceTab,
} from './types/studio';
import {
  BUILTIN_AUDIO_LIBRARY,
  BUILTIN_MEDIA_ASSETS,
  createInitialProject,
} from './data/demoMedia';
import { cloneGrade, createDefaultGrade } from './engine/colorEngine';
import { PreviewMonitor } from './components/PreviewMonitor';
import { TimelineEditor } from './components/TimelineEditor';
import type { SpeechKeepInterval } from './engine/silenceDetection';
import {
  loadAudioBufferForSource,
  preloadClipAudio,
  resolveSoundtrackBuffer,
} from './engine/audioPlaybackEngine';
import {
  resolveClipAudioFades,
  scheduleAudioGainEnvelope,
} from './engine/audioFades';
import {
  buildSfxAudioBuffer,
  findSfxPreset,
  PRELOADED_SFX_LIBRARY,
} from './engine/sfxLibrary';
import { resolveMultiCamSourceAtTime } from './engine/multiCamSync';
import { MediaPoolPanel } from './components/MediaPoolPanel';
import { ColorWorkspacePanel } from './components/ColorWorkspacePanel';
import { ColorScopes } from './components/ColorScopes';
import { DeliverPanel } from './components/DeliverPanel';
import { CloudPanel } from './components/CloudPanel';
import { useFirebase } from './contexts/FirebaseContext';
import {
  addReviewCommentInFirestore,
  approveReviewShareInFirestore,
  createReviewShareInFirestore,
  deleteLutFromFirestore,
  deleteProjectFromFirestore,
  loadReviewShareFromFirestore,
  saveLutToFirestore,
  saveProjectToFirestore,
  subscribeUserLuts,
  subscribeUserProjects,
} from './engine/firestoreCloudService';

const DRAFT_STORAGE_KEY = 'lumina_studio_draft_v1';
const MEDIA_POOL_STORAGE_KEY = 'lumina_studio_media_pool_v1';
const AUDIO_POOL_STORAGE_KEY = 'lumina_studio_audio_pool_v1';

function isPersistentMediaSrc(src?: string): boolean {
  return Boolean(src && !src.startsWith('blob:'));
}

function loadInitialMediaAssets(): MediaAsset[] {
  try {
    const raw = window.localStorage.getItem(MEDIA_POOL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as MediaAsset[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        const builtinIds = new Set(BUILTIN_MEDIA_ASSETS.map((a) => a.id));
        const customAssets = parsed.filter(
          (a) =>
            a &&
            !builtinIds.has(a.id) &&
            isPersistentMediaSrc(a.src) &&
            (!a.multiCam || a.multiCam.angles.every((ang) => isPersistentMediaSrc(ang.src)))
        );
        return [...customAssets, ...BUILTIN_MEDIA_ASSETS];
      }
    }
  } catch {
    // Fallback to built-in media assets
  }
  return BUILTIN_MEDIA_ASSETS;
}

function loadInitialAudioTracks(): AudioPoolTrack[] {
  try {
    const raw = window.localStorage.getItem(AUDIO_POOL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AudioPoolTrack[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        const builtinIds = new Set(BUILTIN_AUDIO_LIBRARY.map((t) => t.id));
        const customTracks = parsed.filter(
          (t) => t && !builtinIds.has(t.id) && (!t.src || isPersistentMediaSrc(t.src))
        );
        return [...customTracks, ...BUILTIN_AUDIO_LIBRARY];
      }
    }
  } catch {
    // Fallback to built-in audio tracks
  }
  return BUILTIN_AUDIO_LIBRARY;
}

function loadInitialProjectDraft(): ProjectState {
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ProjectState;
      if (parsed && Array.isArray(parsed.clips) && parsed.clips.length > 0 && parsed.aspectRatio) {
        return parsed;
      }
    }
  } catch {
    // Fallback to initial project if storage is unavailable or corrupted
  }
  return createInitialProject();
}

function reflowClipsSequentially(clips: TimelineClip[]): TimelineClip[] {
  let cursor = 0;
  return clips.map((clip) => {
    const updated = { ...clip, startTime: Number(cursor.toFixed(3)) };
    cursor += clip.duration;
    return updated;
  });
}

export default function App() {
  const { lang, toggleLang, tr } = useLanguage();
  const { user, authReady, signingIn, signInWithGoogle } = useFirebase();
  const [workspace, setWorkspace] = useState<WorkspaceTab>('edit');
  const [project, setProject] = useState<ProjectState>(() => loadInitialProjectDraft());
  const [mediaAssets, setMediaAssets] = useState<MediaAsset[]>(() => loadInitialMediaAssets());
  const [audioTracks, setAudioTracks] = useState<AudioPoolTrack[]>(() => loadInitialAudioTracks());
  const [selectedClipId, setSelectedClipId] = useState<string | null>('clip_1');
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  // Monitor & Scope state
  const [compareSplit, setCompareSplit] = useState<boolean>(false);
  const [splitRatio, setSplitRatio] = useState<number>(0.5);
  const [showSafeZones, setShowSafeZones] = useState<boolean>(false);
  const [cleanInterface, setCleanInterface] = useState<boolean>(false);
  const [showDiagnostics, setShowDiagnostics] = useState<boolean>(true);
  const [eyedropperActive, setEyedropperActive] = useState<boolean>(false);
  const [scopeType, setScopeType] = useState<ScopeType>('parade');
  const [latestFrameData, setLatestFrameData] = useState<ImageData | null>(null);

  // Cloud state
  const [cloudProjects, setCloudProjects] = useState<CloudProjectSummary[]>([]);
  const [cloudLuts, setCloudLuts] = useState<CloudLutPreset[]>([]);
  const [activeShare, setActiveShare] = useState<CloudReviewSession | null>(null);
  const [loadingCloud, setLoadingCloud] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [undoClipsSnapshot, setUndoClipsSnapshot] = useState<TimelineClip[] | null>(null);

  const captureFrameFnRef = useRef<() => string | null>(() => null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const currentTimeRef = useRef<number>(0);
  currentTimeRef.current = currentTime;
  const activeSoundtrackSrcRef = useRef<{ source: AudioBufferSourceNode; gain: GainNode } | null>(null);
  const activeSfxNodesRef = useRef<
    Array<{ id: string; source: AudioBufferSourceNode; gain: GainNode }>
  >([]);
  const activeClipAudioRef = useRef<{
    source: AudioBufferSourceNode;
    filter: BiquadFilterNode;
    gain: GainNode;
    clipId: string;
  } | null>(null);
  const lastAudioSyncRef = useRef<{ clipId: string | null; timelineTime: number }>({
    clipId: null,
    timelineTime: 0,
  });
  const [analyserNode, setAnalyserNode] = useState<AnalyserNode | null>(null);

  const mainMusicClip = useMemo(
    () => project.audioClips.find((a) => a.kind !== 'sfx'),
    [project.audioClips]
  );

  const sfxScheduleKey = useMemo(
    () =>
      project.audioClips
        .filter((a) => a.kind === 'sfx')
        .map((s) => `${s.id}:${s.sfxId || ''}:${s.startTime}:${s.duration}`)
        .join('|'),
    [project.audioClips]
  );

  const sfxGainKey = useMemo(
    () =>
      project.audioClips
        .filter((a) => a.kind === 'sfx')
        .map((s) => `${s.id}:${s.volume}`)
        .join('|'),
    [project.audioClips]
  );

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const totalDuration = useMemo(
    () =>
      project.clips.reduce(
        (max, clip) => Math.max(max, clip.startTime + clip.duration),
        0
      ),
    [project.clips]
  );

  const activeClipAtPlayhead = useMemo(() => {
    if (project.clips.length === 0) return null;
    const hit = project.clips.find(
      (c) => currentTime >= c.startTime && currentTime < c.startTime + c.duration
    );
    return hit || project.clips[project.clips.length - 1];
  }, [project.clips, currentTime]);

  const selectedClip = useMemo(() => {
    return (
      project.clips.find((c) => c.id === selectedClipId) ||
      activeClipAtPlayhead ||
      project.clips[0] ||
      null
    );
  }, [project.clips, selectedClipId, activeClipAtPlayhead]);

  // Fetch local fallback Cloud Projects & LUTs when signed out, or subscribe to Firestore when authenticated
  const refreshCloudData = useCallback(async () => {
    if (user) return;
    setLoadingCloud(true);
    try {
      const [projRes, lutRes] = await Promise.all([
        fetch('/api/cloud/projects'),
        fetch('/api/cloud/luts'),
      ]);
      if (projRes.ok) {
        const d = await projRes.json();
        setCloudProjects(d.projects || []);
      }
      if (lutRes.ok) {
        const d = await lutRes.json();
        setCloudLuts(d.luts || []);
      }
    } catch {
      // Silent network retry tolerance on boot
    } finally {
      setLoadingCloud(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      void refreshCloudData();
      return;
    }

    setLoadingCloud(true);
    let projectsLoaded = false;
    let lutsLoaded = false;

    const unsubProjects = subscribeUserProjects(
      user.uid,
      (projects) => {
        setCloudProjects(projects);
        projectsLoaded = true;
        if (lutsLoaded) setLoadingCloud(false);
      },
      () => setLoadingCloud(false)
    );

    const unsubLuts = subscribeUserLuts(
      user.uid,
      (luts) => {
        setCloudLuts(luts);
        lutsLoaded = true;
        if (projectsLoaded) setLoadingCloud(false);
      },
      () => setLoadingCloud(false)
    );

    return () => {
      unsubProjects();
      unsubLuts();
    };
  }, [authReady, user, refreshCloudData]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reviewId = params.get('review');
    if (!reviewId || !authReady) return;

    // Try Firestore first (supports both owner and external shared review links), then fall back to local Express store
    loadReviewShareFromFirestore(reviewId)
      .then((session) => {
        if (session) {
          setActiveShare(session);
          setWorkspace('cloud');
          return;
        }
        return fetch(`/api/cloud/share/${reviewId}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.session) {
              setActiveShare(d.session);
              setWorkspace('cloud');
            }
          });
      })
      .catch(() => {
        fetch(`/api/cloud/share/${reviewId}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.session) {
              setActiveShare(d.session);
              setWorkspace('cloud');
            }
          })
          .catch(() => {});
      });
  }, [authReady, user]);

  // Debounced auto-save draft to localStorage
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(project));
      } catch {
        // Ignore quota exceeded
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [project]);

  // Persist user-added Media Pool and Audio Pool assets (excluding ephemeral blob: URLs)
  useEffect(() => {
    try {
      const builtinIds = new Set(BUILTIN_MEDIA_ASSETS.map((a) => a.id));
      const custom = mediaAssets.filter(
        (a) =>
          !builtinIds.has(a.id) &&
          isPersistentMediaSrc(a.src) &&
          (!a.multiCam || a.multiCam.angles.every((ang) => isPersistentMediaSrc(ang.src)))
      );
      window.localStorage.setItem(MEDIA_POOL_STORAGE_KEY, JSON.stringify(custom));
    } catch {
      // Ignore storage errors
    }
  }, [mediaAssets]);

  useEffect(() => {
    try {
      const builtinIds = new Set(BUILTIN_AUDIO_LIBRARY.map((t) => t.id));
      const custom = audioTracks.filter(
        (t) => !builtinIds.has(t.id) && (!t.src || isPersistentMediaSrc(t.src))
      );
      window.localStorage.setItem(AUDIO_POOL_STORAGE_KEY, JSON.stringify(custom));
    } catch {
      // Ignore storage errors
    }
  }, [audioTracks]);

  // Preload video clip audio buffers in background for instant playback
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioContextClass();
    }
    const ctx = audioCtxRef.current;
    project.clips.forEach((c) => {
      if (c.type === 'video') {
        preloadClipAudio(c, ctx).catch(() => {});
      }
    });
  }, [project.clips]);

  // Real Web Audio playback synchronized with Play/Pause, active clip, A1 soundtrack & A2 SFX
  useEffect(() => {
    const stopActiveNodes = () => {
      if (activeSoundtrackSrcRef.current) {
        try {
          activeSoundtrackSrcRef.current.source.stop();
          activeSoundtrackSrcRef.current.source.disconnect();
          activeSoundtrackSrcRef.current.gain.disconnect();
        } catch {
          // ignore
        }
        activeSoundtrackSrcRef.current = null;
      }
      if (activeSfxNodesRef.current.length > 0) {
        activeSfxNodesRef.current.forEach((node) => {
          try {
            node.source.stop();
            node.source.disconnect();
            node.gain.disconnect();
          } catch {
            // ignore
          }
        });
        activeSfxNodesRef.current = [];
      }
      if (activeClipAudioRef.current) {
        try {
          activeClipAudioRef.current.source.stop();
          activeClipAudioRef.current.source.disconnect();
          activeClipAudioRef.current.filter.disconnect();
          activeClipAudioRef.current.gain.disconnect();
        } catch {
          // ignore
        }
        activeClipAudioRef.current = null;
      }
    };

    if (!isPlaying) {
      stopActiveNodes();
      setAnalyserNode(null);
      return;
    }

    let cancelled = false;
    let analyser: AnalyserNode | null = null;

    const startAudioMix = async () => {
      try {
        const AudioContextClass =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioContextClass) return;
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioContextClass();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') {
          await ctx.resume().catch(() => {});
        }
        if (cancelled) return;

        analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.78;
        analyser.connect(ctx.destination);
        setAnalyserNode(analyser);

        const playheadNow = currentTimeRef.current;

        // 1. A1 Soundtrack playback (real uploaded audio or warm ambient synthesis)
        const mainTrackClip = mainMusicClip;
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
          if (!cancelled && analyser) {
            const srcNode = ctx.createBufferSource();
            srcNode.buffer = buf;
            srcNode.loop = true;

            const gain = ctx.createGain();
            const musicBaseGain = Math.max(0, Math.min(1, mainTrackClip.volume * 0.55));
            const autoFadesOn = project.autoAudioFades !== false;
            const musicDur = Math.max(0.1, totalDuration - Math.max(0, mainTrackClip.startTime));
            const musicFadeIn =
              mainTrackClip.fadeIn ?? (autoFadesOn ? Math.min(0.8, musicDur * 0.25) : 0);
            const musicFadeOut =
              mainTrackClip.fadeOut ?? (autoFadesOn ? Math.min(1.0, musicDur * 0.25) : 0);
            scheduleAudioGainEnvelope(
              gain.gain,
              ctx.currentTime,
              ctx.currentTime,
              musicBaseGain,
              musicDur,
              Math.max(0, playheadNow - Math.max(0, mainTrackClip.startTime)),
              musicFadeIn,
              musicFadeOut,
              'equal-power'
            );
            srcNode.connect(gain);
            gain.connect(analyser);

            const offset = buf.duration > 0 ? playheadNow % buf.duration : 0;
            srcNode.start(0, Math.max(0, offset));
            activeSoundtrackSrcRef.current = { source: srcNode, gain };
          }
        }

        // 2. Active V1 video clip audio playback (respecting speed, high-pass, noise reduction & auto fades)
        const clip = activeClipAtPlayhead;
        if (clip && clip.type === 'video' && clip.volume > 0.01) {
          const clipIndex = project.clips.findIndex((c) => c.id === clip.id);
          const localTime = Math.max(0, playheadNow - clip.startTime);
          const mc = resolveMultiCamSourceAtTime(clip, localTime);
          const audioSrc = clip.multiCam?.audioTrackSrc || (mc.angle ? mc.angle.src : clip.src);
          const buf = await loadAudioBufferForSource(audioSrc, ctx);
          if (!cancelled && buf && analyser) {
            const srcNode = ctx.createBufferSource();
            srcNode.buffer = buf;
            const rate = Math.max(0.25, Math.min(4, clip.speed || 1));
            srcNode.playbackRate.value = rate;

            const filter = ctx.createBiquadFilter();
            filter.type = clip.highPassEnabled ? 'highpass' : 'allpass';
            filter.frequency.value = 110;

            const gain = ctx.createGain();
            const nrAtten = 1 - (clip.noiseReduction ?? 0) * 0.15;
            const baseGain = Math.max(0, Math.min(1.5, clip.volume * nrAtten));
            const fades = resolveClipAudioFades(
              project.clips,
              clipIndex,
              project.autoAudioFades !== false,
              project.autoAudioFadeDuration
            );
            scheduleAudioGainEnvelope(
              gain.gain,
              ctx.currentTime,
              ctx.currentTime,
              baseGain,
              clip.duration,
              localTime,
              fades.fadeInSec,
              fades.fadeOutSec,
              fades.curve
            );

            srcNode.connect(filter);
            filter.connect(gain);
            gain.connect(analyser);

            const sourceOffset = Math.max(
              0,
              Math.min(buf.duration - 0.05, (clip.inPoint || 0) + localTime * rate)
            );
            const remaining = Math.max(0.05, clip.duration - localTime);
            srcNode.start(0, sourceOffset, remaining * rate);
            activeClipAudioRef.current = {
              source: srcNode,
              filter,
              gain,
              clipId: clip.id,
            };
          }
        }

        // 3. A2 Preloaded Sound Effects (SFX) scheduled relative to playheadNow
        const sfxClips = project.audioClips.filter((a) => a.kind === 'sfx');
        for (const sfx of sfxClips) {
          if (sfx.volume <= 0.01) continue;
          const sfxEnd = sfx.startTime + sfx.duration;
          if (sfxEnd <= playheadNow) continue;

          const buf = sfx.src
            ? (await loadAudioBufferForSource(sfx.src, ctx)) ||
              buildSfxAudioBuffer(ctx, sfx.sfxId || 'sfx_whoosh_fast', sfx.duration)
            : buildSfxAudioBuffer(ctx, sfx.sfxId || 'sfx_whoosh_fast', sfx.duration);
          if (cancelled || !analyser) return;

          const srcNode = ctx.createBufferSource();
          srcNode.buffer = buf;

          const gain = ctx.createGain();
          gain.gain.value = Math.max(0, Math.min(1.5, sfx.volume * 0.9));
          srcNode.connect(gain);
          gain.connect(analyser);

          if (sfx.startTime >= playheadNow) {
            const delay = sfx.startTime - playheadNow;
            srcNode.start(ctx.currentTime + delay, 0, Math.min(buf.duration, sfx.duration));
          } else {
            const offset = playheadNow - sfx.startTime;
            const remaining = Math.max(0.02, Math.min(buf.duration - offset, sfx.duration - offset));
            srcNode.start(0, offset, remaining);
          }
          activeSfxNodesRef.current.push({ id: sfx.id, source: srcNode, gain });
        }

        lastAudioSyncRef.current = {
          clipId: activeClipAtPlayhead?.id || null,
          timelineTime: playheadNow,
        };
      } catch {
        // Gracefully ignore browser autoplay lock before user gesture
      }
    };

    startAudioMix();

    return () => {
      cancelled = true;
      stopActiveNodes();
      if (analyser) {
        try {
          analyser.disconnect();
        } catch {
          // ignore
        }
      }
      setAnalyserNode(null);
    };
  }, [
    isPlaying,
    activeClipAtPlayhead?.id,
    activeClipAtPlayhead?.src,
    mainMusicClip?.id,
    mainMusicClip?.src,
    mainMusicClip?.waveformSeed,
    sfxScheduleKey,
    audioTracks,
    totalDuration,
  ]);

  // Live gain / filter / fade updates while playing without restarting sources
  useEffect(() => {
    const ctx = audioCtxRef.current;
    const playheadNow = currentTimeRef.current;
    const autoFadesOn = project.autoAudioFades !== false;

    if (activeSoundtrackSrcRef.current && mainMusicClip) {
      const musicBaseGain = Math.max(0, Math.min(1, mainMusicClip.volume * 0.55));
      if (ctx) {
        const musicDur = Math.max(0.1, totalDuration - Math.max(0, mainMusicClip.startTime));
        const musicFadeIn =
          mainMusicClip.fadeIn ?? (autoFadesOn ? Math.min(0.8, musicDur * 0.25) : 0);
        const musicFadeOut =
          mainMusicClip.fadeOut ?? (autoFadesOn ? Math.min(1.0, musicDur * 0.25) : 0);
        scheduleAudioGainEnvelope(
          activeSoundtrackSrcRef.current.gain.gain,
          ctx.currentTime,
          ctx.currentTime,
          musicBaseGain,
          musicDur,
          Math.max(0, playheadNow - Math.max(0, mainMusicClip.startTime)),
          musicFadeIn,
          musicFadeOut,
          'equal-power'
        );
      } else {
        activeSoundtrackSrcRef.current.gain.gain.value = musicBaseGain;
      }
    }
    if (activeSfxNodesRef.current.length > 0) {
      activeSfxNodesRef.current.forEach((node) => {
        const matched = project.audioClips.find((a) => a.id === node.id);
        if (matched) {
          node.gain.gain.value = Math.max(0, Math.min(1.5, matched.volume * 0.9));
        }
      });
    }
    if (activeClipAudioRef.current && activeClipAtPlayhead) {
      const nrAtten = 1 - (activeClipAtPlayhead.noiseReduction ?? 0) * 0.15;
      const baseGain = Math.max(0, Math.min(1.5, activeClipAtPlayhead.volume * nrAtten));
      if (ctx) {
        const clipIdx = project.clips.findIndex((c) => c.id === activeClipAtPlayhead.id);
        const localTime = Math.max(0, playheadNow - activeClipAtPlayhead.startTime);
        const fades = resolveClipAudioFades(
          project.clips,
          clipIdx,
          autoFadesOn,
          project.autoAudioFadeDuration
        );
        scheduleAudioGainEnvelope(
          activeClipAudioRef.current.gain.gain,
          ctx.currentTime,
          ctx.currentTime,
          baseGain,
          activeClipAtPlayhead.duration,
          localTime,
          fades.fadeInSec,
          fades.fadeOutSec,
          fades.curve
        );
      } else {
        activeClipAudioRef.current.gain.gain.value = baseGain;
      }
      activeClipAudioRef.current.filter.type = activeClipAtPlayhead.highPassEnabled
        ? 'highpass'
        : 'allpass';
    }
  }, [
    mainMusicClip?.volume,
    sfxGainKey,
    totalDuration,
    project.autoAudioFades,
    project.autoAudioFadeDuration,
    activeClipAtPlayhead?.volume,
    activeClipAtPlayhead?.highPassEnabled,
    activeClipAtPlayhead?.noiseReduction,
    activeClipAtPlayhead?.audioAutoFade,
    activeClipAtPlayhead?.audioFadeIn,
    activeClipAtPlayhead?.audioFadeOut,
    activeClipAtPlayhead?.audioFadeCurve,
    activeClipAtPlayhead?.transitionIn,
    activeClipAtPlayhead?.transitionDuration,
  ]);

  // Real-time playback animation loop
  useEffect(() => {
    if (!isPlaying) return;
    let last = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      setCurrentTime((prev) => {
        const next = prev + dt;
        if (totalDuration > 0 && next >= totalDuration) {
          return 0;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, totalDuration]);

  // Split clip at current playhead (Razor / Lâmina)
  const handleSplitAtPlayhead = useCallback(() => {
    const target = project.clips.find(
      (c) => currentTime > c.startTime + 0.2 && currentTime < c.startTime + c.duration - 0.2
    );
    if (!target) {
      showToast('Posicione o cursor dentro de um clipe para dividir.');
      return;
    }

    const splitOffset = currentTime - target.startTime;
    const firstHalf: TimelineClip = {
      ...target,
      duration: Number(splitOffset.toFixed(2)),
    };
    const secondHalf: TimelineClip = {
      ...cloneGradeClip(target),
      id: `clip_${Date.now()}`,
      startTime: currentTime,
      duration: Number((target.duration - splitOffset).toFixed(2)),
      inPoint: Number((target.inPoint + splitOffset * target.speed).toFixed(2)),
      transitionIn: 'none',
    };

    setProject((prev) => {
      const idx = prev.clips.findIndex((c) => c.id === target.id);
      const nextClips = [...prev.clips];
      nextClips.splice(idx, 1, firstHalf, secondHalf);
      return {
        ...prev,
        clips: reflowClipsSequentially(nextClips),
        updatedAt: new Date().toISOString(),
      };
    });
    setSelectedClipId(secondHalf.id);
    showToast('Clipe dividido no cursor.');
  }, [project.clips, currentTime, showToast]);

  const handleApplySceneSplits = useCallback(
    (clipId: string, cutOffsetsSec: number[]) => {
      const target = project.clips.find((c) => c.id === clipId);
      if (!target) return;

      const validOffsets = Array.from(
        new Set(
          cutOffsetsSec
            .map((t) => Number(t.toFixed(2)))
            .filter((t) => t > 0.3 && t < target.duration - 0.3)
        )
      ).sort((a, b) => a - b);

      if (validOffsets.length === 0) {
        showToast('Nenhuma mudança de cena significativa detectada neste trecho.');
        return;
      }

      const dedupedOffsets: number[] = [];
      for (const offset of validOffsets) {
        if (
          dedupedOffsets.length === 0 ||
          offset - dedupedOffsets[dedupedOffsets.length - 1] >= 0.45
        ) {
          dedupedOffsets.push(offset);
        }
      }

      const boundaries = [0, ...dedupedOffsets, target.duration];
      const baseName = target.name.replace(/^Cena \d+ · /, '');
      const stamp = Date.now();

      const segments: TimelineClip[] = [];
      for (let i = 0; i < boundaries.length - 1; i++) {
        const startOff = boundaries[i];
        const endOff = boundaries[i + 1];
        const segDur = Number((endOff - startOff).toFixed(2));
        if (segDur < 0.25) continue;

        segments.push({
          ...cloneGradeClip(target),
          id: i === 0 ? target.id : `clip_${stamp}_${i}`,
          name: `Cena ${segments.length + 1} · ${baseName}`,
          duration: segDur,
          inPoint: Number((target.inPoint + startOff * target.speed).toFixed(2)),
          transitionIn: i === 0 ? target.transitionIn : 'none',
          transitionDuration: i === 0 ? target.transitionDuration : 0.4,
        });
      }

      if (segments.length <= 1) return;

      setUndoClipsSnapshot(project.clips.map(cloneGradeClip));
      setProject((prev) => {
        const idx = prev.clips.findIndex((c) => c.id === clipId);
        if (idx === -1) return prev;
        const nextClips = [...prev.clips];
        nextClips.splice(idx, 1, ...segments);
        return {
          ...prev,
          clips: reflowClipsSequentially(nextClips),
          updatedAt: new Date().toISOString(),
        };
      });
      setSelectedClipId(segments[0].id);
      showToast(`${segments.length} cenas detectadas e divididas automaticamente por IA.`);
    },
    [project.clips, showToast]
  );

  const handleUndoLastSplits = useCallback(() => {
    if (!undoClipsSnapshot) return;
    setProject((prev) => ({
      ...prev,
      clips: reflowClipsSequentially(undoClipsSnapshot),
      updatedAt: new Date().toISOString(),
    }));
    setSelectedClipId((prevId) =>
      undoClipsSnapshot.some((c) => c.id === prevId)
        ? prevId
        : undoClipsSnapshot[0]?.id || null
    );
    setUndoClipsSnapshot(null);
    showToast('Cortes automáticos de cena desfeitos.');
  }, [undoClipsSnapshot, showToast]);

  const handleApplySilenceAction = useCallback(
    (clipId: string, keepIntervals: SpeechKeepInterval[], mode: 'remove' | 'split-only') => {
      const target = project.clips.find((c) => c.id === clipId);
      if (!target || keepIntervals.length === 0) return;

      const baseName = target.name.replace(/^(?:Cena \d+|Fala \d+|Silêncio) · /, '');
      const stamp = Date.now();
      const segments: TimelineClip[] = [];

      if (mode === 'remove') {
        keepIntervals.forEach((interval, i) => {
          const segDur = Number((interval.endSec - interval.startSec).toFixed(2));
          if (segDur < 0.2) return;
          segments.push({
            ...cloneGradeClip(target),
            id: i === 0 ? target.id : `clip_sil_${stamp}_${i}`,
            name: `Fala ${segments.length + 1} · ${baseName}`,
            duration: segDur,
            inPoint: Number((target.inPoint + interval.startSec * target.speed).toFixed(2)),
            transitionIn: i === 0 ? target.transitionIn : 'none',
            transitionDuration: i === 0 ? target.transitionDuration : 0.3,
          });
        });
      } else {
        const rawPoints = [0, target.duration];
        keepIntervals.forEach((interval) => {
          rawPoints.push(interval.startSec, interval.endSec);
        });
        const sortedUnique = Array.from(
          new Set(rawPoints.map((p) => Number(Math.max(0, Math.min(target.duration, p)).toFixed(2))))
        ).sort((a, b) => a - b);

        const boundaries: number[] = [];
        for (const pt of sortedUnique) {
          if (boundaries.length === 0 || pt - boundaries[boundaries.length - 1] >= 0.22) {
            boundaries.push(pt);
          }
        }
        if (boundaries[boundaries.length - 1] < target.duration - 0.22) {
          boundaries.push(target.duration);
        } else {
          boundaries[boundaries.length - 1] = target.duration;
        }

        for (let i = 0; i < boundaries.length - 1; i++) {
          const s = boundaries[i];
          const e = boundaries[i + 1];
          const segDur = Number((e - s).toFixed(2));
          if (segDur < 0.2) continue;
          const mid = (s + e) / 2;
          const isSpeech = keepIntervals.some((iv) => mid >= iv.startSec && mid <= iv.endSec);
          segments.push({
            ...cloneGradeClip(target),
            id: i === 0 ? target.id : `clip_sil_${stamp}_${i}`,
            name: isSpeech ? `Fala · ${baseName}` : `Silêncio · ${baseName}`,
            duration: segDur,
            inPoint: Number((target.inPoint + s * target.speed).toFixed(2)),
            transitionIn: i === 0 ? target.transitionIn : 'none',
            transitionDuration: i === 0 ? target.transitionDuration : 0.3,
          });
        }
      }

      if (segments.length === 0) return;

      setUndoClipsSnapshot(project.clips.map(cloneGradeClip));
      setProject((prev) => {
        const idx = prev.clips.findIndex((c) => c.id === clipId);
        if (idx === -1) return prev;
        const nextClips = [...prev.clips];
        nextClips.splice(idx, 1, ...segments);
        return {
          ...prev,
          clips: reflowClipsSequentially(nextClips),
          updatedAt: new Date().toISOString(),
        };
      });
      setSelectedClipId(segments[0].id);
      setCurrentTime(target.startTime + 0.05);

      if (mode === 'remove') {
        showToast(`Silêncios removidos: ${segments.length} blocos de fala mantidos na sequência.`);
      } else {
        showToast(`${Math.max(1, segments.length - 1)} cortes sugeridos aplicados na linha do tempo.`);
      }
    },
    [project.clips, showToast]
  );

  const handleCreateAndSelectDemoVideo = useCallback(
    (blobUrl: string, duration: number, name: string, toastMessage?: string) => {
      const mediaId = `media_demo_${Date.now()}`;
      const newAsset: MediaAsset = {
        id: mediaId,
        name,
        type: 'video',
        src: blobUrl,
        duration,
        width: 640,
        height: 360,
        cameraProfile: 'Multi-Cena Demo',
        fps: 24,
      };
      const newClip: TimelineClip = {
        id: `clip_demo_${Date.now()}`,
        mediaId,
        name,
        type: 'video',
        src: blobUrl,
        startTime: totalDuration,
        duration,
        inPoint: 0,
        speed: 1,
        scale: 1,
        panX: 0,
        panY: 0,
        transitionIn: 'none',
        transitionDuration: 0.4,
        volume: 1,
        grade: createDefaultGrade(),
      };

      setMediaAssets((prev) => [newAsset, ...prev]);
      setProject((prev) => ({
        ...prev,
        clips: reflowClipsSequentially([...prev.clips, newClip]),
        updatedAt: new Date().toISOString(),
      }));
      setSelectedClipId(newClip.id);
      setCurrentTime(totalDuration + 0.05);
      showToast(
        toastMessage || 'Vídeo multi-cenas criado. Clique em "Detectar e Dividir Cenas (IA)".'
      );
    },
    [totalDuration, showToast]
  );

  // Keyboard shortcuts: Space = Play/Pause, B = Split, F = Clean Interface, Esc = Exit Clean Interface
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        handleSplitAtPlayhead();
      } else if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setCleanInterface((prev) => !prev);
      } else if (e.key === 'Escape' && cleanInterface) {
        e.preventDefault();
        setCleanInterface(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSplitAtPlayhead, cleanInterface]);

  function cloneGradeClip(c: TimelineClip): TimelineClip {
    return {
      ...c,
      grade: cloneGrade(c.grade),
      multiCam: c.multiCam
        ? {
            ...c.multiCam,
            angles: c.multiCam.angles.map((a) => ({ ...a })),
            angleSwitches: [...(c.multiCam.angleSwitches || [])],
          }
        : undefined,
    };
  }

  const replaceMediaSrcEverywhere = useCallback((tempUrl: string, persistentUrl: string) => {
    setMediaAssets((prev) =>
      prev.map((a) => (a.src === tempUrl ? { ...a, src: persistentUrl } : a))
    );
    setAudioTracks((prev) =>
      prev.map((t) => (t.src === tempUrl ? { ...t, src: persistentUrl } : t))
    );
    setProject((prev) => ({
      ...prev,
      clips: prev.clips.map((c) => (c.src === tempUrl ? { ...c, src: persistentUrl } : c)),
      audioClips: prev.audioClips.map((a) =>
        a.src === tempUrl ? { ...a, src: persistentUrl } : a
      ),
      updatedAt: new Date().toISOString(),
    }));
    window.setTimeout(() => {
      try {
        URL.revokeObjectURL(tempUrl);
      } catch {
        // ignore
      }
    }, 1500);
  }, []);

  const persistUploadedFile = useCallback(
    async (file: File, tempUrl: string) => {
      if (file.size > 30 * 1024 * 1024) {
        showToast(
          tr(
            `"${file.name}" excede 30 MB e ficará disponível apenas nesta sessão.`,
            `"${file.name}" exceeds 30 MB and will stay available for this session only.`
          )
        );
        return;
      }
      try {
        const res = await fetch('/api/media/upload', {
          method: 'POST',
          headers: { 'Content-Type': file.type || 'application/octet-stream' },
          body: file,
        });
        if (!res.ok) return;
        const data = await res.json();
        if (data?.url) {
          replaceMediaSrcEverywhere(tempUrl, data.url);
        }
      } catch {
        // Keep local object URL for current session if upload fails
      }
    },
    [replaceMediaSrcEverywhere, showToast, tr]
  );

  const handleUploadFiles = (files: FileList) => {
    Array.from(files).forEach((file) => {
      const url = URL.createObjectURL(file);

      if (file.type.startsWith('audio/')) {
        const newTrack: AudioPoolTrack = {
          id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          mood: tr('Áudio Importado', 'Imported Audio'),
          duration: 12.0,
          seed: Math.floor(Math.random() * 80) + 10,
          src: url,
        };
        const probe = document.createElement('audio');
        probe.src = url;
        probe.onloadedmetadata = () => {
          const dur =
            Number.isFinite(probe.duration) && probe.duration > 0 ? probe.duration : 12;
          setAudioTracks((prev) =>
            prev.map((t) =>
              t.id === newTrack.id
                ? { ...t, duration: Math.min(1800, Number(dur.toFixed(1))) }
                : t
            )
          );
        };
        setAudioTracks((prev) => [newTrack, ...prev]);
        showToast(tr(`Áudio "${file.name}" adicionado às trilhas.`, `Audio "${file.name}" added to tracks.`));
        persistUploadedFile(file, url);
        return;
      }

      const isVideo = file.type.startsWith('video/');
      const newAsset: MediaAsset = {
        id: `media_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        type: isVideo ? 'video' : 'image',
        src: url,
        duration: isVideo ? 6.0 : 4.0,
        width: 1920,
        height: 1080,
        cameraProfile: isVideo ? tr('Upload Vídeo', 'Uploaded Video') : tr('Upload Imagem', 'Uploaded Image'),
        fps: 30,
      };

      if (isVideo) {
        const probe = document.createElement('video');
        probe.src = url;
        probe.onloadedmetadata = () => {
          const dur = Number.isFinite(probe.duration) && probe.duration > 0 ? probe.duration : 6;
          setMediaAssets((prev) =>
            prev.map((a) =>
              a.id === newAsset.id
                ? {
                    ...a,
                    duration: Math.min(1800, Number(dur.toFixed(1))),
                    width: probe.videoWidth || 1920,
                    height: probe.videoHeight || 1080,
                  }
                : a
            )
          );
        };
      }

      setMediaAssets((prev) => [newAsset, ...prev]);
      showToast(tr(`${file.name} adicionado à Biblioteca de Mídia.`, `${file.name} added to Media Pool.`));
      persistUploadedFile(file, url);
    });
  };

  const handleAddClipToTimeline = (asset: MediaAsset) => {
    const newClip: TimelineClip = {
      id: `clip_${Date.now()}`,
      mediaId: asset.id,
      name: asset.name,
      type: asset.type,
      src: asset.src,
      startTime: totalDuration,
      duration: asset.type === 'video' ? asset.duration : Math.min(8, asset.duration),
      inPoint: 0,
      speed: 1,
      scale: 1.02,
      panX: 0,
      panY: 0,
      multiCam: asset.multiCam
        ? {
            ...asset.multiCam,
            angles: asset.multiCam.angles.map((a) => ({ ...a })),
            angleSwitches: [...(asset.multiCam.angleSwitches || [])],
          }
        : undefined,
      transitionIn: project.clips.length > 0 ? 'dissolve' : 'none',
      transitionDuration: 0.4,
      volume: 1,
      grade: createDefaultGrade(),
    };

    setProject((prev) => ({
      ...prev,
      clips: reflowClipsSequentially([...prev.clips, newClip]),
      updatedAt: new Date().toISOString(),
    }));
    setSelectedClipId(newClip.id);
    showToast(`${asset.name} adicionado à linha do tempo.`);
  };

  const handleRegisterMultiCamAsset = (asset: MediaAsset) => {
    setMediaAssets((prev) => [asset, ...prev]);
    showToast(`"${asset.name}" sincronizado e adicionado à Biblioteca de Mídia.`);
  };

  const handleRegisterDemoKit = (
    videoAssets: MediaAsset[],
    audioTrack: AudioPoolTrack
  ) => {
    setMediaAssets((prev) => [...videoAssets, ...prev]);
    setAudioTracks((prev) => [audioTrack, ...prev]);
    showToast('Kit Multi-Cam Demo criado. Clique em "Sincronizar por Áudio (IA)".');
  };

  const handleDeleteClip = (id: string) => {
    setProject((prev) => {
      const filtered = prev.clips.filter((c) => c.id !== id);
      return {
        ...prev,
        clips: reflowClipsSequentially(filtered),
        updatedAt: new Date().toISOString(),
      };
    });
    if (selectedClipId === id) {
      setSelectedClipId(null);
    }
  };

  const handleDuplicateClip = (id: string) => {
    const orig = project.clips.find((c) => c.id === id);
    if (!orig) return;
    const copy: TimelineClip = {
      ...cloneGradeClip(orig),
      id: `clip_${Date.now()}`,
    };
    setProject((prev) => {
      const idx = prev.clips.findIndex((c) => c.id === id);
      const next = [...prev.clips];
      next.splice(idx + 1, 0, copy);
      return {
        ...prev,
        clips: reflowClipsSequentially(next),
        updatedAt: new Date().toISOString(),
      };
    });
    setSelectedClipId(copy.id);
  };

  const handleMoveClipOrder = (id: string, dir: -1 | 1) => {
    setProject((prev) => {
      const idx = prev.clips.findIndex((c) => c.id === id);
      const targetIdx = idx + dir;
      if (idx === -1 || targetIdx < 0 || targetIdx >= prev.clips.length) return prev;
      const next = [...prev.clips];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return {
        ...prev,
        clips: reflowClipsSequentially(next),
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const handleUpdateClip = (id: string, patch: Partial<TimelineClip>) => {
    setProject((prev) => {
      const nextClips = prev.clips.map((c) => (c.id === id ? { ...c, ...patch } : c));
      return {
        ...prev,
        clips: reflowClipsSequentially(nextClips),
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const handleUpdateAllClips = (nextClips: TimelineClip[], toastMessage?: string) => {
    setProject((prev) => ({
      ...prev,
      clips: reflowClipsSequentially(nextClips),
      updatedAt: new Date().toISOString(),
    }));
    if (toastMessage) {
      showToast(toastMessage);
    }
  };

  const handleChangeSelectedGrade = (nextGrade: ColorGrade) => {
    if (!selectedClip) return;
    handleUpdateClip(selectedClip.id, { grade: nextGrade });
  };

  const handleApplyGradeToAllClips = (nextGrade: ColorGrade) => {
    setProject((prev) => ({
      ...prev,
      clips: prev.clips.map((c) => ({ ...c, grade: cloneGrade(nextGrade) })),
      updatedAt: new Date().toISOString(),
    }));
    showToast('Correção de cor aplicada a todos os clipes da linha do tempo.');
  };

  const handleEyedropperSample = (deltaTemp: number, deltaTint: number) => {
    if (!selectedClip) return;
    const nextTemp = Math.max(-100, Math.min(100, selectedClip.grade.temperature + deltaTemp));
    const nextTint = Math.max(-100, Math.min(100, selectedClip.grade.tint + deltaTint));
    handleChangeSelectedGrade({
      ...selectedClip.grade,
      presetId: 'wb-eyedropper',
      presetName: 'Balanço Conta-Gotas',
      temperature: nextTemp,
      tint: nextTint,
    });
    setEyedropperActive(false);
    showToast(`Balanço ajustado (Temp ${nextTemp > 0 ? '+' : ''}${nextTemp}, Matiz ${nextTint > 0 ? '+' : ''}${nextTint}).`);
  };

  const handleAddTextOverlay = () => {
    const newTxt: TextOverlayClip = {
      id: `txt_${Date.now()}`,
      text: 'Título do Criador',
      subtext: '',
      startTime: Number(currentTime.toFixed(2)),
      duration: 3.0,
      position: 'bottom-center',
      style: 'bold-social',
      color: '#ECEEF2',
      fontSize: 30,
    };
    setProject((prev) => ({
      ...prev,
      textOverlays: [...prev.textOverlays, newTxt],
    }));
  };

  const handleAddSubtitle = (startTime?: number): string => {
    const id = `sub_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    const newSub: SubtitleClip = {
      id,
      text: 'Nova legenda sincronizada',
      startTime: Number(Math.max(0, startTime ?? currentTime).toFixed(2)),
      duration: 3.0,
      position: 'bottom',
      style: 'classic-box',
      color: '#FFFFFF',
      backgroundOpacity: 0.78,
      fontSize: 'md',
      footerShape: 'rounded-pill',
      footerColor: '#0A0C10',
      footerAccentColor: '#38BDF8',
      animationIn: 'pop-up',
      animationDuration: 0.35,
      animationOut: 'fade-out',
      animationOutDuration: 0.35,
    };
    setProject((prev) => ({
      ...prev,
      subtitles: [...(prev.subtitles || []), newSub].sort((a, b) => a.startTime - b.startTime),
      updatedAt: new Date().toISOString(),
    }));
    showToast('Legenda adicionada na trilha S1.');
    return id;
  };

  const handleUpdateSubtitle = (id: string, patch: Partial<SubtitleClip>) => {
    setProject((prev) => ({
      ...prev,
      subtitles: (prev.subtitles || []).map((s) => (s.id === id ? { ...s, ...patch } : s)),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleDeleteSubtitle = (id: string) => {
    setProject((prev) => ({
      ...prev,
      subtitles: (prev.subtitles || []).filter((s) => s.id !== id),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleInsertSfxClip = useCallback(
    (sfxId: string, startTimeSec: number) => {
      const preset = findSfxPreset(sfxId) || PRELOADED_SFX_LIBRARY[0];
      if (!preset) return;
      const safeStart = Math.max(0, Number(startTimeSec.toFixed(2)));
      const newSfx: AudioTrackClip = {
        id: `sfx_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        name: lang === 'en' ? preset.nameEn : preset.name,
        mood: preset.category,
        startTime: safeStart,
        duration: preset.duration,
        volume: 0.9,
        waveformSeed: preset.waveformSeed,
        kind: 'sfx',
        sfxId: preset.id,
        sfxCategory: preset.category,
      };
      setProject((p) => ({
        ...p,
        audioClips: [...p.audioClips, newSfx],
        updatedAt: new Date().toISOString(),
      }));
      showToast(
        tr(
          `Efeito "${preset.name}" inserido em ${safeStart.toFixed(2)}s na trilha A2.`,
          `SFX "${preset.nameEn}" added at ${safeStart.toFixed(2)}s on track A2.`
        )
      );
    },
    [lang, showToast, tr]
  );

  const handleUpdateAudioClip = useCallback((id: string, patch: Partial<AudioTrackClip>) => {
    setProject((p) => ({
      ...p,
      audioClips: p.audioClips.map((a) => (a.id === id ? { ...a, ...patch } : a)),
      updatedAt: new Date().toISOString(),
    }));
  }, []);

  const handleDeleteAudioClip = useCallback(
    (id: string) => {
      setProject((p) => ({
        ...p,
        audioClips: p.audioClips.filter((a) => a.id !== id),
        updatedAt: new Date().toISOString(),
      }));
      showToast(tr('Efeito sonoro removido da trilha A2.', 'Sound effect removed from track A2.'));
    },
    [showToast, tr]
  );

  const handleSyncProjectToCloud = async () => {
    const thumb = captureFrameFnRef.current();
    if (user) {
      const savedProject = await saveProjectToFirestore(user.uid, project, thumb);
      setProject(savedProject);
      showToast(tr('Projeto sincronizado no Firestore.', 'Project synced to Firestore.'));
      return;
    }

    const res = await fetch('/api/cloud/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project, thumbnailDataUrl: thumb }),
    });
    if (res.ok) {
      const data = await res.json();
      setProject(data.saved.project);
      await refreshCloudData();
      showToast(tr('Projeto salvo na nuvem local.', 'Project saved to local cloud.'));
    }
  };

  const handleSaveGradeAsCloudLut = async (name: string, grade: ColorGrade) => {
    if (user) {
      await saveLutToFirestore(user.uid, {
        name,
        author: user.displayName || user.email || 'Criador',
        category: 'Look Criador',
        grade,
      });
      showToast(tr(`Look "${name}" salvo no Firestore.`, `Look "${name}" saved to Firestore.`));
      return;
    }

    const res = await fetch('/api/cloud/luts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        author: 'Criador',
        category: 'Look Criador',
        grade,
      }),
    });
    if (res.ok) {
      await refreshCloudData();
      showToast(
        tr(
          `Look "${name}" salvo na biblioteca da nuvem.`,
          `Look "${name}" saved to cloud library.`
        )
      );
    }
  };

  const handleCreateShareSession = async (): Promise<CloudReviewSession | null> => {
    const snapshotDataUrl = captureFrameFnRef.current();
    if (!snapshotDataUrl) return null;

    if (user) {
      const session = await createReviewShareInFirestore(user.uid, project, {
        duration: totalDuration,
        snapshotDataUrl,
        gradeSummary: selectedClip?.grade.presetName || 'Rec.709 Natural',
      });
      setActiveShare(session);
      showToast(tr('Sessão de revisão salva no Firestore.', 'Review session saved to Firestore.'));
      return session;
    }

    const res = await fetch('/api/cloud/share', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: project.id,
        projectName: project.name,
        aspectRatio: project.aspectRatio,
        duration: totalDuration,
        snapshotDataUrl,
        gradeSummary: selectedClip?.grade.presetName || 'Rec.709 Natural',
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setActiveShare(data.session);
      showToast(tr('Link de revisão na nuvem gerado.', 'Cloud review link generated.'));
      return data.session;
    }
    return null;
  };

  const handleAddReviewComment = async (shareId: string, author: string, text: string) => {
    const timecode = `${Math.floor(currentTime / 60)
      .toString()
      .padStart(2, '0')}:${Math.floor(currentTime % 60)
      .toString()
      .padStart(2, '0')}:00`;

    if (user) {
      const newComment = await addReviewCommentInFirestore(user.uid, shareId, {
        author,
        timecode,
        timeSeconds: currentTime,
        text,
        sessionOwnerId: activeShare?.ownerId,
        shareVisibility: activeShare?.visibility || 'shared',
      });
      setActiveShare((prev) =>
        prev && prev.shareId === shareId
          ? { ...prev, comments: [...prev.comments, newComment] }
          : prev
      );
      return;
    }

    const res = await fetch(`/api/cloud/share/${shareId}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        author,
        timecode,
        timeSeconds: currentTime,
        text,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setActiveShare(data.session);
    }
  };

  const handleApproveReviewSession = async (shareId: string) => {
    if (user) {
      await approveReviewShareInFirestore(shareId);
      setActiveShare((prev) =>
        prev && prev.shareId === shareId ? { ...prev, status: 'approved' } : prev
      );
      showToast(tr('Revisão aprovada e bloqueada.', 'Review approved and locked.'));
      return;
    }

    const res = await fetch(`/api/cloud/share/${shareId}/approve`, {
      method: 'POST',
    });
    if (res.ok) {
      const data = await res.json();
      setActiveShare(data.session);
      showToast(tr('Revisão aprovada e bloqueada.', 'Review approved and locked.'));
    }
  };

  const handleDownloadSnapshot = (dataUrl: string) => {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${project.name.toLowerCase().replace(/\s+/g, '-')}-frame.png`;
    a.click();
    showToast(tr('Frame PNG exportado.', 'PNG frame exported.'));
  };

  const NAV_ITEMS: { id: WorkspaceTab; label: string }[] = [
    { id: 'edit', label: tr('Edição', 'Edit') },
    { id: 'color', label: tr('Cor', 'Color') },
    { id: 'deliver', label: tr('Entrega', 'Deliver') },
    { id: 'cloud', label: tr('Nuvem', 'Cloud') },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#111214] text-[#ECEEF2]">
      {!cleanInterface && (
        <>
          {/* Top Bar Contract: 3 zones separated by gap-8 */}
          <header className="h-12 px-5 border-b border-[#22252C] bg-[#141619] flex items-center justify-between gap-8 shrink-0">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                setWorkspace('edit');
              }}
              className="font-display text-base font-bold tracking-tight text-[#ECEEF2] whitespace-nowrap shrink-0"
            >
              AJA Studios
            </a>

            <nav className="flex items-center gap-6 h-full">
              {NAV_ITEMS.map((item) => {
                const active = workspace === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setWorkspace(item.id)}
                    className={`h-full flex items-center text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-[#E58E26] text-[#ECEEF2]'
                        : 'border-transparent text-[#8B929E] hover:text-[#ECEEF2]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                disabled={signingIn}
                onClick={() => {
                  if (user) {
                    setWorkspace('cloud');
                  } else {
                    void signInWithGoogle();
                  }
                }}
                className="px-2.5 py-1.5 rounded bg-[#1B1E25] hover:bg-[#232731] border border-[#2C313C] text-xs font-medium text-[#ECEEF2] transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
                title={user ? user.email || 'Firebase' : tr('Entrar com Google (Firebase)', 'Sign in with Google (Firebase)')}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    user ? 'bg-[#34D399]' : 'bg-[#8B929E]'
                  }`}
                />
                {user
                  ? (user.displayName?.split(' ')[0] || 'Cloud')
                  : tr('Entrar', 'Sign in')}
              </button>

              <button
                type="button"
                onClick={() => setWorkspace('deliver')}
                className="px-3.5 py-1.5 rounded bg-[#E58E26] hover:bg-[#F09A32] text-[#111214] text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                {tr('Exportar Vídeo', 'Export Video')}
              </button>
            </div>
          </header>

          {/* Secondary Workspace Context Bar (Project Name & Quick AI Color / Focus / Language Controls) */}
          <div className="px-5 py-2 border-b border-[#1E2027] bg-[#121316] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <input
                type="text"
                value={project.name}
                onChange={(e) => setProject((p) => ({ ...p, name: e.target.value }))}
                aria-label={tr('Nome do projeto', 'Project name')}
                className="bg-transparent text-sm font-semibold text-[#ECEEF2] border border-transparent hover:border-[#2A2E37] focus:border-[#E58E26] rounded px-2 py-0.5 focus:outline-none truncate max-w-[260px]"
              />
              <span className="text-xs text-[#7B828F] font-mono tabular-nums whitespace-nowrap">
                {project.aspectRatio} · {project.clips.length} {tr('clipes', 'clips')} · {totalDuration.toFixed(1)}s
              </span>
              {project.cloudSyncedAt && (
                <span className="text-xs text-[#34D399] hidden sm:inline whitespace-nowrap">
                  {tr('Sincronizado na nuvem', 'Synced to cloud')}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const nextLang = lang === 'pt' ? 'en' : 'pt';
                  toggleLang();
                  showToast(
                    nextLang === 'en'
                      ? 'Language changed to English.'
                      : 'Idioma alterado para Português.'
                  );
                }}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#1B1E25] hover:bg-[#232731] border border-[#2C313C] text-xs font-medium text-[#ECEEF2] transition-colors whitespace-nowrap shrink-0"
                title={
                  lang === 'pt'
                    ? 'Alterar idioma para Inglês (EN)'
                    : 'Switch language to Portuguese (PT)'
                }
                aria-label={
                  lang === 'pt'
                    ? 'Alterar idioma para inglês'
                    : 'Switch language to Portuguese'
                }
              >
                <Globe className="w-3.5 h-3.5 text-[#E58E26]" />
                <span className="font-mono tabular-nums">
                  <span className={lang === 'pt' ? 'text-[#E58E26] font-semibold' : 'text-[#8B929E]'}>
                    PT
                  </span>
                  <span className="text-[#4B5563] mx-1">/</span>
                  <span className={lang === 'en' ? 'text-[#E58E26] font-semibold' : 'text-[#8B929E]'}>
                    EN
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => setCleanInterface(true)}
                className="flex items-center gap-1.5 px-3 py-1 rounded bg-[#1B1E25] hover:bg-[#232731] border border-[#2C313C] text-xs font-medium text-[#ECEEF2] transition-colors whitespace-nowrap shrink-0"
                title={tr(
                  'Ocultar painéis laterais e linha do tempo para avaliação visual em tela cheia (F)',
                  'Hide side panels and timeline for full-screen visual evaluation (F)'
                )}
              >
                <Focus className="w-3.5 h-3.5 text-[#E58E26]" />
                {tr('Interface Limpa', 'Clean Interface')}
              </button>

              {workspace !== 'color' && (
                <button
                  type="button"
                  onClick={() => setWorkspace('color')}
                  className="flex items-center gap-1.5 px-3 py-1 rounded bg-[#1B1E25] hover:bg-[#232731] border border-[#2C313C] text-xs font-medium text-[#ECEEF2] transition-colors whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#E58E26]" />
                  {tr('Cor & IA Pele', 'Color & AI Skin')}
                </button>
              )}
            </div>
          </div>
        </>
      )}

      {/* Main Studio Content */}
      {cleanInterface ? (
        <main className="h-screen w-screen overflow-hidden flex flex-col bg-[#050608]">
          <PreviewMonitor
            project={project}
            currentTime={currentTime}
            isPlaying={isPlaying}
            totalDuration={totalDuration}
            activeClip={
              workspace === 'color' ? selectedClip || activeClipAtPlayhead : activeClipAtPlayhead
            }
            compareSplit={compareSplit}
            splitRatio={splitRatio}
            showSafeZones={showSafeZones}
            eyedropperActive={workspace === 'color' ? eyedropperActive : false}
            cleanInterface={true}
            onToggleCleanInterface={() => setCleanInterface(false)}
            showDiagnostics={workspace === 'edit' ? showDiagnostics : false}
            onToggleDiagnostics={
              workspace === 'edit' ? () => setShowDiagnostics((d) => !d) : undefined
            }
            onTogglePlay={() => setIsPlaying((p) => !p)}
            onSeek={setCurrentTime}
            onToggleCompare={() => setCompareSplit((c) => !c)}
            onChangeSplitRatio={setSplitRatio}
            onToggleSafeZones={() => setShowSafeZones((s) => !s)}
            onFrameRendered={setLatestFrameData}
            onEyedropperSample={handleEyedropperSample}
            onDownloadSnapshot={handleDownloadSnapshot}
            onUpdateClipGrade={(clipId, nextGrade) =>
              handleUpdateClip(clipId, { grade: nextGrade })
            }
            registerCanvasCapture={(fn) => {
              captureFrameFnRef.current = fn;
            }}
          />
        </main>
      ) : (
      <main className="flex-1 p-4 max-w-[1600px] w-full mx-auto flex flex-col gap-4">
        {workspace === 'edit' && (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              <div className="lg:col-span-4 xl:col-span-3">
                <MediaPoolPanel
                  assets={mediaAssets}
                  audioTracks={audioTracks}
                  aspectRatio={project.aspectRatio}
                  onChangeAspectRatio={(aspectRatio: AspectRatioPreset) =>
                    setProject((p) => ({ ...p, aspectRatio }))
                  }
                  onAddClipToTimeline={handleAddClipToTimeline}
                  onUploadFiles={handleUploadFiles}
                  onRegisterMultiCamAsset={handleRegisterMultiCamAsset}
                  onRegisterDemoKit={handleRegisterDemoKit}
                  onSelectAudioTrack={(track) => {
                    setProject((p) => ({
                      ...p,
                      audioClips: [
                        {
                          id: `aclip_${Date.now()}`,
                          name: track.name,
                          mood: track.mood,
                          startTime: 0,
                          duration: Math.max(totalDuration, track.duration),
                          volume: 0.45,
                          waveformSeed: track.seed,
                          kind: 'music',
                          src: track.src,
                        },
                        ...p.audioClips.filter((a) => a.kind === 'sfx'),
                      ],
                    }));
                    showToast(tr(`Trilha "${track.name}" aplicada.`, `Track "${track.name}" applied.`));
                  }}
                  onAddSfxToTimeline={(sfx) => handleInsertSfxClip(sfx.id, currentTime)}
                />
              </div>

              <div className="lg:col-span-8 xl:col-span-9 flex flex-col">
                <PreviewMonitor
                  project={project}
                  currentTime={currentTime}
                  isPlaying={isPlaying}
                  totalDuration={totalDuration}
                  activeClip={activeClipAtPlayhead}
                  compareSplit={compareSplit}
                  splitRatio={splitRatio}
                  showSafeZones={showSafeZones}
                  eyedropperActive={eyedropperActive}
                  cleanInterface={cleanInterface}
                  onToggleCleanInterface={() => setCleanInterface((v) => !v)}
                  showDiagnostics={showDiagnostics}
                  onToggleDiagnostics={() => setShowDiagnostics((d) => !d)}
                  onTogglePlay={() => setIsPlaying((p) => !p)}
                  onSeek={setCurrentTime}
                  onToggleCompare={() => setCompareSplit((c) => !c)}
                  onChangeSplitRatio={setSplitRatio}
                  onToggleSafeZones={() => setShowSafeZones((s) => !s)}
                  onFrameRendered={setLatestFrameData}
                  onEyedropperSample={handleEyedropperSample}
                  onDownloadSnapshot={handleDownloadSnapshot}
                  onUpdateClipGrade={(clipId, nextGrade) =>
                    handleUpdateClip(clipId, { grade: nextGrade })
                  }
                  registerCanvasCapture={(fn) => {
                    captureFrameFnRef.current = fn;
                  }}
                />
              </div>
            </div>

            <TimelineEditor
              project={project}
              currentTime={currentTime}
              isPlaying={isPlaying}
              analyserNode={analyserNode}
              selectedClipId={selectedClip?.id || null}
              onSelectClip={(id) => {
                setSelectedClipId(id);
                const c = project.clips.find((x) => x.id === id);
                if (c) setCurrentTime(c.startTime + 0.05);
              }}
              onSeek={setCurrentTime}
              onPreviewTransition={(clipStartTime) => {
                setCurrentTime(Math.max(0, clipStartTime - 0.25));
                setIsPlaying(true);
              }}
              onSplitAtPlayhead={handleSplitAtPlayhead}
              onDeleteClip={handleDeleteClip}
              onDuplicateClip={handleDuplicateClip}
              onMoveClipOrder={handleMoveClipOrder}
              onUpdateClip={handleUpdateClip}
              onUpdateAllClips={handleUpdateAllClips}
              onToggleAutoAudioFades={(enabled) => {
                setProject((prev) => ({
                  ...prev,
                  autoAudioFades: enabled,
                  updatedAt: new Date().toISOString(),
                }));
                showToast(
                  enabled
                    ? 'Fade-in e fade-out automáticos de áudio ativados nas transições.'
                    : 'Fades automáticos de áudio desativados.'
                );
              }}
              onAddTextOverlay={handleAddTextOverlay}
              onDeleteTextOverlay={(id) =>
                setProject((p) => ({
                  ...p,
                  textOverlays: p.textOverlays.filter((t) => t.id !== id),
                }))
              }
              onUpdateTextOverlay={(id, patch) =>
                setProject((p) => ({
                  ...p,
                  textOverlays: p.textOverlays.map((t) => (t.id === id ? { ...t, ...patch } : t)),
                }))
              }
              onAddSubtitle={handleAddSubtitle}
              onUpdateSubtitle={handleUpdateSubtitle}
              onDeleteSubtitle={handleDeleteSubtitle}
              onUpdateAudioVolume={(id, volume) =>
                setProject((p) => ({
                  ...p,
                  audioClips: p.audioClips.map((a) => (a.id === id ? { ...a, volume } : a)),
                }))
              }
              onDropSfxClip={handleInsertSfxClip}
              onUpdateAudioClip={handleUpdateAudioClip}
              onDeleteAudioClip={handleDeleteAudioClip}
              hasUndoSplits={Boolean(undoClipsSnapshot)}
              onApplySceneSplits={handleApplySceneSplits}
              onApplySilenceAction={handleApplySilenceAction}
              onUndoLastSplits={handleUndoLastSplits}
              onCreateAndSelectDemoVideo={handleCreateAndSelectDemoVideo}
            />
          </>
        )}

        {workspace === 'color' && (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-6 space-y-4">
                <PreviewMonitor
                  project={project}
                  currentTime={currentTime}
                  isPlaying={isPlaying}
                  totalDuration={totalDuration}
                  activeClip={selectedClip || activeClipAtPlayhead}
                  compareSplit={compareSplit}
                  splitRatio={splitRatio}
                  showSafeZones={showSafeZones}
                  eyedropperActive={eyedropperActive}
                  cleanInterface={cleanInterface}
                  onToggleCleanInterface={() => setCleanInterface((v) => !v)}
                  onTogglePlay={() => setIsPlaying((p) => !p)}
                  onSeek={setCurrentTime}
                  onToggleCompare={() => setCompareSplit((c) => !c)}
                  onChangeSplitRatio={setSplitRatio}
                  onToggleSafeZones={() => setShowSafeZones((s) => !s)}
                  onFrameRendered={setLatestFrameData}
                  onEyedropperSample={handleEyedropperSample}
                  onDownloadSnapshot={handleDownloadSnapshot}
                  onUpdateClipGrade={(clipId, nextGrade) =>
                    handleUpdateClip(clipId, { grade: nextGrade })
                  }
                  registerCanvasCapture={(fn) => {
                    captureFrameFnRef.current = fn;
                  }}
                />

                <ColorScopes
                  imageData={latestFrameData}
                  scopeType={scopeType}
                  onChangeScope={setScopeType}
                />
              </div>

              <div className="lg:col-span-6">
                {selectedClip ? (
                  <ColorWorkspacePanel
                    grade={selectedClip.grade}
                    clipName={selectedClip.name}
                    cloudLuts={cloudLuts}
                    eyedropperActive={eyedropperActive}
                    onToggleEyedropper={() => setEyedropperActive((e) => !e)}
                    onCaptureFrameBase64={() => captureFrameFnRef.current()}
                    onChangeGrade={handleChangeSelectedGrade}
                    onApplyGradeToAllClips={handleApplyGradeToAllClips}
                    onSaveGradeAsCloudLut={handleSaveGradeAsCloudLut}
                  />
                ) : (
                  <div className="p-6 bg-[#15171A] border border-[#252830] rounded-lg text-xs text-[#8B929E]">
                    Adicione um clipe à linha do tempo para iniciar a correção de cor.
                  </div>
                )}
              </div>
            </div>

            {/* Quick Clip Strip in Color Page */}
            <div className="bg-[#15171A] border border-[#252830] rounded-lg p-3 flex items-center gap-2.5 overflow-x-auto">
              <span className="text-xs font-medium text-[#8B929E] whitespace-nowrap mr-1">
                {tr('Clipes na Sequência:', 'Sequence Clips:')}
              </span>
              {project.clips.map((clip, i) => {
                const isSel = selectedClip?.id === clip.id;
                return (
                  <button
                    key={clip.id}
                    type="button"
                    onClick={() => {
                      setSelectedClipId(clip.id);
                      setCurrentTime(clip.startTime + 0.05);
                    }}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded border text-left shrink-0 transition-colors ${
                      isSel
                        ? 'bg-[#252830] border-[#E58E26] text-[#ECEEF2]'
                        : 'bg-[#111215] border-[#232730] text-[#CBD5E1] hover:border-[#39404F]'
                    }`}
                  >
                    <span className="font-mono text-[10px] text-[#E58E26]">0{i + 1}</span>
                    <span className="text-xs truncate max-w-[130px]">{clip.name}</span>
                    <span className="text-[10px] text-[#7B828F]">{clip.grade.presetName}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {workspace === 'deliver' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-6">
              <PreviewMonitor
                project={project}
                currentTime={currentTime}
                isPlaying={isPlaying}
                totalDuration={totalDuration}
                activeClip={activeClipAtPlayhead}
                compareSplit={compareSplit}
                splitRatio={splitRatio}
                showSafeZones={showSafeZones}
                eyedropperActive={false}
                cleanInterface={cleanInterface}
                onToggleCleanInterface={() => setCleanInterface((v) => !v)}
                onTogglePlay={() => setIsPlaying((p) => !p)}
                onSeek={setCurrentTime}
                onToggleCompare={() => setCompareSplit((c) => !c)}
                onChangeSplitRatio={setSplitRatio}
                onToggleSafeZones={() => setShowSafeZones((s) => !s)}
                onFrameRendered={setLatestFrameData}
                onEyedropperSample={handleEyedropperSample}
                onDownloadSnapshot={handleDownloadSnapshot}
                onUpdateClipGrade={(clipId, nextGrade) =>
                  handleUpdateClip(clipId, { grade: nextGrade })
                }
                registerCanvasCapture={(fn) => {
                  captureFrameFnRef.current = fn;
                }}
              />
            </div>
            <div className="lg:col-span-6">
              <DeliverPanel
                project={project}
                cloudProjects={cloudProjects}
                audioTracks={audioTracks}
                onChangeAspectRatio={(aspectRatio) =>
                  setProject((p) => ({ ...p, aspectRatio }))
                }
                onCaptureFrameBase64={() => captureFrameFnRef.current()}
                onSyncCurrentProject={handleSyncProjectToCloud}
              />
            </div>
          </div>
        )}

        {workspace === 'cloud' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-5">
              <PreviewMonitor
                project={project}
                currentTime={currentTime}
                isPlaying={isPlaying}
                totalDuration={totalDuration}
                activeClip={activeClipAtPlayhead}
                compareSplit={compareSplit}
                splitRatio={splitRatio}
                showSafeZones={showSafeZones}
                eyedropperActive={false}
                cleanInterface={cleanInterface}
                onToggleCleanInterface={() => setCleanInterface((v) => !v)}
                onTogglePlay={() => setIsPlaying((p) => !p)}
                onSeek={setCurrentTime}
                onToggleCompare={() => setCompareSplit((c) => !c)}
                onChangeSplitRatio={setSplitRatio}
                onToggleSafeZones={() => setShowSafeZones((s) => !s)}
                onFrameRendered={setLatestFrameData}
                onEyedropperSample={handleEyedropperSample}
                onDownloadSnapshot={handleDownloadSnapshot}
                onUpdateClipGrade={(clipId, nextGrade) =>
                  handleUpdateClip(clipId, { grade: nextGrade })
                }
                registerCanvasCapture={(fn) => {
                  captureFrameFnRef.current = fn;
                }}
              />
            </div>
            <div className="lg:col-span-7">
              <CloudPanel
                project={project}
                currentTime={currentTime}
                cloudProjects={cloudProjects}
                cloudLuts={cloudLuts}
                activeShare={activeShare}
                loadingCloud={loadingCloud}
                onSyncCurrentProject={handleSyncProjectToCloud}
                onLoadCloudProject={(summary) => {
                  setProject(summary.project);
                  setSelectedClipId(summary.project.clips[0]?.id || null);
                  setCurrentTime(0);
                  showToast(
                    tr(
                      `Projeto "${summary.name}" carregado da nuvem.`,
                      `Project "${summary.name}" loaded from cloud.`
                    )
                  );
                }}
                onDeleteCloudProject={async (id) => {
                  if (user) {
                    await deleteProjectFromFirestore(id);
                    return;
                  }
                  await fetch(`/api/cloud/projects/${id}`, { method: 'DELETE' });
                  await refreshCloudData();
                }}
                onDeleteCloudLut={async (id) => {
                  if (user) {
                    await deleteLutFromFirestore(id);
                    return;
                  }
                  await fetch(`/api/cloud/luts/${id}`, { method: 'DELETE' });
                  await refreshCloudData();
                }}
                onCreateShareSession={handleCreateShareSession}
                onAddReviewComment={handleAddReviewComment}
                onApproveReviewSession={handleApproveReviewSession}
              />
            </div>
          </div>
        )}
      </main>
      )}

      {/* Non-intrusive Studio Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-lg bg-[#1D2027] border border-[#E58E26]/60 text-xs font-medium text-[#ECEEF2] shadow-xl"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}

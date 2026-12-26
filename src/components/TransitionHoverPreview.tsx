import React, { useEffect, useRef } from 'react';
import type { TimelineClip } from '../types/studio';
import {
  renderClipWithTransition,
  TRANSITION_OPTIONS,
} from '../engine/transitionRenderer';
import { useLanguage } from '../i18n/LanguageContext';

interface TransitionHoverPreviewProps {
  clip: TimelineClip;
  prevClip?: TimelineClip;
  anchorRect: { left: number; top: number; width: number };
}

const PREVIEW_W = 240;
const PREVIEW_H = 135;

export const TransitionHoverPreview: React.FC<TransitionHoverPreviewProps> = ({
  clip,
  prevClip,
  anchorRect,
}) => {
  const { lang, tr } = useLanguage();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);

  const transMeta =
    TRANSITION_OPTIONS.find((t) => t.id === clip.transitionIn) || TRANSITION_OPTIONS[0];
  const effectiveDur =
    clip.transitionIn === 'none'
      ? 0.25
      : Math.min(clip.duration * 0.85, Math.max(0.2, clip.transitionDuration || 0.5));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cancelled = false;
    const mediaMap = new Map<string, HTMLImageElement | HTMLVideoElement>();

    const loadSource = (c: TimelineClip, isPrev: boolean) =>
      new Promise<void>((resolve) => {
        if (mediaMap.has(c.id)) {
          resolve();
          return;
        }
        if (c.type === 'video') {
          const vid = document.createElement('video');
          vid.src = c.src;
          vid.crossOrigin = 'anonymous';
          vid.muted = true;
          vid.playsInline = true;
          const finish = () => {
            mediaMap.set(c.id, vid);
            resolve();
          };
          vid.onloadeddata = () => {
            const targetT = isPrev
              ? Math.max(0, Math.min((vid.duration || 5) - 0.1, c.inPoint + c.duration * c.speed - 0.1))
              : Math.max(0, Math.min((vid.duration || 5) - 0.1, c.inPoint));
            vid.onseeked = finish;
            vid.currentTime = targetT;
            setTimeout(finish, 350);
          };
          vid.onerror = finish;
          setTimeout(finish, 600);
        } else {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            mediaMap.set(c.id, img);
            resolve();
          };
          img.onerror = () => resolve();
          img.src = c.src;
        }
      });

    Promise.all([
      loadSource(clip, false),
      prevClip ? loadSource(prevClip, true) : Promise.resolve(),
    ]).catch(() => {});

    const drawClipCover = (
      targetCtx: CanvasRenderingContext2D,
      targetClip: TimelineClip,
      _localTime: number,
      options?: {
        alpha?: number;
        translateX?: number;
        translateY?: number;
        extraScale?: number;
        rotationRad?: number;
      }
    ) => {
      const media = mediaMap.get(targetClip.id);
      if (!media) {
        targetCtx.save();
        targetCtx.globalAlpha = options?.alpha ?? 1;
        targetCtx.fillStyle = '#1E222B';
        targetCtx.fillRect(
          options?.translateX ?? 0,
          options?.translateY ?? 0,
          PREVIEW_W,
          PREVIEW_H
        );
        targetCtx.restore();
        return;
      }

      const mW =
        media instanceof HTMLVideoElement
          ? media.videoWidth || 16
          : media.naturalWidth || 16;
      const mH =
        media instanceof HTMLVideoElement
          ? media.videoHeight || 9
          : media.naturalHeight || 9;
      if (media instanceof HTMLVideoElement && media.readyState < 2) return;
      if (media instanceof HTMLImageElement && (!media.complete || media.naturalWidth === 0)) return;

      const scale = (options?.extraScale ?? 1) * 1.02;
      const cAspect = PREVIEW_W / PREVIEW_H;
      const mAspect = mW / mH;
      let dW = PREVIEW_W;
      let dH = PREVIEW_H;
      if (mAspect > cAspect) {
        dH = PREVIEW_H * scale;
        dW = dH * mAspect;
      } else {
        dW = PREVIEW_W * scale;
        dH = dW / mAspect;
      }

      targetCtx.save();
      targetCtx.globalAlpha = options?.alpha ?? 1;
      if (options?.rotationRad) {
        targetCtx.translate(PREVIEW_W * 0.5, PREVIEW_H * 0.5);
        targetCtx.rotate(options.rotationRad);
        targetCtx.translate(-PREVIEW_W * 0.5, -PREVIEW_H * 0.5);
      }
      targetCtx.drawImage(
        media,
        (PREVIEW_W - dW) * 0.5 + (options?.translateX ?? 0),
        (PREVIEW_H - dH) * 0.5 + (options?.translateY ?? 0),
        dW,
        dH
      );
      targetCtx.restore();
    };

    const preHoldSec = 0.42;
    const postHoldSec = 0.48;
    const cycleDur = preHoldSec + effectiveDur + postHoldSec;
    const startTs = performance.now();
    let rafId = 0;

    const renderLoop = (now: number) => {
      if (cancelled) return;
      const elapsed = ((now - startTs) / 1000) % cycleDur;

      ctx.fillStyle = '#090A0C';
      ctx.fillRect(0, 0, PREVIEW_W, PREVIEW_H);

      if (elapsed < preHoldSec) {
        // Show outgoing clip before transition starts
        if (prevClip) {
          drawClipCover(ctx, prevClip, prevClip.duration, { alpha: 1 });
        } else {
          ctx.fillStyle = '#090A0C';
          ctx.fillRect(0, 0, PREVIEW_W, PREVIEW_H);
        }
      } else if (elapsed < preHoldSec + effectiveDur && clip.transitionIn !== 'none') {
        const transLocalTime = elapsed - preHoldSec;
        renderClipWithTransition(
          ctx,
          PREVIEW_W,
          PREVIEW_H,
          clip,
          prevClip,
          transLocalTime,
          drawClipCover
        );
      } else {
        // Show incoming clip after transition completes
        drawClipCover(ctx, clip, effectiveDur, { alpha: 1 });
      }

      if (progressBarRef.current) {
        const pct = Math.min(100, Math.max(0, (elapsed / cycleDur) * 100));
        progressBarRef.current.style.width = `${pct}%`;
      }

      rafId = requestAnimationFrame(renderLoop);
    };

    rafId = requestAnimationFrame(renderLoop);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [clip, prevClip, effectiveDur]);

  const cardWidth = 256;
  const centerX = anchorRect.left + anchorRect.width / 2;
  const clampedLeft =
    typeof window !== 'undefined'
      ? Math.max(12, Math.min(window.innerWidth - cardWidth - 12, centerX - cardWidth / 2))
      : centerX - cardWidth / 2;
  const bottomOffset =
    typeof window !== 'undefined' ? Math.max(12, window.innerHeight - anchorRect.top + 10) : 120;

  return (
    <div
      style={{
        left: clampedLeft,
        bottom: bottomOffset,
        width: cardWidth,
      }}
      className="fixed z-50 pointer-events-none bg-[#14161A] border border-[#E58E26]/70 rounded-lg shadow-2xl overflow-hidden"
    >
      <div className="px-2.5 py-1.5 bg-[#191C22] border-b border-[#252932] flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-[#ECEEF2] truncate">
          {lang === 'en' ? transMeta.labelEn : transMeta.label}
        </span>
        <span className="font-mono tabular-nums text-[10px] text-[#E58E26] shrink-0">
          {clip.transitionIn === 'none' ? '0.0s' : `${clip.transitionDuration.toFixed(1)}s`}
        </span>
      </div>

      <div className="p-2 bg-[#0D0E11]">
        <div className="relative rounded overflow-hidden border border-[#252932]">
          <canvas
            ref={canvasRef}
            width={PREVIEW_W}
            height={PREVIEW_H}
            className="w-full h-auto block"
          />
          <div className="absolute inset-x-0 bottom-0 h-1 bg-black/60">
            <div
              ref={progressBarRef}
              className="h-full bg-[#E58E26] transition-none"
              style={{ width: '0%' }}
            />
          </div>
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-[#8B929E]">
          <span className="truncate max-w-[95px]">
            {prevClip ? prevClip.name : tr('Início', 'Start')}
          </span>
          <span className="text-[#E58E26] shrink-0">→</span>
          <span className="truncate max-w-[95px] text-right text-[#CBD5E1]">
            {clip.name}
          </span>
        </div>
      </div>
    </div>
  );
};

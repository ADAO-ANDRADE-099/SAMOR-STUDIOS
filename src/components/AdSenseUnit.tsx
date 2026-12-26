import React, { useEffect, useRef, useState } from 'react';
import { DollarSign } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

export type AdPlacement = 'sidebar' | 'deliver' | 'cloud';

interface AdSenseUnitProps {
  placement: AdPlacement;
  className?: string;
}

interface AdSenseRuntimeConfig {
  clientId: string;
  slots: Record<AdPlacement, string>;
}

const VALID_CLIENT_RE = /^(?:ca-)?(pub-\d{10,20})$/;
const VALID_SLOT_RE = /^\d{6,20}$/;

function normalizeClientId(raw: unknown): string {
  const trimmed = String(raw || '').trim();
  const match = trimmed.match(VALID_CLIENT_RE);
  return match ? `ca-${match[1]}` : '';
}

function normalizeSlotId(raw: unknown): string {
  const trimmed = String(raw || '').trim();
  return VALID_SLOT_RE.test(trimmed) ? trimmed : '';
}

function readBuildTimeConfig(): AdSenseRuntimeConfig {
  return {
    clientId: normalizeClientId(import.meta.env.VITE_ADSENSE_CLIENT_ID),
    slots: {
      sidebar: normalizeSlotId(import.meta.env.VITE_ADSENSE_SLOT_SIDEBAR),
      deliver: normalizeSlotId(import.meta.env.VITE_ADSENSE_SLOT_DELIVER),
      cloud: normalizeSlotId(import.meta.env.VITE_ADSENSE_SLOT_CLOUD),
    },
  };
}

let cachedRuntimePromise: Promise<AdSenseRuntimeConfig | null> | null = null;

function fetchRuntimeAdSenseConfig(): Promise<AdSenseRuntimeConfig | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (!cachedRuntimePromise) {
    cachedRuntimePromise = fetch('/api/adsense-config', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data || typeof data !== 'object') return null;
        return {
          clientId: normalizeClientId((data as { clientId?: unknown }).clientId),
          slots: {
            sidebar: normalizeSlotId((data as { slots?: Record<string, unknown> }).slots?.sidebar),
            deliver: normalizeSlotId((data as { slots?: Record<string, unknown> }).slots?.deliver),
            cloud: normalizeSlotId((data as { slots?: Record<string, unknown> }).slots?.cloud),
          },
        };
      })
      .catch(() => null);
  }
  return cachedRuntimePromise;
}

function ensureAdSenseScriptLoaded(clientId: string) {
  if (typeof document === 'undefined') return;

  const existingMeta = document.querySelector('meta[name="google-adsense-account"]');
  if (existingMeta) {
    if (existingMeta.getAttribute('content') !== clientId) {
      existingMeta.setAttribute('content', clientId);
    }
  } else {
    const meta = document.createElement('meta');
    meta.name = 'google-adsense-account';
    meta.content = clientId;
    document.head.appendChild(meta);
  }

  const scriptId = 'lumina-adsense-sdk';
  const expectedSrc = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
  const existingScript = document.getElementById(scriptId) as HTMLScriptElement | null;
  if (existingScript) {
    if (existingScript.src !== expectedSrc) {
      existingScript.src = expectedSrc;
    }
    return;
  }

  const script = document.createElement('script');
  script.id = scriptId;
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = expectedSrc;
  document.head.appendChild(script);
}

export const AdSenseUnit: React.FC<AdSenseUnitProps> = ({ placement, className = '' }) => {
  const { tr } = useLanguage();
  const insRef = useRef<HTMLModElement>(null);
  const pushedKeyRef = useRef<string | null>(null);
  const [config, setConfig] = useState<AdSenseRuntimeConfig>(() => readBuildTimeConfig());

  useEffect(() => {
    const buildCfg = readBuildTimeConfig();
    if (buildCfg.clientId && buildCfg.slots[placement]) {
      return;
    }

    let cancelled = false;
    void fetchRuntimeAdSenseConfig().then((runtimeCfg) => {
      if (cancelled || !runtimeCfg) return;
      setConfig((prev) => ({
        clientId: prev.clientId || runtimeCfg.clientId,
        slots: {
          sidebar: prev.slots.sidebar || runtimeCfg.slots.sidebar,
          deliver: prev.slots.deliver || runtimeCfg.slots.deliver,
          cloud: prev.slots.cloud || runtimeCfg.slots.cloud,
        },
      }));
    });

    return () => {
      cancelled = true;
    };
  }, [placement]);

  const clientId = config.clientId;
  const slotId = config.slots[placement];
  const isReady = Boolean(clientId && slotId);

  useEffect(() => {
    if (!isReady) return;
    ensureAdSenseScriptLoaded(clientId);

    const key = `${placement}:${clientId}:${slotId}`;
    if (pushedKeyRef.current === key) return;

    const rafId = window.requestAnimationFrame(() => {
      const insEl = insRef.current;
      if (!insEl) return;
      if (insEl.getAttribute('data-adsbygoogle-status')) {
        pushedKeyRef.current = key;
        return;
      }
      if (insEl.offsetWidth === 0) return;

      try {
        window.adsbygoogle = window.adsbygoogle || [];
        window.adsbygoogle.push({});
        pushedKeyRef.current = key;
      } catch {
        // Ignore AdSense push errors when ad blocker or preview sandbox blocks script
      }
    });

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [clientId, slotId, isReady, placement]);

  if (isReady) {
    return (
      <aside
        aria-label={tr('Publicidade', 'Sponsored')}
        data-adsense-placement={placement}
        className={`bg-[#131519] border border-[#232730] rounded-lg p-2.5 overflow-hidden shrink-0 ${className}`}
      >
        <div className="flex items-center justify-between mb-1.5 px-0.5">
          <span className="text-[9px] uppercase tracking-wider text-[#6B7280] font-medium">
            {tr('Publicidade', 'Sponsored')}
          </span>
          <span className="text-[9px] text-[#6B7280]">Google AdSense</span>
        </div>
        <ins
          key={`${clientId}-${slotId}`}
          ref={insRef}
          className="adsbygoogle block w-full min-h-[90px]"
          data-ad-client={clientId}
          data-ad-slot={slotId}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      </aside>
    );
  }

  return (
    <aside
      aria-label={tr('Espaço de Monetização Google AdSense', 'Google AdSense Monetization Slot')}
      data-adsense-placement={placement}
      className={`bg-[#131519] border border-dashed border-[#2A2F3A] rounded-lg px-3 py-2.5 flex items-center justify-between gap-2.5 shrink-0 ${className}`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <div className="w-7 h-7 rounded bg-[#1B1E25] border border-[#2C313C] flex items-center justify-center shrink-0">
          <DollarSign className="w-3.5 h-3.5 text-[#E58E26]" />
        </div>
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-[#CBD5E1] truncate">
            {tr('Espaço Google AdSense · Anunciantes', 'Google AdSense Slot · Advertisers')}
          </div>
          <div className="text-[10px] text-[#7B828F] truncate">
            {tr(
              'Defina VITE_ADSENSE_CLIENT_ID e o slot nas variáveis de ambiente para exibir anúncios.',
              'Set VITE_ADSENSE_CLIENT_ID and slot in environment variables to serve live ads.'
            )}
          </div>
        </div>
      </div>
      <span className="text-[9px] uppercase tracking-wider text-[#6B7280] shrink-0">
        {placement}
      </span>
    </aside>
  );
};

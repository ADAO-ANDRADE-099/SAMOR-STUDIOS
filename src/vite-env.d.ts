/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  readonly VITE_ADSENSE_CLIENT_ID?: string;
  readonly VITE_ADSENSE_SLOT_SIDEBAR?: string;
  readonly VITE_ADSENSE_SLOT_DELIVER?: string;
  readonly VITE_ADSENSE_SLOT_CLOUD?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

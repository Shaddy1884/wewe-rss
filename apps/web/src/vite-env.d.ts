/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SERVER_ORIGIN_URL: string;
  readonly VITE_ENV: string;
}

interface Window {
  __QZWEREAD_RSS_SERVER_ORIGIN_URL__?: string;
  __QZWEREAD_RSS_ENABLED_AUTH_CODE__?: boolean | 'true' | 'false';
}

declare const __APP_VERSION__: string;

/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_BRAND_NAME?: string;
  readonly VITE_RIDER_WEB_URL?: string;
  readonly VITE_DRIVER_WEB_URL?: string;
  readonly VITE_PARTNER_WEB_URL?: string;
  readonly EXPO_PUBLIC_RIDER_WEB_URL?: string;
  readonly EXPO_PUBLIC_DRIVER_WEB_URL?: string;
  readonly EXPO_PUBLIC_PARTNER_WEB_URL?: string;
  readonly EXPO_PUBLIC_BRAND_NAME?: string;
  readonly NEXT_PUBLIC_RIDER_WEB_URL?: string;
  readonly NEXT_PUBLIC_DRIVER_WEB_URL?: string;
  readonly NEXT_PUBLIC_PARTNER_WEB_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

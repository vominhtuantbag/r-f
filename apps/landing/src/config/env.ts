function firstNonEmpty(...values: Array<string | undefined>): string {
  for (const v of values) {
    const t = v?.trim();
    if (t) return t;
  }
  return '';
}

function readEnv(key: keyof ImportMetaEnv): string | undefined {
  return import.meta.env[key];
}

/** Landing public config — Vite + Expo/Next URL aliases for monorepo deploys. */
export const landingEnv = {
  brandName: firstNonEmpty(
    readEnv('VITE_BRAND_NAME'),
    readEnv('EXPO_PUBLIC_BRAND_NAME'),
    'GOXE',
  ),
  riderWebUrl: firstNonEmpty(
    readEnv('VITE_RIDER_WEB_URL'),
    readEnv('EXPO_PUBLIC_RIDER_WEB_URL'),
    readEnv('NEXT_PUBLIC_RIDER_WEB_URL'),
    'https://rider.goxe.vn',
  ),
  driverWebUrl: firstNonEmpty(
    readEnv('VITE_DRIVER_WEB_URL'),
    readEnv('EXPO_PUBLIC_DRIVER_WEB_URL'),
    readEnv('NEXT_PUBLIC_DRIVER_WEB_URL'),
    'https://driver.goxe.vn',
  ),
  partnerWebUrl: firstNonEmpty(
    readEnv('VITE_PARTNER_WEB_URL'),
    readEnv('EXPO_PUBLIC_PARTNER_WEB_URL'),
    readEnv('NEXT_PUBLIC_PARTNER_WEB_URL'),
    'https://partner.goxe.vn',
  ),
} as const;

export type LandingEnv = typeof landingEnv;

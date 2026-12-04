/** Minimal web shim so Vite can bundle `@ridefood/config` / `@ridefood/utils` without RN. */

export const Platform = {
  OS: 'web' as const,
  select: <T>(spec: { web?: T; default?: T; ios?: T; android?: T; native?: T }): T | undefined =>
    spec.web ?? spec.default,
};

export const Linking = {
  openURL: async (url: string) => {
    if (typeof window !== 'undefined') window.open(url, '_blank', 'noopener,noreferrer');
  },
  canOpenURL: async () => true,
};

export const Share = {
  share: async (content: { message?: string; url?: string; title?: string }) => {
    const text = [content.title, content.message, content.url].filter(Boolean).join('\n');
    if (typeof navigator !== 'undefined' && navigator.share) {
      await navigator.share({ text, title: content.title, url: content.url });
      return { action: 'sharedAction' };
    }
    return { action: 'dismissedAction' };
  },
};

export type TextStyle = Record<string, string | number | undefined>;
export type ViewStyle = Record<string, string | number | undefined>;
export type ImageStyle = Record<string, string | number | undefined>;
export type StyleProp<T> = T | T[] | null | undefined | false;

export default { Platform, Linking, Share };

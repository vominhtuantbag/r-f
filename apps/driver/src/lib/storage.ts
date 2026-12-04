import { Platform } from 'react-native';
import type { AuthTokens } from '@ridefood/types';

const TOKEN_KEY = 'rf.driver.tokens';
const USER_KEY = 'rf.driver.user';

/** Trạng thái Trực tuyến/Ngoại tuyến theo từng tài xế — giữ khi thoát app vào lại. */
export function onlinePresenceKey(userId: string): string {
  return `rf.driver.online.${userId}`;
}

export type StoredOnlinePresence = { online: boolean; updatedAt: string };

async function getSecureStore() {
  if (Platform.OS === 'web') return null;
  try {
    return await import('expo-secure-store');
  } catch {
    return null;
  }
}

async function getAsyncStorage() {
  try {
    return await import('@react-native-async-storage/async-storage');
  } catch {
    return null;
  }
}

export async function saveTokens(tokens: AuthTokens | null): Promise<void> {
  const value = tokens ? JSON.stringify(tokens) : null;
  // Web: localStorage — cùng cơ chế user JSON (tránh mất token → Nhận chuyến “không phản ứng”)
  if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
    try {
      if (value) localStorage.setItem(TOKEN_KEY, value);
      else localStorage.removeItem(TOKEN_KEY);
      return;
    } catch {
      // fall through
    }
  }
  const secure = await getSecureStore();
  if (secure) {
    if (value) await secure.setItemAsync(TOKEN_KEY, value);
    else await secure.deleteItemAsync(TOKEN_KEY);
    return;
  }
  const asyncStorage = await getAsyncStorage();
  if (!asyncStorage) return;
  if (value) await asyncStorage.default.setItem(TOKEN_KEY, value);
  else await asyncStorage.default.removeItem(TOKEN_KEY);
}

export async function loadTokens(): Promise<AuthTokens | null> {
  if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
    try {
      const rawWeb = localStorage.getItem(TOKEN_KEY);
      if (rawWeb) return JSON.parse(rawWeb) as AuthTokens;
    } catch {
      // fall through
    }
  }
  const secure = await getSecureStore();
  let raw: string | null = null;
  if (secure) {
    raw = await secure.getItemAsync(TOKEN_KEY);
  } else {
    const asyncStorage = await getAsyncStorage();
    raw = (await asyncStorage?.default.getItem(TOKEN_KEY)) ?? null;
  }
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthTokens;
  } catch {
    return null;
  }
}

export async function saveJson<T>(key: string, value: T | null): Promise<void> {
  if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
    try {
      if (value == null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
      return;
    } catch {
      // fall through
    }
  }
  const asyncStorage = await getAsyncStorage();
  if (!asyncStorage) return;
  if (value == null) await asyncStorage.default.removeItem(key);
  else await asyncStorage.default.setItem(key, JSON.stringify(value));
}

export async function loadJson<T>(key: string): Promise<T | null> {
  if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
    try {
      const rawWeb = localStorage.getItem(key);
      if (!rawWeb) return null;
      return JSON.parse(rawWeb) as T;
    } catch {
      // fall through
    }
  }
  const asyncStorage = await getAsyncStorage();
  const raw = await asyncStorage?.default.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export { USER_KEY };
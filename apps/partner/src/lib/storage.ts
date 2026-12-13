import { Platform } from 'react-native';
import type { AuthTokens } from '@ridefood/types';

const TOKEN_KEY = 'rf.partner.tokens';
const USER_KEY = 'rf.partner.user';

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
  const asyncStorage = await getAsyncStorage();
  if (!asyncStorage) return;
  if (value == null) await asyncStorage.default.removeItem(key);
  else await asyncStorage.default.setItem(key, JSON.stringify(value));
}

export async function loadJson<T>(key: string): Promise<T | null> {
  const asyncStorage = await getAsyncStorage();
  const raw = await asyncStorage?.default.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

const PARTNER_AUTH_STORAGE_KEY = 'hoatien-partner-auth';

export async function clearPartnerAuthStorage(): Promise<void> {
  await Promise.all([saveTokens(null), saveJson(USER_KEY, null)]);

  const asyncStorage = await getAsyncStorage();
  if (asyncStorage) {
    try {
      await asyncStorage.default.multiRemove([
        TOKEN_KEY,
        USER_KEY,
        PARTNER_AUTH_STORAGE_KEY,
        `${PARTNER_AUTH_STORAGE_KEY}-code-verifier`,
      ]);
    } catch {
      // ignore
    }
  }

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const purge = (store: Storage | undefined) => {
      if (!store) return;
      try {
        const toDelete: string[] = [];
        for (let i = 0; i < store.length; i += 1) {
          const k = store.key(i);
          if (
            k &&
            (k === PARTNER_AUTH_STORAGE_KEY ||
              k.startsWith(`${PARTNER_AUTH_STORAGE_KEY}-`) ||
              k === TOKEN_KEY ||
              k === USER_KEY)
          ) {
            toDelete.push(k);
          }
        }
        for (const k of toDelete) store.removeItem(k);
      } catch {
        // ignore storage quota/privacy mode errors
      }
    };
    purge(window.localStorage);
    purge(window.sessionStorage);
  }
}

let pendingAccountDeletedNotice = false;

export function markAccountDeletedNotice(): void {
  pendingAccountDeletedNotice = true;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem('rf.partner.accountDeleted', '1');
    } catch {
      // ignore
    }
  }
}

export function consumeAccountDeletedNotice(): boolean {
  let flag = pendingAccountDeletedNotice;
  pendingAccountDeletedNotice = false;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      if (window.sessionStorage.getItem('rf.partner.accountDeleted') === '1') {
        flag = true;
        window.sessionStorage.removeItem('rf.partner.accountDeleted');
      }
    } catch {
      // ignore
    }
  }
  return flag;
}

export { USER_KEY };
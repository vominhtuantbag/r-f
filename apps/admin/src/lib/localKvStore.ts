/** Browser-local persistence for admin modules without dedicated Supabase tables. */

const PREFIX = 'hoatien-admin-live:';

export function kvLoad<T>(key: string, fallback: T): T {
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function kvSave<T>(key: string, value: T): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(PREFIX + key, JSON.stringify(value));
}

export function kvRemove(key: string): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.removeItem(PREFIX + key);
}

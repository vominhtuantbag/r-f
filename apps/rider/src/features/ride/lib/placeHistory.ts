import { Platform } from 'react-native';
import { loadJson, saveJson } from '../../../lib/storage';
import type { RidePlace } from '../types';

export const PLACE_HISTORY_KEY = 'rf.rider.placeHistory';
export const PLACE_HISTORY_MAX = 10;

function isValidPlace(p: unknown): p is RidePlace {
  if (!p || typeof p !== 'object') return false;
  const row = p as Partial<RidePlace>;
  return (
    typeof row.id === 'string' &&
    typeof row.title === 'string' &&
    typeof row.address === 'string' &&
    typeof row.point?.lat === 'number' &&
    typeof row.point?.lng === 'number'
  );
}

function placeKey(place: RidePlace): string {
  return `${place.point.lat.toFixed(5)},${place.point.lng.toFixed(5)}|${place.address.trim().toLowerCase()}`;
}

async function readRaw(): Promise<RidePlace[]> {
  if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(PLACE_HISTORY_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(isValidPlace);
    } catch {
      return [];
    }
  }
  const stored = await loadJson<RidePlace[]>(PLACE_HISTORY_KEY);
  if (!Array.isArray(stored)) return [];
  return stored.filter(isValidPlace);
}

async function writeRaw(places: RidePlace[]): Promise<void> {
  const next = places.slice(0, PLACE_HISTORY_MAX);
  if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(PLACE_HISTORY_KEY, JSON.stringify(next));
      return;
    } catch {
      // fall through
    }
  }
  await saveJson(PLACE_HISTORY_KEY, next);
}

/** Đọc tối đa 10 điểm gần nhất (mới → cũ). */
export async function loadPlaceHistory(): Promise<RidePlace[]> {
  const list = await readRaw();
  return list.slice(0, PLACE_HISTORY_MAX).map((p) => ({
    ...p,
    kind: p.kind ?? 'recent',
  }));
}

/**
 * Thêm điểm vào đầu lịch sử.
 * Trùng id/toạ độ → đưa lên đầu.
 * Mục thứ 11 → tự cắt mục cũ nhất (FIFO trim).
 */
export async function pushPlaceHistory(place: RidePlace): Promise<RidePlace[]> {
  if (!isValidPlace(place)) return loadPlaceHistory();
  // Không lưu «Vị trí hiện tại» GPS thô vào lịch sử
  if (place.kind === 'current' || place.id === 'place-current') {
    return loadPlaceHistory();
  }

  const prev = await readRaw();
  const key = placeKey(place);
  const filtered = prev.filter(
    (p) => p.id !== place.id && placeKey(p) !== key,
  );
  const next = [
    {
      ...place,
      id: place.id.startsWith('hist-') ? place.id : `hist-${place.id}`,
      kind: 'recent' as const,
    },
    ...filtered,
  ].slice(0, PLACE_HISTORY_MAX);
  await writeRaw(next);
  return next;
}

/** Xóa một mục theo id — persist ngay. */
export async function removePlaceHistory(id: string): Promise<RidePlace[]> {
  const prev = await readRaw();
  const next = prev.filter((p) => p.id !== id);
  await writeRaw(next);
  return next.slice(0, PLACE_HISTORY_MAX);
}

export async function clearPlaceHistory(): Promise<void> {
  await writeRaw([]);
}

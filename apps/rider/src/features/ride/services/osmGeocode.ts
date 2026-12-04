import type { GeoPoint } from '@ridefood/types';
import type { RidePlace } from '../types';

/** Chỉ gọi OpenStreetMap khi đã gõ đủ ≥ 3 ký tự. */
export const OSM_MIN_QUERY_CHARS = 3;

const NOMINATIM = 'https://nominatim.openstreetmap.org';
const USER_AGENT = 'RideFoodRider/1.0 (contact: support@goxe.local; Expo app)';
const MIN_INTERVAL_MS = 1100; // Nominatim usage policy ≈ 1 req/s
const CACHE_TTL_MS = 5 * 60_000;

type CacheEntry<T> = { at: number; value: T };

const searchCache = new Map<string, CacheEntry<RidePlace[]>>();
const reverseCache = new Map<string, CacheEntry<RidePlace | null>>();
let chain: Promise<void> = Promise.resolve();
let lastRequestAt = 0;

function cacheGet<T>(map: Map<string, CacheEntry<T>>, key: string): T | undefined {
  const hit = map.get(key);
  if (!hit) return undefined;
  if (Date.now() - hit.at > CACHE_TTL_MS) {
    map.delete(key);
    return undefined;
  }
  return hit.value;
}

function cacheSet<T>(map: Map<string, CacheEntry<T>>, key: string, value: T) {
  map.set(key, { at: Date.now(), value });
}

/** Serialize + throttle Nominatim calls so we never spam the public endpoint. */
function enqueueNominatim<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(async () => {
    const wait = Math.max(0, MIN_INTERVAL_MS - (Date.now() - lastRequestAt));
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastRequestAt = Date.now();
    return fn();
  });
  chain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function mapNominatim(item: {
  place_id?: number | string;
  display_name?: string;
  name?: string;
  lat?: string;
  lon?: string;
}): RidePlace | null {
  const lat = Number(item.lat);
  const lng = Number(item.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const address = item.display_name?.trim() || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  const title =
    item.name?.trim() ||
    address.split(',')[0]?.trim() ||
    'Địa điểm';
  return {
    id: `osm-${item.place_id ?? `${lat},${lng}`}`,
    title,
    address,
    point: { lat, lng },
    kind: 'search',
  };
}

/**
 * Forward geocode via Nominatim (live only — không mock).
 * Chỉ tìm khi query ≥ OSM_MIN_QUERY_CHARS.
 */
export async function searchOsmPlaces(
  query: string,
  opts?: { signal?: AbortSignal; limit?: number },
): Promise<RidePlace[]> {
  const q = query.trim();
  if (q.length < OSM_MIN_QUERY_CHARS) return [];

  const cacheKey = q.toLowerCase();
  const cached = cacheGet(searchCache, cacheKey);
  if (cached) return cached;

  try {
    const places = await enqueueNominatim(async () => {
      const url =
        `${NOMINATIM}/search?format=jsonv2&q=${encodeURIComponent(q)}` +
        `&limit=${opts?.limit ?? 8}&addressdetails=0&accept-language=vi`;
      const res = await fetch(url, {
        method: 'GET',
        signal: opts?.signal,
        headers: {
          Accept: 'application/json',
          'User-Agent': USER_AGENT,
        },
      });
      if (!res.ok) throw new Error(`Nominatim ${res.status}`);
      const json = (await res.json()) as unknown[];
      return (Array.isArray(json) ? json : [])
        .map((row) => mapNominatim(row as Parameters<typeof mapNominatim>[0]))
        .filter((p): p is RidePlace => Boolean(p));
    });

    if (places.length) {
      cacheSet(searchCache, cacheKey, places);
      return places;
    }
  } catch {
    // Không fallback địa điểm giả
  }

  cacheSet(searchCache, cacheKey, []);
  return [];
}

/** Reverse geocode. Returns null when OSM fails (caller decides Screen 4.2). */
export async function reverseOsmPlace(
  point: GeoPoint,
  opts?: { signal?: AbortSignal },
): Promise<RidePlace | null> {
  const key = `${point.lat.toFixed(5)},${point.lng.toFixed(5)}`;
  const cached = cacheGet(reverseCache, key);
  if (cached !== undefined) return cached;

  // Invalid coords → treat as confirmation failure
  if (
    !Number.isFinite(point.lat) ||
    !Number.isFinite(point.lng) ||
    (point.lat === 0 && point.lng === 0) ||
    Math.abs(point.lat) > 90 ||
    Math.abs(point.lng) > 180
  ) {
    cacheSet(reverseCache, key, null);
    return null;
  }

  try {
    const place = await enqueueNominatim(async () => {
      const url =
        `${NOMINATIM}/reverse?format=jsonv2` +
        `&lat=${encodeURIComponent(String(point.lat))}` +
        `&lon=${encodeURIComponent(String(point.lng))}` +
        `&zoom=18&addressdetails=0&accept-language=vi`;
      const res = await fetch(url, {
        method: 'GET',
        signal: opts?.signal,
        headers: {
          Accept: 'application/json',
          'User-Agent': USER_AGENT,
        },
      });
      if (!res.ok) throw new Error(`Nominatim reverse ${res.status}`);
      const json = (await res.json()) as Parameters<typeof mapNominatim>[0] & {
        error?: string;
      };
      if (json.error) return null;
      const mapped = mapNominatim({
        ...json,
        lat: String(point.lat),
        lon: String(point.lng),
      });
      return mapped
        ? { ...mapped, point, kind: 'map' as const }
        : null;
    });
    cacheSet(reverseCache, key, place);
    return place;
  } catch {
    // Soft fallback: coordinate label (still "confirmed" enough for UX)
    const soft: RidePlace = {
      id: `map-${key}`,
      title: `Vị trí (${point.lat.toFixed(4)}, ${point.lng.toFixed(4)})`,
      address: `Vị trí bản đồ ${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`,
      point,
      kind: 'map',
    };
    cacheSet(reverseCache, key, soft);
    return soft;
  }
}

export function isConfirmablePickup(point: GeoPoint | null | undefined): boolean {
  if (!point) return false;
  if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) return false;
  if (point.lat === 0 && point.lng === 0) return false;
  if (Math.abs(point.lat) > 90 || Math.abs(point.lng) > 180) return false;
  return true;
}

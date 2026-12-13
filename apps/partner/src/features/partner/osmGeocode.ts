import { Platform } from 'react-native';

export const OSM_MIN_QUERY_CHARS = 3;

const NOMINATIM = 'https://nominatim.openstreetmap.org';
const USER_AGENT = 'HoaTienPartner/1.0 (contact: support@hoatien.vn; Expo app)';
const MIN_INTERVAL_MS = 1100;
const CACHE_TTL_MS = 5 * 60_000;

export interface OsmPlaceSuggestion {
  id: string;
  title: string;
  address: string;
  lat: number;
  lng: number;
}

type CacheEntry<T> = { at: number; value: T };

const searchCache = new Map<string, CacheEntry<OsmPlaceSuggestion[]>>();
const reverseCache = new Map<string, CacheEntry<string>>();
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

export async function searchOsmAddressSuggestions(
  query: string,
  opts?: { signal?: AbortSignal; limit?: number },
): Promise<OsmPlaceSuggestion[]> {
  const q = query.trim();
  if (q.length < OSM_MIN_QUERY_CHARS) return [];

  const cacheKey = q.toLowerCase();
  const cached = cacheGet(searchCache, cacheKey);
  if (cached) return cached;

  const limit = opts?.limit ?? 5;
  const results = await enqueueNominatim(async () => {
    const url =
      `${NOMINATIM}/search?format=jsonv2&q=${encodeURIComponent(q)}` +
      `&countrycodes=vn&addressdetails=1&limit=${limit}`;
    const res = await fetch(url, {
      signal: opts?.signal,
      headers: {
        'Accept-Language': 'vi',
        'User-Agent': USER_AGENT,
      },
    });
    if (res.status === 429) {
      throw new Error('OpenStreetMap đang bận, vui lòng thử lại sau vài giây.');
    }
    if (!res.ok) {
      throw new Error('Không thể tải gợi ý địa chỉ từ OpenStreetMap.');
    }
    const raw = (await res.json()) as Array<{
      place_id?: number | string;
      name?: string;
      display_name?: string;
      lat?: string;
      lon?: string;
    }>;
    const mapped: OsmPlaceSuggestion[] = [];
    for (const item of raw) {
      const lat = Number(item.lat);
      const lng = Number(item.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const address = item.display_name?.trim() || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
      const title = item.name?.trim() || address.split(',')[0]?.trim() || 'Địa điểm';
      mapped.push({
        id: `osm-${item.place_id ?? `${lat},${lng}`}`,
        title,
        address,
        lat,
        lng,
      });
    }
    return mapped;
  });

  searchCache.set(cacheKey, { at: Date.now(), value: results });
  return results;
}

export async function reverseGeocodeOsm(lat: number, lng: number): Promise<string> {
  const cacheKey = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  const cached = cacheGet(reverseCache, cacheKey);
  if (cached) return cached;

  const address = await enqueueNominatim(async () => {
    const url = `${NOMINATIM}/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`;
    const res = await fetch(url, {
      headers: {
        'Accept-Language': 'vi',
        'User-Agent': USER_AGENT,
      },
    });
    if (res.status === 429) {
      throw new Error('OpenStreetMap đang giới hạn tốc độ, vui lòng thử lại sau vài giây.');
    }
    if (!res.ok) {
      throw new Error('Không thể tra cứu địa chỉ từ tọa độ GPS.');
    }
    const data = (await res.json()) as { display_name?: string };
    return data.display_name?.trim() || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  });

  reverseCache.set(cacheKey, { at: Date.now(), value: address });
  return address;
}

export async function requestCurrentGpsPosition(): Promise<{ lat: number; lng: number }> {
  if (Platform.OS === 'web') {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      throw new Error('Trình duyệt không hỗ trợ định vị GPS.');
    }
    return new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          }),
        (err) => {
          if (err.code === 1) {
            reject(
              new Error(
                'Bạn chưa cấp quyền truy cập vị trí. Vui lòng bật quyền vị trí trong trình duyệt.',
              ),
            );
          } else if (err.code === 3) {
            reject(new Error('Hết thời gian chờ định vị GPS. Vui lòng thử lại.'));
          } else {
            reject(new Error('Không xác định được vị trí hiện tại. Vui lòng kiểm tra GPS.'));
          }
        },
        { enableHighAccuracy: true, timeout: 12_000, maximumAge: 10_000 },
      );
    });
  }

  // Native fallback using navigator.geolocation (available in React Native)
  const nav = globalThis.navigator as
    | { geolocation?: Geolocation }
    | undefined;
  if (nav?.geolocation) {
    return new Promise((resolve, reject) => {
      nav.geolocation!.getCurrentPosition(
        (pos) =>
          resolve({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          }),
        () =>
          reject(
            new Error(
              'Không lấy được vị trí GPS. Vui lòng cấp quyền vị trí cho ứng dụng.',
            ),
          ),
        { enableHighAccuracy: true, timeout: 12_000, maximumAge: 10_000 },
      );
    });
  }

  throw new Error('Thiết bị chưa hỗ trợ định vị GPS.');
}

import type { GeoPoint } from '@ridefood/types';

const OSRM = 'https://router.project-osrm.org/route/v1/driving';
const CACHE_TTL_MS = 3 * 60_000;
const cache = new Map<string, { at: number; points: GeoPoint[] }>();

function keyOf(a: GeoPoint, b: GeoPoint): string {
  return `${a.lng.toFixed(5)},${a.lat.toFixed(5)};${b.lng.toFixed(5)},${b.lat.toFixed(5)}`;
}

/** Straight-line fallback — never leaves the UI without a drawable path. */
export function straightRoute(a: GeoPoint, b: GeoPoint): GeoPoint[] {
  return [a, b];
}

/**
 * OSRM public driving route. On any failure → straight-line coordinates.
 */
export async function fetchDrivingRoute(
  a: GeoPoint,
  b: GeoPoint,
  opts?: { signal?: AbortSignal },
): Promise<{ points: GeoPoint[]; source: 'osrm' | 'straight' }> {
  const key = keyOf(a, b);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
    return { points: hit.points, source: 'osrm' };
  }

  try {
    const url =
      `${OSRM}/${a.lng},${a.lat};${b.lng},${b.lat}` +
      `?overview=full&geometries=geojson&alternatives=false&steps=false`;
    const res = await fetch(url, {
      method: 'GET',
      signal: opts?.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`OSRM ${res.status}`);
    const json = (await res.json()) as {
      code?: string;
      routes?: Array<{ geometry?: { coordinates?: number[][] } }>;
    };
    if (json.code !== 'Ok' || !json.routes?.[0]?.geometry?.coordinates?.length) {
      throw new Error('OSRM empty');
    }
    const points: GeoPoint[] = [];
    for (const pair of json.routes[0].geometry.coordinates) {
      const lng = pair[0];
      const lat = pair[1];
      if (typeof lat !== 'number' || typeof lng !== 'number') continue;
      points.push({ lat, lng });
    }
    if (points.length < 2) throw new Error('OSRM short');
    cache.set(key, { at: Date.now(), points });
    return { points, source: 'osrm' };
  } catch {
    const points = straightRoute(a, b);
    return { points, source: 'straight' };
  }
}

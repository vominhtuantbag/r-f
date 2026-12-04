export interface LatLng {
  lat: number;
  lng: number;
}

const HCM: LatLng = { lat: 10.7769, lng: 106.7009 };
const VN_MID: LatLng = { lat: 16.0471, lng: 108.2068 };

export function defaultMapCenter(): LatLng {
  return { ...HCM };
}

export interface DeviceMapCenterResult {
  point: LatLng;
  /** True when reading succeeded from navigator.geolocation. */
  fromDevice: boolean;
}

/**
 * Browser / device geolocation for the admin operator.
 * Falls back to Vietnam midpoint when permission denied or unavailable.
 */
export function getDeviceMapCenter(options?: {
  timeoutMs?: number;
  maximumAgeMs?: number;
  fallback?: LatLng;
}): Promise<DeviceMapCenterResult> {
  const fallback = options?.fallback ?? VN_MID;
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.resolve({ point: { ...fallback }, fromDevice: false });
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          point: { lat: pos.coords.latitude, lng: pos.coords.longitude },
          fromDevice: true,
        });
      },
      () => resolve({ point: { ...fallback }, fromDevice: false }),
      {
        enableHighAccuracy: true,
        timeout: options?.timeoutMs ?? 8_000,
        maximumAge: options?.maximumAgeMs ?? 60_000,
      },
    );
  });
}

/** Approximate distance in meters (haversine). */
export function distanceMeters(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const la1 = toRad(a.lat);
  const la2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 6) return phone || '—';
  return `${digits.slice(0, 3)}••••${digits.slice(-2)}`;
}

/** Close a polygon ring if needed (min 3 vertices). */
export function closePolygonRing(points: LatLng[]): LatLng[] {
  if (points.length < 3) return points.map((p) => ({ ...p }));
  const ring = points.map((p) => ({ lat: p.lat, lng: p.lng }));
  const first = ring[0]!;
  const last = ring[ring.length - 1]!;
  if (first.lat !== last.lat || first.lng !== last.lng) {
    ring.push({ ...first });
  }
  return ring;
}

/** EWKT for PostGIS geography(polygon, 4326). Coordinates are lng lat. */
export function polygonToEwkt(points: LatLng[]): string {
  const ring = closePolygonRing(points);
  if (ring.length < 4) {
    throw new Error('Đa giác cần tối thiểu 3 điểm mốc.');
  }
  const coords = ring.map((p) => `${p.lng} ${p.lat}`).join(',');
  return `SRID=4326;POLYGON((${coords}))`;
}

/** EWKT for PostGIS geography(point, 4326). */
export function pointToEwkt(point: LatLng): string {
  return `SRID=4326;POINT(${point.lng} ${point.lat})`;
}

import { Platform } from 'react-native';
import type { GeoPoint } from '@ridefood/types';
import { CURRENT_LOCATION_PLACE } from '../data/placesMock';

export class GeolocationError extends Error {
  constructor(
    message: string,
    readonly code: 'denied' | 'unavailable' | 'timeout' | 'unsupported' = 'unavailable',
  ) {
    super(message);
    this.name = 'GeolocationError';
  }
}

/**
 * Platform-safe current position.
 * Web: navigator.geolocation · Native: expo-location · optional mock fallback.
 */
export async function getCurrentPosition(options?: {
  timeoutMs?: number;
  allowMockFallback?: boolean;
}): Promise<GeoPoint> {
  const timeoutMs = options?.timeoutMs ?? 12_000;

  try {
    if (Platform.OS === 'web') {
      return await getWebPosition(timeoutMs);
    }
    return await withTimeout(getNativePosition(), timeoutMs);
  } catch (e) {
    if (options?.allowMockFallback) {
      return CURRENT_LOCATION_PLACE.point;
    }
    throw e instanceof GeolocationError
      ? e
      : new GeolocationError(
          e instanceof Error ? e.message : 'Không lấy được vị trí hiện tại',
          'unavailable',
        );
  }
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new GeolocationError('Hết thời gian định vị', 'timeout')),
      timeoutMs,
    );
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

function getWebPosition(timeoutMs: number): Promise<GeoPoint> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.reject(
      new GeolocationError('Trình duyệt không hỗ trợ định vị', 'unsupported'),
    );
  }
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      (err) => {
        const code =
          err.code === 1 ? 'denied' : err.code === 3 ? 'timeout' : 'unavailable';
        reject(new GeolocationError(err.message || 'Định vị thất bại', code));
      },
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 30_000 },
    );
  });
}

async function getNativePosition(): Promise<GeoPoint> {
  const Location = await import('expo-location');
  const current = await Location.getForegroundPermissionsAsync();
  let status = current.status;
  if (status !== 'granted') {
    const req = await Location.requestForegroundPermissionsAsync();
    status = req.status;
  }
  if (status !== 'granted') {
    throw new GeolocationError('Bạn chưa cấp quyền vị trí', 'denied');
  }
  const pos = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Balanced,
  });
  return { lat: pos.coords.latitude, lng: pos.coords.longitude };
}

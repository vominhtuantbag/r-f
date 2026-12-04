import { Platform } from 'react-native';
import type { GeoPoint } from '@ridefood/types';

export class GeolocationError extends Error {
  constructor(
    message: string,
    readonly code: 'denied' | 'unavailable' | 'timeout' | 'unsupported' = 'unavailable',
  ) {
    super(message);
    this.name = 'GeolocationError';
  }
}

/** GPS tài xế kèm độ chính xác (mét) nếu có. */
export type DriverPosition = GeoPoint & {
  accuracyMeters?: number | null;
};

/**
 * Vị trí hiện tại của tài xế.
 * Web: navigator.geolocation · Native: expo-location (nếu có).
 */
export async function getDriverPosition(options?: {
  timeoutMs?: number;
  /** Web: tối đa tuổi cache GPS (ms). Mặc định 15s. */
  maximumAgeMs?: number;
  enableHighAccuracy?: boolean;
  fallback?: GeoPoint | null;
}): Promise<DriverPosition> {
  const timeoutMs = options?.timeoutMs ?? 12_000;
  const maximumAgeMs = options?.maximumAgeMs ?? 15_000;
  const enableHighAccuracy = options?.enableHighAccuracy ?? true;
  try {
    if (Platform.OS === 'web') {
      return await getWebPosition(timeoutMs, { maximumAgeMs, enableHighAccuracy });
    }
    return await withTimeout(
      getNativePosition({ enableHighAccuracy }),
      timeoutMs,
    );
  } catch (e) {
    if (options?.fallback) {
      return { ...options.fallback, accuracyMeters: null };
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

function getWebPosition(
  timeoutMs: number,
  opts?: { maximumAgeMs?: number; enableHighAccuracy?: boolean },
): Promise<DriverPosition> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.reject(
      new GeolocationError('Trình duyệt không hỗ trợ định vị', 'unsupported'),
    );
  }
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyMeters:
            typeof pos.coords.accuracy === 'number' ? pos.coords.accuracy : null,
        });
      },
      (err) => {
        const code =
          err.code === 1 ? 'denied' : err.code === 3 ? 'timeout' : 'unavailable';
        reject(new GeolocationError(err.message || 'Định vị thất bại', code));
      },
      {
        enableHighAccuracy: opts?.enableHighAccuracy ?? true,
        timeout: timeoutMs,
        maximumAge: opts?.maximumAgeMs ?? 15_000,
      },
    );
  });
}

async function getNativePosition(opts?: {
  enableHighAccuracy?: boolean;
}): Promise<DriverPosition> {
  try {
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
      accuracy:
        opts?.enableHighAccuracy === false
          ? Location.Accuracy.Low
          : Location.Accuracy.Balanced,
    });
    return {
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
      accuracyMeters:
        typeof pos.coords.accuracy === 'number' ? pos.coords.accuracy : null,
    };
  } catch (e) {
    if (e instanceof GeolocationError) throw e;
    // Fallback web API trên một số runtime
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      return getWebPosition(12_000, {
        enableHighAccuracy: opts?.enableHighAccuracy,
        maximumAgeMs: 60_000,
      });
    }
    throw new GeolocationError(
      e instanceof Error ? e.message : 'Không lấy được vị trí',
      'unavailable',
    );
  }
}

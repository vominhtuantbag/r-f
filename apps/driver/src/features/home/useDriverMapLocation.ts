import { useEffect, useRef, useState } from 'react';
import type { GeoPoint } from '@ridefood/types';
import { getDriverPosition } from '../../lib/geolocation';

const DEFAULT_CENTER: GeoPoint = { lat: 10.7769, lng: 106.7009 };

/**
 * Tâm bản đồ = GPS tài xế; fallback market / mặc định nếu chưa cấp quyền.
 */
export function useDriverMapLocation(fallback?: GeoPoint | null): {
  mapCenter: GeoPoint;
  locating: boolean;
  fromGps: boolean;
} {
  const seed = fallback ?? DEFAULT_CENTER;
  const [mapCenter, setMapCenter] = useState<GeoPoint>(seed);
  const [locating, setLocating] = useState(true);
  const [fromGps, setFromGps] = useState(false);
  const fromGpsRef = useRef(false);

  useEffect(() => {
    fromGpsRef.current = fromGps;
  }, [fromGps]);

  useEffect(() => {
    if (fallback && !fromGpsRef.current) {
      setMapCenter(fallback);
    }
  }, [fallback?.lat, fallback?.lng]);

  useEffect(() => {
    let alive = true;
    const fallbackPoint = fallback ?? DEFAULT_CENTER;
    setLocating(true);
    void (async () => {
      try {
        const point = await getDriverPosition({
          timeoutMs: 12_000,
          fallback: fallbackPoint,
        });
        if (!alive) return;
        setMapCenter(point);
        setFromGps(true);
      } catch {
        if (!alive) return;
        setMapCenter(fallbackPoint);
        setFromGps(false);
      } finally {
        if (alive) setLocating(false);
      }
    })();

    let watchId: number | null = null;
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          if (!alive) return;
          setMapCenter({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          setFromGps(true);
          setLocating(false);
        },
        () => {
          /* giữ center hiện tại */
        },
        { enableHighAccuracy: true, maximumAge: 10_000, timeout: 20_000 },
      );
    }

    return () => {
      alive = false;
      if (watchId != null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchId);
      }
    };
    // Chỉ re-run khi fallback đổi đáng kể
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fallback?.lat, fallback?.lng]);

  return { mapCenter, locating, fromGps };
}

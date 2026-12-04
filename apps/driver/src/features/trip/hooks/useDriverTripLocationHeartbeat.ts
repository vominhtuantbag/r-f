import { useEffect, useRef } from 'react';
import { useApi } from '../../../providers/AppProviders';
import { getDriverPosition } from '../../../lib/geolocation';

/**
 * Đẩy GPS tài xế lên server trong lúc đang chạy chuyến (Rider thấy marker/ETA).
 */
export function useDriverTripLocationHeartbeat(
  enabled: boolean,
  options?: { intervalMs?: number },
): void {
  const { api } = useApi();
  const intervalMs = options?.intervalMs ?? 5000;
  const apiRef = useRef(api);
  apiRef.current = api;

  useEffect(() => {
    if (!enabled) return;
    let alive = true;

    const tick = async () => {
      try {
        const point = await getDriverPosition({ timeoutMs: 8000 });
        if (!alive) return;
        await apiRef.current.driver.setOnline(true, point);
      } catch {
        /* lần sau */
      }
    };

    void tick();
    const timer = setInterval(() => void tick(), intervalMs);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [enabled, intervalMs]);
}

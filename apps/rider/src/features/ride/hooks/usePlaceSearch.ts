import { useEffect, useMemo, useState } from 'react';
import type { GeoPoint } from '@ridefood/types';
import { OSM_MIN_QUERY_CHARS, searchOsmPlaces } from '../services/osmGeocode';
import type { RidePlace } from '../types';
import { distanceMeters } from '../utils/format';

const DEBOUNCE_MS = 450;
export { OSM_MIN_QUERY_CHARS };

function sortByBias(places: RidePlace[], bias?: GeoPoint | null): RidePlace[] {
  if (!bias) return places;
  return [...places].sort(
    (a, b) => distanceMeters(bias, a.point) - distanceMeters(bias, b.point),
  );
}

/**
 * Debounced OSM Nominatim khi `query.trim().length >= 3`.
 * Dưới 3 ký tự: không gọi mạng — UI dùng lịch sử địa điểm.
 */
export function usePlaceSearch(
  query: string,
  opts?: { bias?: GeoPoint | null; enabled?: boolean },
) {
  const bias = opts?.bias ?? null;
  const enabled = opts?.enabled !== false;
  const [results, setResults] = useState<RidePlace[]>([]);
  const [loading, setLoading] = useState(false);
  const [fromOsm, setFromOsm] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setResults([]);
      setFromOsm(false);
      setLoading(false);
      return;
    }

    const q = query.trim();
    if (q.length < OSM_MIN_QUERY_CHARS) {
      setResults([]);
      setFromOsm(false);
      setLoading(false);
      return;
    }

    setLoading(true);
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      void searchOsmPlaces(q, { signal: ctrl.signal, limit: 10 })
        .then((places) => {
          if (ctrl.signal.aborted) return;
          setResults(sortByBias(places, bias));
          setFromOsm(places.some((p) => p.id.startsWith('osm-')));
        })
        .catch(() => {
          if (ctrl.signal.aborted) return;
          setResults([]);
          setFromOsm(false);
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setLoading(false);
        });
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [bias?.lat, bias?.lng, enabled, query]);

  const biasKey = useMemo(
    () => (bias ? `${bias.lat.toFixed(4)},${bias.lng.toFixed(4)}` : ''),
    [bias?.lat, bias?.lng],
  );

  return { results, loading, fromOsm, biasKey, minQueryChars: OSM_MIN_QUERY_CHARS };
}

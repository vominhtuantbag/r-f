import { useEffect, useState } from 'react';
import type { GeoPoint } from '@ridefood/types';
import { fetchDrivingRoute, straightRoute } from '../services/osmRoute';

/** Loads OSRM route with straight-line fallback; never throws into the UI. */
export function useOsmRoute(
  pickup: GeoPoint | null | undefined,
  dropoff: GeoPoint | null | undefined,
) {
  const [routeCoordinates, setRouteCoordinates] = useState<GeoPoint[]>([]);
  const [source, setSource] = useState<'osrm' | 'straight' | 'none'>('none');

  const pickupLat = pickup?.lat;
  const pickupLng = pickup?.lng;
  const dropoffLat = dropoff?.lat;
  const dropoffLng = dropoff?.lng;

  useEffect(() => {
    if (
      pickupLat == null ||
      pickupLng == null ||
      dropoffLat == null ||
      dropoffLng == null
    ) {
      setRouteCoordinates([]);
      setSource('none');
      return;
    }

    const a = { lat: pickupLat, lng: pickupLng };
    const b = { lat: dropoffLat, lng: dropoffLng };

    // Immediate straight line so map never waits blank
    setRouteCoordinates(straightRoute(a, b));
    setSource('straight');

    const ctrl = new AbortController();
    void fetchDrivingRoute(a, b, { signal: ctrl.signal })
      .then((res) => {
        if (ctrl.signal.aborted) return;
        setRouteCoordinates(res.points);
        setSource(res.source);
      })
      .catch(() => {
        if (ctrl.signal.aborted) return;
        setRouteCoordinates(straightRoute(a, b));
        setSource('straight');
      });

    return () => ctrl.abort();
  }, [pickupLat, pickupLng, dropoffLat, dropoffLng]);

  return { routeCoordinates, source };
}

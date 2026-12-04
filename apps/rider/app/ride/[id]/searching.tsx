import React, { useMemo } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ConfirmRideScreen } from '../../../src/features/ride/screens/ConfirmRideScreen';

/** `/ride/[id]/searching` — Phase tìm tài xế (cùng ConfirmRideScreen). */
export default function SearchingRoute() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const resumeRideId = useMemo(() => {
    const raw = params.id;
    if (Array.isArray(raw)) return raw[0] ?? '';
    return typeof raw === 'string' ? raw : '';
  }, [params.id]);

  return <ConfirmRideScreen resumeRideId={resumeRideId || undefined} />;
}

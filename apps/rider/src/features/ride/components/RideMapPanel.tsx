import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import type { GeoPoint } from '@ridefood/types';
import { MapViewWrapper } from '@ridefood/ui';
import { useOsmRoute } from '../hooks/useOsmRoute';
import { RIDE } from '../theme';

export interface RideMapPanelProps {
  center: GeoPoint;
  pickup?: GeoPoint | null;
  dropoff?: GeoPoint | null;
  /** Vị trí tài xế realtime (marker riêng). */
  driver?: GeoPoint | null;
  pickupTitle?: string;
  dropoffTitle?: string;
  driverTitle?: string;
  /** Optional precomputed route; when omitted, OSRM (+ straight fallback) is fetched. */
  routeCoordinates?: GeoPoint[];
  routeColor?: string;
  /** Accent for recenter FAB (defaults to ride orange). */
  accentColor?: string;
  showBack?: boolean;
  showRecenter?: boolean;
  onBack?: () => void;
  onRecenter?: () => void;
  onMapPress?: (point: GeoPoint) => void;
  height?: number | `${number}%`;
  zoom?: number;
  focusPaddingBottom?: number;
}

export function RideMapPanel({
  center,
  pickup,
  dropoff,
  driver,
  pickupTitle = 'Điểm đón',
  dropoffTitle = 'Điểm đến',
  driverTitle = 'Tài xế',
  routeCoordinates: routeOverride,
  routeColor = RIDE.route,
  accentColor = RIDE.orange,
  showBack,
  showRecenter,
  onBack,
  onRecenter,
  onMapPress,
  height = '42%',
  zoom = 13,
  focusPaddingBottom,
}: RideMapPanelProps) {
  /** Có tài xế: tuyến tới pickup; nếu đã có dropoff (đang chở khách) thì tới dropoff. */
  const routeFrom = driver ?? pickup;
  const routeTo = driver ? dropoff ?? pickup : dropoff;
  const { routeCoordinates: fetchedRoute } = useOsmRoute(
    routeOverride ? null : routeFrom,
    routeOverride ? null : routeTo,
  );

  const routeCoordinates = useMemo(() => {
    if (routeOverride && routeOverride.length >= 2) return routeOverride;
    if (fetchedRoute.length >= 2) return fetchedRoute;
    if (routeFrom && routeTo) return [routeFrom, routeTo];
    if (pickup && dropoff) return [pickup, dropoff];
    return [];
  }, [dropoff, fetchedRoute, pickup, routeFrom, routeOverride, routeTo]);

  const markers = [
    ...(pickup
      ? [
          {
            id: 'pickup',
            coordinate: pickup,
            title: pickupTitle,
            color: accentColor || RIDE.pickup,
          },
        ]
      : []),
    ...(dropoff
      ? [{ id: 'dropoff', coordinate: dropoff, title: dropoffTitle, color: RIDE.dropoff }]
      : []),
    ...(driver
      ? [{ id: 'driver', coordinate: driver, title: driverTitle, color: accentColor }]
      : []),
  ];

  const mapCenter = center;

  return (
    <View style={[styles.wrap, { height }]}>
      <MapViewWrapper
        style={styles.map}
        center={mapCenter}
        zoom={zoom}
        markers={markers}
        routeCoordinates={routeCoordinates}
        routeColor={routeColor}
        focusPaddingBottom={focusPaddingBottom}
        onPress={onMapPress}
      />
      {showBack ? (
        <Pressable style={styles.backFab} onPress={onBack} accessibilityLabel="Quay lại">
          <Ionicons name="chevron-back" size={22} color={RIDE.text} />
        </Pressable>
      ) : null}
      {showRecenter ? (
        <Pressable
          style={styles.recenterFab}
          onPress={onRecenter}
          accessibilityLabel="Định vị lại"
        >
          <MaterialCommunityIcons name="crosshairs-gps" size={20} color={accentColor} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    minHeight: 200,
    backgroundColor: '#D5E8D8',
  },
  map: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 0,
  },
  backFab: {
    position: 'absolute',
    top: 16,
    left: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: RIDE.surface,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  recenterFab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: RIDE.surface,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
});

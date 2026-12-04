import React, { useMemo } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import type { GeoPoint } from '@ridefood/types';
import { defaultTheme } from '@ridefood/config';

export interface MapMarker {
  id: string;
  coordinate: GeoPoint;
  title?: string;
  description?: string;
  color?: string;
}

export interface MapViewWrapperProps {
  style?: StyleProp<ViewStyle>;
  center: GeoPoint;
  zoom?: number;
  markers?: MapMarker[];
  /** Optional route polyline points (pickup → dropoff). */
  routeCoordinates?: GeoPoint[];
  routeColor?: string;
  showsUserLocation?: boolean;
  /**
   * Đẩy tâm bản đồ lên vùng nhìn thấy khi có bottom sheet phủ phần dưới (px).
   * Ví dụ sheet ~68% chiều cao → truyền ~0.55–0.7 * windowHeight.
   */
  focusPaddingBottom?: number;
  onPress?: (point: GeoPoint) => void;
  onMarkerPress?: (markerId: string) => void;
}

function project(point: GeoPoint, center: GeoPoint, zoom: number) {
  const scale = 18000 * (zoom / 14);
  const x = 50 + (point.lng - center.lng) * scale;
  const y = 50 - (point.lat - center.lat) * scale;
  return {
    left: `${Math.min(92, Math.max(8, x))}%` as `${number}%`,
    top: `${Math.min(88, Math.max(10, y))}%` as `${number}%`,
  };
}

/** Web-safe mock map with optional markers + route line. */
export function MapViewFallback({
  style,
  center,
  zoom = 14,
  markers = [],
  routeCoordinates = [],
  routeColor = '#FF6A00',
  onPress,
  onMarkerPress,
}: MapViewWrapperProps) {
  const projected = useMemo(
    () => markers.map((m) => ({ ...m, pos: project(m.coordinate, center, zoom) })),
    [markers, center, zoom],
  );
  const routePts = useMemo(
    () => routeCoordinates.map((p) => project(p, center, zoom)),
    [routeCoordinates, center, zoom],
  );

  return (
    <Pressable style={[styles.fallback, style]} onPress={() => onPress?.(center)}>
      <View style={styles.grid}>
        {Array.from({ length: 6 }).map((_, i) => (
          <View key={`h-${i}`} style={[styles.gridLineH, { top: `${(i + 1) * 14}%` }]} />
        ))}
        {Array.from({ length: 6 }).map((_, i) => (
          <View key={`v-${i}`} style={[styles.gridLineV, { left: `${(i + 1) * 14}%` }]} />
        ))}
        <View style={styles.roadH} />
        <View style={styles.roadV} />

        {routePts.length >= 2 ? (
          <View style={styles.routeLayer} pointerEvents="none">
            {routePts.slice(0, -1).map((from, i) => {
              const to = routePts[i + 1]!;
              const x1 = parseFloat(from.left);
              const y1 = parseFloat(from.top);
              const x2 = parseFloat(to.left);
              const y2 = parseFloat(to.top);
              const dx = x2 - x1;
              const dy = y2 - y1;
              const length = Math.sqrt(dx * dx + dy * dy);
              const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
              return (
                <View
                  key={`seg-${i}`}
                  style={[
                    styles.routeSeg,
                    {
                      left: `${x1}%`,
                      top: `${y1}%`,
                      width: `${Math.max(length, 1)}%`,
                      backgroundColor: routeColor,
                      transform: [{ rotate: `${angle}deg` }],
                    },
                  ]}
                />
              );
            })}
          </View>
        ) : null}

        {projected.map((m) => (
          <Pressable
            key={m.id}
            style={[
              styles.markerDot,
              {
                top: m.pos.top,
                left: m.pos.left,
                backgroundColor: m.color ?? defaultTheme.colors.primary,
                borderColor: m.id === 'pickup' ? '#FFFFFF' : m.color ?? '#FFFFFF',
              },
            ]}
            onPress={() => onMarkerPress?.(m.id)}
            accessibilityLabel={m.title ?? m.id}
          >
            {m.id === 'dropoff' ? <View style={styles.pinTip} /> : null}
          </Pressable>
        ))}
      </View>
      <View style={styles.metaBar}>
        <Text style={styles.fallbackTitle}>Bản đồ xem trước</Text>
        <Text style={styles.fallbackMeta}>
          {center.lat.toFixed(4)}, {center.lng.toFixed(4)} · z{zoom}
        </Text>
        <Text style={styles.hint}>
          Bản đồ dự phòng — OSM Leaflet tạm thời không khả dụng
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fallback: {
    flex: 1,
    minHeight: 220,
    backgroundColor: '#E8F0E9',
    overflow: 'hidden',
  },
  grid: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#D5E8D8',
  },
  gridLineH: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.4)',
  },
  gridLineV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: 'rgba(255,255,255,0.4)',
  },
  roadH: {
    position: 'absolute',
    top: '48%',
    left: '8%',
    right: '8%',
    height: 10,
    borderRadius: 5,
    backgroundColor: 'rgba(255,255,255,0.55)',
  },
  roadV: {
    position: 'absolute',
    left: '42%',
    top: '12%',
    bottom: '18%',
    width: 10,
    borderRadius: 5,
    backgroundColor: 'rgba(255,255,255,0.45)',
  },
  routeLayer: {
    ...StyleSheet.absoluteFillObject,
  },
  routeSeg: {
    position: 'absolute',
    height: 5,
    borderRadius: 3,
  },
  markerDot: {
    position: 'absolute',
    width: 18,
    height: 18,
    marginLeft: -9,
    marginTop: -9,
    borderRadius: 9,
    borderWidth: 3,
    borderColor: '#FFFFFF',
  },
  pinTip: {
    position: 'absolute',
    bottom: -6,
    left: 3,
    width: 0,
    height: 0,
    borderLeftWidth: 4,
    borderRightWidth: 4,
    borderTopWidth: 6,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: '#E53935',
  },
  metaBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: 10,
    backgroundColor: 'rgba(255,255,255,0.88)',
  },
  fallbackTitle: {
    fontSize: defaultTheme.typography.sizes.sm,
    fontWeight: defaultTheme.typography.weights.bold,
    color: defaultTheme.colors.text,
  },
  fallbackMeta: {
    color: defaultTheme.colors.textMuted,
    fontSize: defaultTheme.typography.sizes.xs,
  },
  hint: {
    color: defaultTheme.colors.warning,
    marginTop: 2,
    fontSize: defaultTheme.typography.sizes.xs,
  },
});

import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { GeoPoint } from '@ridefood/types';
import { RideMapPanel, RideScreenHeader } from '../components';
import { useRideBooking } from '../context/RideBookingContext';
import { CURRENT_LOCATION_PLACE } from '../data/placesMock';
import { usePlaceHistory } from '../hooks/usePlaceHistory';
import { GeolocationError, getCurrentPosition } from '../services/geolocation';
import { reverseOsmPlace } from '../services/osmGeocode';
import type { RidePlaceTarget } from '../types';
import { RIDE } from '../theme';

/** Map pin picker — OSM Leaflet (web iframe / native WebView) with reverse geocode. */
export function MapPickScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ target?: string; from?: string }>();
  const target: RidePlaceTarget = params.target === 'pickup' ? 'pickup' : 'dropoff';
  const fromBook = params.from === 'book';
  const { draft, setPlaceForTarget } = useRideBooking();
  const { remember } = usePlaceHistory();
  const initial =
    (target === 'pickup' ? draft.pickup?.point : draft.dropoff?.point) ??
    CURRENT_LOCATION_PLACE.point;
  const [point, setPoint] = useState<GeoPoint>(initial);
  const [center, setCenter] = useState<GeoPoint>(initial);
  const [busy, setBusy] = useState(false);

  const placeTitle = useMemo(
    () => `Vị trí bản đồ (${point.lat.toFixed(4)}, ${point.lng.toFixed(4)})`,
    [point.lat, point.lng],
  );

  const confirm = async () => {
    setBusy(true);
    try {
      const place = await reverseOsmPlace(point);
      const selected = {
        id: place?.id ?? `map-${Date.now()}`,
        title: place?.title ?? placeTitle,
        address: place?.address ?? placeTitle,
        point,
        kind: 'map' as const,
      };
      void remember(selected);
      setPlaceForTarget(target, selected);
      // Từ màn đặt xe: chỉ back 1 lần. Từ address: về book luôn.
      if (fromBook) {
        if (router.canGoBack()) router.back();
        else router.replace('/ride/book');
      } else {
        router.replace('/ride/book');
      }
    } finally {
      setBusy(false);
    }
  };

  const onRecenter = async () => {
    setBusy(true);
    try {
      const pos = await getCurrentPosition({ allowMockFallback: true });
      setPoint(pos);
      setCenter(pos);
    } catch (e) {
      Alert.alert(
        'Định vị',
        e instanceof GeolocationError ? e.message : 'Không lấy được vị trí hiện tại',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.root, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      <RideScreenHeader
        title={target === 'dropoff' ? 'Chọn điểm đến trên bản đồ' : 'Chọn điểm đón trên bản đồ'}
        onBack={() =>
          router.canGoBack()
            ? router.back()
            : router.replace('/ride/book')
        }
      />
      <RideMapPanel
        center={center}
        pickup={target === 'pickup' ? point : draft.pickup?.point}
        dropoff={target === 'dropoff' ? point : draft.dropoff?.point}
        height="70%"
        showRecenter
        routeColor="#24B8C4"
        accentColor="#1BA8B5"
        onRecenter={() => void onRecenter()}
        onMapPress={(p) => {
          setPoint(p);
          setCenter(p);
        }}
      />
      <View style={styles.footer}>
        <Text style={styles.hint}>Chạm bản đồ để đặt ghim vị trí chính xác</Text>
        <Text style={styles.coords}>
          {point.lat.toFixed(5)}, {point.lng.toFixed(5)}
        </Text>
        <Pressable
          style={[styles.cta, busy && styles.ctaDisabled]}
          onPress={() => void confirm()}
          disabled={busy}
          accessibilityRole="button"
        >
          {busy ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.ctaLabel}>Xác nhận vị trí</Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: RIDE.surface,
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 6,
  },
  hint: {
    fontSize: 13,
    color: RIDE.textMuted,
    textAlign: 'center',
  },
  coords: {
    fontSize: 12,
    color: RIDE.textSub,
    textAlign: 'center',
    fontWeight: '600',
  },
  cta: {
    marginTop: 8,
    marginBottom: Platform.OS === 'web' ? 12 : 4,
    backgroundColor: RIDE.orange,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  ctaDisabled: {
    opacity: 0.75,
  },
  ctaLabel: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 15,
  },
});

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Currency } from '@ridefood/types';
import { useApi, useAuth } from '../../../providers/AppProviders';
import { GOXE } from '../../../theme/goxe';
import {
  PlaceSuggestionList,
  QuickPlaceChips,
  type QuickPlaceAction,
  RideMapPanel,
  RideScreenHeader,
  RouteInputCard,
  type RouteFocusField,
} from '../components';
import { useActiveRideSessionOptional } from '../context/ActiveRideSessionContext';
import { useRideBooking } from '../context/RideBookingContext';
import {
  CURRENT_LOCATION_PLACE,
  HOME_PLACE_PLACEHOLDER,
  RECENT_PLACES,
  SAVED_PLACES,
  WORK_PLACE_PLACEHOLDER,
} from '../data/placesMock';
import { useOsmRoute } from '../hooks/useOsmRoute';
import { usePlaceHistory } from '../hooks/usePlaceHistory';
import { OSM_MIN_QUERY_CHARS, usePlaceSearch } from '../hooks/usePlaceSearch';
import { getCurrentPosition } from '../services/geolocation';
import { reverseOsmPlace } from '../services/osmGeocode';
import type { RidePlace } from '../types';
import {
  distanceMeters,
  formatEtaMinutes,
  formatRideDistanceKm,
  formatRideMoney,
  midpoint,
  pickMotorbikeVehicle,
} from '../utils/format';
import { roundFareMinor } from '@ridefood/utils';

const VND: Currency = {
  code: 'VND',
  symbol: '₫',
  decimalPlaces: 0,
  name: 'Vietnamese Dong',
};

function placeToText(place: RidePlace | null): string {
  if (!place) return '';
  return place.title || place.address || '';
}

/** Màn Chọn điểm đón & điểm đến — GPS + autocomplete + map pin → xác nhận. */
export function BookRideScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ parcel?: string; marketId?: string }>();
  const { api } = useApi();
  const { market } = useAuth();
  const { draft, canContinue, setIsParcel, setPickup, setDropoff } = useRideBooking();
  const activeSession = useActiveRideSessionOptional();

  const [focus, setFocus] = useState<RouteFocusField>('dropoff');
  const [pickupText, setPickupText] = useState(() => placeToText(draft.pickup));
  const [dropoffText, setDropoffText] = useState(() => placeToText(draft.dropoff));
  const [gpsLoading, setGpsLoading] = useState(false);
  const [chip, setChip] = useState<QuickPlaceAction | null>(null);
  const [fareMinor, setFareMinor] = useState<number | null>(null);
  const [fareLoading, setFareLoading] = useState(false);

  const pickupManualRef = useRef(false);
  const gpsGenRef = useRef(0);

  useEffect(() => {
    if (params.parcel === '1') setIsParcel(true);
  }, [params.parcel, setIsParcel]);

  // Có chuyến active → không cho vào form đặt mới trống
  useEffect(() => {
    if (!activeSession?.activeRide) return;
    activeSession.openActiveRide();
  }, [activeSession, activeSession?.activeRide?.id]);

  // Đồng bộ text khi draft đổi từ map-pick / gợi ý / GPS
  useEffect(() => {
    setPickupText(placeToText(draft.pickup));
  }, [draft.pickup?.id, draft.pickup?.title, draft.pickup?.address]);

  useEffect(() => {
    setDropoffText(placeToText(draft.dropoff));
  }, [draft.dropoff?.id, draft.dropoff?.title, draft.dropoff?.address]);

  const bias = draft.pickup?.point ?? CURRENT_LOCATION_PLACE.point;
  const activeQuery = focus === 'pickup' ? pickupText : dropoffText;
  const activeQueryLen = activeQuery.trim().length;
  const matchesSelected =
    (focus === 'pickup' &&
      draft.pickup &&
      placeToText(draft.pickup) === pickupText.trim()) ||
    (focus === 'dropoff' &&
      draft.dropoff &&
      placeToText(draft.dropoff) === dropoffText.trim());

  /** ≥ 3 ký tự → OpenStreetMap; < 3 → lịch sử (có Xóa). */
  const searchEnabled =
    focus != null && activeQueryLen >= OSM_MIN_QUERY_CHARS && !matchesSelected;

  const { results, loading: searchLoading } = usePlaceSearch(activeQuery, {
    bias,
    enabled: searchEnabled,
  });
  const { history, remember, remove } = usePlaceHistory();

  const showAutocomplete = searchEnabled;
  const showHistory =
    !canContinue &&
    !showAutocomplete &&
    (focus == null || activeQueryLen < OSM_MIN_QUERY_CHARS);
  // Lối tắt khi chưa đủ 2 điểm / chưa gõ tìm OSM
  const showShortcuts = !showAutocomplete && !canContinue;

  const { routeCoordinates } = useOsmRoute(
    canContinue ? draft.pickup?.point : null,
    canContinue ? draft.dropoff?.point : null,
  );

  // —— Auto-GPS pickup (không ghi đè chỉnh sửa tay) ——
  useEffect(() => {
    let cancelled = false;
    const gen = ++gpsGenRef.current;

    const hydrate = async (allowMock: boolean) => {
      if (pickupManualRef.current) return;
      try {
        if (!cancelled) setGpsLoading(true);
        const point = await getCurrentPosition({
          allowMockFallback: allowMock,
          timeoutMs: 10_000,
        });
        if (cancelled || gen !== gpsGenRef.current || pickupManualRef.current) return;
        const place =
          (await reverseOsmPlace(point)) ??
          ({
            ...CURRENT_LOCATION_PLACE,
            point,
            title: 'Vị trí hiện tại',
            address: `Vị trí hiện tại (${point.lat.toFixed(5)}, ${point.lng.toFixed(5)})`,
          } satisfies RidePlace);
        if (cancelled || gen !== gpsGenRef.current || pickupManualRef.current) return;
        setPickup({ ...place, kind: 'current' });
        setPickupText(place.title || place.address);
      } catch {
        if (!cancelled && !pickupManualRef.current && !draft.pickup) {
          setPickup(CURRENT_LOCATION_PLACE);
          setPickupText(CURRENT_LOCATION_PLACE.title);
        }
      } finally {
        if (!cancelled && gen === gpsGenRef.current) setGpsLoading(false);
      }
    };

    void hydrate(true);
    const refine = setTimeout(() => {
      void hydrate(false);
    }, 2200);

    return () => {
      cancelled = true;
      clearTimeout(refine);
    };
    // chỉ chạy 1 lần khi vào màn
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // —— Ước tính cước Hỏa Tiễn Bike khi đủ 2 điểm ——
  useEffect(() => {
    if (!draft.pickup || !draft.dropoff) {
      setFareMinor(null);
      return;
    }
    const marketId = market?.id ?? params.marketId;
    if (!marketId) {
      // fallback thô theo km
      const km = distanceMeters(draft.pickup.point, draft.dropoff.point) / 1000;
      setFareMinor(
        roundFareMinor(Math.max(12_000, Math.round(8_000 + km * 6_000)), { code: 'VND' }),
      );
      return;
    }

    let alive = true;
    setFareLoading(true);
    (async () => {
      try {
        const vehicles = await api.markets.vehicles(marketId);
        const bike = pickMotorbikeVehicle(vehicles.data);
        if (!bike || !alive) return;
        const res = await api.rides.estimate({
          marketId,
          vehicleTypeId: bike.id,
          stops: [
            {
              type: 'pickup',
              address: draft.pickup!.address || draft.pickup!.title,
              point: draft.pickup!.point,
            },
            {
              type: 'dropoff',
              address: draft.dropoff!.address || draft.dropoff!.title,
              point: draft.dropoff!.point,
            },
          ],
          isParcel: draft.isParcel,
          isIntercity: draft.isIntercity,
        });
        if (alive) {
          setFareMinor(
            roundFareMinor(res.data.estimatedFareMinor, res.data.currency),
          );
        }
      } catch {
        if (!alive || !draft.pickup || !draft.dropoff) return;
        const km = distanceMeters(draft.pickup.point, draft.dropoff.point) / 1000;
        setFareMinor(
          roundFareMinor(Math.max(12_000, Math.round(8_000 + km * 6_000)), {
            code: 'VND',
          }),
        );
      } finally {
        if (alive) setFareLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [
    api.markets,
    api.rides,
    draft.dropoff,
    draft.isIntercity,
    draft.isParcel,
    draft.pickup,
    market?.id,
    params.marketId,
  ]);

  const onBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  };

  const markPickupManual = () => {
    pickupManualRef.current = true;
  };

  const applyPlace = useCallback(
    (place: RidePlace, target: 'pickup' | 'dropoff' = focus === 'pickup' ? 'pickup' : 'dropoff') => {
      void remember(place);
      if (target === 'pickup') {
        markPickupManual();
        setPickup(place);
        setPickupText(place.title || place.address);
        setFocus('dropoff');
      } else {
        setDropoff(place);
        setDropoffText(place.title || place.address);
        setFocus(null);
      }
      setChip(null);
    },
    [focus, remember, setDropoff, setPickup],
  );

  const onChangePickup = (text: string) => {
    markPickupManual();
    setPickupText(text);
    setFocus('pickup');
    if (!text.trim()) setPickup(null);
  };

  const onChangeDropoff = (text: string) => {
    setDropoffText(text);
    setFocus('dropoff');
    if (!text.trim()) setDropoff(null);
  };

  const onClearPickup = () => {
    markPickupManual();
    setPickup(null);
    setPickupText('');
    setFocus('pickup');
  };

  const onClearDropoff = () => {
    setDropoff(null);
    setDropoffText('');
    setFocus('dropoff');
  };

  const onSwap = () => {
    if (!draft.pickup || !draft.dropoff) return;
    markPickupManual();
    const a = draft.pickup;
    const b = draft.dropoff;
    setPickup(b);
    setDropoff(a);
    setPickupText(placeToText(b));
    setDropoffText(placeToText(a));
  };

  const onOpenPickupMap = () => {
    router.push({
      pathname: '/ride/map-pick',
      params: { target: 'pickup', from: 'book' },
    });
  };

  const onOpenDropoffMap = () => {
    router.push({
      pathname: '/ride/map-pick',
      params: { target: 'dropoff', from: 'book' },
    });
  };

  const onQuickChip = (action: QuickPlaceAction) => {
    setChip(action);
    setFocus('dropoff');
    switch (action) {
      case 'home': {
        const sample = RECENT_PLACES[0];
        applyPlace(
          {
            ...HOME_PLACE_PLACEHOLDER,
            title: 'Nhà riêng',
            address: sample?.address ?? HOME_PLACE_PLACEHOLDER.address,
            point: sample?.point ?? HOME_PLACE_PLACEHOLDER.point,
          },
          'dropoff',
        );
        break;
      }
      case 'work': {
        const sample = RECENT_PLACES[1] ?? RECENT_PLACES[0];
        applyPlace(
          {
            ...WORK_PLACE_PLACEHOLDER,
            title: 'Cơ quan',
            address: sample?.address ?? WORK_PLACE_PLACEHOLDER.address,
            point: sample?.point ?? WORK_PLACE_PLACEHOLDER.point,
          },
          'dropoff',
        );
        break;
      }
      case 'saved': {
        const saved = SAVED_PLACES[0];
        if (saved) applyPlace(saved, 'dropoff');
        else {
          Alert.alert('Đã lưu', 'Bạn chưa có địa điểm đã lưu.');
        }
        break;
      }
      case 'recent':
      default:
        // hiện list gần đây bên dưới (không gán ngay)
        setDropoffText('');
        setDropoff(null);
        break;
    }
  };

  const distanceM =
    draft.pickup && draft.dropoff
      ? Math.round(distanceMeters(draft.pickup.point, draft.dropoff.point))
      : 0;
  // ~22 km/h xe máy nội thành
  const durationSec = distanceM > 0 ? Math.round((distanceM / 1000 / 22) * 3600) : null;

  const suggestionTitle = showAutocomplete
    ? 'Gợi ý OpenStreetMap'
    : chip === 'saved'
      ? 'Đã lưu'
      : focus === 'pickup'
        ? 'Lịch sử điểm đón'
        : focus === 'dropoff'
          ? 'Lịch sử điểm đến'
          : 'Lịch sử chuyến đi';

  const listPlaces = showAutocomplete
    ? results
    : chip === 'saved'
      ? SAVED_PLACES
      : history;

  return (
    <KeyboardAvoidingView
      style={[styles.root, { paddingBottom: Math.max(insets.bottom, 8) }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <RideScreenHeader title="Chọn điểm đón & điểm đến" onBack={onBack} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <RouteInputCard
          pickupText={pickupText}
          dropoffText={dropoffText}
          pickupLoading={gpsLoading && !pickupText}
          focus={focus}
          canSwap={Boolean(draft.pickup && draft.dropoff)}
          onChangePickup={onChangePickup}
          onChangeDropoff={onChangeDropoff}
          onFocusPickup={() => setFocus('pickup')}
          onFocusDropoff={() => setFocus('dropoff')}
          onClearPickup={onClearPickup}
          onClearDropoff={onClearDropoff}
          onOpenPickupMap={onOpenPickupMap}
          onOpenDropoffMap={onOpenDropoffMap}
          onSwap={onSwap}
        />

        {showShortcuts ? (
          <QuickPlaceChips active={chip} onPress={onQuickChip} />
        ) : null}

        {showAutocomplete ||
        showHistory ||
        chip === 'recent' ||
        chip === 'saved' ? (
          <PlaceSuggestionList
            places={listPlaces}
            bias={bias}
            loading={showAutocomplete && searchLoading}
            title={suggestionTitle}
            emptyLabel={
              showAutocomplete
                ? 'Không tìm thấy địa chỉ OpenStreetMap'
                : 'Chưa có lịch sử chuyến đi'
            }
            onDelete={
              showAutocomplete || chip === 'saved'
                ? undefined
                : (place) => {
                    void remove(place.id);
                  }
            }
            onSelect={(place) =>
              applyPlace(place, focus === 'pickup' ? 'pickup' : 'dropoff')
            }
          />
        ) : null}

        {canContinue && draft.pickup && draft.dropoff ? (
          <View style={styles.preview}>
            <Text style={styles.previewHeading}>Xem trước lộ trình</Text>
            <RideMapPanel
              center={midpoint(draft.pickup.point, draft.dropoff.point)}
              pickup={draft.pickup.point}
              dropoff={draft.dropoff.point}
              routeCoordinates={routeCoordinates}
              routeColor={GOXE.teal}
              accentColor={GOXE.tealDark}
              height={180}
              showRecenter
              onRecenter={() => undefined}
            />
            <View style={styles.fareCard}>
              <View style={styles.fareLeft}>
                <Text style={styles.bikeName}>{GOXE.bikeProductName}</Text>
                <Text style={styles.fareMeta}>
                  {formatRideDistanceKm(distanceM)} • {formatEtaMinutes(durationSec)}
                </Text>
              </View>
              <View style={styles.fareRight}>
                <Text style={styles.fareLabel}>Ước tính</Text>
                <Text style={styles.fareValue}>
                  {fareLoading && fareMinor == null
                    ? '…'
                    : formatRideMoney(fareMinor ?? 0, market?.currency ?? VND)}
                </Text>
              </View>
            </View>
          </View>
        ) : null}
      </ScrollView>

      <Pressable
        style={[styles.cta, !canContinue && styles.ctaDisabled]}
        disabled={!canContinue}
        onPress={() => router.push('/ride/confirm')}
        accessibilityRole="button"
        accessibilityState={{ disabled: !canContinue }}
      >
        <Text style={styles.ctaLabel}>
          {canContinue ? 'Tìm tài xế' : 'Chọn đủ điểm đón & điểm đến'}
        </Text>
      </Pressable>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: GOXE.surface,
  },
  scroll: { flex: 1 },
  scrollContent: {
    paddingTop: 8,
    paddingBottom: 20,
  },
  preview: {
    marginTop: 16,
    marginHorizontal: 16,
    gap: 10,
  },
  previewHeading: {
    fontSize: 14,
    fontWeight: '800',
    color: GOXE.text,
  },
  fareCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: GOXE.tealSoft,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#C7EBEE',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  fareLeft: { flex: 1, minWidth: 0 },
  bikeName: {
    fontSize: 14,
    fontWeight: '800',
    color: GOXE.text,
  },
  fareMeta: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: '600',
    color: GOXE.textSub,
  },
  fareRight: { alignItems: 'flex-end' },
  fareLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: GOXE.textMuted,
  },
  fareValue: {
    marginTop: 2,
    fontSize: 18,
    fontWeight: '800',
    color: GOXE.tealDark,
  },
  cta: {
    marginHorizontal: 16,
    marginBottom: Platform.OS === 'web' ? 16 : 8,
    backgroundColor: GOXE.tealDark,
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
  },
  ctaDisabled: {
    backgroundColor: '#B7D5D8',
  },
  ctaLabel: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
});

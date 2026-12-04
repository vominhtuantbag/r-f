import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type {
  FareEstimateResponse,
  PaymentMethod,
  Ride,
  VehicleType,
} from '@ridefood/types';
import {
  isAssignedRideStatus,
  isSearchingRideStatus,
  normalizeRideStatus,
} from '@ridefood/types';
import { resolvePricingMode } from '@ridefood/utils';
import { useApi, useAuth } from '../../../providers/AppProviders';
import { GOXE } from '../../../theme/goxe';
import {
  CancelSearchModal,
  type CancelSearchReason,
} from '../components/CancelSearchModal';
import {
  ConfirmSearchSheet,
  type ConfirmSearchPhase,
} from '../components/ConfirmSearchSheet';
import { RideMapPanel } from '../components/RideMapPanel';
import { SearchRadarOverlay } from '../components/SearchRadarOverlay';
import { useActiveRideSession } from '../context/ActiveRideSessionContext';
import { useRideBooking } from '../context/RideBookingContext';
import { CURRENT_LOCATION_PLACE } from '../data/placesMock';
import { useBlockLeaveActiveRide } from '../hooks/useBlockLeaveActiveRide';
import { useOsmRoute } from '../hooks/useOsmRoute';
import { getCurrentPosition } from '../services/geolocation';
import { isConfirmablePickup } from '../services/osmGeocode';
import { distanceMeters, midpoint, pickMotorbikeVehicle } from '../utils/format';

interface ConfirmRideScreenProps {
  /** `/ride/[id]/searching` — resume Phase 2 từ session. */
  resumeRideId?: string;
}

function normalizeParamId(value: string | undefined): string | null {
  const id = String(value ?? '').trim();
  return id && id !== 'undefined' && id !== 'null' ? id : null;
}

/**
 * Xác nhận lộ trình + tìm tài xế.
 * Ride live state lấy từ ActiveRideSession (một Realtime/poll duy nhất).
 */
export function ConfirmRideScreen({ resumeRideId }: ConfirmRideScreenProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { api } = useApi();
  const { market } = useAuth();
  const {
    ride: sessionRide,
    activeRide,
    phase: sessionPhase,
    remainingSearchMs,
    cancelLockRemainingMs,
    error: sessionError,
    setActiveRide,
    clearActiveRide,
    ensureRoute,
    cancelActiveRide,
  } = useActiveRideSession();
  const {
    draft,
    setVehicleTypeId,
    setPaymentMethod,
    setNotes,
    setPromoCode,
  } = useRideBooking();

  const resumeId = normalizeParamId(resumeRideId);
  const liveRide =
    resumeId && sessionRide?.id === resumeId
      ? sessionRide
      : !resumeId && sessionRide && isSearchingRideStatus(sessionRide.status)
        ? sessionRide
        : resumeId && activeRide?.id === resumeId
          ? activeRide
          : null;

  const [localPhase, setLocalPhase] = useState<ConfirmSearchPhase>(
    resumeId ? 'searching' : 'confirm',
  );
  const [vehicles, setVehicles] = useState<VehicleType[]>([]);
  const [estimate, setEstimate] = useState<FareEstimateResponse | null>(null);
  const [estimateLoading, setEstimateLoading] = useState(false);
  const [booking, setBooking] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [bootstrapped, setBootstrapped] = useState(!resumeId);

  const marketId = market?.id ?? '';

  const ridePickup = liveRide?.stops.find((s) => s.type === 'pickup');
  const rideDropoff = liveRide?.stops.find((s) => s.type === 'dropoff');

  const pickup =
    draft.pickup ??
    (ridePickup
      ? {
          id: 'ride-pickup',
          title: ridePickup.address.split(',')[0]?.trim() || 'Điểm đón',
          address: ridePickup.address,
          point: ridePickup.point,
        }
      : CURRENT_LOCATION_PLACE);

  const dropoff =
    draft.dropoff ??
    (rideDropoff
      ? {
          id: 'ride-dropoff',
          title: rideDropoff.address.split(',')[0]?.trim() || 'Điểm đến',
          address: rideDropoff.address,
          point: rideDropoff.point,
        }
      : null);

  const [mapCenter, setMapCenter] = useState(
    draft.dropoff
      ? midpoint((draft.pickup ?? CURRENT_LOCATION_PLACE).point, draft.dropoff.point)
      : (draft.pickup ?? CURRENT_LOCATION_PLACE).point,
  );

  const selectedVehicle =
    vehicles.find((v) => v.id === draft.vehicleTypeId) ?? vehicles[0] ?? null;

  const clientDistance = useMemo(() => {
    if (!dropoff) return 0;
    return Math.round(distanceMeters(pickup.point, dropoff.point));
  }, [dropoff, pickup.point]);

  const { routeCoordinates } = useOsmRoute(
    dropoff ? pickup.point : null,
    dropoff?.point ?? null,
  );

  const phase: ConfirmSearchPhase = useMemo(() => {
    if (liveRide) {
      if (sessionPhase === 'timed_out') return 'timed_out';
      if (sessionPhase === 'searching' || isSearchingRideStatus(liveRide.status)) {
        return 'searching';
      }
      if (isAssignedRideStatus(liveRide.status)) return 'searching';
    }
    return localPhase;
  }, [liveRide, localPhase, sessionPhase]);

  useBlockLeaveActiveRide(
    phase === 'searching' || phase === 'timed_out',
    'Đang tìm tài xế Hỏa Tiễn Bike. Dùng Hủy tìm xe nếu muốn thoát.',
  );

  // Resume: gắn session từ RPC — không dùng load-timeout giả
  useEffect(() => {
    if (!resumeId) {
      setBootstrapped(true);
      return;
    }
    if (liveRide) {
      setBootstrapped(true);
      if (isAssignedRideStatus(liveRide.status)) {
        ensureRoute(liveRide);
      }
      return;
    }
    let alive = true;

    void api.rides
      .get(resumeId)
      .then((res) => {
        if (!alive) return;
        const status = normalizeRideStatus(res.data.status);
        if (status === 'cancelled') {
          clearActiveRide();
          setLocalPhase('timed_out');
          setBootstrapped(true);
          return;
        }
        setActiveRide(res.data);
        setBootstrapped(true);
        if (isAssignedRideStatus(status)) {
          ensureRoute(res.data);
        }
      })
      .catch((e) => {
        if (!alive) return;
        setError(e instanceof Error ? e.message : 'Không tải được chuyến');
        setBootstrapped(true);
      });

    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeId]);

  // Session bị xóa sau search-timeout cancel → giữ UI «Tìm lại»
  useEffect(() => {
    if (resumeId && !sessionRide && localPhase === 'searching') {
      setLocalPhase('timed_out');
    }
  }, [localPhase, resumeId, sessionRide]);

  // Session đã accept → tracking (idempotent trong ensureRoute)
  useEffect(() => {
    if (!liveRide) return;
    if (isAssignedRideStatus(liveRide.status)) {
      ensureRoute(liveRide);
    }
  }, [ensureRoute, liveRide, liveRide?.id, liveRide?.status]);

  useEffect(() => {
    if (!marketId) return;
    let alive = true;
    void api.markets.vehicles(marketId).then((res) => {
      if (!alive) return;
      const bike = pickMotorbikeVehicle(res.data);
      setVehicles(bike ? [bike] : []);
      if (bike && draft.vehicleTypeId !== bike.id) setVehicleTypeId(bike.id);
    });
    return () => {
      alive = false;
    };
  }, [api.markets, draft.vehicleTypeId, marketId, setVehicleTypeId]);

  useEffect(() => {
    if (!marketId || !selectedVehicle || !dropoff || phase !== 'confirm') return;
    let alive = true;
    setEstimateLoading(true);
    void api.rides
      .estimate({
        marketId,
        vehicleTypeId: selectedVehicle.id,
        stops: [
          { type: 'pickup', address: pickup.address || pickup.title, point: pickup.point },
          { type: 'dropoff', address: dropoff.address || dropoff.title, point: dropoff.point },
        ],
        isParcel: draft.isParcel,
        isIntercity: draft.isIntercity || clientDistance > 50_000,
        promoCode: draft.promoCode || undefined,
      })
      .then((res) => {
        if (alive) setEstimate(res.data);
      })
      .catch((e) => {
        if (alive) setError(e instanceof Error ? e.message : 'Không ước tính được giá');
      })
      .finally(() => {
        if (alive) setEstimateLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [
    api.rides,
    clientDistance,
    draft.isIntercity,
    draft.isParcel,
    draft.promoCode,
    dropoff,
    marketId,
    phase,
    pickup.address,
    pickup.point,
    pickup.title,
    selectedVehicle,
  ]);

  useEffect(() => {
    if (dropoff) setMapCenter(midpoint(pickup.point, dropoff.point));
  }, [dropoff, pickup.point]);

  const createRide = useCallback(async (): Promise<Ride | null> => {
    if (!marketId || !selectedVehicle || !dropoff) return null;
    if (!isConfirmablePickup(pickup.point)) {
      router.replace({
        pathname: '/ride/[id]/tracking',
        params: { id: 'local-pickup-error', view: 'pickup_error' },
      });
      return null;
    }
    const pricingMode = resolvePricingMode(
      market?.pricingMode ?? 'fixed',
      market?.biddingEnabled ? 'bidding' : 'fixed',
    );
    const res = await api.rides.create({
      marketId,
      vehicleTypeId: selectedVehicle.id,
      stops: [
        { type: 'pickup', address: pickup.address || pickup.title, point: pickup.point },
        { type: 'dropoff', address: dropoff.address || dropoff.title, point: dropoff.point },
      ],
      paymentMethod: draft.paymentMethod,
      pricingMode,
      isParcel: draft.isParcel,
      isIntercity: draft.isIntercity || clientDistance > 50_000,
      promoCode: draft.promoCode || undefined,
      notes:
        [draft.notes.trim(), draft.preferFamiliarDriver ? 'Ưu tiên tài xế quen' : '']
          .filter(Boolean)
          .join(' · ') || undefined,
    });
    return res.data;
  }, [
    api.rides,
    clientDistance,
    draft.isIntercity,
    draft.isParcel,
    draft.notes,
    draft.paymentMethod,
    draft.preferFamiliarDriver,
    draft.promoCode,
    dropoff,
    market?.biddingEnabled,
    market?.pricingMode,
    marketId,
    pickup.address,
    pickup.point,
    pickup.title,
    router,
    selectedVehicle,
  ]);

  const onFindDriver = async () => {
    if (!selectedVehicle) {
      setError('Chưa tải được loại xe máy. Kiểm tra kết nối rồi thử lại.');
      return;
    }
    if (!marketId) {
      setError('Thiếu khu vực hoạt động. Vui lòng đăng nhập lại.');
      return;
    }
    setBooking(true);
    setError(null);
    try {
      const created = await createRide();
      if (!created?.id) {
        setError('Không tạo được chuyến. Vui lòng thử lại.');
        return;
      }
      // RPC trước — seed session ngay, rồi điều hướng theo status
      setActiveRide(created);
      setLocalPhase('searching');
      ensureRoute(created);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Không gửi được yêu cầu';
      if (/pickup|đón|location|vị trí/i.test(message)) {
        router.replace({
          pathname: '/ride/[id]/tracking',
          params: { id: 'local-pickup-error', view: 'pickup_error' },
        });
        return;
      }
      if (/unauth|jwt|đăng nhập|Unauthorized/i.test(message)) {
        setError('Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại rồi tìm tài xế.');
        return;
      }
      setError(message);
    } finally {
      setBooking(false);
    }
  };

  const cancelRide = async (reason: string) => {
    setCancelling(true);
    setError(null);
    try {
      if (liveRide?.id) {
        await cancelActiveRide(reason);
      } else {
        clearActiveRide();
      }
      setCancelOpen(false);
      setLocalPhase('confirm');
      router.replace('/ride/book');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không hủy được chuyến');
    } finally {
      setCancelling(false);
    }
  };

  const onRetry = async () => {
    setRetrying(true);
    setError(null);
    try {
      if (liveRide?.id) {
        try {
          await api.rides.cancel(liveRide.id, 'Tìm lại sau timeout');
        } catch {
          /* tạo chuyến mới */
        }
        clearActiveRide();
      }
      const created = await createRide();
      if (!created?.id) {
        setError('Không tạo được chuyến. Vui lòng thử lại.');
        return;
      }
      setActiveRide(created);
      setLocalPhase('searching');
      ensureRoute(created);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tìm lại được');
    } finally {
      setRetrying(false);
    }
  };

  const onBack = () => {
    if (phase === 'searching') {
      if (cancelLockRemainingMs > 0) {
        Alert.alert(
          'Đang tìm tài xế',
          `Vui lòng chờ thêm ${Math.ceil(cancelLockRemainingMs / 1000)}s rồi mới hủy được.`,
        );
        return;
      }
      setCancelOpen(true);
      return;
    }
    if (phase === 'timed_out') {
      void cancelRide('Quay lại sau timeout');
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace('/ride/book');
  };

  const cyclePayment = () => {
    if (phase !== 'confirm') return;
    const order: PaymentMethod[] = ['cash', 'wallet'];
    const idx = order.indexOf(draft.paymentMethod);
    setPaymentMethod(order[(idx + 1) % order.length]!);
  };

  const promptNotes = () => {
    if (phase !== 'confirm') return;
    Alert.alert('Ghi chú', draft.notes || 'Chưa có ghi chú', [
      { text: 'Xóa', onPress: () => setNotes(''), style: 'destructive' },
      { text: 'Thêm mẫu', onPress: () => setNotes('Gọi trước khi đến') },
      { text: 'Đóng', style: 'cancel' },
    ]);
  };

  const promptPromo = () => {
    if (phase !== 'confirm') return;
    Alert.alert('Khuyến mãi', 'Chọn mã mẫu', [
      { text: 'HOATIEN20', onPress: () => setPromoCode('HOATIEN20') },
      { text: 'Xóa mã', onPress: () => setPromoCode('') },
      { text: 'Đóng', style: 'cancel' },
    ]);
  };

  if (!bootstrapped && resumeId && !liveRide) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={GOXE.tealDark} size="large" />
        <Text style={styles.loadingText}>Đang mở tìm tài xế…</Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Pressable style={styles.fallbackBtn} onPress={() => router.replace('/ride/book')}>
          <Text style={styles.fallbackLabel}>Về đặt xe</Text>
        </Pressable>
      </View>
    );
  }

  if (!dropoff) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>
          {error ?? 'Chưa chọn điểm đến hoặc không tải được chuyến'}
        </Text>
        <Pressable style={styles.fallbackBtn} onPress={() => router.replace('/ride/book')}>
          <Text style={styles.fallbackLabel}>Chọn điểm đón & điểm đến</Text>
        </Pressable>
      </View>
    );
  }

  const fareMinor = liveRide?.estimatedFareMinor ?? estimate?.estimatedFareMinor ?? 0;
  const currency =
    liveRide?.currency ??
    estimate?.currency ??
    market?.currency ?? {
      code: 'VND',
      symbol: '₫',
      decimalPlaces: 0,
      name: 'Vietnamese Dong',
    };
  const distanceMetersValue =
    liveRide?.distanceMeters ?? estimate?.distanceMeters ?? clientDistance;
  const durationSeconds =
    liveRide?.durationSeconds ?? estimate?.durationSeconds ?? null;
  const topPad = Math.max(insets.top, 10);

  return (
    <View style={styles.root}>
      <View style={styles.mapWrap}>
        <RideMapPanel
          center={mapCenter}
          pickup={pickup.point}
          dropoff={dropoff.point}
          routeCoordinates={routeCoordinates}
          routeColor={GOXE.teal}
          accentColor={GOXE.tealDark}
          height="100%"
        />
        <SearchRadarOverlay active={phase === 'searching'} />

        <Pressable
          style={[styles.backFab, { top: topPad + 4 }]}
          onPress={onBack}
          accessibilityLabel="Quay lại"
        >
          <Ionicons name="chevron-back" size={22} color={GOXE.text} />
        </Pressable>
        <View style={[styles.brandPill, { top: topPad + 8 }]} pointerEvents="none">
          <View style={styles.brandDot} />
          <Text style={styles.brandText}>{GOXE.brandName}</Text>
        </View>
        <Pressable
          style={[styles.gpsFab, { top: topPad + 4 }]}
          onPress={() => {
            void getCurrentPosition({ allowMockFallback: false })
              .then((pos) => setMapCenter(pos))
              .catch(() => setMapCenter(midpoint(pickup.point, dropoff.point)));
          }}
          accessibilityLabel="Định vị lại"
        >
          <Ionicons name="locate" size={20} color={GOXE.tealDark} />
        </Pressable>
      </View>

      <View style={styles.sheetWrap} pointerEvents="box-none">
        {error || sessionError ? (
          <Text style={styles.errorBanner}>{error || sessionError}</Text>
        ) : null}
        {estimateLoading && phase === 'confirm' && !estimate ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator color={GOXE.tealDark} size="small" />
            <Text style={styles.loadingText}>Đang ước tính cước…</Text>
          </View>
        ) : null}
        <ConfirmSearchSheet
          phase={phase}
          pickupTitle={pickup.title}
          dropoffTitle={dropoff.title}
          fareMinor={fareMinor}
          currency={currency}
          distanceMeters={distanceMetersValue}
          durationSeconds={durationSeconds}
          paymentMethod={draft.paymentMethod}
          notes={draft.notes}
          promoCode={draft.promoCode}
          remainingMs={liveRide ? remainingSearchMs : GOXE.searchTimeoutMs}
          cancelLockRemainingMs={liveRide ? cancelLockRemainingMs : 0}
          booking={booking}
          cancelling={cancelling}
          retrying={retrying}
          estimateLoading={estimateLoading}
          bottomInset={Math.max(insets.bottom, 20)}
          onChangePayment={cyclePayment}
          onEditNotes={promptNotes}
          onEditPromo={promptPromo}
          onFindDriver={() => void onFindDriver()}
          onCancelSearch={() => setCancelOpen(true)}
          onRetry={() => void onRetry()}
          onAbortTimedOut={() => void cancelRide('Quay lại / Hủy sau timeout')}
        />
      </View>

      <CancelSearchModal
        visible={cancelOpen}
        loading={cancelling}
        onClose={() => setCancelOpen(false)}
        onConfirm={(reason: CancelSearchReason) => {
          void cancelRide(`Hủy tìm xe: ${reason}`);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: GOXE.bg },
  mapWrap: {
    height: '48%',
    width: '100%',
    position: 'relative',
    overflow: 'hidden',
  },
  sheetWrap: {
    flex: 1,
    minHeight: 0,
    marginTop: -22,
    zIndex: 20,
  },
  backFab: {
    position: 'absolute',
    left: 14,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: GOXE.surface,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 30,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  brandPill: {
    position: 'absolute',
    alignSelf: 'center',
    left: '50%',
    marginLeft: -54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: GOXE.surface,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    zIndex: 30,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  brandDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: GOXE.tealDark,
  },
  brandText: {
    fontSize: 13,
    fontWeight: '800',
    color: GOXE.text,
  },
  gpsFab: {
    position: 'absolute',
    right: 14,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: GOXE.surface,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 30,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: GOXE.surface,
    gap: 12,
    paddingHorizontal: 24,
  },
  error: { color: GOXE.danger, fontWeight: '700' },
  errorBanner: {
    marginHorizontal: 16,
    marginBottom: 6,
    color: GOXE.danger,
    backgroundColor: '#FDECEC',
    padding: 10,
    borderRadius: 10,
    overflow: 'hidden',
    fontWeight: '600',
    fontSize: 12,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 6,
  },
  loadingText: { color: GOXE.textMuted, fontWeight: '600' },
  fallbackBtn: {
    marginTop: 8,
    backgroundColor: GOXE.tealDark,
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  fallbackLabel: { color: '#FFFFFF', fontWeight: '800' },
});

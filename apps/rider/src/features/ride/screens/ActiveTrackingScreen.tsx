import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import type { GeoPoint, RideStatus } from '@ridefood/types';
import {
  isAssignedRideStatus,
  isRecoverableActiveRide,
  normalizeRideStatus,
} from '@ridefood/types';
import { useApi } from '../../../providers/AppProviders';
import { GOXE } from '../../../theme/goxe';
import { ActiveTrackingSheet } from '../components/ActiveTrackingSheet';
import { CancelTripModal } from '../components/CancelTripModal';
import { RideMapPanel } from '../components/RideMapPanel';
import { SosSafetySheet } from '../components/SosSafetySheet';
import { TripChatModal } from '../components/TripChatModal';
import { TripRatingSheet } from '../components/TripRatingSheet';
import {
  alertRideCancelled,
  useActiveRideSession,
} from '../context/ActiveRideSessionContext';
import { useRideBooking } from '../context/RideBookingContext';
import { CURRENT_LOCATION_PLACE } from '../data/placesMock';
import { useBlockLeaveActiveRide } from '../hooks/useBlockLeaveActiveRide';
import { useRideChat } from '../hooks/useRideChat';
import { distanceMeters, midpoint } from '../utils/format';
import { RIDE } from '../theme';

function normalizeParamId(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  const id = String(raw ?? '').trim();
  return id && id !== 'undefined' && id !== 'null' ? id : null;
}

function etaMinutes(from: GeoPoint | null, to: GeoPoint | null): number {
  if (!from || !to) return 3;
  const meters = distanceMeters(from, to);
  const mins = Math.max(1, Math.round(meters / (22_000 / 60)));
  return Math.min(mins, 45);
}

function statusBanner(
  status: RideStatus,
  etaMin: number,
  waitSeconds: number,
  awaitingCash: boolean,
): { line1: string; line2: string; badge: string } {
  if (awaitingCash) {
    return {
      line1: 'Chuyến đã kết thúc',
      line2: 'Đang chờ tài xế xác nhận đã nhận tiền mặt…',
      badge: 'Tiền mặt',
    };
  }
  switch (status) {
    case 'driver_arrived': {
      const mm = String(Math.floor(waitSeconds / 60)).padStart(2, '0');
      const ss = String(waitSeconds % 60).padStart(2, '0');
      return {
        line1: 'Tài xế đã đến điểm đón!',
        line2: `Thời gian chờ ${mm}:${ss}`,
        badge: `${mm}:${ss}`,
      };
    }
    case 'in_progress':
      return {
        line1: 'Đang trên đường',
        line2: 'đến điểm trả',
        badge: `Còn ${etaMin} phút`,
      };
    case 'completed':
      return {
        line1: 'Chuyến đi đã hoàn thành',
        line2: 'Cảm ơn bạn đã đi Hỏa Tiễn',
        badge: 'Hoàn tất',
      };
    default:
      return {
        line1: 'Tài xế đang trên đường',
        line2: 'đến đón bạn',
        badge: `Còn ${etaMin} phút`,
      };
  }
}

/**
 * Theo dõi chuyến sau khi có tài xế — UI thuần, state từ ActiveRideSession.
 */
export function ActiveTrackingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id?: string; view?: string }>();
  const id = normalizeParamId(params.id);
  const view = Array.isArray(params.view) ? params.view[0] : params.view;
  const { api } = useApi();
  const { draft } = useRideBooking();
  const {
    ride: sessionRide,
    driver,
    driverPoint,
    phase: sessionPhase,
    pinCode,
    error: sessionError,
    driverLoading,
    ratingReady,
    setActiveRide,
    clearActiveRide,
    ensureRoute,
    cancelActiveRide,
    rateActiveRide,
  } = useActiveRideSession();

  const pickupError = view === 'pickup_error' || id === 'local-pickup-error';

  const [cancelOpen, setCancelOpen] = useState(false);
  const [sosOpen, setSosOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [ratingOpen, setRatingOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [ratingBusy, setRatingBusy] = useState(false);
  const [waitSeconds, setWaitSeconds] = useState(0);
  const [bootError, setBootError] = useState<string | null>(null);
  const [booting, setBooting] = useState(false);

  const ride =
    !pickupError && id && sessionRide?.id === id ? sessionRide : null;

  const chat = useRideChat(!pickupError ? id : null, { open: chatOpen });

  // Hydrate từ RPC theo URL — không dùng load-timeout giả
  useEffect(() => {
    if (!id || pickupError) return;
    if (sessionRide?.id === id && isAssignedRideStatus(sessionRide.status)) {
      setBooting(false);
      return;
    }
    let alive = true;
    setBooting(true);
    setBootError(null);

    void api.rides
      .get(id)
      .then((res) => {
        if (!alive) return;
        const status = normalizeRideStatus(res.data.status);
        if (status === 'cancelled') {
          clearActiveRide();
          setBooting(false);
          alertRideCancelled(() => router.replace('/(tabs)'));
          return;
        }
        setActiveRide(res.data);
        if (status === 'searching' || status === 'bidding') {
          ensureRoute(res.data);
        }
        setBooting(false);
      })
      .catch((e) => {
        if (!alive) return;
        setBootError(e instanceof Error ? e.message : 'Không tải được chuyến');
        setBooting(false);
      });

    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, pickupError]);

  // Completed đủ điều kiện → rating (statusBanner đã tách completed / awaiting cash)
  useEffect(() => {
    if (ratingReady && ride && !ratingOpen) {
      setRatingOpen(true);
    }
  }, [ratingOpen, ratingReady, ride]);

  useBlockLeaveActiveRide(
    !pickupError &&
      Boolean(ride) &&
      isRecoverableActiveRide(ride, { searchTimeoutMs: GOXE.searchTimeoutMs }) &&
      !ratingOpen,
    'Bạn đang có chuyến Hỏa Tiễn Bike đang hoạt động. Dùng Hủy chuyến nếu muốn thoát.',
  );

  useEffect(() => {
    if (sessionPhase !== 'driver_arrived') {
      setWaitSeconds(0);
      return;
    }
    const started = Date.now();
    const t = setInterval(() => {
      setWaitSeconds(Math.floor((Date.now() - started) / 1000));
    }, 1000);
    return () => clearInterval(t);
  }, [sessionPhase]);

  const pickupStop = ride?.stops.find((s) => s.type === 'pickup');
  const dropoffStop = ride?.stops.find((s) => s.type === 'dropoff');
  const pickupAddress =
    pickupStop?.address || draft.pickup?.address || CURRENT_LOCATION_PLACE.address;
  const dropoffAddress =
    dropoffStop?.address || draft.dropoff?.address || 'Điểm đến';
  const pickupPoint =
    pickupStop?.point || draft.pickup?.point || CURRENT_LOCATION_PLACE.point;
  const dropoffPoint =
    dropoffStop?.point || draft.dropoff?.point || {
      lat: pickupPoint.lat + 0.02,
      lng: pickupPoint.lng + 0.02,
    };

  const status = ride ? normalizeRideStatus(ride.status) : 'accepted';
  const inTrip = status === 'in_progress';
  const targetPoint = inTrip ? dropoffPoint : pickupPoint;
  const liveDriver = driverPoint ?? driver?.point ?? null;
  const etaMin = useMemo(
    () => etaMinutes(liveDriver, targetPoint),
    [liveDriver, targetPoint],
  );
  const awaitingCash = status === 'completed' && ride != null && !ratingReady;
  const banner = statusBanner(status, etaMin, waitSeconds, awaitingCash);
  const mapCenter = useMemo(() => {
    if (liveDriver) return midpoint(liveDriver, targetPoint);
    return midpoint(pickupPoint, dropoffPoint);
  }, [dropoffPoint, liveDriver, pickupPoint, targetPoint]);

  const currency = ride?.currency ?? {
    code: 'VND',
    symbol: '₫',
    decimalPlaces: 0,
    name: 'Vietnamese Dong',
  };
  const fareMinor = ride?.finalFareMinor ?? ride?.estimatedFareMinor ?? 0;
  const topPad = Math.max(insets.top, 10);

  const fareBreakdown = useMemo(() => {
    const base = Math.round(fareMinor * 0.15);
    return {
      baseFareMinor: base,
      distanceFareMinor: Math.max(0, fareMinor - base),
      waitingFareMinor: 0,
      totalMinor: fareMinor,
    };
  }, [fareMinor]);

  const vehicleLabel = useMemo(() => {
    const parts = [
      driver?.vehicleMakeModel,
      driver?.vehiclePlate,
      driver?.vehicleLabel,
    ].filter(Boolean);
    return parts.length ? parts.join(' · ') : GOXE.bikeProductName;
  }, [driver]);

  const onBack = () => router.replace('/(tabs)');

  const onCall = () => {
    const phone = driver?.phone;
    if (!phone) {
      Alert.alert('Không có số điện thoại', 'Tài xế chưa cập nhật số liên hệ.');
      return;
    }
    void Linking.openURL(`tel:${phone}`);
  };

  const onShare = async () => {
    const token = ride?.trackingToken;
    const msg = token
      ? `Theo dõi chuyến Hỏa Tiễn của tôi (${ride?.code ?? ''}): mã theo dõi ${token}`
      : `Tôi đang đi Hỏa Tiễn — mã chuyến ${ride?.code ?? ''}. Điểm đón: ${pickupAddress}`;
    try {
      await Share.share({ message: msg });
    } catch {
      /* bỏ qua */
    }
  };

  const onCancelConfirm = async (reason: string) => {
    if (!ride) return;
    setCancelling(true);
    try {
      await cancelActiveRide(reason);
      setCancelOpen(false);
      Alert.alert('Đã hủy chuyến', 'Tài xế và hệ thống đã được thông báo.', [
        { text: 'Về trang chủ', onPress: () => router.replace('/(tabs)') },
      ]);
    } catch (e) {
      setBootError(e instanceof Error ? e.message : 'Không hủy được chuyến');
    } finally {
      setCancelling(false);
    }
  };

  const onRate = async (stars: number, note?: string) => {
    if (!ride) return;
    setRatingBusy(true);
    try {
      await rateActiveRide(stars, note);
      setRatingOpen(false);
      Alert.alert('Cảm ơn bạn!', 'Đánh giá đã được gửi. Hẹn gặp lại trên Hỏa Tiễn.', [
        { text: 'Về trang chủ', onPress: () => router.replace('/(tabs)') },
      ]);
    } catch (e) {
      Alert.alert(
        'Không gửi được đánh giá',
        e instanceof Error ? e.message : 'Vui lòng thử lại.',
      );
    } finally {
      setRatingBusy(false);
    }
  };

  if (pickupError) {
    return (
      <View style={[styles.root, { paddingTop: topPad }]}>
        <Pressable style={styles.backFabStatic} onPress={onBack}>
          <Ionicons name="chevron-back" size={22} color={GOXE.text} />
        </Pressable>
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle" size={28} color={RIDE.danger} />
          <Text style={styles.errorTitle}>Không xác nhận được điểm đón</Text>
          <Text style={styles.errorBody}>
            Vui lòng chọn lại điểm đón trên bản đồ rồi thử đặt xe.
          </Text>
          <Pressable
            style={styles.retryBtn}
            onPress={() => router.replace('/ride/book')}
          >
            <Text style={styles.retryLabel}>Thử đặt lại</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (booting && !ride) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={GOXE.tealDark} size="large" />
        <Text style={styles.loadingText}>Đang tải chuyến…</Text>
        {bootError || sessionError ? (
          <Text style={styles.errorBody}>{bootError || sessionError}</Text>
        ) : null}
        <Pressable style={styles.retryBtn} onPress={onBack}>
          <Text style={styles.retryLabel}>Về trang chủ</Text>
        </Pressable>
      </View>
    );
  }

  if (!ride || !isAssignedRideStatus(ride.status)) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorBody}>
          {bootError || sessionError || 'Không tìm thấy chuyến đang hoạt động.'}
        </Text>
        <Pressable style={styles.retryBtn} onPress={onBack}>
          <Text style={styles.retryLabel}>Về trang chủ</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <View style={styles.mapWrap}>
        <RideMapPanel
          center={mapCenter}
          pickup={pickupPoint}
          dropoff={inTrip ? dropoffPoint : null}
          driver={liveDriver}
          pickupTitle="Điểm đón của bạn"
          dropoffTitle="Điểm đến"
          driverTitle="Tài xế"
          routeColor={GOXE.teal}
          accentColor={GOXE.tealDark}
          height="100%"
          zoom={14}
        />

        <Pressable
          style={[styles.fab, styles.fabLeft, { top: topPad + 4 }]}
          onPress={onBack}
          accessibilityLabel="Quay lại"
        >
          <Ionicons name="chevron-back" size={22} color={GOXE.text} />
        </Pressable>

        <View style={[styles.statusPill, { top: topPad + 4 }]} pointerEvents="none">
          <View style={styles.statusTextCol}>
            <Text style={styles.statusLine1} numberOfLines={1}>
              {banner.line1}
            </Text>
            <Text style={styles.statusLine2} numberOfLines={1}>
              {banner.line2}
            </Text>
          </View>
          <View style={styles.etaBadge}>
            <Text style={styles.etaText}>{banner.badge}</Text>
          </View>
        </View>

        <Pressable
          style={[styles.fab, styles.fabRight, { top: topPad + 4 }]}
          onPress={() => setSosOpen(true)}
          accessibilityLabel="SOS an toàn"
        >
          <MaterialCommunityIcons
            name="shield-outline"
            size={20}
            color={GOXE.tealDark}
          />
        </Pressable>
      </View>

      <View style={styles.sheetWrap}>
        {bootError ? <Text style={styles.inlineError}>{bootError}</Text> : null}
        <ActiveTrackingSheet
          pinCode={pinCode}
          showPin={status === 'accepted' || status === 'driver_arrived'}
          showCancel={status === 'accepted' || status === 'driver_arrived'}
          driver={driver}
          driverLoading={driverLoading}
          pickupAddress={pickupAddress}
          dropoffAddress={dropoffAddress}
          fareMinor={fareMinor}
          currency={currency}
          cancelling={cancelling}
          bottomInset={Math.max(insets.bottom, 12)}
          unreadChat={chat.unread}
          onMessage={() => setChatOpen(true)}
          onCall={onCall}
          onShare={() => void onShare()}
          onCancel={() => setCancelOpen(true)}
        />
      </View>

      <CancelTripModal
        visible={cancelOpen}
        loading={cancelling}
        onClose={() => setCancelOpen(false)}
        onConfirm={(reason) => void onCancelConfirm(reason)}
      />
      <SosSafetySheet
        visible={sosOpen}
        onClose={() => setSosOpen(false)}
        rideCode={ride.code}
      />
      <TripChatModal
        visible={chatOpen}
        driverName={driver?.fullName || 'Tài xế'}
        messages={chat.messages}
        loading={chat.loading}
        sending={chat.sending}
        onSend={chat.send}
        onClose={() => setChatOpen(false)}
      />
      <TripRatingSheet
        visible={ratingOpen}
        driverName={driver?.fullName || 'Tài xế Hỏa Tiễn'}
        vehicleLabel={vehicleLabel}
        avatarUrl={driver?.avatarUrl}
        fareMinor={fareMinor}
        currency={currency}
        breakdown={fareBreakdown}
        loading={ratingBusy}
        onSubmit={(s) => void onRate(s)}
        onSkip={() => {
          clearActiveRide();
          setRatingOpen(false);
          router.replace('/(tabs)');
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: GOXE.bg },
  mapWrap: { height: '55%', width: '100%', position: 'relative' },
  sheetWrap: { flex: 1, marginTop: -18, zIndex: 2 },
  fab: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
    zIndex: 5,
  },
  fabLeft: { left: 14 },
  fabRight: { right: 14 },
  statusPill: {
    position: 'absolute',
    left: 62,
    right: 62,
    minHeight: 48,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
    zIndex: 5,
  },
  statusTextCol: { flex: 1, minWidth: 0 },
  statusLine1: { fontSize: 12, fontWeight: '800', color: GOXE.text },
  statusLine2: { fontSize: 12, fontWeight: '600', color: GOXE.textSub },
  etaBadge: {
    backgroundColor: GOXE.tealDark,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  etaText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: GOXE.bg,
    padding: 24,
    gap: 12,
  },
  loadingText: { color: GOXE.textMuted, fontWeight: '600' },
  inlineError: {
    textAlign: 'center',
    color: '#DC4C3E',
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  backFabStatic: {
    marginLeft: 14,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
  },
  errorBox: {
    marginTop: 40,
    marginHorizontal: 24,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    gap: 10,
  },
  errorTitle: { fontSize: 16, fontWeight: '800', color: GOXE.text },
  errorBody: {
    textAlign: 'center',
    color: GOXE.textSub,
    fontSize: 13,
    lineHeight: 18,
  },
  retryBtn: {
    marginTop: 8,
    backgroundColor: GOXE.tealDark,
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  retryLabel: { color: '#FFFFFF', fontWeight: '800' },
});

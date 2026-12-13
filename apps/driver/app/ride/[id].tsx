import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { subscribeRideStatus } from '@ridefood/supabase';
import type { Ride } from '@ridefood/types';
import { isRecoverableDriverRide, normalizeRideStatus } from '@ridefood/types';
import { OtpModal } from '@ridefood/ui';
import {
  ActiveTripFlow,
  mapRideToActiveTrip,
  phaseFromRideStatus,
  type ActiveTripData,
  type ActiveTripPhase,
} from '../../src/features/trip';
import {
  clearActiveTripSession,
  getActiveTripSession,
  getActiveTripSessionPhase,
  isMockTripId,
  setActiveTripSession,
  setActiveTripSessionPhase,
} from '../../src/features/trip/activeTripSession';
import { TripChatModal } from '../../src/features/trip/components/TripChatModal';
import { useActiveDriverRideSessionOptional } from '../../src/features/trip/context/ActiveDriverRideSessionContext';
import { useBlockLeaveActiveRide } from '../../src/features/trip/hooks/useBlockLeaveActiveRide';
import { useDriverTripChat } from '../../src/features/trip/hooks/useDriverTripChat';
import { useDriverTripLocationHeartbeat } from '../../src/features/trip/hooks/useDriverTripLocationHeartbeat';
import { phaseForDriverRecovery } from '../../src/features/trip/lib/activeDriverRideSession';
import { completeTripTransition } from '../../src/features/trip/utils/completeTripTransition';
import { resolveExpectedPin } from '../../src/features/trip/utils/pin';
import { startTripTransition } from '../../src/features/trip/utils/startTripTransition';
import { useApi, useAuth } from '../../src/providers/AppProviders';
import { BRAND } from '../../src/theme/brand';
import {
  isCancelledRide,
  phaseFromRpcRide,
  RIDER_CANCELLED_ALERT,
  shouldAlertRiderCancelled,
} from '../../src/lib/rideTrip';

const POLL_MS = 3_000;

function notifyDriver(title: string, message: string): void {
  console.warn(`[driver] ${title}: ${message}`);
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.alert(`${title}\n\n${message}`);
    return;
  }
  Alert.alert(title, message);
}

export default function DriverRideScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { api } = useApi();
  const { user } = useAuth();
  const driverSession = useActiveDriverRideSessionOptional();
  const [ride, setRide] = useState<Ride | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [otpOpen, setOtpOpen] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [localPhase, setLocalPhase] = useState<ActiveTripPhase | null>(null);
  const [demoTrip, setDemoTrip] = useState<ActiveTripData | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const exitingRef = useRef(false);
  const mockMode = isMockTripId(id);
  const driverId = user?.id ?? '';

  const blockLeave = Boolean(
    ride &&
      !mockMode &&
      isRecoverableDriverRide(ride, driverId) &&
      localPhase !== 'TRIP_COMPLETE' &&
      localPhase !== 'IDLE_SEARCHING',
  );
  useBlockLeaveActiveRide(blockLeave);

  const live = Boolean(id) && !mockMode;
  const chat = useDriverTripChat(id, { open: chatOpen, live });

  const heartbeatPhase =
    localPhase ??
    (ride ? phaseFromRideStatus(ride.status, null) : 'ARRIVING_PICKUP');
  useDriverTripLocationHeartbeat(
    live &&
      (heartbeatPhase === 'ARRIVING_PICKUP' ||
        heartbeatPhase === 'AT_PICKUP' ||
        heartbeatPhase === 'ON_TRIP'),
  );

  const applyRide = useCallback(
    (next: Ride, phaseOverride?: ActiveTripPhase | null) => {
      setRide(next);
      setDemoTrip(null);
      const recoverable = isRecoverableDriverRide(next, driverId);
      if (recoverable) {
        driverSession?.setActiveRide(next);
      }
      const fromRpc = phaseFromRpcRide(next);
      const phase =
        phaseOverride ??
        fromRpc ??
        phaseForDriverRecovery(next);
      if (fromRpc || phaseOverride) {
        setLocalPhase(phase);
        setActiveTripSession(mapRideToActiveTrip(next, 'Khách'), phase);
      } else {
        setActiveTripSession(
          mapRideToActiveTrip(next, 'Khách'),
          phaseForDriverRecovery(next),
        );
      }
    },
    [driverId, driverSession],
  );

  const exitCancelled = useCallback(() => {
    if (exitingRef.current) return;
    exitingRef.current = true;
    const rideId = typeof id === 'string' ? id : '';
    clearActiveTripSession();
    driverSession?.clearActiveRide();
    driverSession?.ackCancelledRide();
    setBusy(false);
    setLocalPhase(null);
    if (rideId && shouldAlertRiderCancelled(rideId)) {
      notifyDriver(RIDER_CANCELLED_ALERT.title, RIDER_CANCELLED_ALERT.message);
    }
    router.replace('/(tabs)' as Href);
  }, [driverSession, id, router]);

  const finishAndGoHome = useCallback(() => {
    if (exitingRef.current) return;
    exitingRef.current = true;
    setBusy(false);
    clearActiveTripSession();
    driverSession?.clearActiveRide();
    setLocalPhase(null);
    router.replace('/(tabs)' as Href);
  }, [driverSession, router]);

  const load = useCallback(async () => {
    if (!id) return;
    const session = getActiveTripSession();
    if (session && session.rideId === id) {
      setDemoTrip(session);
      setLocalPhase((p) => p ?? getActiveTripSessionPhase());
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      if (mockMode) {
        setDemoTrip(session && session.rideId === id ? session : null);
        setLocalPhase(getActiveTripSessionPhase());
        return;
      }
      const res = await api.rides.get(id);
      if (isCancelledRide(res.data)) {
        exitCancelled();
        return;
      }
      applyRide(res.data);
      const recovered = phaseForDriverRecovery(res.data);
      setLocalPhase(recovered);
      setActiveTripSession(mapRideToActiveTrip(res.data, 'Khách'), recovered);
    } catch {
      if (session && session.rideId === id) {
        setDemoTrip(session);
        setLocalPhase(getActiveTripSessionPhase());
      }
    } finally {
      setLoading(false);
    }
  }, [api.rides, applyRide, exitCancelled, id, mockMode]);

  useEffect(() => {
    exitingRef.current = false;
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Realtime + 3s poll — chỉ theo ride id (không re-bind khi exitCancelled đổi identity)
  useEffect(() => {
    if (!id || mockMode) return;
    let alive = true;

    const onRemote = (next: Ride) => {
      if (!alive || exitingRef.current) return;
      if (isCancelledRide(next)) {
        exitCancelled();
        return;
      }
      setRide((prev) => {
        const merged = prev && prev.id === next.id ? { ...prev, ...next } : next;
        if (driverId && isRecoverableDriverRide(merged, driverId)) {
          driverSession?.setActiveRide(merged);
        }
        const rpcPhase = phaseFromRpcRide(merged);
        if (rpcPhase) {
          setLocalPhase((p) => {
            // Không kéo lùi phase UI payment/complete
            if (
              p === 'COLLECT_PAYMENT' ||
              p === 'TRIP_COMPLETE' ||
              p === 'IDLE_SEARCHING'
            ) {
              return p;
            }
            return rpcPhase;
          });
          setActiveTripSessionPhase(rpcPhase);
        }
        return merged;
      });
    };

    const sub = subscribeRideStatus(id, ({ status }) => {
      if (normalizeRideStatus(status) === 'cancelled') {
        exitCancelled();
        return;
      }
      void api.rides
        .get(id)
        .then((res) => onRemote(res.data))
        .catch(() => {
          setRide((prev) => {
            if (!prev) return prev;
            return { ...prev, status: normalizeRideStatus(status) };
          });
        });
    });

    const poll = setInterval(() => {
      void api.rides
        .get(id)
        .then((res) => onRemote(res.data))
        .catch(() => {
          /* keep */
        });
    }, POLL_MS);

    return () => {
      alive = false;
      void sub.unsubscribe();
      clearInterval(poll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- bind theo id; tránh thrash channel
  }, [api.rides, id, mockMode]);

  // Context phát hiện cancelled khi đang ở màn khác / poll session
  useEffect(() => {
    if (!driverSession?.lastCancelledRideId) return;
    if (driverSession.lastCancelledRideId !== id) return;
    exitCancelled();
  }, [driverSession?.lastCancelledRideId, exitCancelled, id]);

  const trip = useMemo(() => {
    if (ride) return mapRideToActiveTrip(ride, 'Khách');
    if (demoTrip) return demoTrip;
    const session = getActiveTripSession();
    if (session && session.rideId === id) return session;
    return null;
  }, [demoTrip, id, ride]);

  const phase = useMemo(() => {
    if (demoTrip || mockMode) {
      return localPhase ?? getActiveTripSessionPhase() ?? 'ARRIVING_PICKUP';
    }
    return ride
      ? phaseFromRideStatus(ride.status, localPhase)
      : 'ARRIVING_PICKUP';
  }, [demoTrip, mockMode, localPhase, ride]);

  const advanceDemo = (next: ActiveTripPhase) => {
    setLocalPhase(next);
    setActiveTripSessionPhase(next);
  };

  const guardCancelled = (current?: Ride | null): boolean => {
    if (current && isCancelledRide(current)) {
      exitCancelled();
      return true;
    }
    return false;
  };

  const runTransition = async (
    action: 'arrive' | 'start' | 'complete' | 'cancel',
    otp?: string,
  ) => {
    if (!ride || mockMode) return;
    if (guardCancelled(ride)) return;
    setBusy(true);
    setOtpError(null);
    try {
      const res = await api.rides.transition(ride.id, { action, otp });
      if (isCancelledRide(res.data)) {
        exitCancelled();
        return;
      }
      applyRide(res.data);
      setOtpOpen(false);
      const rpcPhase = phaseFromRpcRide(res.data);
      if (action === 'cancel') {
        finishAndGoHome();
        return;
      }
      if (rpcPhase) {
        setLocalPhase(rpcPhase);
        setActiveTripSessionPhase(rpcPhase);
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Thao tác thất bại';
      if (action === 'start') setOtpError(message);
      else Alert.alert('Lỗi', message);
      try {
        const check = await api.rides.get(ride.id);
        if (isCancelledRide(check.data)) {
          exitCancelled();
        }
      } catch {
        /* ignore */
      }
    } finally {
      setBusy(false);
    }
  };

  const onConfirmArrival = async () => {
    if (mockMode || demoTrip) {
      setBusy(true);
      try {
        advanceDemo('AT_PICKUP');
      } finally {
        setBusy(false);
      }
      return;
    }
    if (!ride) return;
    if (guardCancelled(ride)) return;
    setBusy(true);
    try {
      if (ride.status === 'accepted') {
        const arrived = await api.rides.transition(ride.id, {
          action: 'arrive',
        });
        if (isCancelledRide(arrived.data)) {
          exitCancelled();
          return;
        }
        applyRide(arrived.data, 'AT_PICKUP');
        return;
      }
      if (ride.status === 'driver_arrived') {
        applyRide(ride, 'AT_PICKUP');
        return;
      }
      // Status lệch → vẫn thử RPC
      const arrived = await api.rides.transition(ride.id, { action: 'arrive' });
      if (isCancelledRide(arrived.data)) {
        exitCancelled();
        return;
      }
      applyRide(arrived.data, phaseFromRpcRide(arrived.data) ?? 'AT_PICKUP');
    } catch (e) {
      try {
        const check = await api.rides.get(ride.id);
        if (isCancelledRide(check.data)) {
          exitCancelled();
          return;
        }
      } catch {
        /* ignore */
      }
      Alert.alert(
        'Không đồng bộ máy chủ',
        e instanceof Error ? e.message : 'Thử lại sau.',
      );
    } finally {
      setBusy(false);
    }
  };

  const onStartTrip = async (otp: string) => {
    if (mockMode || demoTrip) {
      setBusy(true);
      try {
        advanceDemo('ON_TRIP');
      } finally {
        setBusy(false);
      }
      return;
    }
    if (!ride) return;
    if (guardCancelled(ride)) return;
    setBusy(true);
    setOtpError(null);
    try {
      const result = await startTripTransition(api.rides, ride.id, otp);
      if (result.kind === 'cancelled') {
        exitCancelled();
        return;
      }
      if (result.kind === 'ok' && result.ride) {
        applyRide(result.ride, 'ON_TRIP');
        setOtpOpen(false);
        return;
      }
      // soft_fail: chỉ advance nếu server vẫn in_progress
      if (result.ride && normalizeRideStatus(result.ride.status) === 'in_progress') {
        applyRide(result.ride, 'ON_TRIP');
        setOtpOpen(false);
        return;
      }
      if (result.ride && isCancelledRide(result.ride)) {
        exitCancelled();
        return;
      }
      Alert.alert(
        'Đồng bộ máy chủ',
        'Chưa cập nhật được trạng thái chuyến. Kiểm tra mã PIN và thử lại.',
      );
    } catch (e) {
      const message =
        e instanceof Error
          ? e.message
          : 'Mã PIN chưa khớp, vui lòng kiểm tra lại với khách';
      setOtpError(message);
      Alert.alert('Mã PIN', message);
    } finally {
      setBusy(false);
    }
  };

  if (!trip) {
    return (
      <View style={styles.center}>
        {loading ? (
          <ActivityIndicator color={BRAND.tealDark} size="large" />
        ) : (
          <Text style={styles.error}>Không tìm thấy chuyến</Text>
        )}
      </View>
    );
  }

  return (
    <>
      <ActiveTripFlow
        trip={trip}
        phase={phase}
        forcePinSheet={phase === 'AT_PICKUP'}
        busy={busy}
        callbacks={{
          onConfirmArrival,
          onStartTrip,
          onSlideEndTrip: async () => {
            if (mockMode || demoTrip) {
              setBusy(true);
              try {
                advanceDemo('COLLECT_PAYMENT');
              } finally {
                setBusy(false);
              }
              return;
            }
            if (!ride) return;
            if (guardCancelled(ride)) return;
            setBusy(true);
            try {
              const result = await completeTripTransition(
                api.rides,
                ride.id,
                resolveExpectedPin(ride.otpCode),
              );
              if (result.kind === 'cancelled') {
                exitCancelled();
                return;
              }
              if (result.kind === 'ok' && result.ride) {
                applyRide(result.ride, 'COLLECT_PAYMENT');
                return;
              }
              if (
                result.ride &&
                normalizeRideStatus(result.ride.status) === 'completed'
              ) {
                applyRide(result.ride, 'COLLECT_PAYMENT');
                return;
              }
              if (result.ride && isCancelledRide(result.ride)) {
                exitCancelled();
                return;
              }
              Alert.alert(
                'Không kết thúc được',
                'Máy chủ chưa ghi nhận hoàn thành. Thử lại.',
              );
            } catch (e) {
              Alert.alert(
                'Lỗi',
                e instanceof Error ? e.message : 'Không kết thúc được',
              );
            } finally {
              setBusy(false);
            }
          },
          onConfirmCashReceived: async () => {
            setBusy(true);
            try {
              if (!(mockMode || demoTrip) && ride) {
                if (guardCancelled(ride)) return;
                const { confirmCashReceivedTransition } = await import(
                  '../../src/features/trip/utils/confirmCashReceived'
                );
                const { ride: paid, softFail } =
                  await confirmCashReceivedTransition(api.rides, ride.id);
                if (paid) {
                  if (isCancelledRide(paid)) {
                    exitCancelled();
                    return;
                  }
                  setRide(paid);
                }
                if (softFail) {
                  Alert.alert(
                    'Đồng bộ máy chủ',
                    'Chưa ghi nhận xác nhận tiền mặt. Khách có thể chưa mở được màn đánh giá — thử lại nếu cần.',
                  );
                }
              }
              advanceDemo('TRIP_COMPLETE');
            } finally {
              setBusy(false);
            }
          },
          onSubmitRatingAndNextTrip: async (payload) => {
            // Không set busy / IDLE_SEARCHING — tránh spinner kẹt overlay
            if (
              !(mockMode || demoTrip) &&
              ride &&
              payload.rating >= 1 &&
              !ride.driverRatedAt
            ) {
              try {
                await api.rides.rate(ride.id, {
                  stars: payload.rating,
                  tags: payload.tags,
                  note: payload.tags.length
                    ? payload.tags.join(', ')
                    : undefined,
                  direction: 'driver_to_rider',
                });
              } catch {
                /* soft-fail: vẫn cho tìm chuyến tiếp */
              }
            }
            finishAndGoHome();
          },
          onCancelTrip: async () => {
            Alert.alert('Hủy chuyến?', 'Bạn có chắc muốn hủy chuyến này?', [
              { text: 'Không', style: 'cancel' },
              {
                text: 'Hủy chuyến',
                style: 'destructive',
                onPress: () => {
                  if (mockMode || demoTrip) {
                    finishAndGoHome();
                    return;
                  }
                  void runTransition('cancel');
                },
              },
            ]);
          },
          onOpenNavigation: () => {},
          onOpenChat: () => setChatOpen(true),
          onOpenMenu: () => {
            Alert.alert(
              'Chuyến đang hoạt động',
              'Hoàn tất chuyến hoặc Hủy chuyến hợp lệ trước khi mở menu.',
            );
          },
          onOpenSafety: () => {
            Alert.alert('An toàn', `Gọi hỗ trợ khẩn cấp: ${BRAND.hotline}`, [
              { text: 'Đóng', style: 'cancel' },
              {
                text: 'Gọi ngay',
                onPress: () => void Linking.openURL(`tel:${BRAND.hotline}`),
              },
            ]);
          },
        }}
      />

      <TripChatModal
        visible={chatOpen}
        customerName={trip.customerName}
        messages={chat.messages}
        loading={chat.loading}
        sending={chat.sending}
        onSend={chat.send}
        onClose={() => setChatOpen(false)}
      />

      <OtpModal
        visible={otpOpen}
        mode="input"
        title="Xác thực mã PIN lên xe"
        subtitle="Nhập mã PIN 4 số khách đọc để bắt đầu chuyến"
        confirmLabel="Bắt đầu chuyến"
        error={otpError}
        loading={busy}
        onClose={() => setOtpOpen(false)}
        onConfirm={(code) => void runTransition('start', code)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  error: { color: BRAND.danger, fontWeight: '600' },
});

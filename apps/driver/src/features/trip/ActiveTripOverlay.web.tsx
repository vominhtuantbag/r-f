import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Alert, Linking, StyleSheet, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { subscribeRideStatus } from '@ridefood/supabase';
import { normalizeRideStatus } from '@ridefood/types';
import { useApi } from '../../providers/AppProviders';
import { BRAND } from '../../theme/brand';
import {
  isCancelledRide,
  RIDER_CANCELLED_ALERT,
  shouldAlertRiderCancelled,
} from '../../lib/rideTrip';
import { ActiveTripFlow } from './ActiveTripFlow';
import {
  clearActiveTripSession,
  isMockTripId,
  setActiveTripSession,
  setActiveTripSessionPhase,
} from './activeTripSession';
import { TripChatModal } from './components/TripChatModal';
import { useActiveDriverRideSessionOptional } from './context/ActiveDriverRideSessionContext';
import { useBlockLeaveActiveRide } from './hooks/useBlockLeaveActiveRide';
import { useDriverTripChat } from './hooks/useDriverTripChat';
import { useDriverTripLocationHeartbeat } from './hooks/useDriverTripLocationHeartbeat';
import type { ActiveTripData, ActiveTripPhase } from './types';
import { completeTripTransition } from './utils/completeTripTransition';
import { resolveExpectedPin } from './utils/pin';
import { startTripTransition } from './utils/startTripTransition';

interface ActiveTripOverlayProps {
  trip: ActiveTripData;
  visible: boolean;
  initialPhase?: ActiveTripPhase;
  onClose: () => void;
  /** Đồng bộ phase lên parent (tránh reset về ARRIVING). */
  onPhaseChange?: (phase: ActiveTripPhase) => void;
}

function notifyDriver(title: string, message: string): void {
  if (typeof window !== 'undefined') {
    window.alert(`${title}\n\n${message}`);
    return;
  }
  Alert.alert(title, message);
}

const POLL_MS = 3_000;

/**
 * Web: portal vào document.body + fixed 100vh.
 * PIN stage sticky — không bị reset về ARRIVING khi start.
 */
export function ActiveTripOverlay({
  trip,
  visible,
  initialPhase = 'ARRIVING_PICKUP',
  onClose,
  onPhaseChange,
}: ActiveTripOverlayProps) {
  const router = useRouter();
  const { api } = useApi();
  const driverSession = useActiveDriverRideSessionOptional();
  const [phase, setPhase] = useState<ActiveTripPhase>(initialPhase);
  const [pinStage, setPinStage] = useState(initialPhase === 'AT_PICKUP');
  const [busy, setBusy] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const exitingRef = useRef(false);
  const live = !isMockTripId(trip.rideId);
  const chat = useDriverTripChat(visible ? trip.rideId : null, {
    open: chatOpen,
    live,
  });

  useDriverTripLocationHeartbeat(
    visible &&
      (phase === 'ARRIVING_PICKUP' ||
        phase === 'AT_PICKUP' ||
        phase === 'ON_TRIP'),
  );

  const unsettled =
    visible &&
    phase !== 'TRIP_COMPLETE' &&
    phase !== 'IDLE_SEARCHING';
  useBlockLeaveActiveRide(unsettled);

  const exitCancelled = useCallback(() => {
    if (exitingRef.current) return;
    exitingRef.current = true;
    setBusy(false);
    clearActiveTripSession();
    driverSession?.clearActiveRide();
    driverSession?.ackCancelledRide();
    if (shouldAlertRiderCancelled(trip.rideId)) {
      notifyDriver(RIDER_CANCELLED_ALERT.title, RIDER_CANCELLED_ALERT.message);
    }
    onClose();
  }, [driverSession, onClose, trip.rideId]);

  const advance = useCallback(
    (next: ActiveTripPhase) => {
      setPhase(next);
      if (next === 'AT_PICKUP') setPinStage(true);
      else if (
        next === 'ON_TRIP' ||
        next === 'COLLECT_PAYMENT' ||
        next === 'TRIP_COMPLETE' ||
        next === 'IDLE_SEARCHING'
      ) {
        setPinStage(false);
      }
      setActiveTripSessionPhase(next);
      onPhaseChange?.(next);
    },
    [onPhaseChange],
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!visible) return;
    exitingRef.current = false;
    setPhase(initialPhase);
    setPinStage(initialPhase === 'AT_PICKUP');
    setActiveTripSession(trip, initialPhase);
    setBusy(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cố ý bỏ `trip`
  }, [visible, trip.rideId, initialPhase]);

  useEffect(() => {
    if (!visible) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [visible]);

  useEffect(() => {
    if (!visible || !live) return;
    let alive = true;
    const rideId = trip.rideId;

    const check = async () => {
      try {
        const res = await api.rides.get(rideId);
        if (!alive || exitingRef.current) return;
        if (isCancelledRide(res.data)) {
          exitCancelled();
        }
      } catch {
        /* keep */
      }
    };

    const sub = subscribeRideStatus(rideId, ({ status }) => {
      if (normalizeRideStatus(status) === 'cancelled') {
        exitCancelled();
      }
    });
    const poll = setInterval(() => {
      void check();
    }, POLL_MS);

    return () => {
      alive = false;
      void sub.unsubscribe();
      clearInterval(poll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- theo rideId/visible; tránh re-subscribe thrash
  }, [api.rides, live, trip.rideId, visible]);

  if (!visible || !mounted) return null;

  const flow = (
    <View style={styles.root}>
      <ActiveTripFlow
        trip={trip}
        phase={phase}
        forcePinSheet={
          pinStage &&
          phase !== 'ON_TRIP' &&
          phase !== 'COLLECT_PAYMENT' &&
          phase !== 'TRIP_COMPLETE'
        }
        busy={busy}
        callbacks={{
          onConfirmArrival: async () => {
            setBusy(true);
            try {
              if (live) {
                const arrived = await api.rides.transition(trip.rideId, {
                  action: 'arrive',
                });
                if (isCancelledRide(arrived.data)) {
                  exitCancelled();
                  return;
                }
                driverSession?.setActiveRide(arrived.data);
              }
              setPinStage(true);
              advance('AT_PICKUP');
            } catch {
              try {
                const check = await api.rides.get(trip.rideId);
                if (isCancelledRide(check.data)) {
                  exitCancelled();
                  return;
                }
              } catch {
                /* ignore */
              }
              setPinStage(true);
              advance('AT_PICKUP');
            } finally {
              setBusy(false);
            }
          },
          onStartTrip: async (otp) => {
            setBusy(true);
            try {
              if (live) {
                const result = await startTripTransition(
                  api.rides,
                  trip.rideId,
                  otp,
                );
                if (result.kind === 'cancelled') {
                  exitCancelled();
                  return;
                }
                if (result.kind === 'ok' && result.ride) {
                  driverSession?.setActiveRide(result.ride);
                  setPinStage(false);
                  advance('ON_TRIP');
                  return;
                }
                if (
                  result.ride &&
                  normalizeRideStatus(result.ride.status) === 'in_progress'
                ) {
                  driverSession?.setActiveRide(result.ride);
                  setPinStage(false);
                  advance('ON_TRIP');
                  return;
                }
                Alert.alert(
                  'Đồng bộ máy chủ',
                  'Chưa cập nhật được trạng thái chuyến. Kiểm tra mã PIN và thử lại.',
                );
                return;
              }
              setPinStage(false);
              advance('ON_TRIP');
            } catch (e) {
              Alert.alert(
                'Mã PIN',
                e instanceof Error
                  ? e.message
                  : 'Mã PIN chưa khớp, vui lòng kiểm tra lại với khách',
              );
            } finally {
              setBusy(false);
            }
          },
          onSlideEndTrip: async () => {
            setBusy(true);
            try {
              if (live) {
                const result = await completeTripTransition(
                  api.rides,
                  trip.rideId,
                  resolveExpectedPin(trip.otpCode),
                );
                if (result.kind === 'cancelled') {
                  exitCancelled();
                  return;
                }
                if (result.kind === 'ok' && result.ride) {
                  driverSession?.setActiveRide(result.ride);
                  advance('COLLECT_PAYMENT');
                  return;
                }
                if (
                  result.ride &&
                  normalizeRideStatus(result.ride.status) === 'completed'
                ) {
                  driverSession?.setActiveRide(result.ride);
                  advance('COLLECT_PAYMENT');
                  return;
                }
                Alert.alert(
                  'Không kết thúc được',
                  'Máy chủ chưa ghi nhận hoàn thành. Thử lại.',
                );
                return;
              }
              advance('COLLECT_PAYMENT');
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
              if (!isMockTripId(trip.rideId)) {
                const { confirmCashReceivedTransition } = await import(
                  './utils/confirmCashReceived'
                );
                const { softFail } = await confirmCashReceivedTransition(
                  api.rides,
                  trip.rideId,
                );
                if (softFail) {
                  Alert.alert(
                    'Đồng bộ máy chủ',
                    'Chưa ghi nhận xác nhận tiền mặt. Khách có thể chưa mở được màn đánh giá — thử lại nếu cần.',
                  );
                }
              }
              advance('TRIP_COMPLETE');
            } finally {
              setBusy(false);
            }
          },
          onSubmitRatingAndNextTrip: async (payload) => {
            setBusy(false);
            if (!isMockTripId(trip.rideId) && payload.rating >= 1) {
              try {
                await api.rides.rate(trip.rideId, {
                  stars: payload.rating,
                  tags: payload.tags,
                  note: payload.tags.length
                    ? payload.tags.join(', ')
                    : undefined,
                  direction: 'driver_to_rider',
                });
              } catch {
                /* soft-fail: vẫn đóng & tìm chuyến tiếp */
              }
            }
            clearActiveTripSession();
            driverSession?.clearActiveRide();
            onClose();
          },
          onCancelTrip: async () => {
            Alert.alert('Hủy chuyến?', 'Bạn có chắc muốn hủy chuyến này?', [
              { text: 'Không', style: 'cancel' },
              {
                text: 'Hủy chuyến',
                style: 'destructive',
                onPress: () => {
                  void (async () => {
                    setBusy(true);
                    try {
                      if (live) {
                        await api.rides.transition(trip.rideId, {
                          action: 'cancel',
                        });
                      }
                    } catch {
                      /* vẫn đóng */
                    } finally {
                      setBusy(false);
                      clearActiveTripSession();
                      driverSession?.clearActiveRide();
                      onClose();
                    }
                  })();
                },
              },
            ]);
          },
          onOpenNavigation: () => {},
          onOpenChat: () => setChatOpen(true),
          onOpenMenu: () => {
            if (
              phase !== 'TRIP_COMPLETE' &&
              phase !== 'IDLE_SEARCHING'
            ) {
              Alert.alert(
                'Chuyến đang hoạt động',
                'Hoàn tất chuyến hoặc Hủy chuyến hợp lệ trước khi mở menu.',
              );
              return;
            }
            onClose();
            router.push('/(tabs)/profile' as Href);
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
    </View>
  );

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Chuyến đang chạy"
      data-testid="active-trip-overlay"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2147483000,
        width: '100vw',
        height: '100vh',
        backgroundColor: '#F1F5F9',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        pointerEvents: 'auto',
      }}
    >
      <div
        style={{
          flex: 1,
          minHeight: 0,
          width: '100%',
          height: '100%',
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          pointerEvents: 'auto',
        }}
      >
        {flow}
      </div>
    </div>,
    document.body,
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: '#F1F5F9',
  },
});

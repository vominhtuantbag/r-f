import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BRAND } from '../../../theme/brand';
import type { ActiveTripData } from '../types';
import { formatEtaLabel, paymentMethodLabel } from '../formatTrip';
import { resolveExpectedPin } from '../utils/pin';
import { PickupPinVerifyBlock } from './PickupPinVerifyBlock';
import { TripStepper } from './TripStepper';
import { WebSafeButton } from './WebSafeButton';

interface PickupSheetProps {
  trip: ActiveTripData;
  busy?: boolean;
  bottomInset: number;
  /** Mở sẵn bước PIN (khi phase đã là AT_PICKUP). */
  initialShowPin?: boolean;
  onNavigate: () => void;
  onChat: () => void;
  onCallRider?: () => void;
  onConfirmArrival: () => void | Promise<void>;
  onStartTrip: (otp: string) => void | Promise<void>;
  onCancel: () => void;
}

/**
 * Sheet đón khách — 2 bước trên CÙNG sheet (không phụ thuộc phase parent):
 * 1) Đã đến điểm đón
 * 2) PIN + Bắt đầu chuyến (khóa đến khi khớp PIN)
 */
export function PickupSheet({
  trip,
  busy,
  bottomInset,
  initialShowPin = false,
  onNavigate,
  onChat,
  onCallRider,
  onConfirmArrival,
  onStartTrip,
  onCancel,
}: PickupSheetProps) {
  const [showPin, setShowPin] = useState(initialShowPin);
  const expectedPin = resolveExpectedPin(trip.otpCode);
  const [pinOk, setPinOk] = useState(false);
  const [startPin, setStartPin] = useState(expectedPin);

  useEffect(() => {
    if (initialShowPin) setShowPin(true);
  }, [initialShowPin]);

  const eta = formatEtaLabel(trip.etaMinutes);
  const nearHint =
    trip.etaMinutes != null && trip.etaMinutes <= 1
      ? 'Chưa tới 1 phút nữa đến điểm đón khách'
      : `Còn khoảng ${eta} đến điểm đón khách`;

  const handleArrive = () => {
    // Hiện PIN ngay lập tức — không chờ API / phase parent
    setShowPin(true);
    void onConfirmArrival();
  };

  const canStart = pinOk && !busy;

  return (
    <View
      style={[styles.sheet, { paddingBottom: Math.max(bottomInset, 14) }]}
      testID="pickup-sheet"
    >
      <TripStepper phase={showPin ? 'AT_PICKUP' : 'ARRIVING_PICKUP'} />

      {!showPin ? (
        <>
          <View style={styles.etaRow}>
            <View style={styles.etaLeft}>
              <Text style={styles.etaBig}>{eta}</Text>
              <Text style={styles.etaSub}>{nearHint}</Text>
            </View>
            <Pressable style={styles.navBtn} onPress={onNavigate}>
              <Ionicons name="navigate" size={16} color="#fff" />
              <Text style={styles.navLabel}>Dẫn đường</Text>
            </Pressable>
          </View>

          <View style={styles.customerRow}>
            <View style={styles.avatar}>
              <Ionicons name="person" size={22} color={BRAND.tealDark} />
            </View>
            <View style={styles.customerMid}>
              <Text style={styles.customerName}>{trip.customerName}</Text>
              <Text style={styles.paySub}>{paymentMethodLabel(trip.paymentMethod)}</Text>
            </View>
            <Pressable style={styles.chatBtn} onPress={onChat} accessibilityLabel="Nhắn tin">
              <Ionicons name="chatbubble" size={18} color={BRAND.tealDark} />
            </Pressable>
          </View>

          <Text style={styles.sectionLabel}>ĐIỂM ĐÓN KHÁCH</Text>
          <View style={styles.addrRow}>
            <View style={styles.pickupDot} />
            <Text style={styles.addr}>{trip.pickupAddress}</Text>
          </View>

          <WebSafeButton
            label="Đã đến điểm đón"
            testID="btn-da-den-diem-don"
            busy={busy}
            onPress={handleArrive}
          />
          <Text style={styles.helper}>
            Sau khi xác nhận, bạn sẽ nhập mã PIN 4 số để bắt đầu chuyến.
          </Text>
        </>
      ) : (
        <>
          <View style={styles.banner}>
            <Ionicons name="location" size={18} color={BRAND.tealDark} />
            <Text style={styles.bannerText}>
              Bạn đã đến điểm đón — nhập mã PIN để bắt đầu chuyến
            </Text>
          </View>

          <View style={styles.customerRow}>
            <View style={styles.avatar}>
              <Ionicons name="person" size={22} color={BRAND.tealDark} />
            </View>
            <View style={styles.customerMid}>
              <Text style={styles.customerName}>{trip.customerName}</Text>
              <Text style={styles.paySub}>{paymentMethodLabel(trip.paymentMethod)}</Text>
            </View>
            {onCallRider ? (
              <Pressable
                style={styles.chatBtn}
                onPress={onCallRider}
                accessibilityLabel="Gọi khách"
              >
                <Ionicons name="call" size={18} color={BRAND.tealDark} />
              </Pressable>
            ) : null}
            <Pressable style={styles.chatBtn} onPress={onChat} accessibilityLabel="Nhắn tin">
              <Ionicons name="chatbubble" size={18} color={BRAND.tealDark} />
            </Pressable>
            <Pressable style={styles.navIcon} onPress={onNavigate}>
              <Ionicons name="navigate" size={16} color="#fff" />
            </Pressable>
          </View>

          <Text style={styles.sectionLabel}>ĐIỂM ĐÓN KHÁCH</Text>
          <View style={styles.addrRow}>
            <View style={styles.pickupDot} />
            <Text style={styles.addr}>{trip.pickupAddress}</Text>
          </View>

          {/* Luôn bắt buộc PIN — không ẩn theo otpRequired=false từ server */}
          <PickupPinVerifyBlock
            expectedPin={expectedPin}
            enabled
            riderPhone={trip.riderPhone}
            verified={pinOk}
            onVerifiedChange={(ok, pin) => {
              setPinOk(ok);
              if (ok && pin) setStartPin(pin);
            }}
            allowSkip
            onSkipConfirmed={(pin) => {
              setPinOk(true);
              setStartPin(pin);
            }}
          />

          <WebSafeButton
            label={busy ? 'Đang bắt đầu…' : 'Bắt đầu chuyến'}
            testID="btn-bat-dau-chuyen"
            busy={busy}
            disabled={!canStart}
            variant={canStart ? 'primary' : 'muted'}
            onPress={() => void onStartTrip(startPin)}
          />
          {!pinOk ? (
            <Text style={styles.lockHint}>
              Nhập đúng mã PIN 4 số (hoặc bỏ qua có xác nhận) để mở khóa bắt đầu chuyến
            </Text>
          ) : (
            <Text style={styles.okHint}>Đã xác thực — có thể bắt đầu chuyến</Text>
          )}
        </>
      )}

      <Pressable onPress={onCancel} style={styles.cancelBtn}>
        <Text style={styles.cancelLabel}>Hủy chuyến</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 16,
    minHeight: 280,
    ...Platform.select({
      web: {
        boxShadow: '0 -10px 32px rgba(15,23,42,0.14)',
      } as object,
      ios: {
        shadowColor: '#0F172A',
        shadowOpacity: 0.12,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: -4 },
      },
      android: { elevation: 16 },
      default: {},
    }),
  },
  etaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  etaLeft: { flex: 1 },
  etaBig: {
    fontSize: 28,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.5,
  },
  etaSub: {
    marginTop: 2,
    fontSize: 13,
    color: '#64748B',
    fontWeight: '500',
  },
  navBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: BRAND.tealDark,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  navLabel: { color: '#fff', fontWeight: '800', fontSize: 13 },
  navIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: BRAND.tealDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#EBF9FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  customerMid: { flex: 1, minWidth: 0 },
  customerName: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  paySub: { marginTop: 2, fontSize: 13, color: '#64748B', fontWeight: '500' },
  chatBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#EBF9FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#94A3B8',
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  addrRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 14,
  },
  pickupDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: BRAND.tealDark,
    marginTop: 3,
  },
  addr: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    lineHeight: 20,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EBF9FA',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#BCEBF0',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
  },
  bannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: BRAND.tealDark,
  },
  helper: {
    marginTop: 8,
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    fontWeight: '500',
    lineHeight: 17,
  },
  lockHint: {
    marginTop: 8,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  okHint: {
    marginTop: 8,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
    color: BRAND.tealDark,
  },
  cancelBtn: {
    marginTop: 14,
    alignItems: 'center',
    paddingVertical: 8,
  },
  cancelLabel: {
    color: '#EF4444',
    fontWeight: '700',
    fontSize: 14,
  },
});

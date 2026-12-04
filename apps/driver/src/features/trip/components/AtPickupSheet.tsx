import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BRAND } from '../../../theme/brand';
import type { ActiveTripData } from '../types';
import { resolveExpectedPin } from '../utils/pin';
import { paymentMethodLabel } from '../formatTrip';
import { PickupPinVerifyBlock } from './PickupPinVerifyBlock';
import { TripStepper } from './TripStepper';
import { WebSafeButton } from './WebSafeButton';

interface AtPickupSheetProps {
  trip: ActiveTripData;
  busy?: boolean;
  bottomInset: number;
  onNavigate: () => void;
  onChat: () => void;
  onCallRider?: () => void;
  onStartTrip: (otp: string) => void;
  onCancel: () => void;
}

/**
 * Sheet khi tài xế đã đến điểm đón (`driver_arrived`):
 * khối PIN ngay trên nút **Bắt đầu chuyến**.
 */
export function AtPickupSheet({
  trip,
  busy,
  bottomInset,
  onNavigate,
  onChat,
  onCallRider,
  onStartTrip,
  onCancel,
}: AtPickupSheetProps) {
  // Luôn bắt buộc PIN trên Driver (khớp Rider 4829 fallback); bỏ qua chỉ qua confirm
  const pinRequired = true;
  const expectedPin = resolveExpectedPin(trip.otpCode);
  const [pinOk, setPinOk] = useState(false);
  const [startPin, setStartPin] = useState(expectedPin);

  const canStart = pinOk && !busy;

  return (
    <View style={[styles.sheet, { paddingBottom: Math.max(bottomInset, 14) }]}>
      <TripStepper phase="AT_PICKUP" />

      <View style={styles.banner}>
        <Ionicons name="location" size={18} color={BRAND.tealDark} />
        <Text style={styles.bannerText}>Bạn đã đến điểm đón — chờ khách lên xe</Text>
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
          <Pressable style={styles.iconBtn} onPress={onCallRider} accessibilityLabel="Gọi khách">
            <Ionicons name="call" size={18} color={BRAND.tealDark} />
          </Pressable>
        ) : null}
        <Pressable style={styles.iconBtn} onPress={onChat} accessibilityLabel="Nhắn tin">
          <Ionicons name="chatbubble" size={18} color={BRAND.tealDark} />
        </Pressable>
        <Pressable style={styles.navBtn} onPress={onNavigate}>
          <Ionicons name="navigate" size={16} color="#fff" />
        </Pressable>
      </View>

      <Text style={styles.sectionLabel}>ĐIỂM ĐÓN KHÁCH</Text>
      <View style={styles.addrRow}>
        <View style={styles.pickupDot} />
        <Text style={styles.addr}>{trip.pickupAddress}</Text>
      </View>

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
        onSkipConfirmed={(pin) => setStartPin(pin)}
      />

      <WebSafeButton
        label={busy ? 'Đang bắt đầu…' : 'Bắt đầu chuyến'}
        testID="btn-bat-dau-chuyen"
        busy={busy}
        disabled={!canStart}
        variant={canStart ? 'primary' : 'muted'}
        onPress={() => onStartTrip(startPin)}
      />
      {!pinOk && pinRequired ? (
        <Text style={styles.lockHint}>
          Nhập đúng mã PIN 4 số để mở khóa nút bắt đầu chuyến
        </Text>
      ) : null}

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
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#EBF9FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  navBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: BRAND.tealDark,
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
  lockHint: {
    marginTop: 8,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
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

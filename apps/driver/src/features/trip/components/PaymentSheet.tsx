import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BRAND } from '../../../theme/brand';
import type { ActiveTripData } from '../types';
import { formatTripKm, formatTripMoney } from '../formatTrip';
import { TripStepper } from './TripStepper';

interface PaymentSheetProps {
  trip: ActiveTripData;
  busy?: boolean;
  bottomInset: number;
  onConfirmCash: () => void;
  onReportIssue: () => void;
}

export function PaymentSheet({
  trip,
  busy,
  bottomInset,
  onConfirmCash,
  onReportIssue,
}: PaymentSheetProps) {
  return (
    <View style={[styles.sheet, { paddingBottom: Math.max(bottomInset, 14) }]}>
      <TripStepper phase="COLLECT_PAYMENT" />

      <View style={styles.header}>
        <View style={styles.moneyBadge}>
          <Ionicons name="cash" size={26} color="#fff" />
        </View>
        <Text style={styles.collectLabel}>
          Thu tiền mặt từ {trip.customerFirstName}
        </Text>
        <Text style={styles.amount}>{formatTripMoney(trip.fareMinor)}</Text>
      </View>

      <View style={styles.breakdown}>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Giá mở cửa</Text>
          <Text style={styles.rowValue}>{formatTripMoney(trip.baseFareMinor)}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>
            Quãng đường · {formatTripKm(trip.distanceMeters)}
          </Text>
          <Text style={styles.rowValue}>
            {formatTripMoney(trip.distanceFareMinor)}
          </Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.row}>
          <Text style={styles.totalLabel}>Tổng cộng</Text>
          <Text style={styles.totalValue}>{formatTripMoney(trip.fareMinor)}</Text>
        </View>
      </View>

      <Pressable
        style={[styles.primaryBtn, busy ? styles.disabled : null]}
        disabled={busy}
        onPress={onConfirmCash}
      >
        {busy ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <>
            <Text style={styles.primaryLabel}>Đã nhận tiền mặt</Text>
            <Ionicons name="checkmark" size={20} color="#fff" />
          </>
        )}
      </Pressable>

      <Pressable onPress={onReportIssue} style={styles.issueBtn}>
        <Text style={styles.issueLabel}>Báo cáo sự cố thanh toán</Text>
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
  },
  header: {
    alignItems: 'center',
    marginBottom: 16,
  },
  moneyBadge: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: BRAND.tealDark,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  collectLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 6,
  },
  amount: {
    fontSize: 34,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.8,
  },
  breakdown: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    marginBottom: 16,
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  rowLabel: { fontSize: 14, color: '#64748B', fontWeight: '500' },
  rowValue: { fontSize: 14, color: '#0F172A', fontWeight: '700' },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E2E8F0',
    marginVertical: 2,
  },
  totalLabel: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  totalValue: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  primaryBtn: {
    height: 52,
    borderRadius: 14,
    backgroundColor: BRAND.tealDark,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryLabel: { color: '#fff', fontWeight: '800', fontSize: 16 },
  disabled: { opacity: 0.65 },
  issueBtn: {
    marginTop: 14,
    alignItems: 'center',
    paddingVertical: 6,
  },
  issueLabel: {
    color: '#64748B',
    fontWeight: '600',
    fontSize: 13,
  },
});

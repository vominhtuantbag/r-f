import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BRAND } from '../../../theme/brand';
import type { ActiveTripData } from '../types';
import {
  formatEtaLabel,
  formatTripKm,
  formatTripMoney,
  paymentMethodLabel,
} from '../formatTrip';
import { SlideToConfirm } from './SlideToConfirm';
import { TripStepper } from './TripStepper';

interface OnTripSheetProps {
  trip: ActiveTripData;
  busy?: boolean;
  bottomInset: number;
  onNavigate: () => void;
  onChat: () => void;
  onEndTrip: () => void;
}

export function OnTripSheet({
  trip,
  busy,
  bottomInset,
  onNavigate,
  onChat,
  onEndTrip,
}: OnTripSheetProps) {
  const eta = formatEtaLabel(trip.etaMinutes);
  const arriveHint =
    trip.etaMinutes != null
      ? `còn lại · dự kiến đến sau ${eta}`
      : 'còn lại · đang cập nhật';

  return (
    <View style={[styles.sheet, { paddingBottom: Math.max(bottomInset, 14) }]}>
      <TripStepper phase="ON_TRIP" />

      <View style={styles.etaRow}>
        <View style={styles.etaLeft}>
          <Text style={styles.etaBig}>{eta}</Text>
          <Text style={styles.etaSub}>{arriveHint}</Text>
        </View>
        <Pressable style={styles.navBtn} onPress={onNavigate}>
          <Ionicons name="navigate" size={16} color="#fff" />
          <Text style={styles.navLabel}>Dẫn đường</Text>
        </Pressable>
      </View>

      <View style={styles.metaBar}>
        <Text style={styles.metaText} numberOfLines={1}>
          {trip.code}
        </Text>
        <Text style={styles.metaText}>{formatTripKm(trip.distanceMeters)}</Text>
        <Text style={styles.metaText} numberOfLines={1}>
          {trip.dropoffAddress.split(',')[0]}
        </Text>
      </View>

      <Text style={styles.sectionLabel}>ĐIỂM TRẢ KHÁCH</Text>
      <View style={styles.addrRow}>
        <View style={styles.dropMarker} />
        <Text style={styles.addr}>{trip.dropoffAddress}</Text>
      </View>

      <View style={styles.cards}>
        <View style={styles.card}>
          <Text style={styles.cardLabel}>CƯỚC PHÍ</Text>
          <Text style={styles.cardValue}>{formatTripMoney(trip.fareMinor)}</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.cardLabel}>THANH TOÁN</Text>
          <View style={styles.payRow}>
            <Ionicons name="cash-outline" size={18} color={BRAND.tealDark} />
            <Text style={styles.cardValueSm}>
              {paymentMethodLabel(trip.paymentMethod)}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.customerRow}>
        <View style={styles.avatar}>
          <Ionicons name="person" size={20} color={BRAND.tealDark} />
        </View>
        <View style={styles.customerMid}>
          <Text style={styles.customerName}>{trip.customerName}</Text>
          <Text style={styles.paySub}>{paymentMethodLabel(trip.paymentMethod)}</Text>
        </View>
        <Pressable style={styles.chatBtn} onPress={onChat}>
          <Ionicons name="chatbubble" size={18} color={BRAND.tealDark} />
        </Pressable>
      </View>

      <SlideToConfirm
        label="Trượt để kết thúc chuyến"
        busy={busy}
        onConfirm={onEndTrip}
      />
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
  etaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 10,
  },
  etaLeft: { flex: 1 },
  etaBig: {
    fontSize: 28,
    fontWeight: '800',
    color: '#0F172A',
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
  metaBar: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
    paddingVertical: 6,
  },
  metaText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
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
  dropMarker: {
    width: 12,
    height: 12,
    borderRadius: 3,
    backgroundColor: '#F97316',
    marginTop: 3,
  },
  addr: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    lineHeight: 20,
  },
  cards: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  card: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
  },
  cardLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#94A3B8',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  cardValue: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  cardValueSm: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  payRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: BRAND.tealSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customerMid: { flex: 1 },
  customerName: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  paySub: { marginTop: 2, fontSize: 12, color: '#64748B' },
  chatBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: BRAND.tealSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

import React from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BRAND } from '../../../theme/brand';
import { formatHomeEarnings, formatHomeRating } from '../formatHome';
import type { IncomingFoodOrder } from '../incomingTypes';

interface FoodOrderCardProps {
  item: IncomingFoodOrder;
  busy?: boolean;
  onDecline: () => void;
  onAccept: () => void;
}

function formatKm(km: number): string {
  return `${km.toFixed(1).replace('.', ',')} km`;
}

export function FoodOrderCard({ item, busy, onDecline, onAccept }: FoodOrderCardProps) {
  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.badge}>
          <Ionicons name="restaurant" size={18} color={BRAND.tealDark} />
        </View>
        <View style={styles.topMid}>
          <Text style={styles.name} numberOfLines={1}>
            {item.restaurantName}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            ★ {formatHomeRating(item.rating)} · {formatKm(item.distanceKm)} · {item.etaMinutes} phút
          </Text>
        </View>
        <View style={styles.payoutCol}>
          <Text style={styles.payout}>{formatHomeEarnings(item.payoutMinor)}</Text>
          <Text style={styles.payoutCaption}>tiền công</Text>
        </View>
      </View>

      <View style={styles.pills}>
        <View style={styles.pillTeal}>
          <Ionicons name="bag-handle-outline" size={13} color={BRAND.tealDark} />
          <Text style={styles.pillTealText}>{item.itemCount} món</Text>
        </View>
        <View style={styles.pillGray}>
          <Text style={styles.pillGrayText}>{item.orderCode}</Text>
        </View>
      </View>

      <View style={styles.detailBlock}>
        <View style={styles.detailRow}>
          <Ionicons name="storefront-outline" size={16} color={BRAND.tealDark} />
          <View style={styles.detailText}>
            <Text style={styles.detailLabel}>Lấy đơn</Text>
            <Text style={styles.detailValue} numberOfLines={2}>
              {item.pickupLabel}
            </Text>
          </View>
        </View>
        <View style={styles.detailRow}>
          <Ionicons name="location" size={16} color="#EF4444" />
          <View style={styles.detailText}>
            <Text style={styles.detailLabel}>Giao đến</Text>
            <Text style={styles.detailValue} numberOfLines={2}>
              {item.dropoffAddress}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.actions}>
        <Pressable
          style={styles.declineBtn}
          onPress={onDecline}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Từ chối"
        >
          <Text style={styles.declineLabel}>Từ chối</Text>
        </Pressable>
        <Pressable
          style={styles.acceptBtn}
          onPress={onAccept}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Nhận đơn"
        >
          {busy ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.acceptLabel}>Nhận đơn</Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOpacity: 0.06,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 2 },
      },
      android: { elevation: 2 },
      web: { boxShadow: '0 4px 12px rgba(15,23,42,0.06)' } as object,
      default: {},
    }),
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  badge: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: BRAND.tealSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topMid: { flex: 1, minWidth: 0 },
  name: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  meta: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
  },
  payoutCol: { alignItems: 'flex-end' },
  payout: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  payoutCaption: {
    marginTop: 1,
    fontSize: 11,
    fontWeight: '500',
    color: '#64748B',
  },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  pillTeal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: BRAND.tealSoft,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  pillTealText: {
    fontSize: 12,
    fontWeight: '700',
    color: BRAND.tealDark,
  },
  pillGray: {
    backgroundColor: '#F1F5F9',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  pillGrayText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  detailBlock: {
    marginTop: 12,
    gap: 10,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  detailText: { flex: 1, minWidth: 0 },
  detailLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
    marginBottom: 2,
  },
  detailValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    lineHeight: 18,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  declineBtn: {
    flex: 0.35,
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  declineLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  acceptBtn: {
    flex: 0.65,
    backgroundColor: BRAND.tealDark,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
  },
  acceptLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});

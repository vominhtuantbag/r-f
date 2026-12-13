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
import type { ActiveFoodDelivery } from '../incomingTypes';

interface ActiveFoodDeliveryCardProps {
  item: ActiveFoodDelivery;
  busy?: boolean;
  onPickup: () => void;
  onComplete: () => void;
}

function statusHint(status: string): string {
  switch (status) {
    case 'accepted':
    case 'preparing':
      return 'Chờ quán xong món';
    case 'ready':
      return 'Đã xong món · Lấy tại quán';
    case 'picked_up':
      return 'Đang giao hàng';
    default:
      return 'Đơn đang xử lý';
  }
}

export function ActiveFoodDeliveryCard({
  item,
  busy,
  onPickup,
  onComplete,
}: ActiveFoodDeliveryCardProps) {
  const canPickup = item.status === 'ready';
  const canComplete = item.status === 'picked_up';

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <Ionicons name="bicycle-outline" size={18} color={BRAND.tealDark} />
        <Text style={styles.title} numberOfLines={1}>
          Đang giao · {item.orderCode}
        </Text>
      </View>
      <Text style={styles.hint}>{statusHint(item.status)}</Text>
      <Text style={styles.meta} numberOfLines={1}>
        {item.restaurantName} · {item.itemCount} món
      </Text>
      <Text style={styles.addr} numberOfLines={2}>
        Giao: {item.dropoffAddress}
      </Text>

      {canPickup ? (
        <Pressable
          style={styles.primaryBtn}
          onPress={onPickup}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Đã lấy món"
        >
          {busy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.primaryLabel}>Đã lấy món</Text>
          )}
        </Pressable>
      ) : null}

      {canComplete ? (
        <Pressable
          style={styles.primaryBtn}
          onPress={onComplete}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Hoàn thành"
        >
          {busy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.primaryLabel}>Hoàn thành</Text>
          )}
        </Pressable>
      ) : null}

      {!canPickup && !canComplete ? (
        <Text style={styles.waitNote}>Chờ quán đánh dấu Đã xong món</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: BRAND.tealSoft,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#B7E4E9',
    padding: 12,
    marginBottom: 8,
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOpacity: 0.04,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 1 },
      },
      android: { elevation: 1 },
    }),
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, fontWeight: '800', color: BRAND.tealDark, fontSize: 14 },
  hint: { marginTop: 4, fontSize: 13, fontWeight: '600', color: '#0F766E' },
  meta: { marginTop: 4, fontSize: 12, color: '#64748B' },
  addr: { marginTop: 4, fontSize: 13, color: '#334155' },
  primaryBtn: {
    marginTop: 10,
    height: 44,
    borderRadius: 12,
    backgroundColor: BRAND.tealDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryLabel: { color: '#fff', fontWeight: '800', fontSize: 15 },
  waitNote: {
    marginTop: 8,
    fontSize: 12,
    color: '#94A3B8',
    fontWeight: '600',
  },
});

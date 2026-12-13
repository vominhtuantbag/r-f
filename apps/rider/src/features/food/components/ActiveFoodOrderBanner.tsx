import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  describeFoodOrderStatus,
  type ActiveFoodOrderSummary,
} from '../hooks/useActiveFoodOrder';

const PRIMARY = '#1BA8B5';
const SOFT = '#EBF9FA';

interface ActiveFoodOrderBannerProps {
  order: ActiveFoodOrderSummary;
  onPress: () => void;
}

/** Banner Trang chủ — ẩn khi đơn đã Hoàn thành / Đã hủy. */
export function ActiveFoodOrderBanner({
  order,
  onPress,
}: ActiveFoodOrderBannerProps) {
  if (
    order.status === 'cancelled' ||
    order.status === 'delivered' ||
    order.status === 'refunded'
  ) {
    return null;
  }

  const statusLine = describeFoodOrderStatus(order);

  return (
    <Pressable
      style={styles.banner}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Xem đơn đồ ăn đang hoạt động"
    >
      <View style={styles.iconWrap}>
        <Ionicons name="restaurant" size={20} color="#FFFFFF" />
      </View>
      <View style={styles.textCol}>
        <Text style={styles.title} numberOfLines={1}>
          {statusLine} · Xem chi tiết
        </Text>
        <Text style={styles.sub} numberOfLines={1}>
          {order.restaurantName}
          {order.code ? ` · #${order.code}` : ''}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: {
    marginHorizontal: 16,
    marginTop: 10,
    marginBottom: 4,
    backgroundColor: PRIMARY,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: SOFT,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: { flex: 1, minWidth: 0 },
  title: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 13,
    lineHeight: 18,
  },
  sub: {
    marginTop: 2,
    color: 'rgba(255,255,255,0.88)',
    fontWeight: '600',
    fontSize: 12,
  },
});

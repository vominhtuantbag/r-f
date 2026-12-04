import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FOOD } from '../theme';

export interface FoodMenuHeaderProps {
  locationCaption: string;
  locationLabel: string;
  cartCount: number;
  notificationCount?: number;
  onBack?: () => void;
  onLocationPress?: () => void;
  onNotificationsPress?: () => void;
  onCartPress?: () => void;
}

export function FoodMenuHeader({
  locationCaption,
  locationLabel,
  cartCount,
  notificationCount = 0,
  onBack,
  onLocationPress,
  onNotificationsPress,
  onCartPress,
}: FoodMenuHeaderProps) {
  const insets = useSafeAreaInsets();
  const topPad = Math.max(insets.top, Platform.OS === 'web' ? 16 : 8);

  return (
    <View style={[styles.wrap, { paddingTop: topPad + 6 }]}>
      <View style={styles.row}>
        <Pressable
          onPress={onBack}
          hitSlop={10}
          style={styles.iconBtn}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <Ionicons name="chevron-back" size={24} color={FOOD.text} />
        </Pressable>

        <Pressable
          onPress={onLocationPress}
          style={styles.location}
          accessibilityRole="button"
          accessibilityLabel={`${locationCaption} ${locationLabel}`}
        >
          <Ionicons name="location" size={16} color={FOOD.orange} />
          <View style={styles.locationText}>
            <Text style={styles.caption}>{locationCaption}</Text>
            <View style={styles.locationRow}>
              <Text style={styles.label} numberOfLines={1}>
                {locationLabel}
              </Text>
              <Ionicons name="chevron-down" size={14} color={FOOD.textSub} />
            </View>
          </View>
        </Pressable>

        <View style={styles.right}>
          <Pressable
            onPress={onNotificationsPress}
            style={styles.iconBtn}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Thông báo"
          >
            <Ionicons name="notifications-outline" size={22} color={FOOD.text} />
            {notificationCount > 0 ? <View style={styles.dot} /> : null}
          </Pressable>

          <Pressable
            onPress={onCartPress}
            style={styles.iconBtn}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Giỏ hàng${cartCount ? `, ${cartCount} món` : ''}`}
          >
            <Ionicons name="cart-outline" size={22} color={FOOD.text} />
            {cartCount > 0 ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{cartCount > 99 ? '99+' : cartCount}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: FOOD.surface,
    paddingHorizontal: 8,
    paddingBottom: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  iconBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  location: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
    paddingHorizontal: 4,
  },
  locationText: {
    flex: 1,
    minWidth: 0,
  },
  caption: {
    fontSize: 11,
    color: FOOD.textMuted,
    fontWeight: '500',
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  label: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '700',
    color: FOOD.text,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: FOOD.discount,
    borderWidth: 1.5,
    borderColor: FOOD.surface,
  },
  badge: {
    position: 'absolute',
    top: 4,
    right: 2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    backgroundColor: FOOD.orange,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
});

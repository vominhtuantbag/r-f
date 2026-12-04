import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Ride } from '@ridefood/types';
import { normalizeRideStatus } from '@ridefood/types';
import { GOXE } from '../../../theme/goxe';
import { describeActiveRideStatus } from '../context/ActiveRideSessionContext';

interface ActiveRideBannerProps {
  ride: Ride;
  onPress: () => void;
}

/** Banner home — ẩn khi null / cancelled / completed. */
export function ActiveRideBanner({ ride, onPress }: ActiveRideBannerProps) {
  const status = normalizeRideStatus(ride.status);
  if (status === 'cancelled' || status === 'completed') {
    return null;
  }

  return (
    <Pressable
      style={styles.banner}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Xem chuyến đang hoạt động"
    >
      <View style={styles.iconWrap}>
        <Ionicons name="bicycle" size={22} color="#FFFFFF" />
      </View>
      <View style={styles.textCol}>
        <Text style={styles.title}>
          Chuyến {GOXE.bikeProductName} đang hoạt động — Xem chi tiết
        </Text>
        <Text style={styles.sub} numberOfLines={1}>
          {describeActiveRideStatus(ride)}
          {ride.code ? ` · ${ride.code}` : ''}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 4,
    backgroundColor: GOXE.tealDark,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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

import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BRAND } from '../../../theme/brand';

interface TripMapChromeProps {
  statusLabel: string;
  topInset: number;
  onOpenMenu: () => void;
  onOpenSafety: () => void;
}

export function TripMapChrome({
  statusLabel,
  topInset,
  onOpenMenu,
  onOpenSafety,
}: TripMapChromeProps) {
  return (
    <View style={[styles.bar, { paddingTop: topInset + 8 }]} pointerEvents="box-none">
      <Pressable
        style={styles.iconBtn}
        onPress={onOpenMenu}
        accessibilityRole="button"
        accessibilityLabel="Mở menu"
      >
        <Ionicons name="menu" size={22} color="#0F172A" />
      </Pressable>

      <View style={styles.pill}>
        <View style={styles.dot} />
        <Text style={styles.pillText}>{statusLabel}</Text>
      </View>

      <Pressable
        style={styles.safetyBtn}
        onPress={onOpenSafety}
        accessibilityRole="button"
        accessibilityLabel="An toàn"
      >
        <Ionicons name="shield" size={20} color="#EF4444" />
      </Pressable>
    </View>
  );
}

const shadow = Platform.select({
  ios: {
    shadowColor: '#0F172A',
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  android: { elevation: 4 },
  web: { boxShadow: '0 6px 18px rgba(15,23,42,0.12)' } as object,
  default: {},
});

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    gap: 10,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
  },
  safetyBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
    ...shadow,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: BRAND.tealDark,
  },
  pillText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },
});

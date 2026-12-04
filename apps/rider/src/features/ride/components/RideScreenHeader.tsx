import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RIDE } from '../theme';

export interface RideScreenHeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
}

export function RideScreenHeader({ title, subtitle, onBack }: RideScreenHeaderProps) {
  const insets = useSafeAreaInsets();
  const topPad = Math.max(insets.top, Platform.OS === 'web' ? 16 : 8);

  return (
    <View style={[styles.wrap, { paddingTop: topPad + 4 }]}>
      <View style={styles.row}>
        <Pressable
          onPress={onBack}
          hitSlop={10}
          style={styles.back}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <Ionicons name="chevron-back" size={24} color={RIDE.text} />
        </Pressable>
        <View style={styles.titles}>
          <Text style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        <View style={styles.spacer} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: RIDE.surface,
    paddingHorizontal: 8,
    paddingBottom: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  back: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titles: {
    flex: 1,
    alignItems: 'center',
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: RIDE.text,
  },
  subtitle: {
    marginTop: 2,
    fontSize: 12,
    color: RIDE.textMuted,
    fontWeight: '500',
  },
  spacer: { width: 40 },
});

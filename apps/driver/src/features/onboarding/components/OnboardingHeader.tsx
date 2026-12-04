import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BRAND } from '../../../theme/brand';

export function OnboardingHeader({
  title,
  onBack,
  rightLabel,
  onRightPress,
}: {
  title: string;
  onBack?: () => void;
  rightLabel?: string;
  onRightPress?: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingTop: Math.max(insets.top, 8) }]}>
      <Pressable
        onPress={onBack}
        hitSlop={12}
        style={styles.back}
        accessibilityRole="button"
        accessibilityLabel="Quay lại"
      >
        <Ionicons name="chevron-back" size={26} color={BRAND.text} />
      </Pressable>
      <Text style={styles.title} numberOfLines={1}>
        {title}
      </Text>
      {rightLabel && onRightPress ? (
        <Pressable
          onPress={onRightPress}
          hitSlop={8}
          style={styles.right}
          accessibilityRole="button"
          accessibilityLabel={rightLabel}
        >
          <Text style={styles.rightLabel} numberOfLines={1}>
            {rightLabel}
          </Text>
        </Pressable>
      ) : (
        <View style={styles.spacer} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingBottom: 10,
    backgroundColor: BRAND.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BRAND.border,
  },
  back: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '700',
    color: BRAND.text,
  },
  spacer: { width: 40 },
  right: {
    minWidth: 72,
    maxWidth: 100,
    height: 40,
    paddingHorizontal: 4,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  rightLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: BRAND.tealDark,
  },
});

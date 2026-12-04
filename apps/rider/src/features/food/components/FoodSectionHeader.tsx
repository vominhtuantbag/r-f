import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { FOOD } from '../theme';

export interface FoodSectionHeaderProps {
  title: string;
  actionLabel?: string;
  onPressAction?: () => void;
}

export function FoodSectionHeader({
  title,
  actionLabel = 'Xem tất cả >',
  onPressAction,
}: FoodSectionHeaderProps) {
  return (
    <View style={styles.row}>
      <Text style={styles.title}>{title}</Text>
      {onPressAction ? (
        <Pressable onPress={onPressAction} hitSlop={8} accessibilityRole="button">
          <Text style={styles.action}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: FOOD.text,
  },
  action: {
    fontSize: 13,
    fontWeight: '700',
    color: FOOD.orange,
  },
});

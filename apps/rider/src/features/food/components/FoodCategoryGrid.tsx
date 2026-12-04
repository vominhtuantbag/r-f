import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { FoodCategory } from '../types';
import { FoodSectionHeader } from './FoodSectionHeader';
import { FOOD } from '../theme';

export interface FoodCategoryGridProps {
  categories: FoodCategory[];
  activeId: string;
  onSelect: (id: string) => void;
  onSeeMore?: () => void;
}

export function FoodCategoryGrid({
  categories,
  activeId,
  onSelect,
  onSeeMore,
}: FoodCategoryGridProps) {
  return (
    <View style={styles.wrap}>
      <FoodSectionHeader
        title="Danh mục"
        actionLabel="Xem thêm >"
        onPressAction={onSeeMore}
      />
      <View style={styles.grid}>
        {categories.map((cat) => {
          const active = cat.id === activeId;
          return (
            <Pressable
              key={cat.id}
              style={styles.item}
              onPress={() => onSelect(cat.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={cat.label}
            >
              <View style={[styles.iconWrap, active && styles.iconWrapActive]}>
                {cat.imageUrl ? (
                  <Image source={{ uri: cat.imageUrl }} style={styles.icon} />
                ) : (
                  <Text style={styles.emoji}>{cat.emoji ?? '🍽️'}</Text>
                )}
              </View>
              <Text style={[styles.label, active && styles.labelActive]} numberOfLines={2}>
                {cat.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 8,
    marginBottom: 4,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 10,
  },
  item: {
    width: '25%',
    alignItems: 'center',
    marginBottom: 14,
    paddingHorizontal: 4,
  },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: 16,
    backgroundColor: FOOD.chipBg,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  iconWrapActive: {
    borderColor: FOOD.orange,
    backgroundColor: FOOD.orangeSoft,
  },
  icon: {
    width: '100%',
    height: '100%',
  },
  emoji: {
    fontSize: 28,
  },
  label: {
    marginTop: 6,
    fontSize: 11,
    fontWeight: '600',
    color: FOOD.textSub,
    textAlign: 'center',
    lineHeight: 14,
  },
  labelActive: {
    color: FOOD.orange,
    fontWeight: '800',
  },
});

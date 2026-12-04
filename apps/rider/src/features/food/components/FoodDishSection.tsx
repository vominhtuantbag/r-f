import React from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import type { FoodDishCard as FoodDishCardModel } from '../types';
import { FoodDishCard } from './FoodDishCard';
import { FoodSectionHeader } from './FoodSectionHeader';
import { FOOD } from '../theme';

export interface FoodDishSectionProps {
  title: string;
  dishes: FoodDishCardModel[];
  onSeeAll?: () => void;
  onPressDish?: (dish: FoodDishCardModel) => void;
  onAddDish?: (dish: FoodDishCardModel) => void;
  onToggleFavorite?: (dish: FoodDishCardModel) => void;
}

export function FoodDishSection({
  title,
  dishes,
  onSeeAll,
  onPressDish,
  onAddDish,
  onToggleFavorite,
}: FoodDishSectionProps) {
  if (!dishes.length) {
    return (
      <View style={styles.wrap}>
        <FoodSectionHeader title={title} onPressAction={onSeeAll} />
        <Text style={styles.empty}>Chưa có món phù hợp</Text>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <FoodSectionHeader title={title} onPressAction={onSeeAll} />
      <FlatList
        horizontal
        data={dishes}
        keyExtractor={(item) => item.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <FoodDishCard
            dish={item}
            onPress={onPressDish}
            onAdd={onAddDish}
            onToggleFavorite={onToggleFavorite}
          />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 16,
  },
  list: {
    paddingHorizontal: 16,
    gap: 12,
  },
  empty: {
    paddingHorizontal: 16,
    color: FOOD.textMuted,
    fontSize: 13,
  },
});

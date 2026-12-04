import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { FoodDishCard as FoodDishCardModel } from '../types';
import { formatFoodMoney } from '../utils/format';
import { FOOD } from '../theme';

export interface FoodDishCardProps {
  dish: FoodDishCardModel;
  onPress?: (dish: FoodDishCardModel) => void;
  onAdd?: (dish: FoodDishCardModel) => void;
  onToggleFavorite?: (dish: FoodDishCardModel) => void;
}

export function FoodDishCard({ dish, onPress, onAdd, onToggleFavorite }: FoodDishCardProps) {
  const canAdd = !dish.isClosed;

  return (
    <Pressable
      style={styles.card}
      onPress={() => onPress?.(dish)}
      accessibilityRole="button"
      accessibilityLabel={dish.name}
    >
      <View style={styles.imageWrap}>
        {dish.imageUrl ? (
          <Image source={{ uri: dish.imageUrl }} style={styles.image} />
        ) : (
          <View style={[styles.image, styles.fallback]} />
        )}

        {dish.discountPercent != null && dish.discountPercent > 0 ? (
          <View style={styles.discount}>
            <Text style={styles.discountText}>-{dish.discountPercent}%</Text>
          </View>
        ) : null}

        <Pressable
          style={styles.heart}
          onPress={() => onToggleFavorite?.(dish)}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={dish.isFavorite ? 'Bỏ yêu thích' : 'Yêu thích'}
        >
          <Ionicons
            name={dish.isFavorite ? 'heart' : 'heart-outline'}
            size={15}
            color={dish.isFavorite ? FOOD.discount : FOOD.text}
          />
        </Pressable>

        {dish.isClosed ? (
          <View style={styles.closed}>
            <Text style={styles.closedText}>Đóng cửa</Text>
          </View>
        ) : null}
      </View>

      <Text style={styles.name} numberOfLines={2}>
        {dish.name}
      </Text>
      <Text style={styles.merchant} numberOfLines={1}>
        {dish.restaurantName}
      </Text>

      <View style={styles.priceRow}>
        <View style={styles.prices}>
          {dish.originalPriceMinor != null ? (
            <Text style={styles.original}>
              {formatFoodMoney(dish.originalPriceMinor, dish.currency)}
            </Text>
          ) : null}
          <Text style={styles.price}>{formatFoodMoney(dish.priceMinor, dish.currency)}</Text>
        </View>

        <Pressable
          style={[styles.addBtn, !canAdd && styles.addBtnDisabled]}
          disabled={!canAdd}
          onPress={() => {
            if (canAdd) onAdd?.(dish);
          }}
          accessibilityRole="button"
          accessibilityLabel={`Thêm ${dish.name}`}
          accessibilityState={{ disabled: !canAdd }}
        >
          <Ionicons name="add" size={20} color="#FFFFFF" />
        </Pressable>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 158,
  },
  imageWrap: {
    width: 158,
    height: 118,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: FOOD.chipBg,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  fallback: {
    backgroundColor: '#E2E8EA',
  },
  discount: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: FOOD.discount,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  discountText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  heart: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.94)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closed: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: FOOD.closedOverlay,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closedText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  name: {
    marginTop: 8,
    fontSize: 13,
    fontWeight: '700',
    color: FOOD.text,
    minHeight: 34,
  },
  merchant: {
    marginTop: 2,
    fontSize: 11,
    color: FOOD.textMuted,
    fontWeight: '500',
  },
  priceRow: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 6,
  },
  prices: {
    flex: 1,
    minWidth: 0,
  },
  original: {
    fontSize: 11,
    color: FOOD.textMuted,
    textDecorationLine: 'line-through',
  },
  price: {
    fontSize: 14,
    fontWeight: '800',
    color: FOOD.orange,
  },
  addBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: FOOD.orange,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnDisabled: {
    backgroundColor: '#C9D0D2',
  },
});

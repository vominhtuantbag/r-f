import React from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { FoodMerchantCard, FoodMerchantSort } from '../types';
import { formatFoodDistance } from '../utils/format';
import { FoodSectionHeader } from './FoodSectionHeader';
import { FOOD } from '../theme';

const SORT_CHIPS: { id: FoodMerchantSort; label: string }[] = [
  { id: 'nearby', label: 'Gần bạn' },
  { id: 'rating', label: 'Đánh giá cao' },
  { id: 'hot', label: 'Đang hot' },
];

export interface FoodMerchantListProps {
  merchants: FoodMerchantCard[];
  sort: FoodMerchantSort;
  onChangeSort: (sort: FoodMerchantSort) => void;
  onSeeAll?: () => void;
  onPressMerchant?: (merchant: FoodMerchantCard) => void;
}

export function FoodMerchantList({
  merchants,
  sort,
  onChangeSort,
  onSeeAll,
  onPressMerchant,
}: FoodMerchantListProps) {
  return (
    <View style={styles.wrap}>
      <FoodSectionHeader title="Quán gần bạn" onPressAction={onSeeAll} />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        {SORT_CHIPS.map((chip) => {
          const active = chip.id === sort;
          return (
            <Pressable
              key={chip.id}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => onChangeSort(chip.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              {active ? <View style={styles.chipDot} /> : null}
              <Text style={[styles.chipLabel, active && styles.chipLabelActive]}>
                {chip.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.list}>
        {merchants.map((merchant) => (
          <Pressable
            key={merchant.id}
            style={styles.card}
            onPress={() => onPressMerchant?.(merchant)}
            accessibilityRole="button"
            accessibilityLabel={merchant.name}
          >
            <View style={styles.thumbWrap}>
              {merchant.imageUrl ? (
                <Image source={{ uri: merchant.imageUrl }} style={styles.thumb} />
              ) : (
                <View style={[styles.thumb, styles.thumbFallback]} />
              )}
              {!merchant.isOpen ? (
                <View style={styles.closedBadge}>
                  <Text style={styles.closedBadgeText}>Đóng</Text>
                </View>
              ) : null}
            </View>

            <View style={styles.meta}>
              <Text style={styles.name} numberOfLines={1}>
                {merchant.name}
              </Text>
              <View style={styles.ratingRow}>
                <Ionicons name="star" size={13} color={FOOD.star} />
                <Text style={styles.ratingText}>
                  {merchant.rating.toFixed(1)} · {merchant.etaMinutes} phút
                </Text>
              </View>
              <Text style={styles.distance}>{formatFoodDistance(merchant.distanceKm)}</Text>
            </View>
          </Pressable>
        ))}

        {!merchants.length ? (
          <Text style={styles.empty}>Không tìm thấy quán gần bạn</Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 16,
    marginBottom: 24,
  },
  chips: {
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 12,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: FOOD.chipBg,
  },
  chipActive: {
    backgroundColor: FOOD.chipActiveBg,
  },
  chipDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: FOOD.discount,
  },
  chipLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: FOOD.textSub,
  },
  chipLabelActive: {
    color: FOOD.orange,
    fontWeight: '800',
  },
  list: {
    paddingHorizontal: 16,
    gap: 12,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  thumbWrap: {
    width: 76,
    height: 76,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: FOOD.chipBg,
  },
  thumb: {
    width: '100%',
    height: '100%',
  },
  thumbFallback: {
    backgroundColor: '#E2E8EA',
  },
  closedBadge: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: FOOD.closedOverlay,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closedBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  meta: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontSize: 15,
    fontWeight: '700',
    color: FOOD.text,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  ratingText: {
    fontSize: 13,
    color: FOOD.textSub,
    fontWeight: '500',
  },
  distance: {
    marginTop: 4,
    fontSize: 13,
    fontWeight: '700',
    color: FOOD.orange,
  },
  empty: {
    color: FOOD.textMuted,
    fontSize: 13,
    paddingVertical: 12,
  },
});

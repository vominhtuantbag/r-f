import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GOXE } from '../../../theme/goxe';

export type QuickPlaceAction = 'home' | 'work' | 'recent' | 'saved';

const CHIPS: Array<{
  id: QuickPlaceAction;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}> = [
  { id: 'home', label: 'Nhà riêng', icon: 'home-outline' },
  { id: 'work', label: 'Cơ quan', icon: 'briefcase-outline' },
  { id: 'recent', label: 'Địa điểm gần đây', icon: 'time-outline' },
  { id: 'saved', label: 'Đã lưu', icon: 'bookmark-outline' },
];

interface QuickPlaceChipsProps {
  onPress: (action: QuickPlaceAction) => void;
  active?: QuickPlaceAction | null;
}

export function QuickPlaceChips({ onPress, active }: QuickPlaceChipsProps) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.heading}>Lối tắt nhanh</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {CHIPS.map((chip) => {
          const selected = active === chip.id;
          return (
            <Pressable
              key={chip.id}
              style={[styles.chip, selected && styles.chipActive]}
              onPress={() => onPress(chip.id)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={chip.label}
            >
              <Ionicons
                name={chip.icon}
                size={16}
                color={selected ? GOXE.tealDark : GOXE.textSub}
              />
              <Text style={[styles.chipLabel, selected && styles.chipLabelActive]}>
                {chip.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 12,
    paddingLeft: 16,
  },
  heading: {
    fontSize: 13,
    fontWeight: '800',
    color: GOXE.text,
    marginBottom: 8,
    paddingRight: 16,
  },
  row: {
    gap: 8,
    paddingRight: 16,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: GOXE.tealSoft,
    borderWidth: 1,
    borderColor: '#C7EBEE',
  },
  chipActive: {
    backgroundColor: '#D5F0F3',
    borderColor: GOXE.tealDark,
  },
  chipLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: GOXE.textSub,
  },
  chipLabelActive: {
    color: GOXE.tealDark,
  },
});

import React from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { RidePlace } from '../types';
import { GOXE } from '../../../theme/goxe';

export interface RecentPlacesListProps {
  places: RidePlace[];
  onSelect: (place: RidePlace) => void;
  onDelete?: (place: RidePlace) => void;
  title?: string;
  emptyLabel?: string;
}

export function RecentPlacesList({
  places,
  onSelect,
  onDelete,
  title = 'Lịch sử chuyến đi',
  emptyLabel = 'Chưa có lịch sử chuyến đi',
}: RecentPlacesListProps) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.heading}>{title}</Text>
      <FlatList
        data={places}
        keyExtractor={(item) => item.id}
        scrollEnabled={false}
        ItemSeparatorComponent={() => <View style={styles.sep} />}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <Pressable
              style={styles.main}
              onPress={() => onSelect(item)}
              accessibilityRole="button"
              accessibilityLabel={item.title}
            >
              <Ionicons name="time-outline" size={20} color={GOXE.textMuted} />
              <View style={styles.copy}>
                <Text style={styles.title} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={styles.address} numberOfLines={2}>
                  {item.address}
                </Text>
              </View>
            </Pressable>
            {onDelete ? (
              <Pressable
                style={styles.deleteBtn}
                onPress={() => onDelete(item)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={`Xóa ${item.title}`}
              >
                <Ionicons name="close" size={18} color={GOXE.textMuted} />
              </Pressable>
            ) : null}
          </View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>{emptyLabel}</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 20,
    paddingHorizontal: 16,
  },
  heading: {
    fontSize: 15,
    fontWeight: '800',
    color: GOXE.text,
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 12,
    minWidth: 0,
  },
  copy: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    color: GOXE.text,
  },
  address: {
    marginTop: 2,
    fontSize: 12,
    color: GOXE.textMuted,
    lineHeight: 16,
  },
  deleteBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: GOXE.tealSoft,
  },
  sep: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: GOXE.border,
    marginLeft: 32,
  },
  empty: {
    color: GOXE.textMuted,
    fontSize: 13,
    paddingVertical: 16,
  },
});

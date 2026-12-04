import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { GeoPoint } from '@ridefood/types';
import { GOXE } from '../../../theme/goxe';
import type { RidePlace } from '../types';
import { distanceMeters, formatRideDistanceKm } from '../utils/format';

interface PlaceSuggestionListProps {
  places: RidePlace[];
  bias?: GeoPoint | null;
  loading?: boolean;
  title?: string;
  emptyLabel?: string;
  /** Hiện nút X xóa từng mục (lịch sử). */
  onDelete?: (place: RidePlace) => void;
  onSelect: (place: RidePlace) => void;
}

export function PlaceSuggestionList({
  places,
  bias,
  loading,
  title = 'Gợi ý địa chỉ',
  emptyLabel = 'Không tìm thấy địa chỉ phù hợp',
  onDelete,
  onSelect,
}: PlaceSuggestionListProps) {
  return (
    <View style={styles.wrap}>
      <View style={styles.headingRow}>
        <Text style={styles.heading}>{title}</Text>
        {loading ? <ActivityIndicator size="small" color={GOXE.tealDark} /> : null}
      </View>

      {places.length === 0 && !loading ? (
        <Text style={styles.empty}>{emptyLabel}</Text>
      ) : null}

      {places.map((item) => {
        const dist =
          bias != null ? formatRideDistanceKm(distanceMeters(bias, item.point)) : null;
        return (
          <View key={item.id} style={styles.row}>
            <Pressable
              style={styles.main}
              onPress={() => onSelect(item)}
              accessibilityRole="button"
              accessibilityLabel={item.title}
            >
              <View style={styles.iconBox}>
                <Ionicons
                  name={onDelete ? 'time-outline' : 'location-outline'}
                  size={18}
                  color={GOXE.tealDark}
                />
              </View>
              <View style={styles.copy}>
                <Text style={styles.title} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={styles.address} numberOfLines={2}>
                  {item.address}
                </Text>
              </View>
              {dist && !onDelete ? <Text style={styles.dist}>{dist}</Text> : null}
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
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 8,
    paddingHorizontal: 16,
  },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  heading: {
    fontSize: 14,
    fontWeight: '800',
    color: GOXE.text,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: GOXE.border,
  },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 12,
    minWidth: 0,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: GOXE.tealSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { flex: 1, minWidth: 0 },
  title: {
    fontSize: 14,
    fontWeight: '800',
    color: GOXE.text,
  },
  address: {
    marginTop: 2,
    fontSize: 12,
    color: GOXE.textMuted,
    lineHeight: 16,
  },
  dist: {
    fontSize: 12,
    fontWeight: '800',
    color: GOXE.tealDark,
    marginTop: 2,
  },
  deleteBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: GOXE.tealSoft,
    marginLeft: 4,
  },
  empty: {
    color: GOXE.textMuted,
    fontSize: 13,
    paddingVertical: 16,
  },
});

import React, { useRef } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GOXE } from '../../../theme/goxe';

export type RouteFocusField = 'pickup' | 'dropoff' | null;

interface RouteInputCardProps {
  pickupText: string;
  dropoffText: string;
  pickupLoading?: boolean;
  focus: RouteFocusField;
  canSwap?: boolean;
  onChangePickup: (text: string) => void;
  onChangeDropoff: (text: string) => void;
  onFocusPickup: () => void;
  onFocusDropoff: () => void;
  onClearPickup: () => void;
  onClearDropoff: () => void;
  onOpenPickupMap: () => void;
  onOpenDropoffMap: () => void;
  onSwap?: () => void;
}

/** Thẻ Điểm đón + Điểm đến (nút bản đồ tích hợp trong cả hai ô). */
export function RouteInputCard({
  pickupText,
  dropoffText,
  pickupLoading,
  focus,
  canSwap,
  onChangePickup,
  onChangeDropoff,
  onFocusPickup,
  onFocusDropoff,
  onClearPickup,
  onClearDropoff,
  onOpenPickupMap,
  onOpenDropoffMap,
  onSwap,
}: RouteInputCardProps) {
  const pickupRef = useRef<TextInput>(null);
  const dropoffRef = useRef<TextInput>(null);

  return (
    <View style={styles.card}>
      {/* Pickup */}
      <View
        style={[
          styles.row,
          focus === 'pickup' && styles.rowFocused,
        ]}
      >
        <View style={styles.rail}>
          <View style={styles.pickupDot} />
          <View style={styles.connector} />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Điểm đón</Text>
          {pickupLoading ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator size="small" color={GOXE.tealDark} />
              <Text style={styles.loadingText}>Đang lấy vị trí hiện tại...</Text>
            </View>
          ) : (
            <TextInput
              ref={pickupRef}
              style={styles.input}
              value={pickupText}
              onChangeText={onChangePickup}
              onFocus={onFocusPickup}
              placeholder="Nhập địa chỉ điểm đón..."
              placeholderTextColor={GOXE.textMuted}
              returnKeyType="search"
              accessibilityLabel="Điểm đón"
            />
          )}
        </View>
        <View style={styles.fieldActions}>
          {!pickupLoading && pickupText ? (
            <Pressable
              onPress={onClearPickup}
              hitSlop={8}
              style={styles.clearBtn}
              accessibilityLabel="Xóa điểm đón"
            >
              <Ionicons name="close-circle" size={20} color={GOXE.textMuted} />
            </Pressable>
          ) : null}
          <Pressable
            style={styles.mapPill}
            onPress={onOpenPickupMap}
            disabled={pickupLoading}
            accessibilityRole="button"
            accessibilityLabel="Chọn điểm đón trên bản đồ"
          >
            <Ionicons name="location" size={18} color={GOXE.tealDark} />
          </Pressable>
        </View>
      </View>

      {/* Dropoff */}
      <View
        style={[
          styles.row,
          styles.rowLast,
          focus === 'dropoff' && styles.rowFocused,
        ]}
      >
        <View style={styles.rail}>
          <View style={styles.dropoffDot} />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Điểm đến</Text>
          <TextInput
            ref={dropoffRef}
            style={styles.input}
            value={dropoffText}
            onChangeText={onChangeDropoff}
            onFocus={onFocusDropoff}
            placeholder="Nhập địa chỉ điểm đến..."
            placeholderTextColor={GOXE.textMuted}
            returnKeyType="search"
            accessibilityLabel="Điểm đến"
          />
        </View>
        <View style={styles.fieldActions}>
          {dropoffText ? (
            <Pressable
              onPress={onClearDropoff}
              hitSlop={8}
              style={styles.clearBtn}
              accessibilityLabel="Xóa điểm đến"
            >
              <Ionicons name="close-circle" size={20} color={GOXE.textMuted} />
            </Pressable>
          ) : null}
          <Pressable
            style={styles.mapPill}
            onPress={onOpenDropoffMap}
            accessibilityRole="button"
            accessibilityLabel="Chọn điểm đến trên bản đồ"
          >
            <Ionicons name="location" size={18} color={GOXE.tealDark} />
          </Pressable>
        </View>
      </View>

      {canSwap && onSwap ? (
        <Pressable
          style={styles.swapBtn}
          onPress={onSwap}
          accessibilityRole="button"
          accessibilityLabel="Đảo điểm đón và điểm đến"
        >
          <Ionicons name="swap-vertical" size={16} color={GOXE.tealDark} />
          <Text style={styles.swapLabel}>Điểm đón ↔ Điểm đến</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    backgroundColor: GOXE.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: GOXE.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: GOXE.border,
  },
  rowLast: {
    borderBottomWidth: 0,
  },
  rowFocused: {
    backgroundColor: GOXE.tealSoft,
    borderLeftWidth: 3,
    borderLeftColor: GOXE.teal,
  },
  rail: {
    width: 18,
    alignItems: 'center',
    paddingTop: 4,
  },
  pickupDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: GOXE.tealDark,
  },
  dropoffDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: GOXE.danger,
  },
  connector: {
    width: 2,
    flexGrow: 1,
    minHeight: 22,
    marginTop: 4,
    backgroundColor: GOXE.teal,
    borderRadius: 1,
    opacity: 0.45,
  },
  field: {
    flex: 1,
    minWidth: 0,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: GOXE.textMuted,
    letterSpacing: 0.2,
  },
  input: {
    marginTop: 2,
    fontSize: 15,
    fontWeight: '700',
    color: GOXE.text,
    paddingVertical: 4,
    ...Platform.select({
      web: { outlineStyle: 'none' } as object,
      default: {},
    }),
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
    minHeight: 28,
  },
  loadingText: {
    fontSize: 13,
    fontWeight: '600',
    color: GOXE.tealDark,
  },
  clearBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  mapPill: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: GOXE.tealSoft,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#C7EBEE',
  },
  swapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: GOXE.border,
    backgroundColor: '#FAFCFC',
  },
  swapLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: GOXE.tealDark,
  },
});

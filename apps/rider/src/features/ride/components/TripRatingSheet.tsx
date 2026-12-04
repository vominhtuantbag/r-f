import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Currency } from '@ridefood/types';
import { GOXE } from '../../../theme/goxe';
import { formatRideMoney } from '../utils/format';

const STAR_LABELS = [
  '',
  'Rất tệ',
  'Tệ',
  'Bình thường',
  'Hài lòng',
  'Tuyệt vời!',
] as const;

export interface TripFareBreakdown {
  baseFareMinor: number;
  distanceFareMinor: number;
  waitingFareMinor?: number;
  totalMinor: number;
}

interface TripRatingSheetProps {
  visible: boolean;
  driverName: string;
  vehicleLabel?: string | null;
  avatarUrl?: string | null;
  fareMinor: number;
  currency: Currency;
  breakdown?: TripFareBreakdown | null;
  loading?: boolean;
  onSubmit: (stars: number, note?: string) => void;
  onSkip: () => void;
}

/** Màn đánh giá tài xế — layout card sạch, 100% tiếng Việt, palette Hỏa Tiễn. */
export function TripRatingSheet({
  visible,
  driverName,
  vehicleLabel,
  avatarUrl,
  fareMinor,
  currency,
  breakdown,
  loading,
  onSubmit,
  onSkip,
}: TripRatingSheetProps) {
  const insets = useSafeAreaInsets();
  const [stars, setStars] = useState(4);
  const displayName = driverName.trim() || 'tài xế';
  const firstName = displayName.split(/\s+/).slice(-1)[0] || displayName;

  const lines = useMemo(() => {
    if (breakdown) {
      return {
        base: breakdown.baseFareMinor,
        distance: breakdown.distanceFareMinor,
        waiting: breakdown.waitingFareMinor ?? 0,
        subtotal:
          breakdown.baseFareMinor +
          breakdown.distanceFareMinor +
          (breakdown.waitingFareMinor ?? 0),
        total: breakdown.totalMinor || fareMinor,
      };
    }
    const total = fareMinor;
    const base = Math.round(total * 0.15);
    const distance = Math.max(0, total - base);
    return { base, distance, waiting: 0, subtotal: total, total };
  }, [breakdown, fareMinor]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onSkip}>
      <View style={[styles.root, { paddingTop: Math.max(insets.top, 8) }]}>
        <View style={styles.topBar}>
          <Pressable
            onPress={onSkip}
            hitSlop={12}
            style={styles.closeBtn}
            accessibilityRole="button"
            accessibilityLabel="Đóng"
          >
            <Ionicons name="close" size={24} color={GOXE.text} />
          </Pressable>
          <Text style={styles.topTitle}>Đánh giá chuyến đi</Text>
          <View style={styles.closeBtn} />
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(insets.bottom, 16) + 88 },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.card}>
            <View style={styles.avatarRing}>
              {avatarUrl ? (
                <Image source={{ uri: avatarUrl }} style={styles.avatar} />
              ) : (
                <View style={[styles.avatar, styles.avatarFallback]}>
                  <Ionicons name="person" size={40} color={GOXE.tealDark} />
                </View>
              )}
            </View>
            <Text style={styles.driverName}>{displayName}</Text>
            {vehicleLabel ? (
              <Text style={styles.vehicle}>{vehicleLabel}</Text>
            ) : (
              <Text style={styles.vehicle}>{GOXE.bikeProductName}</Text>
            )}
            <Text style={styles.prompt}>
              Chuyến đi với {firstName} thế nào?
            </Text>
            <View style={styles.stars}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Pressable
                  key={n}
                  onPress={() => setStars(n)}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={`${n} sao`}
                >
                  <Ionicons
                    name={n <= stars ? 'star' : 'star-outline'}
                    size={36}
                    color={n <= stars ? GOXE.tealDark : '#CBD5E1'}
                  />
                </Pressable>
              ))}
            </View>
            <Text style={styles.starLabel}>{STAR_LABELS[stars]}</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.fareTitle}>Chi tiết cước phí</Text>
            <View style={styles.fareRow}>
              <Text style={styles.fareLabel}>Giá mở cửa</Text>
              <Text style={styles.fareValue}>
                {formatRideMoney(lines.base, currency)}
              </Text>
            </View>
            <View style={styles.fareRow}>
              <Text style={styles.fareLabel}>Cước di chuyển</Text>
              <Text style={styles.fareValue}>
                {formatRideMoney(lines.distance, currency)}
              </Text>
            </View>
            <View style={styles.fareRow}>
              <Text style={styles.fareLabel}>Phí chờ</Text>
              <Text style={styles.fareValue}>
                {formatRideMoney(lines.waiting, currency)}
              </Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.fareRow}>
              <Text style={styles.fareLabel}>Tạm tính</Text>
              <Text style={styles.fareValue}>
                {formatRideMoney(lines.subtotal, currency)}
              </Text>
            </View>
            <View style={styles.fareRow}>
              <Text style={styles.totalLabel}>Tổng thanh toán</Text>
              <Text style={styles.totalValue}>
                {formatRideMoney(lines.total, currency)}
              </Text>
            </View>
          </View>
        </ScrollView>

        <View
          style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}
        >
          <Pressable
            style={[styles.submit, loading ? styles.submitDisabled : null]}
            onPress={() => onSubmit(stars)}
            disabled={loading}
            accessibilityRole="button"
            accessibilityLabel="Gửi đánh giá"
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitLabel}>Gửi đánh giá</Text>
            )}
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: GOXE.bg,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingBottom: 10,
    backgroundColor: GOXE.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: GOXE.border,
  },
  closeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '800',
    color: GOXE.tealDark,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 16,
    gap: 14,
  },
  card: {
    backgroundColor: GOXE.surface,
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: GOXE.border,
    alignItems: 'center',
  },
  avatarRing: {
    width: 92,
    height: 92,
    borderRadius: 46,
    borderWidth: 3,
    borderColor: GOXE.teal,
    backgroundColor: GOXE.tealSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  avatar: {
    width: 82,
    height: 82,
    borderRadius: 41,
  },
  avatarFallback: {
    backgroundColor: GOXE.tealSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  driverName: {
    fontSize: 20,
    fontWeight: '800',
    color: GOXE.text,
  },
  vehicle: {
    marginTop: 4,
    fontSize: 14,
    fontWeight: '600',
    color: GOXE.textMuted,
  },
  prompt: {
    marginTop: 14,
    fontSize: 15,
    fontWeight: '700',
    color: GOXE.text,
    textAlign: 'center',
  },
  stars: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  starLabel: {
    marginTop: 10,
    fontSize: 15,
    fontWeight: '800',
    color: GOXE.tealDark,
  },
  fareTitle: {
    alignSelf: 'stretch',
    fontSize: 16,
    fontWeight: '800',
    color: GOXE.text,
    marginBottom: 12,
  },
  fareRow: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  fareLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: GOXE.textSub,
  },
  fareValue: {
    fontSize: 14,
    fontWeight: '700',
    color: GOXE.text,
  },
  divider: {
    alignSelf: 'stretch',
    height: StyleSheet.hairlineWidth,
    backgroundColor: GOXE.border,
    marginVertical: 4,
    marginBottom: 10,
  },
  totalLabel: {
    fontSize: 15,
    fontWeight: '800',
    color: GOXE.text,
  },
  totalValue: {
    fontSize: 16,
    fontWeight: '800',
    color: GOXE.tealDark,
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: GOXE.bg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: GOXE.border,
  },
  submit: {
    height: 52,
    borderRadius: 14,
    backgroundColor: GOXE.tealDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitDisabled: { opacity: 0.65 },
  submitLabel: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 16,
  },
});

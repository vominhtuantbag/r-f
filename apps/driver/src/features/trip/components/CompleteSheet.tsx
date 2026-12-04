import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BRAND } from '../../../theme/brand';
import type { ActiveTripData } from '../types';
import { RATING_TAGS } from '../types';
import { formatTripMoney } from '../formatTrip';
import { computeEarnings } from '../stateMachine';

interface CompleteSheetProps {
  trip: ActiveTripData;
  busy?: boolean;
  bottomInset: number;
  onSubmitAndNext: (payload: { rating: number; tags: string[] }) => void;
}

export function CompleteSheet({
  trip,
  busy,
  bottomInset,
  onSubmitAndNext,
}: CompleteSheetProps) {
  const [rating, setRating] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const { gross, commission, net } = computeEarnings(trip);
  const placeTime =
    trip.completedAtLabel ??
    `${trip.dropoffAddress.split(',')[0]?.trim() ?? 'Điểm đến'} · ${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`;

  const [submitting, setSubmitting] = useState(false);
  const blocked = Boolean(busy) || submitting;

  const toggleTag = (tag: string) => {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const handleNext = () => {
    if (blocked) return;
    setSubmitting(true);
    try {
      onSubmitAndNext({ rating, tags });
    } finally {
      // Parent navigate/clear ngay — không giữ overlay spinner
      setSubmitting(false);
    }
  };

  return (
    <View style={[styles.sheet, { paddingBottom: Math.max(bottomInset, 14) }]}>
      <View style={styles.header}>
        <View style={styles.checkCircle}>
          <Ionicons name="checkmark" size={32} color="#fff" />
        </View>
        <Text style={styles.title}>Chuyến đi hoàn tất</Text>
        <Text style={styles.sub}>{placeTime}</Text>
      </View>

      <View style={styles.earnCard}>
        <View style={styles.earnTop}>
          <Text style={styles.earnLabel}>Bạn đã nhận</Text>
          <Text style={styles.earnValue}>{formatTripMoney(net)}</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Cước chuyến · tiền mặt</Text>
          <Text style={styles.rowValue}>{formatTripMoney(gross)}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>
            Chiết khấu nền tảng · {trip.commissionPercent}%
          </Text>
          <Text style={styles.deduct}>-{formatTripMoney(commission)}</Text>
        </View>
        <Text style={styles.note}>
          Phí chiết khấu được trừ từ ví tài xế do khách thanh toán tiền mặt.
        </Text>
      </View>

      <Text style={styles.ratePrompt}>
        Bạn đánh giá {trip.customerFirstName} thế nào?
      </Text>
      <View style={styles.stars}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} onPress={() => setRating(n)} hitSlop={6}>
            <Ionicons
              name={n <= rating ? 'star' : 'star-outline'}
              size={36}
              color={n <= rating ? '#F5B400' : '#CBD5E1'}
            />
          </Pressable>
        ))}
      </View>

      <View style={styles.tags}>
        {RATING_TAGS.map((tag) => {
          const on = tags.includes(tag);
          return (
            <Pressable
              key={tag}
              style={[styles.tag, on ? styles.tagOn : null]}
              onPress={() => toggleTag(tag)}
            >
              <Text style={[styles.tagLabel, on ? styles.tagLabelOn : null]}>
                {tag}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Pressable
        style={[styles.primaryBtn, blocked ? styles.disabled : null]}
        disabled={blocked}
        onPress={handleNext}
      >
        {blocked ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.primaryLabel}>Tìm chuyến tiếp theo →</Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 20,
  },
  header: { alignItems: 'center', marginBottom: 16 },
  checkCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: BRAND.tealDark,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
  },
  sub: {
    marginTop: 4,
    fontSize: 14,
    color: '#64748B',
    fontWeight: '500',
  },
  earnCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    marginBottom: 18,
  },
  earnTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  earnLabel: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  earnValue: { fontSize: 22, fontWeight: '800', color: BRAND.tealDark },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E2E8F0',
    marginVertical: 12,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  rowLabel: { fontSize: 13, color: '#64748B', fontWeight: '500', flex: 1 },
  rowValue: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  deduct: { fontSize: 13, fontWeight: '700', color: '#EF4444' },
  note: {
    marginTop: 6,
    fontSize: 11,
    lineHeight: 16,
    color: '#94A3B8',
    fontStyle: 'italic',
  },
  ratePrompt: {
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 12,
  },
  stars: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 14,
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 18,
  },
  tag: {
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#fff',
  },
  tagOn: {
    borderColor: BRAND.tealDark,
    backgroundColor: BRAND.tealSoft,
  },
  tagLabel: { fontSize: 13, fontWeight: '700', color: '#475569' },
  tagLabelOn: { color: BRAND.tealDark },
  primaryBtn: {
    height: 52,
    borderRadius: 14,
    backgroundColor: BRAND.tealDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryLabel: { color: '#fff', fontWeight: '800', fontSize: 16 },
  disabled: { opacity: 0.65 },
});

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  computePartnerInsights,
  formatVnd,
  loadMyRestaurant,
  loadPartnerOrders,
  type InsightPeriod,
  type PartnerOrder,
  type PartnerRestaurant,
} from '../../src/features/partner/partnerApi';
import { useAuth } from '../../src/providers/AppProviders';
import { BRAND } from '../../src/theme/brand';

const PERIODS: Array<{ key: InsightPeriod; label: string; header: string }> = [
  { key: 'week', label: 'Tuần', header: 'TUẦN NÀY' },
  { key: 'month', label: 'Tháng', header: 'THÁNG NÀY' },
  { key: 'year', label: 'Năm', header: 'NĂM NÀY' },
];

export default function InsightsTabScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  const [period, setPeriod] = useState<InsightPeriod>('week');
  const [restaurant, setRestaurant] = useState<PartnerRestaurant | null>(null);
  const [orders, setOrders] = useState<PartnerOrder[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    if (!user?.id) return;
    try {
      const r = await loadMyRestaurant(user.id);
      setRestaurant(r);
      if (r) {
        setOrders(await loadPartnerOrders(r.id));
      }
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const insights = useMemo(
    () =>
      computePartnerInsights(
        orders,
        period,
        restaurant?.ratingAvg ?? 0,
        restaurant?.ratingCount ?? 0,
        user?.walletBalanceMinor ?? 0,
      ),
    [orders, period, restaurant?.ratingAvg, restaurant?.ratingCount, user?.walletBalanceMinor],
  );

  const maxRev = Math.max(1, ...insights.buckets.map((b) => b.revenueMinor));
  const periodMeta = PERIODS.find((p) => p.key === period)!;

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={BRAND.tealDark} size="large" />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 10, paddingBottom: 32 },
      ]}
    >
      <Text style={styles.title}>Thống kê</Text>

      <View style={styles.segment}>
        {PERIODS.map((p) => {
          const active = p.key === period;
          return (
            <Pressable
              key={p.key}
              style={[styles.segBtn, active && styles.segBtnActive]}
              onPress={() => setPeriod(p.key)}
            >
              <Text style={[styles.segText, active && styles.segTextActive]}>
                {p.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.chartCard}>
        <Text style={styles.periodCaption}>
          {periodMeta.header} · {insights.totalOrders} ĐƠN
        </Text>
        <Text style={styles.bigRevenue}>{formatVnd(insights.totalRevenueMinor)}</Text>

        <View style={styles.barsWrap}>
          {insights.buckets.map((b) => {
            const pct = b.revenueMinor > 0 ? Math.max(12, Math.round((b.revenueMinor / maxRev) * 100)) : 4;
            return (
              <View key={b.label} style={styles.barCol}>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        height: `${pct}%`,
                        backgroundColor: b.isCurrent ? BRAND.tealDark : '#CBD5E1',
                      },
                    ]}
                  />
                </View>
                <Text
                  style={[styles.barLabel, b.isCurrent && styles.barLabelCurrent]}
                >
                  {b.label}
                </Text>
              </View>
            );
          })}
        </View>

        <View style={styles.metricsRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.metricValue}>{formatVnd(insights.avgOrderMinor)}</Text>
            <Text style={styles.metricLabel}>Giá trị đơn TB</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.metricValue}>{insights.declinedPercent}%</Text>
            <Text style={styles.metricLabel}>Tỷ lệ từ chối</Text>
          </View>
        </View>
      </View>

      <Pressable
        style={styles.withdrawCard}
        onPress={() =>
          Alert.alert(
            'Rút tiền',
            `Số dư khả dụng hiện tại: ${formatVnd(insights.availableBalanceMinor)}.`,
          )
        }
      >
        <View style={styles.withdrawIcon}>
          <Ionicons name="wallet-outline" size={22} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.withdrawSub}>Số dư khả dụng có thể rút</Text>
          <Text style={styles.withdrawAmount}>
            {formatVnd(insights.availableBalanceMinor)}
          </Text>
        </View>
      </Pressable>

      <Pressable
        style={styles.ratingRow}
        onPress={() =>
          Alert.alert(
            'Đánh giá từ khách hàng',
            insights.ratingCount > 0
              ? `Điểm trung bình ${insights.ratingAvg.toFixed(1)}★ (${insights.ratingCount} đánh giá).`
              : 'Quán chưa có đánh giá nào.',
          )
        }
      >
        <Text style={styles.ratingLeft}>
          {insights.ratingCount > 0
            ? `${insights.ratingAvg.toFixed(1)}★ (${insights.ratingCount} đánh giá)`
            : 'Chưa có đánh giá'}
        </Text>
        <View style={styles.ratingRight}>
          <Text style={styles.ratingLink}>Xem đánh giá</Text>
          <Ionicons name="chevron-forward" size={16} color={BRAND.text} />
        </View>
      </Pressable>

      <Pressable
        style={styles.payoutRow}
        onPress={() =>
          Alert.alert('Lịch sử thanh toán', 'Chưa có giao dịch rút tiền nào.')
        }
      >
        <View style={styles.payoutIcon}>
          <Ionicons name="time-outline" size={20} color={BRAND.tealDark} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.payoutTitle}>Lịch sử thanh toán</Text>
          <Text style={styles.payoutSub}>Doanh thu và lịch sử rút tiền</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={BRAND.textMuted} />
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BRAND.surface },
  content: { paddingHorizontal: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: BRAND.surface },
  title: { fontSize: 26, fontWeight: '800', color: BRAND.text, marginBottom: 14 },
  segment: {
    flexDirection: 'row',
    backgroundColor: BRAND.surfaceMuted,
    borderRadius: 14,
    padding: 4,
    marginBottom: 16,
  },
  segBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  segBtnActive: { backgroundColor: BRAND.surface },
  segText: { fontSize: 14, fontWeight: '700', color: BRAND.textMuted },
  segTextActive: { color: BRAND.text },
  chartCard: {
    backgroundColor: BRAND.surfaceMuted,
    borderRadius: 18,
    padding: 18,
    marginBottom: 14,
  },
  periodCaption: {
    fontSize: 11,
    fontWeight: '700',
    color: BRAND.textMuted,
    letterSpacing: 0.6,
  },
  bigRevenue: { fontSize: 32, fontWeight: '900', color: BRAND.text, marginTop: 4 },
  barsWrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 110,
    marginTop: 20,
    marginBottom: 18,
    gap: 4,
  },
  barCol: { flex: 1, alignItems: 'center', height: '100%' },
  barTrack: {
    flex: 1,
    width: '100%',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  barFill: { width: '65%', borderRadius: 4, minHeight: 4 },
  barLabel: { fontSize: 11, color: BRAND.textMuted, marginTop: 6, fontWeight: '600' },
  barLabelCurrent: { color: BRAND.text, fontWeight: '800' },
  metricsRow: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: BRAND.border,
    paddingTop: 14,
  },
  metricValue: { fontSize: 17, fontWeight: '800', color: BRAND.text },
  metricLabel: { fontSize: 12, color: BRAND.textMuted, marginTop: 2 },
  withdrawCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: BRAND.tealDark,
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
  },
  withdrawIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  withdrawSub: { fontSize: 12, color: 'rgba(255,255,255,0.85)', fontWeight: '600' },
  withdrawAmount: { fontSize: 20, fontWeight: '900', color: '#fff', marginTop: 2 },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: BRAND.border,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 14,
  },
  ratingLeft: { fontSize: 14, color: BRAND.textMuted, fontWeight: '600' },
  ratingRight: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ratingLink: { fontSize: 14, fontWeight: '800', color: BRAND.text },
  payoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  payoutIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: BRAND.tealSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payoutTitle: { fontSize: 15, fontWeight: '700', color: BRAND.text },
  payoutSub: { fontSize: 12, color: BRAND.textMuted, marginTop: 2 },
});

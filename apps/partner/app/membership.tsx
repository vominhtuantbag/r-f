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
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  PARTNER_MEMBERSHIP_PACKAGES,
  formatVnd,
  loadMyMembershipRequests,
  loadMyRestaurant,
  partnerPlanStatusLabel,
  partnerPlanTierLabel,
  partnerHasActivePaidPlan,
  requestPartnerMembership,
  type PartnerMembershipTier,
  type PartnerRestaurant,
} from '../src/features/partner/partnerApi';
import { useAuth } from '../src/providers/AppProviders';
import { BRAND } from '../src/theme/brand';

function formatDateVi(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export default function MembershipScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [restaurant, setRestaurant] = useState<PartnerRestaurant | null>(null);
  const [pendingTier, setPendingTier] = useState<PartnerMembershipTier | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyTier, setBusyTier] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      const r = await loadMyRestaurant(user.id);
      setRestaurant(r);
      if (r) {
        const reqs = await loadMyMembershipRequests(r.id);
        const pending = reqs.find((x) => x.status === 'pending_approval');
        setPendingTier(pending?.tier ?? null);
      }
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const active = useMemo(
    () => partnerHasActivePaidPlan(restaurant),
    [restaurant],
  );

  const onRegister = async (tier: PartnerMembershipTier) => {
    if (busyTier) return;
    setBusyTier(tier);
    try {
      const res = await requestPartnerMembership(tier);
      Alert.alert('Đã gửi yêu cầu', res.message);
      await load();
    } catch (e) {
      Alert.alert(
        'Không gửi được yêu cầu',
        e instanceof Error ? e.message : 'Vui lòng thử lại.',
      );
    } finally {
      setBusyTier(null);
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator color={BRAND.tealDark} size="large" />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={{
        paddingTop: insets.top + 12,
        paddingBottom: insets.bottom + 28,
        paddingHorizontal: 16,
      }}
    >
      <View style={styles.headerRow}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <Ionicons name="chevron-back" size={24} color={BRAND.tealDark} />
        </Pressable>
        <Text style={styles.title}>Gói hội viên</Text>
        <View style={{ width: 24 }} />
      </View>

      <View style={styles.currentCard}>
        <Text style={styles.currentEyebrow}>Gói hiện tại</Text>
        <Text style={styles.currentName}>
          {restaurant
            ? partnerPlanTierLabel(restaurant.partnerPlanTier)
            : 'Mặc định'}
        </Text>
        <View style={styles.badgeRow}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>
              {restaurant
                ? partnerPlanStatusLabel(restaurant.partnerPlanStatus)
                : 'Mặc định'}
            </Text>
          </View>
          {active ? (
            <Text style={styles.rankHint}>
              Hạng Gợi ý #{
                PARTNER_MEMBERSHIP_PACKAGES.find(
                  (p) => p.tier === restaurant?.partnerPlanTier,
                )?.rank ?? '—'
              }
            </Text>
          ) : null}
        </View>
        <Text style={styles.dateLine}>
          Ngày đăng ký: {formatDateVi(restaurant?.partnerPlanRegisteredAt ?? null)}
        </Text>
        <Text style={styles.dateLine}>
          Ngày hết hạn: {formatDateVi(restaurant?.partnerPlanExpiresAt ?? null)}
        </Text>
        {pendingTier ? (
          <Text style={styles.pendingNote}>
            Đang chờ duyệt: {partnerPlanTierLabel(pendingTier)}
          </Text>
        ) : null}
      </View>

      <Text style={styles.sectionTitle}>Chọn gói đăng ký</Text>
      <Text style={styles.sectionSub}>
        Sau khi gửi yêu cầu, quản trị viên sẽ liên hệ và duyệt. Chỉ gói Đang hoạt
        động mới mở nút Nhận đơn và ưu tiên Gợi ý.
      </Text>

      {PARTNER_MEMBERSHIP_PACKAGES.map((pkg) => {
        const isCurrent =
          active && restaurant?.partnerPlanTier === pkg.tier;
        const isPending = pendingTier === pkg.tier;
        return (
          <View
            key={pkg.tier}
            style={[styles.pkgCard, pkg.tier === 'cao_cap' && styles.pkgCardFeatured]}
          >
            <View style={styles.pkgTop}>
              <Text style={styles.pkgName}>{pkg.name}</Text>
              <Text style={styles.pkgPrice}>{formatVnd(pkg.priceMinor)}/tháng</Text>
            </View>
            <Text style={styles.pkgRank}>Vị trí Gợi ý thứ {pkg.rank}</Text>
            {pkg.perks.map((perk) => (
              <View key={perk} style={styles.perkRow}>
                <Ionicons name="checkmark-circle" size={16} color={BRAND.tealDark} />
                <Text style={styles.perkText}>{perk}</Text>
              </View>
            ))}
            <Pressable
              style={[
                styles.cta,
                (isCurrent || isPending || Boolean(pendingTier)) && styles.ctaDisabled,
              ]}
              disabled={isCurrent || isPending || Boolean(pendingTier) || busyTier === pkg.tier}
              onPress={() => void onRegister(pkg.tier)}
            >
              {busyTier === pkg.tier ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.ctaLabel}>
                  {isCurrent
                    ? 'Đang dùng gói này'
                    : isPending
                      ? 'Đang chờ duyệt'
                      : pendingTier
                        ? 'Đã có yêu cầu chờ duyệt'
                        : 'Đăng ký gói'}
                </Text>
              )}
            </Pressable>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BRAND.tealSoft },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BRAND.tealSoft,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: BRAND.tealDark,
  },
  currentCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#B7E4E9',
    marginBottom: 20,
  },
  currentEyebrow: { fontSize: 12, fontWeight: '700', color: '#64748B' },
  currentName: {
    marginTop: 4,
    fontSize: 22,
    fontWeight: '800',
    color: BRAND.tealDark,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
  },
  badge: {
    backgroundColor: BRAND.tealSoft,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: { fontSize: 12, fontWeight: '700', color: BRAND.tealDark },
  rankHint: { fontSize: 12, fontWeight: '600', color: '#0F766E' },
  dateLine: { marginTop: 6, fontSize: 13, color: '#475569' },
  pendingNote: {
    marginTop: 10,
    fontSize: 13,
    fontWeight: '700',
    color: '#B45309',
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: BRAND.tealDark,
    marginBottom: 4,
  },
  sectionSub: {
    fontSize: 13,
    lineHeight: 19,
    color: '#64748B',
    marginBottom: 14,
  },
  pkgCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 12,
  },
  pkgCardFeatured: {
    borderColor: BRAND.tealDark,
    borderWidth: 1.5,
  },
  pkgTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 8,
  },
  pkgName: { fontSize: 17, fontWeight: '800', color: '#0F172A', flex: 1 },
  pkgPrice: { fontSize: 15, fontWeight: '800', color: BRAND.tealDark },
  pkgRank: {
    marginTop: 4,
    marginBottom: 8,
    fontSize: 12,
    fontWeight: '700',
    color: '#0F766E',
  },
  perkRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 6,
  },
  perkText: { flex: 1, fontSize: 13, lineHeight: 18, color: '#334155' },
  cta: {
    marginTop: 12,
    height: 46,
    borderRadius: 12,
    backgroundColor: BRAND.tealDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaDisabled: { backgroundColor: '#94A3B8' },
  ctaLabel: { color: '#fff', fontWeight: '800', fontSize: 15 },
});

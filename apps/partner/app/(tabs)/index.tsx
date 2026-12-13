import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getSupabase, isSupabaseMockMode } from '@ridefood/supabase';
import {
  formatVnd,
  getGreetingVi,
  partnerOrderNetRevenueMinor,
  loadMyRestaurant,
  loadPartnerMenu,
  loadPartnerOrders,
  partnerCanClaimOrder,
  partnerHasActivePaidPlan,
  partnerCanMarkReady,
  partnerClaimFoodOrder,
  partnerMarkFoodReady,
  toggleRestaurantOpen,
  updatePartnerOrderStatus,
  type PartnerOrder,
  type PartnerRestaurant,
} from '../../src/features/partner/partnerApi';
import { useAuth } from '../../src/providers/AppProviders';
import { BRAND } from '../../src/theme/brand';

export default function OrdersTabScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  const [restaurant, setRestaurant] = useState<PartnerRestaurant | null>(null);
  const [orders, setOrders] = useState<PartnerOrder[]>([]);
  const [menuCount, setMenuCount] = useState(0);
  const [inProgressTab, setInProgressTab] = useState<'preparing' | 'ready'>('preparing');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const createdAnchors = useRef<Map<string, number>>(new Map());
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!user?.id) return;
    try {
      const r = await loadMyRestaurant(user.id);
      setRestaurant(r);
      if (r) {
        const [ords, menu] = await Promise.all([
          loadPartnerOrders(r.id),
          loadPartnerMenu(r.id),
        ]);
        setOrders(ords);
        setMenuCount(menu.items.length);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Đồng hồ 1 giây, mốc created_at giữ cố định theo từng đơn.
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const anchorCreatedMs = (order: PartnerOrder) => {
    const known = createdAnchors.current.get(order.id);
    if (known != null) return known;
    const parsed = Date.parse(order.createdAt);
    if (!Number.isFinite(parsed)) return Date.now();
    createdAnchors.current.set(order.id, parsed);
    return parsed;
  };

  useEffect(() => {
    if (isSupabaseMockMode() || !restaurant?.id) return;
    const sb = getSupabase();
    const channel = sb
      .channel(`partner-orders-${restaurant.id}-${Date.now()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'food_orders', filter: `restaurant_id=eq.${restaurant.id}` },
        () => void loadData(),
      )
      .subscribe();
    return () => {
      void sb.removeChannel(channel);
    };
  }, [restaurant?.id, loadData]);

  // Doanh thu / số đơn hôm nay — chỉ khi Hoàn thành (delivered), không tính Đã xong / đang giao / hủy
  const todayStats = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    let sales = 0;
    let count = 0;
    for (const o of orders) {
      if (o.status !== 'delivered') continue;
      if (new Date(o.createdAt) >= start) {
        sales += partnerOrderNetRevenueMinor(o);
        count += 1;
      }
    }
    return { sales, count };
  }, [orders]);

  const newOrders = useMemo(
    () => orders.filter((o) => o.status === 'pending'),
    [orders],
  );
  const preparingOrders = useMemo(
    () => orders.filter((o) => o.status === 'accepted' || o.status === 'preparing'),
    [orders],
  );
  const readyOrders = useMemo(
    () => orders.filter((o) => o.status === 'ready' || o.status === 'picked_up'),
    [orders],
  );

  const onToggleOpen = async (val: boolean) => {
    if (!restaurant) return;
    setRestaurant({ ...restaurant, isOpen: val });
    try {
      await toggleRestaurantOpen(restaurant.id, val);
    } catch (e) {
      setRestaurant({ ...restaurant, isOpen: !val });
      Alert.alert('Lỗi', e instanceof Error ? e.message : 'Không cập nhật được trạng thái quán');
    }
  };

  const onOrderAction = async (
    orderId: string,
    next: 'accepted' | 'preparing' | 'ready' | 'cancelled',
  ) => {
    try {
      await updatePartnerOrderStatus(orderId, next);
      await loadData();
    } catch (e) {
      Alert.alert('Lỗi', e instanceof Error ? e.message : 'Không cập nhật được đơn hàng');
    }
  };

  const onPartnerClaim = async (orderId: string) => {
    if (actionBusyId) return;
    setActionBusyId(orderId);
    try {
      await partnerClaimFoodOrder(orderId);
      await loadData();
    } catch (e) {
      Alert.alert(
        'Không nhận được đơn',
        e instanceof Error ? e.message : 'Đơn đã được tài xế khác nhận',
      );
      await loadData();
    } finally {
      setActionBusyId(null);
    }
  };

  const onPartnerReady = async (orderId: string) => {
    if (actionBusyId) return;
    setActionBusyId(orderId);
    try {
      await partnerMarkFoodReady(orderId);
      await loadData();
    } catch (e) {
      Alert.alert(
        'Không đánh dấu Đã xong',
        e instanceof Error ? e.message : 'Vui lòng thử lại.',
      );
      await loadData();
    } finally {
      setActionBusyId(null);
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator color={BRAND.tealDark} size="large" />
      </View>
    );
  }

  // No restaurant created yet -> prompt setup wizard
  if (!restaurant) {
    return (
      <View style={[styles.center, { paddingTop: insets.top, paddingHorizontal: 24 }]}>
        <View style={styles.emptyIconBox}>
          <Ionicons name="storefront-outline" size={36} color={BRAND.tealDark} />
        </View>
        <Text style={styles.emptyTitle}>Chưa có hồ sơ quán ăn</Text>
        <Text style={styles.emptySub}>
          Hoàn tất 2 bước thiết lập quán để bắt đầu nhận đơn giao đồ ăn trên Hỏa Tiễn.
        </Text>
        <Pressable
          style={styles.primaryBtn}
          onPress={() => router.push('/onboarding/step1')}
        >
          <Text style={styles.primaryBtnLabel}>Thiết lập quán ngay</Text>
        </Pressable>
      </View>
    );
  }

  // Pending Review / Pre-Live State (partner3-1)
  if (!restaurant.isApproved) {
    const docsApproved = restaurant.meta.documentsStatus === 'approved';
    return (
      <ScrollView
        style={styles.root}
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 12, paddingBottom: 32 },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadData();
            }}
          />
        }
      >
        <View style={styles.storeHeader}>
          {restaurant.logoUrl ? (
            <Image source={{ uri: restaurant.logoUrl }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, styles.avatarFallback]}>
              <Ionicons name="storefront" size={24} color={BRAND.tealDark} />
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.storeName}>{restaurant.name}</Text>
            <Text style={styles.storeSub}>Chưa hoạt động</Text>
          </View>
        </View>

        <View style={styles.warmBanner}>
          <Ionicons name="hourglass-outline" size={26} color={BRAND.warmAccent} />
          <Text style={styles.warmTitle}>Chúng tôi đang xét duyệt quán của bạn</Text>
          <Text style={styles.warmBody}>
            Thường trong vòng 24 giờ. Chúng tôi sẽ thông báo ngay khi quán có thể nhận đơn.
            Trong lúc chờ, hãy hoàn thiện thực đơn nhé.
          </Text>
        </View>

        <View style={styles.timeline}>
          <TimelineStep
            done
            title="Thông tin quán"
            subtitle="Đã nhận"
            showLine
          />
          <TimelineStep
            done={docsApproved}
            pending={!docsApproved}
            title="Giấy tờ hồ sơ"
            subtitle={docsApproved ? 'Đã duyệt' : 'Đang xét duyệt'}
            showLine
            chevron
          />
          <TimelineStep
            done={menuCount > 0}
            pending={menuCount === 0}
            title="Thực đơn"
            subtitle={menuCount > 0 ? `Đã có ${menuCount} món` : 'Chưa có món'}
            showLine
            chevron
            onPress={() => router.push('/(tabs)/menu')}
          />
          <TimelineStep
            title="Bắt đầu bán"
            subtitle="Sẵn sàng nhận đơn"
          />
        </View>

        <Pressable
          style={[styles.primaryBtn, { marginTop: 20 }]}
          onPress={() => router.push('/(tabs)/menu')}
        >
          <Text style={styles.primaryBtnLabel}>Thêm món vào thực đơn</Text>
        </Pressable>
      </ScrollView>
    );
  }

  // Live Active State (partner3-2)
  const activeList = inProgressTab === 'preparing' ? preparingOrders : readyOrders;

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 12, paddingBottom: 32 },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            void loadData();
          }}
        />
      }
    >
      <View style={styles.liveHeader}>
        <View style={styles.storeHeaderLeft}>
          {restaurant.logoUrl ? (
            <Image source={{ uri: restaurant.logoUrl }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, styles.avatarFallback]}>
              <Ionicons name="storefront" size={24} color={BRAND.tealDark} />
            </View>
          )}
          <View>
            <Text style={styles.greeting}>{getGreetingVi()}</Text>
            <Text style={styles.storeName}>{restaurant.name}</Text>
          </View>
        </View>

        <View style={styles.openPill}>
          <View
            style={[
              styles.statusDot,
              { backgroundColor: restaurant.isOpen ? BRAND.tealDark : '#94A3B8' },
            ]}
          />
          <Text style={styles.openLabel}>
            {restaurant.isOpen ? 'Đang mở cửa' : 'Tạm đóng'}
          </Text>
          <Switch
            value={restaurant.isOpen}
            onValueChange={(v) => void onToggleOpen(v)}
            trackColor={{ false: '#CBD5E1', true: BRAND.tealDark }}
            thumbColor="#FFFFFF"
          />
        </View>
      </View>

      <View style={styles.summaryCard}>
        <View style={styles.summaryCol}>
          <Text style={styles.summaryValue}>{formatVnd(todayStats.sales)}</Text>
          <Text style={styles.summaryLabel}>Doanh thu hôm nay</Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryCol}>
          <Text style={styles.summaryValue}>{todayStats.count}</Text>
          <Text style={styles.summaryLabel}>Số đơn hôm nay</Text>
        </View>
      </View>

      <Text style={styles.sectionTitle}>Đơn mới · {newOrders.length}</Text>
      {newOrders.length === 0 ? (
        <View style={styles.emptyCard}>
          <Ionicons name="notifications-outline" size={26} color={BRAND.textMuted} />
          <View style={{ flex: 1 }}>
            <Text style={styles.emptyCardTitle}>Chưa có đơn mới</Text>
            <Text style={styles.emptyCardSub}>Đơn hàng mới sẽ hiển thị tại đây</Text>
          </View>
        </View>
      ) : (
        newOrders.map((o) => {
          const createdMs = anchorCreatedMs(o);
          const canClaim = partnerCanClaimOrder(
            { ...o, createdAt: new Date(createdMs).toISOString() },
            restaurant,
            nowMs,
          );
          const paid = partnerHasActivePaidPlan(restaurant, nowMs);
          const waitLeft = Math.max(0, 120 - Math.floor((nowMs - createdMs) / 1000));
          return (
            <View key={o.id} style={styles.orderCard}>
              <View style={styles.orderRow}>
                <Text style={styles.orderCode}>#{o.code}</Text>
                <Text style={styles.orderTotal}>{formatVnd(o.totalMinor)}</Text>
              </View>
              <Text style={{ fontSize: 12, color: BRAND.textMuted, marginTop: 4 }}>
                {o.driverId || o.acceptedBy
                  ? 'Đơn đã được nhận'
                  : paid
                    ? waitLeft > 0
                      ? `Chờ tài xế · Mở Nhận đơn sau ${waitLeft}s`
                      : 'Chưa có tài xế — bạn có thể nhận đơn'
                    : restaurant.partnerPlanStatus === 'pending_approval'
                      ? 'Gói đang chờ duyệt — chỉ xem đơn'
                      : restaurant.partnerPlanStatus === 'expired'
                        ? 'Gói đã hết hạn — gia hạn để nhận đơn'
                        : 'Gói Mặc định: chỉ xem đơn (không nhận)'}
              </Text>
              <View style={styles.orderActions}>
                {canClaim ? (
                  <Pressable
                    style={[styles.acceptBtn, { flex: 1 }]}
                    onPress={() => void onPartnerClaim(o.id)}
                    disabled={actionBusyId === o.id}
                  >
                    {actionBusyId === o.id ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <Text style={styles.acceptLabel}>Nhận đơn</Text>
                    )}
                  </Pressable>
                ) : (
                  <View style={[styles.rejectBtn, { flex: 1, opacity: 0.85 }]}>
                    <Text style={styles.rejectLabel}>
                      {paid ? 'Đang chờ tài xế' : 'Chỉ xem'}
                    </Text>
                  </View>
                )}
              </View>
            </View>
          );
        })
      )}

      <View style={styles.sectionRow}>
        <Text style={styles.sectionTitle}>Đang xử lý</Text>
        <Pressable onPress={() => router.push('/(tabs)/insights')}>
          <Text style={styles.historyLink}>Lịch sử</Text>
        </Pressable>
      </View>

      <View style={styles.segment}>
        <Pressable
          style={[
            styles.segmentBtn,
            inProgressTab === 'preparing' && styles.segmentBtnActive,
          ]}
          onPress={() => setInProgressTab('preparing')}
        >
          <Text
            style={[
              styles.segmentLabel,
              inProgressTab === 'preparing' && styles.segmentLabelActive,
            ]}
          >
            Đang chuẩn bị · {preparingOrders.length}
          </Text>
        </Pressable>
        <Pressable
          style={[
            styles.segmentBtn,
            inProgressTab === 'ready' && styles.segmentBtnActive,
          ]}
          onPress={() => setInProgressTab('ready')}
        >
          <Text
            style={[
              styles.segmentLabel,
              inProgressTab === 'ready' && styles.segmentLabelActive,
            ]}
          >
            Sẵn sàng giao · {readyOrders.length}
          </Text>
        </Pressable>
      </View>

      {activeList.length === 0 ? (
        <Text style={styles.kitchenEmpty}>Hiện chưa có đơn nào trong bếp</Text>
      ) : (
        activeList.map((o) => (
          <View key={o.id} style={styles.orderCard}>
            <View style={styles.orderRow}>
              <Text style={styles.orderCode}>#{o.code}</Text>
              <Text style={styles.orderTotal}>{formatVnd(o.totalMinor)}</Text>
            </View>
            {inProgressTab === 'preparing' && partnerCanMarkReady(o) ? (
              <Pressable
                style={styles.acceptBtn}
                onPress={() => void onPartnerReady(o.id)}
                disabled={actionBusyId === o.id}
              >
                {actionBusyId === o.id ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.acceptLabel}>Đã xong</Text>
                )}
              </Pressable>
            ) : (
              <Text style={styles.readyHint}>
                {inProgressTab === 'ready'
                  ? o.status === 'picked_up'
                    ? 'Tài xế đang giao hàng'
                    : 'Đã xong món · Chờ tài xế giao'
                  : 'Đang chờ bếp / tài xế'}
              </Text>
            )}
          </View>
        ))
      )}
    </ScrollView>
  );
}

function TimelineStep({
  done,
  pending,
  title,
  subtitle,
  showLine,
  chevron,
  onPress,
}: {
  done?: boolean;
  pending?: boolean;
  title: string;
  subtitle: string;
  showLine?: boolean;
  chevron?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable style={styles.stepRow} onPress={onPress} disabled={!onPress}>
      <View style={styles.stepLeft}>
        <View
          style={[
            styles.stepDot,
            done
              ? { backgroundColor: BRAND.tealDark }
              : pending
                ? { backgroundColor: BRAND.warmAccent }
                : { backgroundColor: BRAND.border },
          ]}
        >
          {done ? (
            <Ionicons name="checkmark" size={14} color="#fff" />
          ) : pending ? (
            <Ionicons name="hourglass" size={13} color="#fff" />
          ) : null}
        </View>
        {showLine ? <View style={styles.stepLine} /> : null}
      </View>
      <View style={styles.stepBody}>
        <Text style={styles.stepTitle}>{title}</Text>
        <Text style={styles.stepSub}>{subtitle}</Text>
      </View>
      {chevron ? (
        <Ionicons name="chevron-forward" size={18} color={BRAND.textMuted} />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BRAND.surface },
  content: { paddingHorizontal: 16 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BRAND.surface,
  },
  emptyIconBox: {
    width: 72,
    height: 72,
    borderRadius: 20,
    backgroundColor: BRAND.tealSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyTitle: { fontSize: 19, fontWeight: '800', color: BRAND.text },
  emptySub: {
    fontSize: 14,
    color: BRAND.textMuted,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 20,
    lineHeight: 20,
  },
  storeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 18,
  },
  liveHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 16,
  },
  storeHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  avatar: { width: 46, height: 46, borderRadius: 12 },
  avatarFallback: {
    backgroundColor: BRAND.tealSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  greeting: { fontSize: 12, color: BRAND.textMuted, fontWeight: '600' },
  storeName: { fontSize: 18, fontWeight: '800', color: BRAND.text },
  storeSub: { fontSize: 13, color: BRAND.textMuted, marginTop: 2 },
  openPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: BRAND.border,
    borderRadius: 999,
    paddingLeft: 10,
    paddingRight: 4,
    paddingVertical: 2,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  openLabel: { fontSize: 12, fontWeight: '700', color: BRAND.text },
  warmBanner: {
    backgroundColor: BRAND.warmBg,
    borderWidth: 1,
    borderColor: BRAND.warmBorder,
    borderRadius: 18,
    padding: 18,
    marginBottom: 22,
    gap: 8,
  },
  warmTitle: { fontSize: 18, fontWeight: '800', color: BRAND.text },
  warmBody: { fontSize: 14, color: BRAND.textSecondary, lineHeight: 20 },
  timeline: { paddingHorizontal: 4 },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, minHeight: 62 },
  stepLeft: { alignItems: 'center', width: 26 },
  stepDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLine: {
    width: 2,
    flex: 1,
    backgroundColor: BRAND.border,
    marginVertical: 4,
  },
  stepBody: { flex: 1, paddingBottom: 14 },
  stepTitle: { fontSize: 15, fontWeight: '700', color: BRAND.text },
  stepSub: { fontSize: 13, color: BRAND.textMuted, marginTop: 2 },
  summaryCard: {
    flexDirection: 'row',
    backgroundColor: BRAND.surfaceMuted,
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
  },
  summaryCol: { flex: 1 },
  summaryDivider: { width: 1, backgroundColor: BRAND.border, marginHorizontal: 14 },
  summaryValue: { fontSize: 20, fontWeight: '800', color: BRAND.text },
  summaryLabel: { fontSize: 12, color: BRAND.textMuted, marginTop: 4 },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 18,
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: BRAND.text, marginBottom: 10 },
  historyLink: { fontSize: 14, fontWeight: '700', color: BRAND.tealDark },
  emptyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: BRAND.surfaceMuted,
    borderRadius: 14,
    padding: 16,
  },
  emptyCardTitle: { fontSize: 15, fontWeight: '700', color: BRAND.text },
  emptyCardSub: { fontSize: 13, color: BRAND.textMuted, marginTop: 2 },
  segment: {
    flexDirection: 'row',
    backgroundColor: BRAND.surfaceMuted,
    borderRadius: 12,
    padding: 4,
    marginBottom: 14,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  segmentBtnActive: { backgroundColor: BRAND.surface },
  segmentLabel: { fontSize: 13, fontWeight: '700', color: BRAND.textMuted },
  segmentLabelActive: { color: BRAND.text },
  kitchenEmpty: {
    textAlign: 'center',
    color: BRAND.textMuted,
    fontSize: 14,
    marginTop: 18,
  },
  orderCard: {
    borderWidth: 1,
    borderColor: BRAND.border,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    gap: 10,
  },
  orderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  orderCode: { fontSize: 15, fontWeight: '800', color: BRAND.text },
  orderTotal: { fontSize: 15, fontWeight: '800', color: BRAND.tealDark },
  orderActions: { flexDirection: 'row', gap: 10 },
  rejectBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: BRAND.dangerSoft,
    alignItems: 'center',
  },
  rejectLabel: { color: BRAND.danger, fontWeight: '700', fontSize: 14 },
  acceptBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: BRAND.tealDark,
    alignItems: 'center',
  },
  acceptLabel: { color: '#fff', fontWeight: '700', fontSize: 14 },
  readyHint: { fontSize: 13, color: BRAND.tealDark, fontWeight: '600' },
  primaryBtn: {
    height: 50,
    borderRadius: 999,
    backgroundColor: BRAND.tealDark,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  primaryBtnLabel: { color: '#fff', fontSize: 15, fontWeight: '800' },
});

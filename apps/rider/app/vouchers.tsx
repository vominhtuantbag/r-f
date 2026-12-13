import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getSupabase, rpcClaimVoucher, rpcListMyVouchers } from '@ridefood/supabase';
import { formatVnd } from '../src/features/food/hooks/useRestaurantDetail';
import { useAuth } from '../src/providers/AppProviders';

const PRIMARY = '#1BA8B5';
const SOFT = '#EBF9FA';

type Tab = 'available' | 'reserved' | 'past';

interface WalletVoucher {
  id: string;
  code: string;
  title: string;
  status: string;
  fundingSource: string;
  restaurantName: string | null;
  settlementType: string;
  discountType: string;
  discountValue: number;
  minOrderMinor: number;
  validTo: string | null;
  inactiveReason: string | null;
}

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN');
}

export default function VouchersScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>('available');
  const [code, setCode] = useState('');
  const [rows, setRows] = useState<WalletVoucher[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await rpcListMyVouchers();
      setRows(
        data.map((r) => ({
          id: String(r.id ?? ''),
          code: String(r.code ?? ''),
          title: String(r.title ?? ''),
          status: String(r.display_status ?? r.status ?? 'available'),
          fundingSource: String(r.funding_source ?? 'admin'),
          restaurantName: r.restaurant_name ? String(r.restaurant_name) : null,
          settlementType: String(r.settlement_type ?? 'direct_discount'),
          discountType: String(r.discount_type ?? 'fixed'),
          discountValue: Number(r.discount_value ?? 0),
          minOrderMinor: Number(r.min_order_minor ?? 0),
          validTo: r.valid_to ? String(r.valid_to) : null,
          inactiveReason: r.inactive_reason ? String(r.inactive_reason) : null,
        })).filter((row) => row.inactiveReason !== 'Quán đã gỡ ưu đãi'),
      );
    } catch (e) {
      if (!silent) {
        Alert.alert('Không tải được ví', e instanceof Error ? e.message : 'Thử lại sau.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!user?.id) return;
    const sb = getSupabase();
    const topic = `rider-voucher-wallet-${user.id}-${Math.random().toString(36).slice(2, 10)}`;
    const channel = sb.channel(topic);
    const refresh = () => void load(true);
    channel.on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'user_vouchers',
        filter: `user_id=eq.${user.id}`,
      },
      refresh,
    );
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'restaurant_discounts' },
      refresh,
    );
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'voucher_definitions' },
      refresh,
    );
    channel.subscribe();
    return () => {
      void sb.removeChannel(channel);
    };
  }, [load, user?.id]);

  const filtered = useMemo(() => {
    if (tab === 'available') return rows.filter((r) => r.status === 'available');
    if (tab === 'reserved') return rows.filter((r) => r.status === 'reserved');
    return rows.filter((r) => r.status === 'used' || r.status === 'expired' || r.status === 'released');
  }, [rows, tab]);

  const onClaim = async () => {
    const next = code.trim();
    if (!next || busy) return;
    setBusy(true);
    try {
      const res = await rpcClaimVoucher(next);
      if (!res.ok) {
        Alert.alert('Không lưu được mã', res.message || 'Mã không hợp lệ.');
      } else {
        setCode('');
        Alert.alert('Đã lưu', res.message || 'Đã lưu mã vào Ví Voucher.');
        await load();
      }
    } catch (e) {
      Alert.alert('Lỗi', e instanceof Error ? e.message : 'Không lưu được mã.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: 32, paddingHorizontal: 16 }}
    >
      <View style={styles.head}>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Ionicons name="chevron-back" size={24} color={PRIMARY} />
        </Pressable>
        <Text style={styles.title}>Ví Voucher</Text>
        <View style={{ width: 24 }} />
      </View>

      <View style={styles.claimRow}>
        <TextInput
          style={styles.input}
          value={code}
          onChangeText={setCode}
          placeholder="Nhập mã ưu đãi / voucher"
          autoCapitalize="characters"
          placeholderTextColor="#94A3B8"
        />
        <Pressable style={styles.claimBtn} onPress={() => void onClaim()} disabled={busy}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.claimLabel}>Lưu mã</Text>}
        </Pressable>
      </View>

      <View style={styles.tabs}>
        {(
          [
            ['available', 'Khả dụng'],
            ['reserved', 'Đang giữ chỗ'],
            ['past', 'Đã dùng / Hết hạn'],
          ] as const
        ).map(([key, label]) => (
          <Pressable
            key={key}
            style={[styles.tab, tab === key && styles.tabOn]}
            onPress={() => setTab(key)}
          >
            <Text style={[styles.tabText, tab === key && styles.tabTextOn]}>{label}</Text>
          </Pressable>
        ))}
      </View>

      {loading ? <ActivityIndicator color={PRIMARY} style={{ marginTop: 24 }} /> : null}
      {!loading && filtered.length === 0 ? (
        <Text style={styles.empty}>Chưa có voucher trong mục này.</Text>
      ) : null}

      {filtered.map((v) => {
        const benefit =
          v.settlementType === 'wallet_credit'
            ? `Hoàn tiền vào Ví Hỏa Tiễn ${v.discountType === 'percent' ? `${v.discountValue}%` : formatVnd(v.discountValue)}`
            : v.discountType === 'percent'
              ? `Giảm ${v.discountValue}%`
              : `Giảm ${formatVnd(v.discountValue)}`;
        return (
          <View key={v.id} style={styles.card}>
            <Text style={styles.cardTitle}>{v.title}</Text>
            <Text style={styles.code}>{v.code}</Text>
            <Text style={styles.badge}>
              {v.fundingSource === 'partner'
                ? `Ưu đãi của quán ${v.restaurantName ?? ''}`.trim()
                : 'Ưu đãi Hỏa Tiễn'}
            </Text>
            <Text style={styles.meta}>{benefit}</Text>
            <Text style={styles.meta}>Đơn tối thiểu {formatVnd(v.minOrderMinor)}</Text>
            <Text style={styles.meta}>Hết hạn {formatDate(v.validTo)}</Text>
            {v.status === 'available' ? (
              <Pressable style={styles.useBtn} onPress={() => router.push('/(tabs)/food')}>
                <Text style={styles.useLabel}>Dùng ngay</Text>
              </Pressable>
            ) : (
              <Text style={styles.status}>
                {v.inactiveReason
                  ? v.inactiveReason
                  : v.status === 'reserved'
                    ? 'Đang giữ chỗ'
                    : v.status === 'used'
                      ? 'Đã dùng'
                      : v.status === 'expired'
                        ? 'Hết hạn'
                        : 'Đã hoàn lại'}
              </Text>
            )}
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: SOFT },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  title: { fontSize: 20, fontWeight: '800', color: PRIMARY },
  claimRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  input: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#B7E4E9',
    paddingHorizontal: 12,
    height: 46,
    fontWeight: '700',
  },
  claimBtn: {
    backgroundColor: PRIMARY,
    borderRadius: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  claimLabel: { color: '#fff', fontWeight: '800' },
  tabs: { flexDirection: 'row', gap: 6, marginBottom: 12 },
  tab: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 999,
    paddingVertical: 8,
    alignItems: 'center',
  },
  tabOn: { backgroundColor: PRIMARY },
  tabText: { fontSize: 11, fontWeight: '700', color: '#64748B', textAlign: 'center' },
  tabTextOn: { color: '#fff' },
  empty: { textAlign: 'center', color: '#64748B', marginTop: 24 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#B7E4E9',
  },
  cardTitle: { fontWeight: '800', color: '#0F172A', fontSize: 16 },
  code: { marginTop: 4, fontWeight: '700', color: PRIMARY },
  badge: { marginTop: 6, fontSize: 12, fontWeight: '700', color: '#0F766E' },
  meta: { marginTop: 4, fontSize: 13, color: '#475569' },
  useBtn: {
    marginTop: 10,
    height: 40,
    borderRadius: 10,
    backgroundColor: PRIMARY,
    alignItems: 'center',
    justifyContent: 'center',
  },
  useLabel: { color: '#fff', fontWeight: '800' },
  status: { marginTop: 8, fontWeight: '700', color: '#64748B' },
});

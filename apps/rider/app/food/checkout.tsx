import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getSupabase, isSupabaseMockMode, rpcReserveOrderVoucher } from '@ridefood/supabase';
import { useCart } from '../../src/features/cart/CartContext';
import { formatVnd } from '../../src/features/food/hooks/useRestaurantDetail';
import { useAuth } from '../../src/providers/AppProviders';

const PRIMARY = '#1BA8B5';
const SECONDARY = '#24B8C4';
const SOFT_TINT = '#EBF9FA';
const TEXT_DARK = '#0F172A';
const TEXT_MUTED = '#64748B';
const BORDER = '#E2E8F0';

interface PickupInfo {
  name: string;
  phone: string;
  address: string;
  marketId: string | null;
  zoneId: string | null;
}

export default function FoodCheckoutConfirmScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    restaurantId?: string;
    restaurantName?: string;
    paymentMethod?: string;
    deliveryFee?: string;
    restaurantDiscount?: string;
    promoDiscount?: string;
    promoCode?: string;
    promoId?: string;
    userVoucherId?: string;
  }>();

  const { user, market } = useAuth();
  const { lines, subtotalMinor, clear } = useCart();

  const restaurantId = params.restaurantId || lines[0]?.restaurantId || '';
  const paymentMethod = params.paymentMethod === 'wallet' ? 'wallet' : 'cash';
  const deliveryFeeMinor = Number(params.deliveryFee || 15_000) || 15_000;
  const restaurantDiscountMinor = Math.max(0, Number(params.restaurantDiscount || 0) || 0);
  const promoDiscountMinor = Math.max(0, Number(params.promoDiscount || 0) || 0);
  const promoCode = params.promoCode || '';
  const promoId = params.promoId || null;
  const userVoucherId = params.userVoucherId || '';

  const [pickup, setPickup] = useState<PickupInfo>({
    name: params.restaurantName || lines[0]?.restaurantName || 'Quán ăn',
    phone: '',
    address: 'Đang tải địa chỉ quán...',
    marketId: null,
    zoneId: null,
  });

  // Điểm giao (editable via modal)
  const [recipientName, setRecipientName] = useState(
    () => [user?.lastName, user?.firstName].filter(Boolean).join(' ') || 'Khách hàng',
  );
  const [recipientPhone, setRecipientPhone] = useState(() => user?.phone || '');
  const [deliveryAddress, setDeliveryAddress] = useState('Vị trí hiện tại của bạn');
  const [deliveryNote, setDeliveryNote] = useState('');

  // Edit modals
  const [editDropoffOpen, setEditDropoffOpen] = useState(false);
  const [draftName, setDraftName] = useState(recipientName);
  const [draftPhone, setDraftPhone] = useState(recipientPhone);
  const [draftAddress, setDraftAddress] = useState(deliveryAddress);

  const [editNoteOpen, setEditNoteOpen] = useState(false);
  const [draftNote, setDraftNote] = useState('');

  const [feeInfoOpen, setFeeInfoOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Tải thông tin Điểm lấy trực tiếp từ Supabase (`restaurants` + `app_settings`)
  useEffect(() => {
    if (!restaurantId || isSupabaseMockMode()) return;
    let alive = true;
    const sb = getSupabase() as any;
    void Promise.all([
      sb
        .from('restaurants')
        .select('id, name, address, market_id, zone_id, owner_id')
        .eq('id', restaurantId)
        .maybeSingle(),
      sb
        .from('app_settings')
        .select('key, value')
        .in('key', ['partner_restaurant_meta', 'admin_restaurant_meta']),
    ])
      .then(async ([restRes, metaRes]: [any, any]) => {
        if (!alive) return;
        const r = restRes.data;
        if (!r) return;
        const metaRows = (metaRes.data ?? []) as Array<{ key: string; value: any }>;
        const adminMeta = metaRows.find((m) => m.key === 'admin_restaurant_meta')?.value?.[restaurantId];
        let phone = String(adminMeta?.phone ?? '').trim();

        if (!phone && r.owner_id) {
          const profRes = await sb
            .from('profiles')
            .select('phone')
            .eq('id', r.owner_id)
            .maybeSingle();
          if (profRes.data?.phone) phone = String(profRes.data.phone);
        }

        if (!alive) return;
        setPickup({
          name: String(r.name ?? params.restaurantName ?? 'Quán ăn'),
          phone,
          address: String(r.address ?? 'Chưa có địa chỉ quán'),
          marketId: r.market_id ? String(r.market_id) : null,
          zoneId: r.zone_id ? String(r.zone_id) : null,
        });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [params.restaurantName, restaurantId]);

  const totalDiscountMinor = Math.min(
    subtotalMinor,
    restaurantDiscountMinor + promoDiscountMinor,
  );
  const totalMinor = Math.max(0, subtotalMinor - totalDiscountMinor + deliveryFeeMinor);

  const onPlaceOrder = async () => {
    if (submitting) return;
    if (!user?.id) {
      setError('Vui lòng đăng nhập để đặt đơn.');
      return;
    }
    if (!restaurantId || lines.length === 0) {
      setError('Giỏ hàng đang trống. Vui lòng chọn món trước khi đặt.');
      return;
    }
    if (!deliveryAddress.trim()) {
      setError('Vui lòng nhập địa chỉ giao hàng.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      if (isSupabaseMockMode()) {
        clear();
        router.replace('/(tabs)/orders');
        return;
      }

      const sb = getSupabase() as any;

      // Xác định market_id & zone_id hợp lệ từ quán hoặc DB
      let resolvedMarketId = pickup.marketId || market?.id || null;
      let resolvedZoneId = pickup.zoneId || null;

      if (!resolvedMarketId) {
        const mRes = await sb.from('markets').select('id').limit(1).maybeSingle();
        resolvedMarketId = mRes.data?.id ?? null;
      }
      if (!resolvedZoneId && resolvedMarketId) {
        const zRes = await sb
          .from('delivery_zones')
          .select('id')
          .eq('market_id', resolvedMarketId)
          .limit(1)
          .maybeSingle();
        resolvedZoneId = zRes.data?.id ?? null;
      }
      if (!resolvedMarketId || !resolvedZoneId) {
        throw new Error('Không xác định được khu vực giao hàng của quán. Vui lòng thử lại.');
      }

      const center = market?.center ?? { lat: 10.7769, lng: 106.7009 };
      const orderCode = `HTF-${Date.now().toString().slice(-6)}`;
      const combinedNotes = [
        recipientName ? `Người nhận: ${recipientName}` : '',
        recipientPhone ? `SĐT: ${recipientPhone}` : '',
        deliveryNote.trim() ? `Ghi chú: ${deliveryNote.trim()}` : '',
      ]
        .filter(Boolean)
        .join(' · ');

      const { data: orderRow, error: orderErr } = await sb
        .from('food_orders')
        .insert({
          code: orderCode,
          rider_id: user.id,
          restaurant_id: restaurantId,
          market_id: resolvedMarketId,
          zone_id: resolvedZoneId,
          status: 'pending',
          subtotal_minor: subtotalMinor,
          delivery_fee_minor: deliveryFeeMinor,
          discount_minor: totalDiscountMinor,
          total_minor: totalMinor,
          currency_code: 'VND',
          currency_symbol: 'đ',
          currency_decimal_places: 0,
          payment_method: paymentMethod,
          promo_code_id: promoId || null,
          subscription_free_delivery: false,
          delivery_address: deliveryAddress.trim(),
          delivery_location: `SRID=4326;POINT(${center.lng} ${center.lat})`,
          notes: combinedNotes || null,
        })
        .select('id')
        .single();

      if (orderErr || !orderRow?.id) {
        throw new Error(orderErr?.message || 'Không tạo được đơn hàng. Vui lòng thử lại.');
      }

      if (userVoucherId) {
        const reserved = await rpcReserveOrderVoucher(String(orderRow.id), userVoucherId);
        if (!reserved.ok) {
          await sb.from('food_orders').delete().eq('id', orderRow.id);
          throw new Error(reserved.message || 'Không giữ được voucher cho đơn này.');
        }
      }

      const itemRows = lines.map((line) => ({
        order_id: orderRow.id,
        menu_item_id: line.menuItemId,
        name: line.name,
        quantity: line.quantity,
        unit_price_minor: line.unitPriceMinor,
        addon_ids: [],
        addon_names: line.addonNames,
        notes: line.notes ?? null,
        line_total_minor: line.unitPriceMinor * line.quantity,
      }));

      const { error: itemsErr } = await sb.from('food_order_items').insert(itemRows);
      if (itemsErr) {
        console.warn('[checkout] food_order_items insert warning', itemsErr.message);
      }

      clear();
      router.replace('/(tabs)');
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Đặt đơn thất bại. Vui lòng thử lại.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      {/* Top Bar: Nút quay lại ← bên trái, tiêu đề Xác nhận ở giữa */}
      <View style={styles.topBar}>
        <Pressable
          style={styles.backBtn}
          onPress={() => router.back()}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Quay lại giỏ hàng"
        >
          <Ionicons name="arrow-back" size={22} color={TEXT_DARK} />
        </Pressable>
        <Text style={styles.headerTitle}>Xác nhận</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Thẻ Điểm lấy */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.cardBadgeRow}>
              <Ionicons name="storefront-outline" size={16} color={PRIMARY} />
              <Text style={styles.sectionTag}>Điểm lấy</Text>
            </View>
          </View>
          <Text style={styles.boldLine}>
            {pickup.name}
            {pickup.phone ? ` · ${pickup.phone}` : ''}
          </Text>
          <Text style={styles.addressLine}>{pickup.address}</Text>
        </View>

        {/* 2. Thẻ Điểm giao */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.cardBadgeRow}>
              <Ionicons name="location-outline" size={16} color={PRIMARY} />
              <Text style={styles.sectionTag}>Điểm giao</Text>
            </View>
            <Pressable
              style={styles.editIconBtn}
              onPress={() => {
                setDraftName(recipientName);
                setDraftPhone(recipientPhone);
                setDraftAddress(deliveryAddress);
                setEditDropoffOpen(true);
              }}
              hitSlop={8}
              accessibilityLabel="Chỉnh sửa thông tin điểm giao"
            >
              <Ionicons name="pencil-outline" size={17} color={PRIMARY} />
            </Pressable>
          </View>

          <Text style={styles.boldLine}>
            {recipientName}
            {recipientPhone ? ` · ${recipientPhone}` : ''}
          </Text>
          <Text style={styles.addressLine}>{deliveryAddress}</Text>

          <Pressable
            style={styles.noteRow}
            onPress={() => {
              setDraftNote(deliveryNote);
              setEditNoteOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Thêm hoặc sửa ghi chú giao hàng"
          >
            <Text style={styles.noteLabel} numberOfLines={2}>
              {deliveryNote.trim()
                ? `Chi tiết: ${deliveryNote.trim()}`
                : 'Chi tiết: (không bắt buộc)'}
            </Text>
            <Ionicons name="pencil-outline" size={15} color={PRIMARY} />
          </Pressable>
        </View>

        {/* 3. Thẻ Tóm tắt đơn hàng */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Tóm tắt đơn hàng</Text>

          {lines.map((line) => (
            <View key={line.id} style={styles.orderItemRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.orderItemName} numberOfLines={2}>
                  {line.name}
                </Text>
                {line.addonNames.length > 0 ? (
                  <Text style={styles.orderItemSub} numberOfLines={1}>
                    {line.addonNames.join(', ')}
                  </Text>
                ) : null}
              </View>
              <Text style={styles.orderItemQty}>{line.quantity}x</Text>
              <Text style={styles.orderItemPrice}>
                {formatVnd(line.unitPriceMinor * line.quantity)}
              </Text>
            </View>
          ))}

          <View style={styles.divider} />

          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Tạm tính</Text>
            <Text style={styles.summaryVal}>{formatVnd(subtotalMinor)}</Text>
          </View>

          <View style={styles.summaryRow}>
            <View style={styles.feeLabelRow}>
              <Text style={styles.summaryLabel}>Phí giao tiêu chuẩn</Text>
              <Pressable
                onPress={() => setFeeInfoOpen(true)}
                hitSlop={8}
                accessibilityLabel="Thông tin phí giao tiêu chuẩn"
              >
                <Ionicons
                  name="information-circle-outline"
                  size={17}
                  color={PRIMARY}
                />
              </Pressable>
            </View>
            <Text style={styles.summaryVal}>{formatVnd(deliveryFeeMinor)}</Text>
          </View>

          {restaurantDiscountMinor > 0 ? (
            <View style={styles.summaryRow}>
              <Text style={styles.discountLabel}>Ưu đãi của quán</Text>
              <Text style={styles.discountVal}>
                −{formatVnd(restaurantDiscountMinor)}
              </Text>
            </View>
          ) : null}

          {promoDiscountMinor > 0 ? (
            <View style={styles.summaryRow}>
              <Text style={styles.discountLabel}>
                Mã giảm giá{promoCode ? ` (${promoCode})` : ''}
              </Text>
              <Text style={styles.discountVal}>
                −{formatVnd(promoDiscountMinor)}
              </Text>
            </View>
          ) : null}

          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Thanh toán</Text>
            <Text style={styles.summaryVal}>
              {paymentMethod === 'cash' ? 'Tiền mặt' : 'Ví Hỏa Tiễn'}
            </Text>
          </View>
        </View>

        {error ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={16} color="#EF4444" />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}
      </ScrollView>

      {/* Sticky Bottom Footer */}
      <View
        style={[
          styles.footer,
          { paddingBottom: Math.max(insets.bottom, 14) },
        ]}
      >
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Tổng cộng</Text>
          <Text style={styles.totalValue}>{formatVnd(totalMinor)}</Text>
        </View>
        <Pressable
          style={({ pressed }) => [
            styles.primaryBtn,
            pressed && { backgroundColor: SECONDARY },
            submitting && { opacity: 0.7 },
          ]}
          onPress={() => void onPlaceOrder()}
          disabled={submitting}
          accessibilityRole="button"
          accessibilityLabel="Đặt đơn"
        >
          {submitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryBtnLabel}>Đặt đơn</Text>
          )}
        </Pressable>
      </View>

      {/* Modal sửa Điểm giao */}
      <Modal
        visible={editDropoffOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setEditDropoffOpen(false)}
      >
        <Pressable
          style={styles.sheetBackdrop}
          onPress={() => setEditDropoffOpen(false)}
        >
          <Pressable
            style={styles.sheetCard}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Chỉnh sửa điểm giao</Text>
              <Pressable onPress={() => setEditDropoffOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={TEXT_DARK} />
              </Pressable>
            </View>

            <Text style={styles.inputLabel}>Tên người nhận</Text>
            <TextInput
              style={styles.modalInput}
              value={draftName}
              onChangeText={setDraftName}
              placeholder="Nhập tên người nhận"
              placeholderTextColor="#94A3B8"
            />

            <Text style={styles.inputLabel}>Số điện thoại</Text>
            <TextInput
              style={styles.modalInput}
              value={draftPhone}
              onChangeText={setDraftPhone}
              keyboardType="phone-pad"
              placeholder="Nhập số điện thoại"
              placeholderTextColor="#94A3B8"
            />

            <Text style={styles.inputLabel}>Địa chỉ giao hàng</Text>
            <TextInput
              style={styles.modalInput}
              value={draftAddress}
              onChangeText={setDraftAddress}
              placeholder="Số nhà, tên đường, phường/xã"
              placeholderTextColor="#94A3B8"
            />

            <Pressable
              style={styles.saveModalBtn}
              onPress={() => {
                setRecipientName(draftName.trim() || 'Khách hàng');
                setRecipientPhone(draftPhone.trim());
                setDeliveryAddress(draftAddress.trim() || 'Vị trí hiện tại của bạn');
                setEditDropoffOpen(false);
              }}
            >
              <Text style={styles.saveModalLabel}>Lưu thay đổi</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Modal sửa ghi chú giao hàng */}
      <Modal
        visible={editNoteOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setEditNoteOpen(false)}
      >
        <Pressable
          style={styles.sheetBackdrop}
          onPress={() => setEditNoteOpen(false)}
        >
          <Pressable
            style={styles.sheetCard}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Chi tiết giao hàng</Text>
              <Pressable onPress={() => setEditNoteOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={TEXT_DARK} />
              </Pressable>
            </View>
            <TextInput
              style={[styles.modalInput, { height: 84, paddingTop: 10 }]}
              value={draftNote}
              onChangeText={setDraftNote}
              placeholder="VD: Gọi khi đến cổng, giao lên tầng 2..."
              placeholderTextColor="#94A3B8"
              multiline
              textAlignVertical="top"
            />
            <Pressable
              style={styles.saveModalBtn}
              onPress={() => {
                setDeliveryNote(draftNote.trim());
                setEditNoteOpen(false);
              }}
            >
              <Text style={styles.saveModalLabel}>Lưu ghi chú</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Modal giải thích Phí giao tiêu chuẩn */}
      <Modal
        visible={feeInfoOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setFeeInfoOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setFeeInfoOpen(false)}
        >
          <Pressable
            style={styles.infoModalCard}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Phí giao tiêu chuẩn</Text>
              <Pressable onPress={() => setFeeInfoOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={TEXT_DARK} />
              </Pressable>
            </View>
            <Text style={styles.infoBody}>
              Phí giao tiêu chuẩn ({formatVnd(deliveryFeeMinor)}) được tính theo tuyến đường
              từ quán ăn đến điểm giao bằng dịch vụ Hỏa Tiễn Bike.
            </Text>
            <Pressable
              style={styles.saveModalBtn}
              onPress={() => setFeeInfoOpen(false)}
            >
              <Text style={styles.saveModalLabel}>Đã hiểu</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BORDER,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 17.5,
    fontWeight: '800',
    color: TEXT_DARK,
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 28,
    gap: 12,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: BORDER,
    gap: 8,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionTag: {
    fontSize: 13.5,
    fontWeight: '800',
    color: PRIMARY,
  },
  editIconBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: SOFT_TINT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boldLine: {
    fontSize: 15,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  addressLine: {
    fontSize: 13.5,
    color: TEXT_MUTED,
    lineHeight: 19,
  },
  noteRow: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: SOFT_TINT,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  noteLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: TEXT_DARK,
  },
  cardTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: TEXT_DARK,
    marginBottom: 4,
  },
  orderItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  orderItemName: {
    fontSize: 14.5,
    fontWeight: '600',
    color: TEXT_DARK,
  },
  orderItemSub: {
    fontSize: 12,
    color: TEXT_MUTED,
    marginTop: 1,
  },
  orderItemQty: {
    fontSize: 13.5,
    fontWeight: '800',
    color: PRIMARY,
    minWidth: 32,
    textAlign: 'center',
  },
  orderItemPrice: {
    fontSize: 14.5,
    fontWeight: '700',
    color: TEXT_DARK,
    minWidth: 84,
    textAlign: 'right',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: BORDER,
    marginVertical: 6,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  feeLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  summaryLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: TEXT_MUTED,
  },
  summaryVal: {
    fontSize: 14.5,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  discountLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: PRIMARY,
  },
  discountVal: {
    fontSize: 14.5,
    fontWeight: '800',
    color: PRIMARY,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#EF4444',
  },
  footer: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: BORDER,
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 12,
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOpacity: 0.08,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: -4 },
      },
      android: { elevation: 8 },
      web: { boxShadow: '0 -4px 16px rgba(15,23,42,0.06)' } as object,
      default: {},
    }),
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalLabel: {
    fontSize: 15.5,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  totalValue: {
    fontSize: 19,
    fontWeight: '800',
    color: PRIMARY,
  },
  primaryBtn: {
    height: 50,
    borderRadius: 999,
    backgroundColor: PRIMARY,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnLabel: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.48)',
    justifyContent: 'center',
    padding: 20,
  },
  infoModalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    gap: 12,
  },
  infoBody: {
    fontSize: 14,
    lineHeight: 20,
    color: TEXT_MUTED,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.48)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
    paddingBottom: 28,
    gap: 10,
  },
  modalHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: TEXT_DARK,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: TEXT_DARK,
    marginTop: 2,
  },
  modalInput: {
    height: 44,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: BORDER,
    paddingHorizontal: 12,
    fontSize: 14.5,
    color: TEXT_DARK,
  },
  saveModalBtn: {
    height: 46,
    borderRadius: 999,
    backgroundColor: PRIMARY,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  saveModalLabel: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
});

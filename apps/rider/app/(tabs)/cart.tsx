import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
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
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  getSupabase,
  isSupabaseMockMode,
  rpcClaimVoucher,
  rpcListStorePromosForRider,
  rpcPreviewVouchersForCart,
  rpcValidatePromo,
} from '@ridefood/supabase';
import { useCart } from '../../src/features/cart/CartContext';
import { formatVnd } from '../../src/features/food/hooks/useRestaurantDetail';
import { useAuth } from '../../src/providers/AppProviders';

const PRIMARY = '#1BA8B5';
const SECONDARY = '#24B8C4';
const SOFT_TINT = '#EBF9FA';
const TEXT_DARK = '#0F172A';
const TEXT_MUTED = '#64748B';
const BORDER = '#E2E8F0';
const STANDARD_DELIVERY_FEE = 15_000;

interface CartVoucherOffer {
  userVoucherId: string;
  code: string;
  title: string;
  eligible: boolean;
  reason: string | null;
  discountMinor: number;
  walletCreditMinor: number;
  fundingSource: 'admin' | 'partner';
  restaurantName: string | null;
  minOrderMinor: number;
  needsClaim: boolean;
}

function discountMinorFor(type: unknown, value: number, subtotalMinor: number): number {
  if (type === 'fixed') {
    return Math.min(subtotalMinor, Math.max(0, Math.round(value)));
  }
  return Math.min(subtotalMinor, Math.max(0, Math.round((subtotalMinor * value) / 100)));
}

function storePromoOffer(
  row: Record<string, unknown>,
  subtotalMinor: number,
): CartVoucherOffer | null {
  const code = row.voucher_code ? String(row.voucher_code) : '';
  if (!code) return null;
  const nowMs = Date.now();
  const startsAt = row.starts_at ? Date.parse(String(row.starts_at)) : NaN;
  const expiresAt = row.expires_at ? Date.parse(String(row.expires_at)) : NaN;
  if (Number.isFinite(startsAt) && startsAt > nowMs) return null;
  if (Number.isFinite(expiresAt) && expiresAt <= nowMs) return null;
  if (row.is_active === false) return null;
  const minOrderMinor = Number(row.min_order_minor ?? 0);
  const remainingQty =
    row.remaining_quantity == null || row.remaining_quantity === ''
      ? row.total_quantity == null
        ? null
        : Math.max(
            0,
            Number(row.total_quantity) -
              Number(row.redeemed_count ?? 0) -
              Number(row.reserved_count ?? 0),
          )
      : Number(row.remaining_quantity);
  const remainingRider =
    row.remaining_for_rider == null || row.remaining_for_rider === ''
      ? null
      : Number(row.remaining_for_rider);
  let reason: string | null = null;
  if (remainingQty === 0) reason = 'Ưu đãi đã hết số lượng.';
  else if (remainingRider === 0) reason = 'Bạn đã dùng hết số lần của ưu đãi này.';
  else if (subtotalMinor < minOrderMinor) {
    reason = `Mua thêm ${formatVnd(minOrderMinor - subtotalMinor)} để áp dụng.`;
  }
  return {
    userVoucherId: '',
    code,
    title: String(row.title ?? 'Ưu đãi quán'),
    eligible: reason == null,
    reason,
    discountMinor: discountMinorFor(row.discount_type, Number(row.discount_value ?? 0), subtotalMinor),
    walletCreditMinor: 0,
    fundingSource: 'partner',
    restaurantName: null,
    minOrderMinor,
    needsClaim: true,
  };
}

interface ActiveStoreDiscount {
  id: string;
  title: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  minOrderMinor: number;
  maxDiscountMinor: number | null;
}

type PaymentChoice = 'cash' | 'wallet';

export default function CartScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { market } = useAuth();
  const { lines, subtotalMinor, setQuantity, clear, pendingVoucher, setPendingVoucher } =
    useCart();

  const [paymentMethod, setPaymentMethod] = useState<PaymentChoice>('cash');
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [feeInfoOpen, setFeeInfoOpen] = useState(false);

  // Voucher modal state
  const [voucherModalOpen, setVoucherModalOpen] = useState(false);
  const [promoInput, setPromoInput] = useState('');
  const [promoBusy, setPromoBusy] = useState(false);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    promoId: string | null;
    userVoucherId: string | null;
    discountMinor: number;
    walletCreditMinor: number;
    fundingSource: 'admin' | 'partner' | null;
  } | null>(null);
  const [walletOffers, setWalletOffers] = useState<CartVoucherOffer[]>([]);
  const [offersLoading, setOffersLoading] = useState(false);

  const [storeDiscount, setStoreDiscount] = useState<ActiveStoreDiscount | null>(null);

  const restaurantId = lines[0]?.restaurantId ?? null;
  const restaurantName = lines[0]?.restaurantName ?? '';

  useEffect(() => {
    if (!pendingVoucher || !restaurantId || pendingVoucher.restaurantId !== restaurantId) {
      return;
    }
    const voucher = pendingVoucher;
    setPendingVoucher(null);
    void rpcPreviewVouchersForCart(restaurantId, subtotalMinor)
      .then((rows) => {
        const match = rows.find((r) => String(r.user_voucher_id) === voucher.userVoucherId);
        if (!match || !match.eligible) {
          Alert.alert(
            'Chưa đủ điều kiện',
            match?.reason
              ? String(match.reason)
              : 'Ưu đãi quán chưa áp dụng được cho đơn này.',
          );
          return;
        }
        setAppliedPromo({
          code: voucher.code,
          promoId: null,
          userVoucherId: voucher.userVoucherId,
          discountMinor: Number(match.discount_minor ?? 0),
          walletCreditMinor: Number(match.wallet_credit_minor ?? 0),
          fundingSource: match.funding_source === 'partner' ? 'partner' : 'admin',
        });
      })
      .catch(() => {
        Alert.alert('Chưa áp dụng được', 'Không đưa được ưu đãi quán vào giỏ hàng.');
      });
  }, [pendingVoucher, restaurantId, setPendingVoucher, subtotalMinor]);

  // Tự động kiểm tra ưu đãi riêng đang bật của quán (`public.restaurant_discounts`)
  useEffect(() => {
    if (!restaurantId || isSupabaseMockMode()) {
      setStoreDiscount(null);
      return;
    }
    let alive = true;
    const sb = getSupabase() as any;
    const applyRows = (data: any[] | null) => {
        if (!alive) return;
        const nowMs = Date.now();
        const active = (data ?? []).find(
          (d) =>
            !d.voucher_code &&
            (!d.starts_at || Date.parse(d.starts_at) <= nowMs) &&
            (!d.expires_at || Date.parse(d.expires_at) >= nowMs),
        );
        if (!active) {
          setStoreDiscount(null);
          return;
        }
        setStoreDiscount({
          id: String(active.id),
          title: String(active.title ?? 'Ưu đãi quán'),
          discountType: active.discount_type === 'fixed' ? 'fixed' : 'percentage',
          discountValue: Number(active.discount_value ?? 0),
          minOrderMinor: Number(active.min_order_minor ?? 0),
          maxDiscountMinor:
            active.max_discount_minor == null ? null : Number(active.max_discount_minor),
        });
    };
    void sb
      .from('restaurant_discounts')
      .select(
        'id, title, discount_type, discount_value, min_order_minor, max_discount_minor, starts_at, expires_at, voucher_code',
      )
      .eq('restaurant_id', restaurantId)
      .is('menu_item_id', null)
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(8)
      .then(({ data, error }: { data: any[] | null; error: { message?: string } | null }) => {
        if (!alive) return;
        if (error) {
          void sb
            .from('restaurant_discounts')
            .select(
              'id, title, discount_type, discount_value, min_order_minor, max_discount_minor, starts_at, expires_at',
            )
            .eq('restaurant_id', restaurantId)
            .is('menu_item_id', null)
            .eq('is_active', true)
            .order('created_at', { ascending: false })
            .limit(8)
            .then(({ data: fallback }: { data: any[] | null }) => applyRows(fallback));
          return;
        }
        applyRows(data);
      })
      .catch(() => {
        if (alive) setStoreDiscount(null);
      });
    return () => {
      alive = false;
    };
  }, [restaurantId]);

  const restaurantDiscountMinor = useMemo(() => {
    if (appliedPromo?.fundingSource === 'partner') return 0;
    if (!storeDiscount || subtotalMinor <= 0) return 0;
    if (subtotalMinor < storeDiscount.minOrderMinor) return 0;
    let disc =
      storeDiscount.discountType === 'percentage'
        ? Math.round((subtotalMinor * storeDiscount.discountValue) / 100)
        : Math.round(storeDiscount.discountValue);
    if (storeDiscount.maxDiscountMinor && storeDiscount.maxDiscountMinor > 0) {
      disc = Math.min(disc, storeDiscount.maxDiscountMinor);
    }
    return Math.min(subtotalMinor, Math.max(0, disc));
  }, [appliedPromo?.fundingSource, storeDiscount, subtotalMinor]);

  const effectiveSubtotalAfterStore = Math.max(0, subtotalMinor - restaurantDiscountMinor);

  useEffect(() => {
    if (!voucherModalOpen || !restaurantId || isSupabaseMockMode()) return;
    let alive = true;
    setOffersLoading(true);
    void (async () => {
      const [previewRes, storeRes] = await Promise.all([
        rpcPreviewVouchersForCart(restaurantId, subtotalMinor).catch(() => []),
        rpcListStorePromosForRider(restaurantId).catch(async () => {
          const sb = getSupabase() as any;
          const { data } = await sb
            .from('restaurant_discounts')
            .select(
              'id, title, discount_type, discount_value, min_order_minor, voucher_code, total_quantity, redeemed_count, reserved_count, max_uses_per_rider',
            )
            .eq('restaurant_id', restaurantId)
            .eq('is_active', true);
          return (data ?? []) as Array<Record<string, unknown>>;
        }),
      ]);
      if (!alive) return;
      const claimed: CartVoucherOffer[] = (Array.isArray(previewRes) ? previewRes : []).map(
        (raw) => ({
          userVoucherId: raw.user_voucher_id ? String(raw.user_voucher_id) : '',
          code: String(raw.code ?? ''),
          title: String(raw.title ?? ''),
          eligible:
            Boolean(raw.eligible) &&
            !/gỡ|ngừng/i.test(String(raw.reason ?? '')),
          reason: raw.reason ? String(raw.reason) : null,
          discountMinor: Number(raw.discount_minor ?? 0),
          walletCreditMinor: Number(raw.wallet_credit_minor ?? 0),
          fundingSource: raw.funding_source === 'partner' ? 'partner' : 'admin',
          restaurantName: raw.restaurant_name ? String(raw.restaurant_name) : null,
          minOrderMinor: Number(raw.min_order_minor ?? 0),
          needsClaim: !raw.user_voucher_id,
        }),
      );
      const seen = new Set(claimed.map((row) => row.code.toUpperCase()));
      const storeRows = Array.isArray(storeRes) ? storeRes : [];
      const extras = storeRows
        .map((row) => storePromoOffer(row, subtotalMinor))
        .filter((row): row is CartVoucherOffer => row != null && !seen.has(row.code.toUpperCase()));
      setWalletOffers([...claimed, ...extras]);
      setOffersLoading(false);
    })().catch(() => {
      if (alive) {
        setWalletOffers([]);
        setOffersLoading(false);
      }
    });
    return () => {
      alive = false;
    };
  }, [voucherModalOpen, restaurantId, subtotalMinor]);

  const onApplyPromo = async () => {
    const code = promoInput.trim().toUpperCase();
    if (!code) {
      setPromoError('Vui lòng nhập mã giảm giá.');
      return;
    }
    setPromoBusy(true);
    setPromoError(null);
    try {
      if (isSupabaseMockMode() || !market?.id) {
        setPromoError('Chưa kết nối được dịch vụ kiểm tra mã giảm giá.');
        return;
      }
      const claimed = await rpcClaimVoucher(code);
      if (!claimed.ok) {
        // Vẫn thử mã sàn cũ nếu chưa có trong ví voucher
        const res = (await rpcValidatePromo({
          code,
          context: 'food',
          marketId: market.id,
          subtotalMinor: effectiveSubtotalAfterStore,
        })) as {
          valid?: boolean;
          promo_id?: string | null;
          discount_minor?: number;
          message?: string;
        } | null;
        if (!res?.valid) {
          setPromoError(claimed.message || res?.message || 'Mã giảm giá không hợp lệ.');
          return;
        }
        const disc = Math.min(
          effectiveSubtotalAfterStore,
          Math.max(0, Math.round(Number(res.discount_minor ?? 0))),
        );
        setAppliedPromo({
          code,
          promoId: res.promo_id ?? null,
          userVoucherId: null,
          discountMinor: disc,
          walletCreditMinor: 0,
          fundingSource: 'admin',
        });
        setVoucherModalOpen(false);
        return;
      }
      const rows = await rpcPreviewVouchersForCart(
        restaurantId ?? '',
        effectiveSubtotalAfterStore,
      );
      const match = rows.find(
        (r) => String(r.user_voucher_id) === claimed.user_voucher_id,
      );
      if (!match || !match.eligible) {
        setPromoError(
          match?.reason ? String(match.reason) : 'Đã lưu mã nhưng chưa đủ điều kiện cho đơn này.',
        );
        return;
      }
      setAppliedPromo({
        code,
        promoId: null,
        userVoucherId: String(match.user_voucher_id),
        discountMinor: Number(match.discount_minor ?? 0),
        walletCreditMinor: Number(match.wallet_credit_minor ?? 0),
        fundingSource: match.funding_source === 'partner' ? 'partner' : 'admin',
      });
      setVoucherModalOpen(false);
    } catch (e) {
      setAppliedPromo(null);
      setPromoError(
        e instanceof Error ? e.message : 'Không kiểm tra được mã giảm giá.',
      );
    } finally {
      setPromoBusy(false);
    }
  };

  const onPickOffer = async (offer: CartVoucherOffer) => {
    if (!offer.eligible || promoBusy) return;
    setPromoBusy(true);
    setPromoError(null);
    try {
      let userVoucherId = offer.userVoucherId;
      if (!userVoucherId) {
        const claimed = await rpcClaimVoucher(offer.code);
        if (!claimed.ok || !claimed.user_voucher_id) {
          setPromoError(claimed.message || 'Không áp dụng được ưu đãi này.');
          return;
        }
        userVoucherId = claimed.user_voucher_id;
      }
      setAppliedPromo({
        code: offer.code,
        promoId: null,
        userVoucherId,
        discountMinor: offer.discountMinor,
        walletCreditMinor: offer.walletCreditMinor,
        fundingSource: offer.fundingSource,
      });
      setVoucherModalOpen(false);
    } catch (e) {
      setPromoError(e instanceof Error ? e.message : 'Không áp dụng được ưu đãi này.');
    } finally {
      setPromoBusy(false);
    }
  };

  const promoDiscountMinor = Math.min(
    effectiveSubtotalAfterStore,
    appliedPromo?.discountMinor ?? 0,
  );
  const totalMinor = Math.max(
    0,
    subtotalMinor - restaurantDiscountMinor - promoDiscountMinor + STANDARD_DELIVERY_FEE,
  );

  const handleClose = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/food');
    }
  };

  const handleAddMore = () => {
    if (restaurantId) {
      router.push(`/food/restaurant/${restaurantId}`);
    } else {
      router.push('/(tabs)/food');
    }
  };

  const handleProceedCheckout = () => {
    if (!restaurantId || lines.length === 0) return;
    router.push({
      pathname: '/food/checkout',
      params: {
        restaurantId,
        restaurantName,
        paymentMethod,
        deliveryFee: String(STANDARD_DELIVERY_FEE),
        restaurantDiscount: String(restaurantDiscountMinor),
        promoDiscount: String(promoDiscountMinor),
        promoCode: appliedPromo?.code ?? '',
        promoId: appliedPromo?.promoId ?? '',
        userVoucherId: appliedPromo?.userVoucherId ?? '',
        walletCredit: String(appliedPromo?.walletCreditMinor ?? 0),
      },
    });
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      {/* Thanh tiêu đề trên cùng: Nút X bên trái, Giỏ hàng + Tên quán */}
      <View style={styles.topBar}>
        <Pressable
          style={styles.closeBtn}
          onPress={handleClose}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Đóng giỏ hàng"
        >
          <Ionicons name="close" size={24} color={TEXT_DARK} />
        </Pressable>
        <View style={styles.topTitles}>
          <Text style={styles.headerTitle}>Giỏ hàng</Text>
          {restaurantName ? (
            <Text style={styles.headerSub} numberOfLines={1}>
              {restaurantName}
            </Text>
          ) : null}
        </View>
        {lines.length > 0 ? (
          <Pressable
            style={styles.clearIconBtn}
            onPress={clear}
            hitSlop={8}
            accessibilityLabel="Xóa giỏ hàng"
          >
            <Ionicons name="trash-outline" size={20} color={TEXT_MUTED} />
          </Pressable>
        ) : (
          <View style={{ width: 36 }} />
        )}
      </View>

      {lines.length === 0 ? (
        <View style={styles.emptyWrap}>
          <View style={styles.emptyIconCircle}>
            <Ionicons name="bag-handle-outline" size={40} color={PRIMARY} />
          </View>
          <Text style={styles.emptyTitle}>Giỏ hàng đang trống</Text>
          <Text style={styles.emptySub}>
            Chọn món ngon từ các quán ăn gần bạn để bắt đầu đặt đơn.
          </Text>
          <Pressable
            style={({ pressed }) => [
              styles.browseBtn,
              pressed && { backgroundColor: SECONDARY },
            ]}
            onPress={() => router.replace('/(tabs)/food')}
          >
            <Text style={styles.browseBtnLabel}>Khám phá món ngon</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Danh sách món trong giỏ */}
            <View style={styles.itemsCard}>
              {lines.map((line, idx) => (
                <View
                  key={line.id}
                  style={[styles.itemRow, idx > 0 && styles.itemRowBorder]}
                >
                  {/* Ảnh vuông bên trái */}
                  <View style={styles.thumbBox}>
                    {line.imageUrl ? (
                      <Image source={{ uri: line.imageUrl }} style={styles.thumbImg} />
                    ) : (
                      <Ionicons name="fast-food-outline" size={24} color={PRIMARY} />
                    )}
                  </View>

                  {/* Tên món + ghi chú + bộ tăng giảm số lượng */}
                  <View style={styles.itemMiddle}>
                    <Text style={styles.itemName} numberOfLines={2}>
                      {line.name}
                    </Text>
                    {line.addonNames.length > 0 ? (
                      <Text style={styles.itemNotes} numberOfLines={1}>
                        {line.addonNames.join(', ')}
                      </Text>
                    ) : null}

                    <View style={styles.stepper}>
                      <Pressable
                        style={styles.stepBtn}
                        onPress={() => setQuantity(line.id, line.quantity - 1)}
                        accessibilityLabel={
                          line.quantity === 1 ? 'Xóa món' : 'Giảm số lượng'
                        }
                      >
                        <Ionicons
                          name={line.quantity === 1 ? 'trash-outline' : 'remove'}
                          size={16}
                          color={line.quantity === 1 ? '#EF4444' : PRIMARY}
                        />
                      </Pressable>
                      <Text style={styles.stepQty}>{line.quantity}</Text>
                      <Pressable
                        style={styles.stepBtn}
                        onPress={() => setQuantity(line.id, line.quantity + 1)}
                        accessibilityLabel="Tăng số lượng"
                      >
                        <Ionicons name="add" size={16} color={PRIMARY} />
                      </Pressable>
                    </View>
                  </View>

                  {/* Thành tiền món bên phải */}
                  <Text style={styles.lineTotal}>
                    {formatVnd(line.unitPriceMinor * line.quantity)}
                  </Text>
                </View>
              ))}

              {/* Nút + Thêm món */}
              <Pressable
                style={styles.addMoreBtn}
                onPress={handleAddMore}
                accessibilityRole="button"
                accessibilityLabel="Thêm món"
              >
                <Ionicons name="add" size={18} color={PRIMARY} />
                <Text style={styles.addMoreLabel}>Thêm món</Text>
              </Pressable>
            </View>

            {/* Tạm tính & Phí giao tiêu chuẩn */}
            <View style={styles.summaryCard}>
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
                <Text style={styles.summaryVal}>
                  {formatVnd(STANDARD_DELIVERY_FEE)}
                </Text>
              </View>

              {restaurantDiscountMinor > 0 ? (
                <View style={styles.summaryRow}>
                  <Text style={styles.discountLabel}>
                    {storeDiscount?.title || 'Ưu đãi của quán'}
                  </Text>
                  <Text style={styles.discountVal}>
                    −{formatVnd(restaurantDiscountMinor)}
                  </Text>
                </View>
              ) : null}

              {promoDiscountMinor > 0 && appliedPromo ? (
                <View style={styles.summaryRow}>
                  <Text style={styles.discountLabel}>
                    Giảm giá voucher ({appliedPromo.code})
                  </Text>
                  <Text style={styles.discountVal}>
                    −{formatVnd(promoDiscountMinor)}
                  </Text>
                </View>
              ) : null}
              {(appliedPromo?.walletCreditMinor ?? 0) > 0 ? (
                <View style={styles.summaryRow}>
                  <Text style={styles.discountLabel}>
                    Hoàn vào Ví Hỏa Tiễn khi hoàn thành
                  </Text>
                  <Text style={styles.discountVal}>
                    +{formatVnd(appliedPromo?.walletCreditMinor ?? 0)}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* Dải 2 cột: Áp dụng mã giảm giá > | Tiền mặt > */}
            <View style={styles.actionStrip}>
              <Pressable
                style={[
                  styles.actionCol,
                  appliedPromo && styles.actionColActive,
                ]}
                onPress={() => {
                  setPromoError(null);
                  setVoucherModalOpen(true);
                }}
              >
                <Ionicons name="pricetag-outline" size={18} color={PRIMARY} />
                <Text style={styles.actionColLabel} numberOfLines={1}>
                  {appliedPromo
                    ? `Mã: ${appliedPromo.code}`
                    : 'Áp dụng mã giảm giá'}
                </Text>
                <Ionicons name="chevron-forward" size={16} color={TEXT_MUTED} />
              </Pressable>

              <View style={styles.actionDivider} />

              <Pressable
                style={styles.actionCol}
                onPress={() => setPaymentModalOpen(true)}
              >
                <Ionicons
                  name={paymentMethod === 'cash' ? 'cash-outline' : 'wallet-outline'}
                  size={18}
                  color={PRIMARY}
                />
                <Text style={styles.actionColLabel} numberOfLines={1}>
                  {paymentMethod === 'cash' ? 'Tiền mặt' : 'Ví Hỏa Tiễn'}
                </Text>
                <Ionicons name="chevron-forward" size={16} color={TEXT_MUTED} />
              </Pressable>
            </View>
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
              ]}
              onPress={handleProceedCheckout}
              accessibilityRole="button"
              accessibilityLabel="Tiến hành thanh toán"
            >
              <Text style={styles.primaryBtnLabel}>Tiến hành thanh toán</Text>
            </Pressable>
          </View>
        </>
      )}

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
              Phí giao tiêu chuẩn ({formatVnd(STANDARD_DELIVERY_FEE)}) được tính dựa trên
              khoảng cách từ quán ăn đến địa chỉ giao hàng của bạn bằng dịch vụ Hỏa Tiễn Bike.
            </Text>
            <Pressable
              style={styles.infoCloseBtn}
              onPress={() => setFeeInfoOpen(false)}
            >
              <Text style={styles.infoCloseLabel}>Đã hiểu</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Modal Áp dụng mã giảm giá */}
      <Modal
        visible={voucherModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setVoucherModalOpen(false)}
      >
        <Pressable
          style={styles.sheetBackdrop}
          onPress={() => setVoucherModalOpen(false)}
        >
          <Pressable
            style={styles.sheetCard}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Áp dụng mã giảm giá</Text>
              <Pressable onPress={() => setVoucherModalOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={TEXT_DARK} />
              </Pressable>
            </View>

            <View style={styles.voucherRow}>
              <TextInput
                style={styles.voucherInput}
                value={promoInput}
                onChangeText={(v) => {
                  setPromoInput(v);
                  if (promoError) setPromoError(null);
                }}
                placeholder="Nhập mã khuyến mãi"
                placeholderTextColor="#94A3B8"
                autoCapitalize="characters"
                editable={!promoBusy}
              />
              <Pressable
                style={[styles.voucherApplyBtn, promoBusy && { opacity: 0.7 }]}
                onPress={() => void onApplyPromo()}
                disabled={promoBusy}
              >
                {promoBusy ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.voucherApplyLabel}>Áp dụng</Text>
                )}
              </Pressable>
            </View>

            {promoError ? (
              <Text style={styles.promoErrorText}>{promoError}</Text>
            ) : null}

            {appliedPromo ? (
              <View style={styles.appliedPill}>
                <Text style={styles.appliedPillText}>
                  Đang áp dụng: {appliedPromo.code} (−{formatVnd(appliedPromo.discountMinor)})
                </Text>
                <Pressable
                  onPress={() => {
                    setAppliedPromo(null);
                    setPromoInput('');
                  }}
                >
                  <Text style={styles.removePromoText}>Bỏ mã</Text>
                </Pressable>
              </View>
            ) : null}

            <ScrollView
              style={styles.offerScroll}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator
            >
              <Text style={[styles.modalTitle, { fontSize: 15, marginTop: 4 }]}>
                Đủ điều kiện
              </Text>
              {offersLoading ? (
                <ActivityIndicator color={PRIMARY} style={{ marginVertical: 8 }} />
              ) : null}
              {!offersLoading && walletOffers.every((v) => !v.eligible) ? (
                <Text style={styles.offerEmpty}>Chưa có mã đủ điều kiện</Text>
              ) : null}
              {walletOffers.filter((v) => v.eligible).map((v) => (
                <Pressable
                  key={`${v.code}-${v.userVoucherId || 'store'}`}
                  style={styles.appliedPill}
                  disabled={promoBusy}
                  onPress={() => void onPickOffer(v)}
                >
                  <Text style={styles.appliedPillText}>
                    {v.title} · {v.code}
                    {v.discountMinor > 0 ? ` · −${formatVnd(v.discountMinor)}` : ''}
                    {v.walletCreditMinor > 0 ? ` · Hoàn ${formatVnd(v.walletCreditMinor)}` : ''}
                  </Text>
                </Pressable>
              ))}
              <Text style={[styles.modalTitle, { fontSize: 15, marginTop: 8 }]}>
                Chưa đủ điều kiện
              </Text>
              {!offersLoading && walletOffers.every((v) => v.eligible) ? (
                <Text style={styles.offerEmpty}>Không có mã chưa đủ điều kiện</Text>
              ) : null}
              {walletOffers.filter((v) => !v.eligible).map((v) => (
                <View key={`${v.code}-blocked`} style={styles.appliedPill}>
                  <Text style={styles.appliedPillText}>
                    {v.title} · {v.code} — {v.reason || 'Chưa đủ điều kiện'}
                  </Text>
                </View>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Modal chọn phương thức thanh toán */}
      <Modal
        visible={paymentModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setPaymentModalOpen(false)}
      >
        <Pressable
          style={styles.sheetBackdrop}
          onPress={() => setPaymentModalOpen(false)}
        >
          <Pressable
            style={styles.sheetCard}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Phương thức thanh toán</Text>
              <Pressable onPress={() => setPaymentModalOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={TEXT_DARK} />
              </Pressable>
            </View>

            {(
              [
                { id: 'cash', label: 'Tiền mặt', desc: 'Thanh toán khi nhận hàng', icon: 'cash-outline' },
                { id: 'wallet', label: 'Ví Hỏa Tiễn', desc: 'Thanh toán nhanh từ số dư ví', icon: 'wallet-outline' },
              ] as const
            ).map((opt) => {
              const active = paymentMethod === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  style={[styles.payOption, active && styles.payOptionActive]}
                  onPress={() => {
                    setPaymentMethod(opt.id);
                    setPaymentModalOpen(false);
                  }}
                >
                  <Ionicons name={opt.icon} size={22} color={PRIMARY} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.payLabel}>{opt.label}</Text>
                    <Text style={styles.payDesc}>{opt.desc}</Text>
                  </View>
                  {active ? (
                    <Ionicons name="checkmark-circle" size={22} color={PRIMARY} />
                  ) : null}
                </Pressable>
              );
            })}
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
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BORDER,
    gap: 10,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitles: {
    flex: 1,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 17.5,
    fontWeight: '800',
    color: TEXT_DARK,
  },
  headerSub: {
    fontSize: 12.5,
    fontWeight: '600',
    color: TEXT_MUTED,
    marginTop: 1,
  },
  clearIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 10,
  },
  emptyIconCircle: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: SOFT_TINT,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: TEXT_DARK,
  },
  emptySub: {
    fontSize: 14,
    color: TEXT_MUTED,
    textAlign: 'center',
    lineHeight: 20,
  },
  browseBtn: {
    marginTop: 8,
    backgroundColor: PRIMARY,
    borderRadius: 999,
    paddingHorizontal: 24,
    paddingVertical: 13,
  },
  browseBtnLabel: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 28,
    gap: 12,
  },
  itemsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 12,
    borderWidth: 1,
    borderColor: BORDER,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 12,
  },
  itemRowBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: BORDER,
  },
  thumbBox: {
    width: 64,
    height: 64,
    borderRadius: 12,
    backgroundColor: SOFT_TINT,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbImg: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  itemMiddle: {
    flex: 1,
    gap: 6,
  },
  itemName: {
    fontSize: 15,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  itemNotes: {
    fontSize: 12,
    color: TEXT_MUTED,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    height: 32,
    paddingHorizontal: 4,
    gap: 8,
    marginTop: 2,
  },
  stepBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: SOFT_TINT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepQty: {
    fontSize: 14,
    fontWeight: '800',
    color: TEXT_DARK,
    minWidth: 18,
    textAlign: 'center',
  },
  lineTotal: {
    fontSize: 14.5,
    fontWeight: '800',
    color: TEXT_DARK,
    marginTop: 2,
  },
  addMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 4,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: SOFT_TINT,
  },
  addMoreLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: PRIMARY,
  },
  summaryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: BORDER,
    gap: 10,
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
  actionStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BORDER,
    overflow: 'hidden',
  },
  actionCol: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 14,
  },
  actionColActive: {
    backgroundColor: SOFT_TINT,
  },
  actionColLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  actionDivider: {
    width: 1,
    height: 28,
    backgroundColor: BORDER,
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
  modalHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: TEXT_DARK,
  },
  infoBody: {
    fontSize: 14,
    lineHeight: 20,
    color: TEXT_MUTED,
  },
  infoCloseBtn: {
    height: 44,
    borderRadius: 999,
    backgroundColor: PRIMARY,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  infoCloseLabel: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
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
    gap: 12,
    maxHeight: '86%',
  },
  offerScroll: { maxHeight: 420 },
  offerEmpty: {
    fontSize: 13,
    color: TEXT_MUTED,
    marginTop: 4,
    marginBottom: 6,
  },
  voucherRow: {
    flexDirection: 'row',
    gap: 8,
  },
  voucherInput: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    paddingHorizontal: 12,
    fontSize: 14.5,
    color: TEXT_DARK,
  },
  voucherApplyBtn: {
    height: 46,
    borderRadius: 12,
    backgroundColor: PRIMARY,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voucherApplyLabel: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  promoErrorText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#EF4444',
  },
  appliedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: SOFT_TINT,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  appliedPillText: {
    fontSize: 13,
    fontWeight: '700',
    color: PRIMARY,
  },
  removePromoText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#EF4444',
  },
  payOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
  },
  payOptionActive: {
    borderColor: PRIMARY,
    backgroundColor: SOFT_TINT,
  },
  payLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  payDesc: {
    fontSize: 12.5,
    color: TEXT_MUTED,
    marginTop: 1,
  },
});

import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCart } from '../../../src/features/cart/CartContext';
import {
  formatVnd,
  useRestaurantDetail,
  type ShopDishItem,
  type ShopPromoCard,
} from '../../../src/features/food/hooks/useRestaurantDetail';
import { useAuth } from '../../../src/providers/AppProviders';

const PROMO_CARD_WIDTH = 248;
const PRIMARY = '#1BA8B5';
const SECONDARY = '#24B8C4';
const SOFT_TINT = '#EBF9FA';
const TEXT_DARK = '#0F172A';
const TEXT_MUTED = '#64748B';
const BORDER = '#E2E8F0';

export default function RestaurantDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { market } = useAuth();
  const globalCart = useCart();

  const { data: shop, loading, error, reload } = useRestaurantDetail(
    id,
    market?.center ?? null,
  );

  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(null);
  const [hoursModalOpen, setHoursModalOpen] = useState(false);
  const [promoDetail, setPromoDetail] = useState<ShopPromoCard | null>(null);
  const [applyingPromo, setApplyingPromo] = useState(false);
  const [promoNotice, setPromoNotice] = useState<string | null>(null);

  // Modal chọn biến thể & món thêm
  const [optionDish, setOptionDish] = useState<ShopDishItem | null>(null);
  const [pickedVariantId, setPickedVariantId] = useState<string | null>(null);
  const [pickedAddonIds, setPickedAddonIds] = useState<string[]>([]);
  const [optionQty, setOptionQty] = useState(1);

  const effectiveSectionId = useMemo(() => {
    if (!shop) return null;
    if (selectedSectionId && shop.sections.some((s) => s.id === selectedSectionId)) {
      return selectedSectionId;
    }
    return shop.sections[0]?.id ?? null;
  }, [selectedSectionId, shop]);

  const visibleDishes = useMemo(() => {
    if (!shop) return [];
    if (!effectiveSectionId) return shop.dishes;
    return shop.dishes.filter((d) => d.sectionId === effectiveSectionId);
  }, [effectiveSectionId, shop]);

  const effectiveUnitPrice = (dish: ShopDishItem): number =>
    dish.salePriceMinor != null && dish.salePriceMinor > 0 && dish.salePriceMinor < dish.priceMinor
      ? dish.salePriceMinor
      : dish.priceMinor;

  const addDishDirect = (dish: ShopDishItem) => {
    if (!shop || !dish.isAvailable) return;
    if (dish.variants.length > 0 || dish.addons.length > 0) {
      setOptionDish(dish);
      setPickedVariantId(dish.variants[0]?.id ?? null);
      setPickedAddonIds(
        dish.addons.filter((a) => a.isRequired).map((a) => a.id),
      );
      setOptionQty(1);
      return;
    }
    globalCart.addLine({
      restaurantId: shop.id,
      restaurantName: shop.name,
      menuItemId: dish.id,
      name: dish.name,
      imageUrl: dish.imageUrl,
      quantity: 1,
      unitPriceMinor: effectiveUnitPrice(dish),
      addonNames: [],
    });
  };

  const confirmOptionAdd = () => {
    if (!shop || !optionDish) return;
    const chosenVariant = optionDish.variants.find((v) => v.id === pickedVariantId);
    const chosenAddons = optionDish.addons.filter((a) => pickedAddonIds.includes(a.id));
    const unitPrice =
      effectiveUnitPrice(optionDish) +
      (chosenVariant?.priceDeltaMinor ?? 0) +
      chosenAddons.reduce((sum, a) => sum + a.priceMinor, 0);

    const extraLabels = [
      ...(chosenVariant ? [chosenVariant.name] : []),
      ...chosenAddons.map((a) => a.name),
    ];

    globalCart.addLine({
      restaurantId: shop.id,
      restaurantName: shop.name,
      menuItemId: optionDish.id,
      name: optionDish.name,
      imageUrl: optionDish.imageUrl,
      quantity: optionQty,
      unitPriceMinor: unitPrice,
      addonNames: extraLabels,
      notes: extraLabels.length > 0 ? extraLabels.join(', ') : null,
    });
    setOptionDish(null);
  };

  const onSaveAdminVoucher = async (promo: ShopPromoCard) => {
    if (!promo.voucherCode) {
      setPromoNotice('Mã này chưa thể lưu vào Ví Voucher.');
      return;
    }
    setApplyingPromo(true);
    setPromoNotice(null);
    try {
      const { rpcClaimVoucher } = await import('@ridefood/supabase');
      const claimed = await rpcClaimVoucher(promo.voucherCode);
      setPromoNotice(
        claimed.ok
          ? claimed.message || 'Đã lưu vào Ví Voucher. Bạn có thể dùng khi thanh toán.'
          : claimed.message || 'Không lưu được mã vào Ví Voucher.',
      );
    } catch (e) {
      setPromoNotice(e instanceof Error ? e.message : 'Không lưu được mã vào Ví Voucher.');
    } finally {
      setApplyingPromo(false);
    }
  };

  const onShare = async () => {
    if (!shop) return;
    try {
      await Share.share({
        message: `${shop.name} trên Hỏa Tiễn${shop.address ? ` · ${shop.address}` : ''}`,
      });
    } catch {
      // ignore
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={PRIMARY} />
        <Text style={styles.loadingText}>Đang tải thực đơn quán...</Text>
      </View>
    );
  }

  if (error || !shop) {
    return (
      <View style={styles.center}>
        <Ionicons name="storefront-outline" size={44} color={TEXT_MUTED} />
        <Text style={styles.errorTitle}>
          {error || 'Quán ăn hiện không khả dụng'}
        </Text>
        <View style={styles.errorActions}>
          <Pressable style={styles.retryBtn} onPress={() => void reload()}>
            <Text style={styles.retryLabel}>Thử lại</Text>
          </Pressable>
          <Pressable style={styles.backOutlineBtn} onPress={() => router.back()}>
            <Text style={styles.backOutlineLabel}>Quay lại</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const cartRestaurantName =
    globalCart.lines[0]?.restaurantName || shop.name;

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={{
          paddingBottom: (globalCart.itemCount > 0 ? 104 : 32) + insets.bottom,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Ảnh bìa & nút nổi trên cùng + thông tin quán */}
        <View style={styles.bannerWrap}>
          {shop.coverUrl ? (
            <Image source={{ uri: shop.coverUrl }} style={styles.bannerImg} />
          ) : (
            <LinearGradient
              colors={[PRIMARY, SECONDARY, '#127D87']}
              style={styles.bannerImg}
            />
          )}
          <LinearGradient
            colors={['rgba(0,0,0,0.42)', 'rgba(0,0,0,0.16)', 'rgba(0,0,0,0.78)']}
            style={StyleSheet.absoluteFillObject}
          />

          {/* Thanh nút nổi trên cùng */}
          <View style={[styles.topActions, { top: Math.max(insets.top, 12) + 4 }]}>
            <Pressable
              style={styles.circleAction}
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel="Quay lại"
            >
              <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
            </Pressable>

            <View style={styles.topRightActions}>
              <Pressable
                style={styles.circleAction}
                onPress={() => void onShare()}
                accessibilityRole="button"
                accessibilityLabel="Chia sẻ quán"
              >
                <Ionicons name="share-social-outline" size={19} color="#FFFFFF" />
              </Pressable>
              <Pressable
                style={styles.circleAction}
                onPress={() => router.push('/(tabs)/cart')}
                accessibilityRole="button"
                accessibilityLabel="Mở giỏ hàng"
              >
                <Ionicons name="cart-outline" size={20} color="#FFFFFF" />
                {globalCart.itemCount > 0 ? (
                  <View style={styles.cartCornerBadge}>
                    <Text style={styles.cartCornerText}>{globalCart.itemCount}</Text>
                  </View>
                ) : null}
              </Pressable>
            </View>
          </View>

          {/* Khối thông tin quán trên ảnh bìa */}
          <View style={styles.bannerInfo}>
            <Text style={styles.shopName} numberOfLines={2}>
              {shop.name}
            </Text>

            <View style={styles.metaRow}>
              <View style={styles.metaPill}>
                <Ionicons name="star" size={13} color="#FBBF24" />
                <Text style={styles.metaText}>{shop.ratingAvg.toFixed(1)}</Text>
              </View>
              <View style={styles.metaPill}>
                <Ionicons name="bicycle-outline" size={14} color="#FFFFFF" />
                <Text style={styles.metaText}>{shop.etaMinutes} phút</Text>
              </View>
              {shop.distanceKm !== null ? (
                <View style={styles.metaPill}>
                  <Ionicons name="location-outline" size={13} color="#FFFFFF" />
                  <Text style={styles.metaText}>{shop.distanceKm} km</Text>
                </View>
              ) : null}
            </View>

            <Pressable
              style={styles.hoursBar}
              onPress={() => setHoursModalOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Xem giờ mở cửa trong tuần"
            >
              <View
                style={[
                  styles.statusDot,
                  { backgroundColor: shop.isOpen ? '#22C55E' : '#94A3B8' },
                ]}
              />
              <Text style={styles.statusText}>
                {shop.isOpen ? 'Đang mở cửa' : 'Đang đóng cửa'}
              </Text>
              <Text style={styles.hoursSep}>|</Text>
              <Ionicons name="time-outline" size={14} color="#FFFFFF" />
              <Text style={styles.hoursText} numberOfLines={1}>
                {shop.todayHoursLabel}
              </Text>
              <Ionicons name="chevron-forward" size={15} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>

        {/* 2. Dải voucher quán — vuốt ngang, snap từng thẻ */}
        {shop.promos.length > 0 ? (
          <View>
            {shop.promos.length > 1 ? (
              <Text style={styles.promoHint}>Vuốt ngang để xem ưu đãi khác</Text>
            ) : null}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              decelerationRate="fast"
              snapToInterval={PROMO_CARD_WIDTH + 10}
              snapToAlignment="start"
              disableIntervalMomentum
              contentContainerStyle={styles.promoStrip}
            >
              {shop.promos.map((p) => (
                <Pressable
                  key={p.id}
                  style={styles.promoCard}
                  onPress={() => {
                    setPromoNotice(null);
                    setPromoDetail(p);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Xem điều kiện ${p.title}`}
                >
                  <Text style={styles.promoCode} numberOfLines={1}>
                    {p.source === 'restaurant' && p.code !== 'ƯU ĐÃI QUÁN'
                      ? `ƯU ĐÃI QUÁN · ${p.code}`
                      : p.code}
                  </Text>
                  <Text style={styles.promoTitle} numberOfLines={1}>
                    {p.discountLabel}
                  </Text>
                  {p.maxUsesPerRider != null ? (
                    <Text style={styles.promoCond} numberOfLines={1}>
                      Số lần còn dùng được cho bạn:{' '}
                      {p.remainingForRider == null ? p.maxUsesPerRider : p.remainingForRider}
                    </Text>
                  ) : null}
                  {p.validToLabel ? (
                    <Text style={styles.promoCond} numberOfLines={1}>
                      HSD {p.validToLabel}
                    </Text>
                  ) : null}
                  <Text style={styles.promoCond} numberOfLines={2}>
                    Mô tả điều kiện: {p.terms}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* 3. Dải ngang "Phổ biến" */}
        {shop.popularDishes.length > 0 ? (
          <View style={styles.sectionBlock}>
            <View style={styles.popularHeader}>
              <View style={styles.popularIconWrap}>
                <Ionicons name="flame" size={16} color={PRIMARY} />
              </View>
              <Text style={styles.popularTitle}>Phổ biến</Text>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.popularRail}
            >
              {shop.popularDishes.map((dish) => {
                const displayPrice = effectiveUnitPrice(dish);
                const hasSale = displayPrice < dish.priceMinor;
                return (
                  <Pressable
                    key={dish.id}
                    style={styles.popularCard}
                    onPress={() => addDishDirect(dish)}
                    disabled={!dish.isAvailable}
                  >
                    <View style={styles.popularThumbWrap}>
                      {dish.imageUrl ? (
                        <Image
                          source={{ uri: dish.imageUrl }}
                          style={styles.popularThumb}
                        />
                      ) : (
                        <View style={styles.thumbFallback}>
                          <Ionicons name="fast-food-outline" size={28} color={PRIMARY} />
                        </View>
                      )}
                      <View style={styles.hotBadge}>
                        <Ionicons name="flame" size={11} color="#FFFFFF" />
                        <Text style={styles.hotBadgeText}>
                          {dish.isFeatured ? 'Nổi bật' : 'Bán chạy'}
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.popularName} numberOfLines={2}>
                      {dish.name}
                    </Text>

                    <View style={styles.popularFooter}>
                      <View>
                        <Text style={styles.priceText}>{formatVnd(displayPrice)}</Text>
                        {hasSale ? (
                          <Text style={styles.strikePrice}>
                            {formatVnd(dish.priceMinor)}
                          </Text>
                        ) : null}
                      </View>
                      <Pressable
                        style={({ pressed }) => [
                          styles.plusBtn,
                          pressed && styles.plusBtnPressed,
                          !dish.isAvailable && styles.plusBtnDisabled,
                        ]}
                        onPress={() => addDishDirect(dish)}
                        disabled={!dish.isAvailable}
                        accessibilityLabel={`Thêm ${dish.name}`}
                      >
                        <Ionicons name="add" size={20} color="#FFFFFF" />
                      </Pressable>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {/* 4. Thanh tab Nhóm thực đơn */}
        {shop.sections.length > 0 ? (
          <View style={styles.tabsWrap}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.tabsList}
            >
              {shop.sections.map((sec) => {
                const active = sec.id === effectiveSectionId;
                return (
                  <Pressable
                    key={sec.id}
                    style={styles.tabBtn}
                    onPress={() => setSelectedSectionId(sec.id)}
                  >
                    <Text
                      style={[styles.tabLabel, active && styles.tabLabelActive]}
                    >
                      {sec.name}
                    </Text>
                    {active ? <View style={styles.tabIndicator} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {/* 5. Danh sách món theo nhóm thực đơn */}
        <View style={styles.dishList}>
          {visibleDishes.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="restaurant-outline" size={32} color={TEXT_MUTED} />
              <Text style={styles.emptyText}>
                Chưa có món ăn nào trong nhóm thực đơn này.
              </Text>
            </View>
          ) : (
            visibleDishes.map((dish) => {
              const displayPrice = effectiveUnitPrice(dish);
              const hasSale = displayPrice < dish.priceMinor;
              return (
                <Pressable
                  key={dish.id}
                  style={[
                    styles.dishRow,
                    !dish.isAvailable && styles.dishRowDisabled,
                  ]}
                  onPress={() => addDishDirect(dish)}
                  disabled={!dish.isAvailable}
                >
                  <View style={styles.dishThumbWrap}>
                    {dish.imageUrl ? (
                      <Image
                        source={{ uri: dish.imageUrl }}
                        style={styles.dishThumb}
                      />
                    ) : (
                      <View style={styles.thumbFallback}>
                        <Ionicons name="fast-food-outline" size={24} color={PRIMARY} />
                      </View>
                    )}
                    {dish.isPopular ? (
                      <View style={styles.rowHotBadge}>
                        <Ionicons name="flame" size={10} color="#FFFFFF" />
                        <Text style={styles.rowHotBadgeText}>
                          {dish.isFeatured ? 'Nổi bật' : 'Bán chạy'}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <View style={styles.dishInfo}>
                    <Text style={styles.dishName} numberOfLines={2}>
                      {dish.name}
                    </Text>
                    {dish.description ? (
                      <Text style={styles.dishDesc} numberOfLines={2}>
                        {dish.description}
                      </Text>
                    ) : null}
                    <View style={styles.rowPriceWrap}>
                      <Text style={styles.rowPriceText}>
                        {formatVnd(displayPrice)}
                      </Text>
                      {hasSale ? (
                        <Text style={styles.strikePrice}>
                          {formatVnd(dish.priceMinor)}
                        </Text>
                      ) : null}
                    </View>
                    {!dish.isAvailable ? (
                      <Text style={styles.soldOutLabel}>Tạm hết món</Text>
                    ) : null}
                  </View>

                  <Pressable
                    style={({ pressed }) => [
                      styles.plusBtn,
                      pressed && styles.plusBtnPressed,
                      !dish.isAvailable && styles.plusBtnDisabled,
                    ]}
                    onPress={() => addDishDirect(dish)}
                    disabled={!dish.isAvailable}
                    accessibilityLabel={`Thêm ${dish.name}`}
                  >
                    <Ionicons name="add" size={20} color="#FFFFFF" />
                  </Pressable>
                </Pressable>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* 6. Thanh giỏ hàng cố định ở dưới cùng (Màu ngọc lam Hỏa Tiễn #1BA8B5) */}
      {globalCart.itemCount > 0 ? (
        <View
          style={[
            styles.stickyCartWrap,
            { paddingBottom: Math.max(insets.bottom, 12) },
          ]}
        >
          <Pressable
            style={({ pressed }) => [
              styles.stickyCartBar,
              pressed && { backgroundColor: SECONDARY },
            ]}
            onPress={() => router.push('/(tabs)/cart')}
            accessibilityRole="button"
            accessibilityLabel="Xem giỏ hàng"
          >
            <View style={styles.stickyLeft}>
              <View style={styles.stickyCountPill}>
                <Text style={styles.stickyCountText}>{globalCart.itemCount}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.stickyTitle}>Xem giỏ hàng</Text>
                <Text style={styles.stickyShopName} numberOfLines={1}>
                  {cartRestaurantName}
                </Text>
              </View>
            </View>
            <View style={styles.stickyRight}>
              <Text style={styles.stickySubtotal}>
                {formatVnd(globalCart.subtotalMinor)}
              </Text>
              <Ionicons name="chevron-forward" size={18} color="#FFFFFF" />
            </View>
          </Pressable>
        </View>
      ) : null}

      <Modal
        visible={promoDetail != null}
        transparent
        animationType="fade"
        onRequestClose={() => setPromoDetail(null)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setPromoDetail(null)}>
          <Pressable style={styles.modalCard} onPress={() => undefined}>
            <Text style={styles.modalTitle}>
              {promoDetail?.source === 'restaurant' ? 'Ưu đãi quán' : 'Ưu đãi sàn'}
            </Text>
            <Text style={styles.promoTitle}>{promoDetail?.discountLabel}</Text>
            {promoDetail?.code ? (
              <Text style={styles.promoCode}>{promoDetail.code}</Text>
            ) : null}
            {promoDetail?.validToLabel ? (
              <Text style={styles.modalBody}>HSD {promoDetail.validToLabel}</Text>
            ) : null}
            {promoDetail?.maxUsesPerRider != null ? (
              <Text style={styles.modalBody}>
                Số lần còn dùng được cho bạn:{' '}
                {promoDetail.remainingForRider == null
                  ? promoDetail.maxUsesPerRider
                  : promoDetail.remainingForRider}
                {' / '}
                {promoDetail.maxUsesPerRider}
              </Text>
            ) : null}
            <Text style={styles.modalBody}>{promoDetail?.terms}</Text>
            {promoNotice ? <Text style={styles.modalBody}>{promoNotice}</Text> : null}
            <Pressable
              style={styles.promoApplyBtn}
              disabled={applyingPromo}
              onPress={() => {
                if (!promoDetail) return;
                if (promoDetail.source === 'platform' && promoDetail.voucherCode) {
                  void onSaveAdminVoucher(promoDetail);
                  return;
                }
                setPromoDetail(null);
                setPromoNotice(null);
              }}
            >
              {applyingPromo ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.promoApplyLabel}>
                  {promoDetail?.source === 'platform' && promoDetail.voucherCode
                    ? 'Lưu vào Ví Voucher'
                    : 'Đã hiểu'}
                </Text>
              )}
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Modal Giờ mở cửa trong tuần */}
      <Modal
        visible={hoursModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setHoursModalOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setHoursModalOpen(false)}
        >
          <Pressable
            style={styles.modalCard}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Giờ mở cửa</Text>
              <Pressable onPress={() => setHoursModalOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={TEXT_DARK} />
              </Pressable>
            </View>
            {shop.weeklyHours.map((row) => (
              <View key={row.day} style={styles.hourModalRow}>
                <Text style={styles.hourDay}>{row.day}</Text>
                <Text
                  style={[
                    styles.hourVal,
                    !row.enabled && { color: TEXT_MUTED },
                  ]}
                >
                  {row.enabled && row.open && row.close
                    ? `${row.open} – ${row.close}`
                    : 'Đóng cửa'}
                </Text>
              </View>
            ))}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Modal chọn Biến thể / Món thêm */}
      <Modal
        visible={optionDish !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setOptionDish(null)}
      >
        <Pressable
          style={styles.sheetBackdrop}
          onPress={() => setOptionDish(null)}
        >
          <Pressable
            style={styles.sheetCard}
            onPress={(e) => e.stopPropagation()}
          >
            {optionDish ? (
              <>
                <View style={styles.modalHead}>
                  <Text style={styles.modalTitle} numberOfLines={1}>
                    {optionDish.name}
                  </Text>
                  <Pressable onPress={() => setOptionDish(null)} hitSlop={8}>
                    <Ionicons name="close" size={22} color={TEXT_DARK} />
                  </Pressable>
                </View>

                <ScrollView style={{ maxHeight: 340 }}>
                  {optionDish.variants.length > 0 ? (
                    <View style={styles.optGroup}>
                      <Text style={styles.optGroupTitle}>Chọn kích cỡ / phiên bản</Text>
                      {optionDish.variants.map((v) => {
                        const active = pickedVariantId === v.id;
                        return (
                          <Pressable
                            key={v.id}
                            style={[
                              styles.optItem,
                              active && styles.optItemActive,
                            ]}
                            onPress={() => setPickedVariantId(v.id)}
                          >
                            <Text style={styles.optName}>{v.name}</Text>
                            <Text style={styles.optPrice}>
                              {v.priceDeltaMinor > 0
                                ? `+${formatVnd(v.priceDeltaMinor)}`
                                : 'Mặc định'}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}

                  {optionDish.addons.length > 0 ? (
                    <View style={styles.optGroup}>
                      <Text style={styles.optGroupTitle}>Món thêm / Tùy chọn</Text>
                      {optionDish.addons.map((a) => {
                        const active = pickedAddonIds.includes(a.id);
                        return (
                          <Pressable
                            key={a.id}
                            style={[
                              styles.optItem,
                              active && styles.optItemActive,
                            ]}
                            onPress={() =>
                              setPickedAddonIds((prev) =>
                                prev.includes(a.id)
                                  ? prev.filter((x) => x !== a.id)
                                  : [...prev, a.id],
                              )
                            }
                          >
                            <Text style={styles.optName}>
                              {a.name}
                              {a.isRequired ? ' (Bắt buộc)' : ''}
                            </Text>
                            <Text style={styles.optPrice}>
                              {a.priceMinor > 0 ? `+${formatVnd(a.priceMinor)}` : 'Miễn phí'}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}
                </ScrollView>

                <View style={styles.sheetFooter}>
                  <View style={styles.qtyRow}>
                    <Pressable
                      style={styles.qtyBtn}
                      onPress={() => setOptionQty((q) => Math.max(1, q - 1))}
                    >
                      <Ionicons name="remove" size={18} color={PRIMARY} />
                    </Pressable>
                    <Text style={styles.qtyVal}>{optionQty}</Text>
                    <Pressable
                      style={styles.qtyBtn}
                      onPress={() => setOptionQty((q) => q + 1)}
                    >
                      <Ionicons name="add" size={18} color={PRIMARY} />
                    </Pressable>
                  </View>

                  <Pressable style={styles.sheetAddBtn} onPress={confirmOptionAdd}>
                    <Text style={styles.sheetAddLabel}>Thêm vào giỏ</Text>
                  </Pressable>
                </View>
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#FFFFFF',
    gap: 10,
  },
  loadingText: {
    fontSize: 14,
    color: TEXT_MUTED,
    fontWeight: '600',
  },
  errorTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: TEXT_DARK,
    textAlign: 'center',
  },
  errorActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  retryBtn: {
    backgroundColor: PRIMARY,
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  retryLabel: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  backOutlineBtn: {
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  backOutlineLabel: {
    color: TEXT_DARK,
    fontWeight: '700',
    fontSize: 14,
  },
  bannerWrap: {
    width: '100%',
    height: 235,
    position: 'relative',
    backgroundColor: PRIMARY,
  },
  bannerImg: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  topActions: {
    position: 'absolute',
    left: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topRightActions: {
    flexDirection: 'row',
    gap: 10,
  },
  circleAction: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(15,23,42,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartCornerBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: PRIMARY,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  cartCornerText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  bannerInfo: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 14,
    gap: 8,
  },
  shopName: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(15,23,42,0.42)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  metaText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  hoursBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(15,23,42,0.48)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  hoursSep: {
    color: 'rgba(255,255,255,0.45)',
    fontSize: 12,
  },
  hoursText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '600',
    flexShrink: 1,
  },
  promoHint: {
    paddingHorizontal: 14,
    paddingTop: 10,
    fontSize: 12,
    fontWeight: '700',
    color: PRIMARY,
  },
  promoStrip: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  promoCard: {
    width: PROMO_CARD_WIDTH,
    backgroundColor: SOFT_TINT,
    borderWidth: 1,
    borderColor: '#CBEFF2',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 2,
  },
  promoCode: {
    fontSize: 11.5,
    fontWeight: '800',
    color: PRIMARY,
  },
  promoTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  promoCond: {
    fontSize: 11,
    color: TEXT_MUTED,
  },
  sectionBlock: {
    paddingTop: 6,
    paddingBottom: 14,
  },
  popularHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 14,
    marginBottom: 10,
  },
  popularIconWrap: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: SOFT_TINT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  popularTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: TEXT_DARK,
  },
  popularRail: {
    paddingHorizontal: 14,
    gap: 12,
  },
  popularCard: {
    width: 156,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 8,
    gap: 8,
  },
  popularThumbWrap: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: SOFT_TINT,
    position: 'relative',
  },
  popularThumb: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  thumbFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: SOFT_TINT,
  },
  hotBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: PRIMARY,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  hotBadgeText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '800',
  },
  popularName: {
    fontSize: 14,
    fontWeight: '700',
    color: TEXT_DARK,
    minHeight: 36,
  },
  popularFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  priceText: {
    fontSize: 14.5,
    fontWeight: '800',
    color: PRIMARY,
  },
  strikePrice: {
    fontSize: 11.5,
    color: TEXT_MUTED,
    textDecorationLine: 'line-through',
  },
  plusBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: PRIMARY,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusBtnPressed: {
    backgroundColor: SECONDARY,
  },
  plusBtnDisabled: {
    backgroundColor: '#CBD5E1',
  },
  tabsWrap: {
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
    backgroundColor: '#FFFFFF',
  },
  tabsList: {
    paddingHorizontal: 14,
    gap: 20,
  },
  tabBtn: {
    paddingVertical: 12,
    position: 'relative',
  },
  tabLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: TEXT_MUTED,
  },
  tabLabelActive: {
    fontWeight: '800',
    color: PRIMARY,
  },
  tabIndicator: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
    borderRadius: 2,
    backgroundColor: PRIMARY,
  },
  dishList: {
    paddingHorizontal: 14,
    paddingTop: 6,
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
    gap: 8,
  },
  emptyText: {
    fontSize: 14,
    color: TEXT_MUTED,
    textAlign: 'center',
  },
  dishRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BORDER,
  },
  dishRowDisabled: {
    opacity: 0.5,
  },
  dishThumbWrap: {
    width: 84,
    height: 84,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: SOFT_TINT,
    position: 'relative',
  },
  dishThumb: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  rowHotBadge: {
    position: 'absolute',
    top: 4,
    left: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: PRIMARY,
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  rowHotBadgeText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
  },
  dishInfo: {
    flex: 1,
    gap: 4,
  },
  dishName: {
    fontSize: 15.5,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  dishDesc: {
    fontSize: 12.5,
    color: TEXT_MUTED,
    lineHeight: 17,
  },
  rowPriceWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  rowPriceText: {
    fontSize: 15,
    fontWeight: '800',
    color: PRIMARY,
  },
  soldOutLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#EF4444',
  },
  stickyCartWrap: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 0,
  },
  stickyCartBar: {
    backgroundColor: PRIMARY,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOpacity: 0.18,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
      },
      android: { elevation: 6 },
      web: { boxShadow: '0 8px 22px rgba(27,168,181,0.32)' } as object,
      default: {},
    }),
  },
  stickyLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stickyCountPill: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stickyCountText: {
    fontSize: 14,
    fontWeight: '800',
    color: PRIMARY,
  },
  stickyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  stickyShopName: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.88)',
    fontWeight: '600',
  },
  stickyRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  stickySubtotal: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
  },
  modalHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 10,
  },
  modalTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: '800',
    color: TEXT_DARK,
  },
  modalBody: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 20,
    color: TEXT_DARK,
  },
  promoApplyBtn: {
    marginTop: 16,
    height: 46,
    borderRadius: 999,
    backgroundColor: PRIMARY,
    alignItems: 'center',
    justifyContent: 'center',
  },
  promoApplyLabel: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  hourModalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: BORDER,
  },
  hourDay: {
    fontSize: 14,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  hourVal: {
    fontSize: 14,
    fontWeight: '600',
    color: PRIMARY,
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
    paddingBottom: 24,
  },
  optGroup: {
    marginBottom: 14,
    gap: 8,
  },
  optGroupTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: TEXT_DARK,
  },
  optItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: BORDER,
  },
  optItemActive: {
    borderColor: PRIMARY,
    backgroundColor: SOFT_TINT,
  },
  optName: {
    fontSize: 14,
    fontWeight: '600',
    color: TEXT_DARK,
  },
  optPrice: {
    fontSize: 13.5,
    fontWeight: '700',
    color: PRIMARY,
  },
  sheetFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
  },
  qtyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  qtyBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: SOFT_TINT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyVal: {
    fontSize: 15,
    fontWeight: '800',
    color: TEXT_DARK,
    minWidth: 20,
    textAlign: 'center',
  },
  sheetAddBtn: {
    flex: 1,
    height: 46,
    borderRadius: 999,
    backgroundColor: PRIMARY,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetAddLabel: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});

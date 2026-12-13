import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useOnboarding } from '../../src/features/onboarding/OnboardingContext';
import {
  deletePartnerAccount,
  deletePartnerDiscount,
  formatVnd,
  getTodayHoursLabel,
  loadMyRestaurant,
  loadPartnerDiscounts,
  savePartnerDiscount,
  togglePartnerDiscountActive,
  type PartnerDiscount,
  type PartnerRestaurant,
} from '../../src/features/partner/partnerApi';
import { markAccountDeletedNotice } from '../../src/lib/storage';
import { useAuth } from '../../src/providers/AppProviders';
import { BRAND } from '../../src/theme/brand';

function isoDateOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

function parseViDate(raw: string): Date | null {
  const match = raw.trim().match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(year, month - 1, day, 0, 0, 0, 0);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

function formatViDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('vi-VN');
}

export default function ProfileTabScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, signOut } = useAuth();
  const { hydrateFromRestaurant } = useOnboarding();

  const [restaurant, setRestaurant] = useState<PartnerRestaurant | null>(null);
  const [discounts, setDiscounts] = useState<PartnerDiscount[]>([]);
  const [discountModalOpen, setDiscountModalOpen] = useState(false);
  const [discTitle, setDiscTitle] = useState('');
  const [discType, setDiscType] = useState<'percentage' | 'fixed'>('percentage');
  const [discValue, setDiscValue] = useState('15');
  const [discMinOrder, setDiscMinOrder] = useState('50000');
  const [discFrom, setDiscFrom] = useState(isoDateOffset(0));
  const [discTo, setDiscTo] = useState(isoDateOffset(7));
  const [discQty, setDiscQty] = useState('100');
  const [discPerRider, setDiscPerRider] = useState('1');
  const [discTerms, setDiscTerms] = useState('');
  const [savingDisc, setSavingDisc] = useState(false);
  const [discError, setDiscError] = useState<string | null>(null);
  const [discNotice, setDiscNotice] = useState<string | null>(null);

  const [signOutModalOpen, setSignOutModalOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!user?.id) return;
    const r = await loadMyRestaurant(user.id);
    setRestaurant(r);
    if (r) {
      setDiscounts(await loadPartnerDiscounts(r.id));
    }
  }, [user?.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const onAddDiscount = async () => {
    if (savingDisc) return;
    setDiscNotice(null);

    const title = discTitle.trim();
    if (!title) {
      setDiscError('Vui lòng nhập tên ưu đãi.');
      return;
    }
    const amount = Number(discValue.replace(/[^\d]/g, ''));
    if (!Number.isFinite(amount) || amount <= 0) {
      setDiscError(
        discType === 'percentage'
          ? 'Mức giảm theo phần trăm phải lớn hơn 0.'
          : 'Số tiền giảm phải lớn hơn 0 đ.',
      );
      return;
    }
    if (discType === 'percentage' && amount > 80) {
      setDiscError('Mức giảm theo phần trăm tối đa 80%.');
      return;
    }
    const from = parseViDate(discFrom);
    const to = parseViDate(discTo);
    if (!from || !to) {
      setDiscError('Ngày áp dụng và ngày hết hạn phải đúng dạng ngày/tháng/năm.');
      return;
    }
    if (to.getTime() <= from.getTime()) {
      setDiscError('Ngày hết hạn không được sớm hơn ngày áp dụng.');
      return;
    }
    const perRider = Number(discPerRider.replace(/[^\d]/g, ''));
    if (!Number.isFinite(perRider) || perRider < 1) {
      setDiscError('Số lần 1 Rider có thể dùng phải từ 1 trở lên.');
      return;
    }
    const qtyRaw = discQty.trim();
    const qty = qtyRaw ? Number(qtyRaw.replace(/[^\d]/g, '')) : null;
    if (qtyRaw && (!qty || qty < 1)) {
      setDiscError('Tổng số lượng mã giảm giá phải lớn hơn 0.');
      return;
    }
    const terms = discTerms.trim();
    if (terms.length < 8) {
      setDiscError(
        `Mô tả điều kiện cần ít nhất 8 ký tự. Hiện có ${terms.length} ký tự.`,
      );
      return;
    }
    if (!restaurant) {
      setDiscError('Không tìm thấy quán để tạo ưu đãi. Vui lòng tải lại trang.');
      return;
    }

    setDiscError(null);
    setSavingDisc(true);
    try {
      const toEnd = new Date(to);
      toEnd.setHours(23, 59, 59, 0);
      await savePartnerDiscount({
        restaurantId: restaurant.id,
        title,
        discountType: discType,
        discountValue: amount,
        minOrderMinor: Number(discMinOrder.replace(/[^\d]/g, '')) || 0,
        validFrom: from.toISOString(),
        validTo: toEnd.toISOString(),
        totalQuantity: qty,
        maxUsesPerRider: perRider,
        terms,
      });
      setDiscTitle('');
      setDiscTerms('');
      setDiscValue(discType === 'percentage' ? '15' : '');
      setDiscounts(await loadPartnerDiscounts(restaurant.id));
      setDiscNotice('Đã tạo ưu đãi quán. Mã mới hiện ngay bên dưới.');
    } catch (e) {
      setDiscError(
        e instanceof Error ? e.message : 'Không tạo được ưu đãi. Vui lòng thử lại.',
      );
    } finally {
      setSavingDisc(false);
    }
  };

  const openEditStore = (step: 'step1' | 'step2') => {
    if (restaurant) hydrateFromRestaurant(restaurant);
    router.push(`/onboarding/${step}`);
  };

  const onSignOut = () => {
    setSignOutModalOpen(true);
  };

  const confirmSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
      setSignOutModalOpen(false);
      router.replace('/auth/login');
    } finally {
      setSigningOut(false);
    }
  };

  const onOpenDeleteAccount = () => {
    setDeleteError(null);
    setDeleteModalOpen(true);
  };

  const confirmDeleteAccount = async () => {
    if (deletingAccount || !user?.id) return;
    setDeletingAccount(true);
    setDeleteError(null);
    try {
      await deletePartnerAccount(user.id);
      markAccountDeletedNotice();
      setDeleteModalOpen(false);
      await signOut();
      router.replace({ pathname: '/auth/login', params: { deleted: '1' } });
    } catch (e) {
      setDeleteError(
        e instanceof Error
          ? e.message
          : 'Không thể xóa tài khoản lúc này. Vui lòng thử lại sau.',
      );
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 20) + 24 }}
      showsVerticalScrollIndicator={false}
    >
      {/* Cover header */}
      <View style={styles.coverWrap}>
        {restaurant?.coverUrl ? (
          <Image source={{ uri: restaurant.coverUrl }} style={styles.coverImg} />
        ) : (
          <View style={styles.coverPlaceholder} />
        )}
        <Pressable
          style={[styles.cameraBtn, { top: insets.top + 10 }]}
          onPress={() => openEditStore('step1')}
        >
          <Ionicons name="camera-outline" size={20} color={BRAND.text} />
        </Pressable>
      </View>

      <View style={styles.sheet}>
        <View style={styles.logoRow}>
          {restaurant?.logoUrl ? (
            <Image source={{ uri: restaurant.logoUrl }} style={styles.logoImg} />
          ) : (
            <View style={[styles.logoImg, styles.logoFallback]}>
              <Ionicons name="storefront" size={32} color={BRAND.tealDark} />
            </View>
          )}
          <View style={styles.openBadge}>
            <View
              style={[
                styles.dot,
                { backgroundColor: restaurant?.isOpen ? BRAND.tealDark : '#94A3B8' },
              ]}
            />
            <Text style={styles.openBadgeText}>
              {restaurant?.isOpen ? 'Đang mở cửa' : 'Tạm đóng cửa'}
            </Text>
          </View>
        </View>

        <Text style={styles.storeName}>{restaurant?.name || 'Quán của bạn'}</Text>
        <Text style={styles.storeMeta}>
          {[
            restaurant?.meta.cuisines.join(', '),
            restaurant?.address,
          ]
            .filter(Boolean)
            .join(' · ') || 'Chưa cập nhật địa chỉ'}
        </Text>

        {/* 3-column metrics strip */}
        <View style={styles.metricsCard}>
          <View style={styles.metricCol}>
            <Text style={styles.metricVal}>
              {restaurant && restaurant.ratingCount > 0
                ? `${restaurant.ratingAvg.toFixed(1)}★`
                : '—'}
            </Text>
            <Text style={styles.metricLab}>Đánh giá</Text>
          </View>
          <View style={styles.metricCol}>
            <Text style={styles.metricVal}>
              {restaurant?.etaMinutes ? `${restaurant.etaMinutes} phút` : '—'}
            </Text>
            <Text style={styles.metricLab}>TG chuẩn bị TB</Text>
          </View>
          <View style={styles.metricCol}>
            <Text style={styles.metricVal}>
              {restaurant?.meta.deliveryRadiusKm ?? 5} km
            </Text>
            <Text style={styles.metricLab}>Phạm vi giao</Text>
          </View>
        </View>

        {/* Cài đặt quán */}
        <Text style={styles.groupHeading}>CÀI ĐẶT QUÁN</Text>
        <MenuRow
          icon="storefront-outline"
          title="Thông tin quán"
          subtitle="Tên, ảnh, danh mục"
          onPress={() => openEditStore('step1')}
        />
        <MenuRow
          icon="time-outline"
          title="Giờ mở cửa"
          subtitle={
            restaurant
              ? getTodayHoursLabel(restaurant.meta.openingHours)
              : 'Hôm nay 06:00 – 22:00'
          }
          onPress={() => openEditStore('step2')}
        />
        <MenuRow
          icon="flame-outline"
          title="Đơn hàng & Giao hàng"
          subtitle={`${restaurant?.meta.deliveryRadiusKm ?? 5} km`}
          onPress={() =>
            Alert.alert('Phạm vi giao hàng', 'Bán kính giao hàng mặc định là 5 km.')
          }
        />
        <MenuRow
          icon="diamond-outline"
          title="Gói hội viên"
          subtitle={
            restaurant
              ? restaurant.partnerPlanStatus === 'pending_approval'
                ? 'Chờ duyệt đăng ký'
                : restaurant.partnerPlanTier === 'mac_dinh'
                  ? 'Mặc định · Đăng ký để nhận đơn'
                  : `${restaurant.partnerPlanTier === 'co_ban' ? 'Cơ bản' : restaurant.partnerPlanTier === 'tieu_chuan' ? 'Tiêu chuẩn' : 'Cao cấp'} · ${restaurant.partnerPlanStatus === 'active' ? 'Đang hoạt động' : 'Hết hạn'}`
              : 'Đăng ký gói Cơ bản / Tiêu chuẩn / Cao cấp'
          }
          onPress={() => router.push('/membership')}
        />
        <MenuRow
          icon="pricetag-outline"
          title="Ưu đãi & Giảm giá quán"
          subtitle={
            discounts.filter((d) => d.isActive).length > 0
              ? `${discounts.filter((d) => d.isActive).length} ưu đãi đang bật`
              : 'Tạo giảm giá riêng cho quán của bạn'
          }
          onPress={() => setDiscountModalOpen(true)}
        />
        <MenuRow
          icon="card-outline"
          title="Ngân hàng & Thanh toán"
          subtitle={restaurant?.meta.bankSummary || 'Chưa thiết lập'}
          onPress={() =>
            Alert.alert(
              'Ngân hàng & Thanh toán',
              `Liên hệ hotline ${BRAND.hotline} để cập nhật tài khoản nhận thanh toán.`,
            )
          }
        />
        <MenuRow
          icon="document-text-outline"
          title="Giấy tờ hồ sơ"
          subtitle={
            restaurant?.meta.documentsStatus === 'approved'
              ? 'Đã duyệt'
              : 'Không yêu cầu thêm'
          }
          onPress={() =>
            Alert.alert('Giấy tờ hồ sơ', 'Hồ sơ đối tác của bạn đã đầy đủ.')
          }
        />
        <MenuRow
          icon="headset-outline"
          title="Trợ giúp & Hỗ trợ"
          subtitle={`Hotline ${BRAND.hotline}`}
          onPress={() => void Linking.openURL(`tel:${BRAND.hotline}`)}
        />

        <MenuRow
          icon="log-out-outline"
          title="Đăng xuất"
          danger
          onPress={onSignOut}
        />

        <Pressable style={styles.deleteBtn} onPress={onOpenDeleteAccount}>
          <Text style={styles.deleteLabel}>Xóa tài khoản</Text>
        </Pressable>

        <Text style={styles.legal}>Điều khoản · Chính sách bảo mật</Text>
      </View>

      {/* Modal xác nhận Đăng xuất (tương thích Web & Mobile) */}
      <Modal
        visible={signOutModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => !signingOut && setSignOutModalOpen(false)}
      >
        <View style={styles.confirmBackdrop}>
          <View style={styles.confirmCard}>
            <Text style={styles.confirmTitle}>Đăng xuất</Text>
            <Text style={styles.confirmMessage}>
              Bạn có chắc muốn đăng xuất khỏi tài khoản đối tác không?
            </Text>
            <View style={styles.confirmActions}>
              <Pressable
                style={styles.confirmCancelBtn}
                onPress={() => setSignOutModalOpen(false)}
                disabled={signingOut}
              >
                <Text style={styles.confirmCancelLabel}>Hủy</Text>
              </Pressable>
              <Pressable
                style={[styles.confirmDangerBtn, signingOut && { opacity: 0.7 }]}
                onPress={() => void confirmSignOut()}
                disabled={signingOut}
              >
                {signingOut ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.confirmDangerLabel}>Đăng xuất</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal xác nhận Xóa tài khoản (tương thích Web & Mobile) */}
      <Modal
        visible={deleteModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => !deletingAccount && setDeleteModalOpen(false)}
      >
        <View style={styles.confirmBackdrop}>
          <View style={styles.confirmCard}>
            <Text style={styles.confirmTitle}>Xóa tài khoản</Text>
            <Text style={styles.confirmMessage}>
              Hành động này sẽ xóa hoặc vô hiệu hóa vĩnh viễn tài khoản đối tác cùng toàn bộ
              cửa hàng đang liên kết và không thể hoàn tác. Bạn có chắc chắn muốn tiếp tục?
            </Text>
            {deleteError ? (
              <Text style={styles.confirmError}>{deleteError}</Text>
            ) : null}
            <View style={styles.confirmActions}>
              <Pressable
                style={styles.confirmCancelBtn}
                onPress={() => setDeleteModalOpen(false)}
                disabled={deletingAccount}
              >
                <Text style={styles.confirmCancelLabel}>Hủy</Text>
              </Pressable>
              <Pressable
                style={[styles.confirmDangerBtn, deletingAccount && { opacity: 0.7 }]}
                onPress={() => void confirmDeleteAccount()}
                disabled={deletingAccount}
              >
                {deletingAccount ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.confirmDangerLabel}>Xóa tài khoản</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal quản lý Ưu đãi & Giảm giá riêng của quán */}
      <Modal
        visible={discountModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setDiscountModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <ScrollView contentContainerStyle={styles.modalScrollWrap} keyboardShouldPersistTaps="handled">
            <View style={styles.modalCard}>
              <View style={styles.modalHead}>
                <Text style={styles.modalTitle}>Ưu đãi & Giảm giá quán</Text>
                <Pressable onPress={() => setDiscountModalOpen(false)}>
                  <Ionicons name="close" size={22} color={BRAND.text} />
                </Pressable>
              </View>

              <Text style={styles.modalHint}>
                Ưu đãi chỉ áp dụng riêng cho quán của bạn và tự động hiển thị trên mục Ưu đãi hôm nay.
              </Text>

              <TextInput
                style={styles.modalInput}
                value={discTitle}
                onChangeText={(value) => {
                  setDiscTitle(value);
                  setDiscError(null);
                }}
                placeholder="Tên ưu đãi (vd. Giảm 2.000 đ giờ trưa)"
                placeholderTextColor="#94A3B8"
              />

              <View style={styles.typeRow}>
                <Pressable
                  style={[styles.typeBtn, discType === 'percentage' && styles.typeBtnOn]}
                  onPress={() => setDiscType('percentage')}
                >
                  <Text
                    style={[styles.typeText, discType === 'percentage' && styles.typeTextOn]}
                  >
                    Giảm theo %
                  </Text>
                </Pressable>
                <Pressable
                  style={[styles.typeBtn, discType === 'fixed' && styles.typeBtnOn]}
                  onPress={() => setDiscType('fixed')}
                >
                  <Text
                    style={[styles.typeText, discType === 'fixed' && styles.typeTextOn]}
                  >
                    Giảm tiền (đ)
                  </Text>
                </Pressable>
              </View>

              <View style={styles.typeRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>
                    {discType === 'percentage' ? 'Mức giảm (%)' : 'Mức giảm (đ)'}
                  </Text>
                  <TextInput
                    style={styles.modalInput}
                    value={discValue}
                    onChangeText={setDiscValue}
                    keyboardType="numeric"
                    placeholder={discType === 'percentage' ? '15' : '15000'}
                    placeholderTextColor="#94A3B8"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Đơn tối thiểu (đ)</Text>
                  <TextInput
                    style={styles.modalInput}
                    value={discMinOrder}
                    onChangeText={setDiscMinOrder}
                    keyboardType="numeric"
                    placeholder="50000"
                    placeholderTextColor="#94A3B8"
                  />
                </View>
              </View>

              <View style={styles.typeRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Ngày áp dụng</Text>
                  <TextInput
                    style={styles.modalInput}
                    value={discFrom}
                    onChangeText={setDiscFrom}
                    placeholder="ngày/tháng/năm"
                    placeholderTextColor="#94A3B8"
                    autoCapitalize="none"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Ngày hết hạn</Text>
                  <TextInput
                    style={styles.modalInput}
                    value={discTo}
                    onChangeText={setDiscTo}
                    placeholder="ngày/tháng/năm"
                    placeholderTextColor="#94A3B8"
                    autoCapitalize="none"
                  />
                </View>
              </View>

              <View style={styles.typeRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Tổng số lượng mã</Text>
                  <TextInput
                    style={styles.modalInput}
                    value={discQty}
                    onChangeText={setDiscQty}
                    keyboardType="numeric"
                    placeholder="100"
                    placeholderTextColor="#94A3B8"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Số lần 1 Rider có thể dùng</Text>
                  <TextInput
                    style={styles.modalInput}
                    value={discPerRider}
                    onChangeText={setDiscPerRider}
                    keyboardType="numeric"
                    placeholder="1"
                    placeholderTextColor="#94A3B8"
                  />
                </View>
              </View>

              <Text style={styles.fieldLabel}>Mô tả chi tiết điều kiện áp dụng</Text>
              <TextInput
                style={[
                  styles.modalInput,
                  styles.termsInput,
                  discError && discTerms.trim().length < 8 ? styles.modalInputError : null,
                ]}
                value={discTerms}
                onChangeText={(value) => {
                  setDiscTerms(value);
                  setDiscError(null);
                }}
                placeholder="Ví dụ: Giảm 2.000 đ cho đơn từ 20.000 đ, mỗi khách dùng 1 lần."
                placeholderTextColor="#94A3B8"
                multiline
              />
              <Text style={styles.fieldHelp}>
                Tối thiểu 8 ký tự (ví dụ: Giảm 2.000 đ cho đơn từ 20.000 đ). Hiện có{' '}
                {discTerms.trim().length} ký tự.
              </Text>

              {discError ? (
                <View style={styles.discBanner}>
                  <Text style={styles.discBannerText}>{discError}</Text>
                </View>
              ) : null}
              {discNotice ? (
                <View style={[styles.discBanner, styles.discBannerOk]}>
                  <Text style={[styles.discBannerText, styles.discBannerOkText]}>
                    {discNotice}
                  </Text>
                </View>
              ) : null}

              <Pressable
                style={[styles.saveDiscBtn, savingDisc && styles.saveDiscBtnBusy]}
                onPress={() => void onAddDiscount()}
                disabled={savingDisc}
              >
                {savingDisc ? (
                  <>
                    <ActivityIndicator color="#fff" size="small" />
                    <Text style={styles.saveDiscLabel}>Đang tạo ưu đãi...</Text>
                  </>
                ) : (
                  <Text style={styles.saveDiscLabel}>Tạo ưu đãi quán</Text>
                )}
              </Pressable>

              {discounts.length > 0 ? (
                <View style={{ marginTop: 14 }}>
                  {discounts.map((d) => (
                    <View key={d.id} style={styles.discItem}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.discName}>{d.title}</Text>
                        <Text style={styles.discMeta}>
                          {d.voucherCode ? `${d.voucherCode} · ` : ''}
                          {d.discountType === 'percentage'
                            ? `Giảm ${d.discountValue}%`
                            : `Giảm ${formatVnd(d.discountValue)}`}
                          {d.minOrderMinor > 0 ? ` · Đơn từ ${formatVnd(d.minOrderMinor)}` : ''}
                        </Text>
                        <Text style={styles.discMeta}>
                          {formatViDate(d.startsAt)} – {formatViDate(d.expiresAt)}
                          {' · '}
                          {d.totalQuantity == null
                            ? 'Không giới hạn số lượng'
                            : `Còn ${Math.max(0, d.totalQuantity - d.redeemedCount - d.reservedCount)}/${d.totalQuantity}`}
                          {` · Mỗi khách ${d.maxUsesPerRider} lần`}
                        </Text>
                        {d.termsDescription ? (
                          <Text style={styles.discTerms} numberOfLines={2}>
                            {d.termsDescription}
                          </Text>
                        ) : null}
                      </View>
                      <Switch
                        value={d.isActive}
                        onValueChange={(v) => {
                          void togglePartnerDiscountActive(d.id, v).then(() => {
                            if (restaurant) {
                              void loadPartnerDiscounts(restaurant.id).then(setDiscounts);
                            }
                          });
                        }}
                        trackColor={{ false: '#CBD5E1', true: BRAND.tealDark }}
                        thumbColor="#FFFFFF"
                      />
                      <Pressable
                        onPress={() => {
                          void deletePartnerDiscount(d.id).then(() => {
                            if (restaurant) {
                              void loadPartnerDiscounts(restaurant.id).then(setDiscounts);
                            }
                          });
                        }}
                        hitSlop={6}
                      >
                        <Ionicons name="trash-outline" size={18} color={BRAND.danger} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          </ScrollView>
        </View>
      </Modal>
    </ScrollView>
  );
}

function MenuRow({
  icon,
  title,
  subtitle,
  danger,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
  danger?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable style={styles.row} onPress={onPress}>
      <View style={[styles.rowIcon, danger && styles.rowIconDanger]}>
        <Ionicons
          name={icon}
          size={20}
          color={danger ? BRAND.danger : BRAND.tealDark}
        />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, danger && { color: BRAND.danger }]}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.rowSub} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={BRAND.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BRAND.surface },
  coverWrap: { height: 150, position: 'relative' },
  coverImg: { width: '100%', height: '100%' },
  coverPlaceholder: { flex: 1, backgroundColor: BRAND.tealSoftStrong },
  cameraBtn: {
    position: 'absolute',
    right: 16,
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: BRAND.surface,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
  },
  sheet: {
    marginTop: -20,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: BRAND.surface,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: -44,
    marginBottom: 10,
  },
  logoImg: {
    width: 72,
    height: 72,
    borderRadius: 18,
    borderWidth: 3,
    borderColor: BRAND.surface,
  },
  logoFallback: {
    backgroundColor: BRAND.tealSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  openBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: BRAND.tealSoft,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  openBadgeText: { fontSize: 12, fontWeight: '700', color: BRAND.tealDark },
  storeName: { fontSize: 22, fontWeight: '800', color: BRAND.text },
  storeMeta: { fontSize: 13, color: BRAND.textMuted, marginTop: 4, lineHeight: 18 },
  metricsCard: {
    flexDirection: 'row',
    backgroundColor: BRAND.surfaceMuted,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 10,
    marginTop: 16,
    marginBottom: 18,
  },
  metricCol: { flex: 1, alignItems: 'center' },
  metricVal: { fontSize: 16, fontWeight: '800', color: BRAND.text },
  metricLab: { fontSize: 12, color: BRAND.textMuted, marginTop: 2 },
  groupHeading: {
    fontSize: 11,
    fontWeight: '800',
    color: BRAND.textMuted,
    letterSpacing: 0.7,
    marginBottom: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BRAND.border,
  },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: BRAND.tealSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowIconDanger: { backgroundColor: BRAND.dangerSoft },
  rowTitle: { fontSize: 15, fontWeight: '700', color: BRAND.text },
  rowSub: { fontSize: 12, color: BRAND.textMuted, marginTop: 2 },
  deleteBtn: { alignItems: 'center', paddingVertical: 18 },
  deleteLabel: { fontSize: 14, fontWeight: '700', color: BRAND.danger },
  legal: {
    textAlign: 'center',
    fontSize: 12,
    color: BRAND.textMuted,
    marginBottom: 8,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    justifyContent: 'flex-end',
  },
  modalScrollWrap: { flexGrow: 1, justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: BRAND.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
  },
  modalHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: BRAND.text },
  modalHint: { fontSize: 12, color: BRAND.textMuted, marginBottom: 12, lineHeight: 17 },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: BRAND.textSecondary,
    marginBottom: 6,
  },
  termsInput: { minHeight: 72, textAlignVertical: 'top' },
  modalInputError: { borderWidth: 1, borderColor: BRAND.danger },
  fieldHelp: {
    fontSize: 12,
    lineHeight: 17,
    color: BRAND.textMuted,
    marginTop: -4,
    marginBottom: 10,
  },
  discBanner: {
    backgroundColor: BRAND.dangerSoft,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
  },
  discBannerText: {
    color: BRAND.danger,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
  },
  discBannerOk: {
    backgroundColor: BRAND.tealSoft,
    borderColor: '#CBEFF2',
  },
  discBannerOkText: { color: BRAND.tealDark },
  modalInput: {
    backgroundColor: BRAND.surfaceMuted,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
    color: BRAND.text,
    marginBottom: 10,
  },
  typeRow: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  typeBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: BRAND.border,
    alignItems: 'center',
    marginBottom: 10,
  },
  typeBtnOn: { borderColor: BRAND.tealDark, backgroundColor: BRAND.tealSoft },
  typeText: { fontSize: 13, fontWeight: '700', color: BRAND.textSecondary },
  typeTextOn: { color: BRAND.tealDark },
  saveDiscBtn: {
    height: 46,
    borderRadius: 999,
    backgroundColor: BRAND.tealDark,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  saveDiscBtnBusy: { opacity: 0.9 },
  saveDiscLabel: { color: '#fff', fontSize: 14, fontWeight: '800' },
  discItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: BRAND.border,
  },
  discName: { fontSize: 14, fontWeight: '700', color: BRAND.text },
  discMeta: { fontSize: 12, color: BRAND.tealDark, marginTop: 2 },
  discTerms: { fontSize: 12, color: BRAND.textMuted, marginTop: 2, lineHeight: 16 },
  confirmBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  confirmCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: BRAND.surface,
    borderRadius: 18,
    padding: 20,
  },
  confirmTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: BRAND.text,
    marginBottom: 8,
  },
  confirmMessage: {
    fontSize: 14,
    lineHeight: 20,
    color: BRAND.textSecondary,
    marginBottom: 16,
  },
  confirmError: {
    fontSize: 13,
    fontWeight: '600',
    color: BRAND.danger,
    backgroundColor: '#FEF2F2',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 14,
  },
  confirmActions: {
    flexDirection: 'row',
    gap: 10,
  },
  confirmCancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BRAND.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCancelLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: BRAND.text,
  },
  confirmDangerBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: BRAND.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmDangerLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

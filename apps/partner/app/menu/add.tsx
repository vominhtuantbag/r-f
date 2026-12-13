import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getSupabase, isSupabaseMockMode } from '@ridefood/supabase';
import {
  loadAdminFoodCategories,
  loadMyRestaurant,
  loadPartnerMenu,
  saveMenuItem,
  type AdminFoodCategoryOption,
  type PartnerMenuSection,
  type PartnerRestaurant,
} from '../../src/features/partner/partnerApi';
import { useAuth } from '../../src/providers/AppProviders';
import { BRAND } from '../../src/theme/brand';

interface VariationDraft {
  key: string;
  name: string;
  priceDelta: string;
}

interface AddonDraft {
  key: string;
  name: string;
  price: string;
  isRequired: boolean;
}

function pickDishPhotoWeb(onDone: (dataUrl: string) => void) {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.onchange = () => {
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onDone(reader.result);
    };
    reader.readAsDataURL(file);
  };
  input.click();
}

export default function AddMenuItemScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ itemId?: string; sectionId?: string }>();
  const { user, isAuthenticated, isReady } = useAuth();

  const isEdit = Boolean(params.itemId);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [restaurant, setRestaurant] = useState<PartnerRestaurant | null>(null);
  const [sections, setSections] = useState<PartnerMenuSection[]>([]);
  const [adminCategories, setAdminCategories] = useState<AdminFoodCategoryOption[]>([]);

  // Core compact fields
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [isAvailable, setIsAvailable] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [priceText, setPriceText] = useState('');
  const [salePriceText, setSalePriceText] = useState('');
  const [sectionId, setSectionId] = useState<string | null>(params.sectionId ?? null);
  const [prepTimeText, setPrepTimeText] = useState('15');
  const [catalogueId, setCatalogueId] = useState<string | null>(null);

  // Collapsed-by-default accordion for Variations + Add-ons
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [variations, setVariations] = useState<VariationDraft[]>([]);
  const [addons, setAddons] = useState<AddonDraft[]>([]);

  const [error, setError] = useState<string | null>(null);
  const [pickerMode, setPickerMode] = useState<'section' | 'catalogue' | null>(null);

  const loadForm = useCallback(async () => {
    if (!user?.id) {
      setLoading(false);
      return;
    }
    try {
      const [r, globalCats] = await Promise.all([
        loadMyRestaurant(user.id),
        loadAdminFoodCategories().catch(() => [] as AdminFoodCategoryOption[]),
      ]);
      setRestaurant(r);
      setAdminCategories(globalCats);

      if (r) {
        const menuRes = await loadPartnerMenu(r.id);
        setSections(menuRes.sections);

        if (params.itemId) {
          const existing = menuRes.items.find((x) => x.id === params.itemId);
          if (existing) {
            setImageUrl(existing.imageUrl ?? null);
            setIsAvailable(existing.isAvailable);
            setIsFeatured(Boolean(existing.isFeatured));
            setName(existing.name);
            setDescription(existing.description ?? '');
            setPriceText(existing.priceMinor > 0 ? String(existing.priceMinor) : '');
            setSalePriceText(
              existing.salePriceMinor && existing.salePriceMinor > 0
                ? String(existing.salePriceMinor)
                : '',
            );
            setSectionId(existing.categoryId ?? menuRes.sections[0]?.id ?? null);
            setPrepTimeText(String(existing.prepTimeMinutes ?? 15));
            setCatalogueId(existing.catalogueId ?? null);
            setVariations(
              (existing.variants ?? []).map((v, idx) => ({
                key: v.id ?? `var-${idx}-${Date.now()}`,
                name: v.name,
                priceDelta: v.priceDeltaMinor > 0 ? String(v.priceDeltaMinor) : '0',
              })),
            );
            setAddons(
              (existing.addons ?? []).map((a, idx) => ({
                key: a.id ?? `addon-${idx}-${Date.now()}`,
                name: a.name,
                price: a.priceMinor > 0 ? String(a.priceMinor) : '0',
                isRequired: Boolean(a.isRequired),
              })),
            );
          }
        } else {
          setSectionId(params.sectionId ?? menuRes.sections[0]?.id ?? null);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [params.itemId, params.sectionId, user?.id]);

  useEffect(() => {
    void loadForm();
  }, [loadForm]);

  // Đồng bộ Realtime khi Admin cập nhật Danh mục món hệ thống
  useEffect(() => {
    if (isSupabaseMockMode()) return;
    const sb = getSupabase();
    const channel = sb
      .channel(`partner-add-item-catalogue-${Date.now()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'food_categories' },
        () => {
          void loadAdminFoodCategories()
            .then(setAdminCategories)
            .catch(() => undefined);
        },
      )
      .subscribe();
    return () => {
      void sb.removeChannel(channel);
    };
  }, []);

  const selectedSectionLabel = useMemo(() => {
    if (!sectionId) return 'Chọn nhóm thực đơn';
    return sections.find((s) => s.id === sectionId)?.name ?? 'Chọn nhóm thực đơn';
  }, [sectionId, sections]);

  const selectedCatalogueLabel = useMemo(() => {
    if (!catalogueId) return 'Chọn danh mục món';
    return adminCategories.find((c) => c.id === catalogueId)?.name ?? 'Chọn danh mục món';
  }, [adminCategories, catalogueId]);

  const advancedCount = useMemo(
    () =>
      variations.filter((v) => v.name.trim()).length +
      addons.filter((a) => a.name.trim()).length,
    [addons, variations],
  );

  if (isReady && !isAuthenticated) {
    return <Redirect href="/auth/login" />;
  }

  const onAddVariation = () => {
    setVariations((prev) => [
      ...prev,
      { key: `var-${Date.now()}-${prev.length}`, name: '', priceDelta: '0' },
    ]);
  };

  const onUpdateVariation = (
    key: string,
    patch: Partial<Pick<VariationDraft, 'name' | 'priceDelta'>>,
  ) => {
    setVariations((prev) =>
      prev.map((v) => (v.key === key ? { ...v, ...patch } : v)),
    );
  };

  const onRemoveVariation = (key: string) => {
    setVariations((prev) => prev.filter((v) => v.key !== key));
  };

  const onAddAddon = () => {
    setAddons((prev) => [
      ...prev,
      {
        key: `addon-${Date.now()}-${prev.length}`,
        name: '',
        price: '0',
        isRequired: false,
      },
    ]);
  };

  const onUpdateAddon = (
    key: string,
    patch: Partial<Pick<AddonDraft, 'name' | 'price' | 'isRequired'>>,
  ) => {
    setAddons((prev) =>
      prev.map((a) => (a.key === key ? { ...a, ...patch } : a)),
    );
  };

  const onRemoveAddon = (key: string) => {
    setAddons((prev) => prev.filter((a) => a.key !== key));
  };

  const onSubmit = async () => {
    if (!restaurant || saving) return;

    const trimmedName = name.trim();
    const priceMinor = Number(priceText.replace(/[^\d]/g, '')) || 0;
    const salePriceRaw = salePriceText.replace(/[^\d]/g, '');
    const salePriceMinor = salePriceRaw ? Number(salePriceRaw) : null;
    const prepMinutes = Number(prepTimeText.replace(/[^\d]/g, '')) || 15;

    if (!trimmedName) {
      setError('Vui lòng nhập tên món ăn.');
      return;
    }
    if (priceMinor <= 0) {
      setError('Vui lòng nhập giá bán hợp lệ lớn hơn 0 đ.');
      return;
    }
    if (salePriceMinor !== null && salePriceMinor >= priceMinor) {
      setError('Giá khuyến mãi phải nhỏ hơn giá bán.');
      return;
    }
    if (!sectionId) {
      setError('Vui lòng chọn nhóm thực đơn của quán.');
      return;
    }
    if (!catalogueId) {
      setError('Vui lòng chọn danh mục món từ hệ thống.');
      return;
    }

    setError(null);
    setSaving(true);
    try {
      await saveMenuItem({
        id: params.itemId ?? null,
        restaurantId: restaurant.id,
        categoryId: sectionId,
        catalogueId,
        name: trimmedName,
        description,
        imageUrl,
        priceMinor,
        salePriceMinor,
        isAvailable,
        isFeatured,
        prepTimeMinutes: prepMinutes,
        variants: variations
          .map((v) => ({
            name: v.name.trim(),
            priceDeltaMinor: Number(v.priceDelta.replace(/[^\d]/g, '')) || 0,
            isAvailable: true,
          }))
          .filter((v) => v.name.length > 0),
        addons: addons
          .map((a) => ({
            name: a.name.trim(),
            priceMinor: Number(a.price.replace(/[^\d]/g, '')) || 0,
            isRequired: a.isRequired,
            isAvailable: true,
          }))
          .filter((a) => a.name.length > 0),
      });
      router.back();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Không thể lưu món ăn. Vui lòng thử lại.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      {/* Compact Header */}
      <View style={styles.header}>
        <Pressable
          style={styles.backBtn}
          onPress={() => router.back()}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Quay lại thực đơn"
        >
          <Ionicons name="chevron-back" size={22} color={BRAND.text} />
        </Pressable>
        <Text style={styles.headerTitle}>
          {isEdit ? 'Chỉnh sửa món' : 'Thêm món'}
        </Text>
        <View style={{ width: 34 }} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={BRAND.tealDark} />
        </View>
      ) : (
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={[
              styles.content,
              { paddingBottom: Math.max(insets.bottom, 16) + 20 },
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Hàng gọn trên cùng: Ảnh món + 2 công tắc trạng thái */}
            <View style={styles.topRow}>
              <View style={styles.photoWrap}>
                <Pressable
                  style={styles.photoBox}
                  onPress={() => pickDishPhotoWeb(setImageUrl)}
                  accessibilityRole="button"
                  accessibilityLabel="Chọn ảnh món ăn"
                >
                  {imageUrl ? (
                    <Image source={{ uri: imageUrl }} style={styles.photoPreview} />
                  ) : (
                    <View style={styles.photoPlaceholder}>
                      <Ionicons name="image-outline" size={24} color={BRAND.tealDark} />
                      <Text style={styles.photoHint}>Ảnh món</Text>
                    </View>
                  )}
                </Pressable>
                <Pressable
                  style={styles.cameraBadge}
                  onPress={() => pickDishPhotoWeb(setImageUrl)}
                  accessibilityLabel="Tải ảnh món ăn"
                >
                  <Ionicons name="camera" size={14} color="#FFFFFF" />
                </Pressable>
                {imageUrl ? (
                  <Pressable
                    style={styles.removePhotoBadge}
                    onPress={() => setImageUrl(null)}
                    accessibilityLabel="Xóa ảnh món ăn"
                  >
                    <Ionicons name="close" size={12} color="#FFFFFF" />
                  </Pressable>
                ) : null}
              </View>

              <View style={styles.togglesCol}>
                <View style={styles.toggleRow}>
                  <Text style={styles.toggleLabel}>Đang mở bán</Text>
                  <Switch
                    value={isAvailable}
                    onValueChange={setIsAvailable}
                    trackColor={{ false: '#CBD5E1', true: BRAND.tealDark }}
                    thumbColor="#FFFFFF"
                    accessibilityLabel="Đang mở bán"
                  />
                </View>
                <View style={styles.toggleRow}>
                  <Text style={styles.toggleLabel}>Nổi bật</Text>
                  <Switch
                    value={isFeatured}
                    onValueChange={setIsFeatured}
                    trackColor={{ false: '#CBD5E1', true: BRAND.tealDark }}
                    thumbColor="#FFFFFF"
                    accessibilityLabel="Món nổi bật"
                  />
                </View>
              </View>
            </View>

            {/* Tên món */}
            <View style={styles.field}>
              <Text style={styles.label}>
                Tên món <Text style={styles.required}>*</Text>
              </Text>
              <TextInput
                style={styles.input}
                value={name}
                onChangeText={(v) => {
                  setName(v);
                  if (error) setError(null);
                }}
                placeholder="Nhập tên món ăn"
                placeholderTextColor="#94A3B8"
              />
            </View>

            {/* Mô tả ngắn (gọn 2 dòng) */}
            <View style={styles.field}>
              <Text style={styles.label}>Mô tả ngắn</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={description}
                onChangeText={setDescription}
                placeholder="Mô tả ngắn về món ăn (không bắt buộc)"
                placeholderTextColor="#94A3B8"
                multiline
                numberOfLines={2}
                textAlignVertical="top"
              />
            </View>

            {/* 2 cột: Giá bán & Giá khuyến mãi */}
            <View style={styles.twoCol}>
              <View style={[styles.field, { flex: 1 }]}>
                <Text style={styles.label}>
                  Giá bán <Text style={styles.required}>*</Text>
                </Text>
                <View style={styles.inputSuffixWrap}>
                  <TextInput
                    style={styles.inputInner}
                    value={priceText}
                    onChangeText={(v) => {
                      setPriceText(v.replace(/[^\d]/g, ''));
                      if (error) setError(null);
                    }}
                    keyboardType="numeric"
                    placeholder="0"
                    placeholderTextColor="#94A3B8"
                  />
                  <Text style={styles.unitSuffix}>đ</Text>
                </View>
              </View>

              <View style={[styles.field, { flex: 1 }]}>
                <Text style={styles.label}>Giá khuyến mãi</Text>
                <View style={styles.inputSuffixWrap}>
                  <TextInput
                    style={styles.inputInner}
                    value={salePriceText}
                    onChangeText={(v) => {
                      setSalePriceText(v.replace(/[^\d]/g, ''));
                      if (error) setError(null);
                    }}
                    keyboardType="numeric"
                    placeholder="Không bắt buộc"
                    placeholderTextColor="#94A3B8"
                  />
                  <Text style={styles.unitSuffix}>đ</Text>
                </View>
              </View>
            </View>

            {/* 2 cột: Nhóm thực đơn & Thời gian chuẩn bị */}
            <View style={styles.twoCol}>
              <View style={[styles.field, { flex: 1.15 }]}>
                <Text style={styles.label}>
                  Nhóm thực đơn <Text style={styles.required}>*</Text>
                </Text>
                <Pressable
                  style={styles.selectBox}
                  onPress={() => setPickerMode('section')}
                  accessibilityRole="button"
                  accessibilityLabel="Chọn nhóm thực đơn"
                >
                  <Text
                    style={[
                      styles.selectText,
                      !sectionId && styles.selectPlaceholder,
                    ]}
                    numberOfLines={1}
                  >
                    {selectedSectionLabel}
                  </Text>
                  <Ionicons name="chevron-down" size={16} color={BRAND.textMuted} />
                </Pressable>
              </View>

              <View style={[styles.field, { flex: 0.85 }]}>
                <Text style={styles.label}>Thời gian chuẩn bị</Text>
                <View style={styles.inputSuffixWrap}>
                  <TextInput
                    style={styles.inputInner}
                    value={prepTimeText}
                    onChangeText={(v) => setPrepTimeText(v.replace(/[^\d]/g, ''))}
                    keyboardType="numeric"
                    placeholder="15"
                    placeholderTextColor="#94A3B8"
                  />
                  <Text style={styles.unitSuffix}>phút</Text>
                </View>
              </View>
            </View>

            {/* Danh mục món hệ thống (Admin Catalogue) */}
            <View style={styles.field}>
              <Text style={styles.label}>
                Danh mục món <Text style={styles.required}>*</Text>
              </Text>
              <Pressable
                style={styles.selectBox}
                onPress={() => setPickerMode('catalogue')}
                accessibilityRole="button"
                accessibilityLabel="Chọn danh mục món"
              >
                <Text
                  style={[
                    styles.selectText,
                    !catalogueId && styles.selectPlaceholder,
                  ]}
                  numberOfLines={1}
                >
                  {selectedCatalogueLabel}
                </Text>
                <Ionicons name="chevron-down" size={16} color={BRAND.textMuted} />
              </Pressable>
            </View>

            {/* Accordion thu gọn mặc định: Biến thể & Món thêm */}
            <View style={styles.accordionCard}>
              <Pressable
                style={styles.accordionHeader}
                onPress={() => setAdvancedOpen((v) => !v)}
                accessibilityRole="button"
                accessibilityState={{ expanded: advancedOpen }}
                accessibilityLabel="Biến thể và món thêm"
              >
                <View style={styles.accordionTitleRow}>
                  <Ionicons
                    name="options-outline"
                    size={18}
                    color={BRAND.tealDark}
                  />
                  <Text style={styles.accordionTitle}>
                    Biến thể & Món thêm (Không bắt buộc)
                  </Text>
                  {advancedCount > 0 ? (
                    <View style={styles.countBadge}>
                      <Text style={styles.countBadgeText}>{advancedCount}</Text>
                    </View>
                  ) : null}
                </View>
                <Ionicons
                  name={advancedOpen ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={BRAND.textMuted}
                />
              </Pressable>

              {advancedOpen ? (
                <View style={styles.accordionBody}>
                  {/* 1. Biến thể / Kích cỡ */}
                  <View style={styles.subBlock}>
                    <View style={styles.subHead}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.subTitle}>Biến thể / Kích cỡ</Text>
                        <Text style={styles.subHint}>
                          VD: Size M, Size L, Nóng / Đá (kèm giá cộng thêm)
                        </Text>
                      </View>
                      <Pressable
                        style={styles.miniAddBtn}
                        onPress={onAddVariation}
                        accessibilityRole="button"
                        accessibilityLabel="Thêm biến thể"
                      >
                        <Ionicons name="add" size={15} color={BRAND.tealDark} />
                        <Text style={styles.miniAddLabel}>Thêm biến thể</Text>
                      </Pressable>
                    </View>

                    {variations.map((v) => (
                      <View key={v.key} style={styles.optRow}>
                        <TextInput
                          style={[styles.optInput, { flex: 1.35 }]}
                          value={v.name}
                          onChangeText={(val) =>
                            onUpdateVariation(v.key, { name: val })
                          }
                          placeholder="Tên (vd. Size L)"
                          placeholderTextColor="#94A3B8"
                        />
                        <View style={[styles.inputSuffixWrap, styles.optPriceWrap]}>
                          <TextInput
                            style={styles.optPriceInput}
                            value={v.priceDelta}
                            onChangeText={(val) =>
                              onUpdateVariation(v.key, {
                                priceDelta: val.replace(/[^\d]/g, ''),
                              })
                            }
                            keyboardType="numeric"
                            placeholder="0"
                            placeholderTextColor="#94A3B8"
                          />
                          <Text style={styles.unitSuffix}>đ</Text>
                        </View>
                        <Pressable
                          style={styles.removeOptBtn}
                          onPress={() => onRemoveVariation(v.key)}
                          accessibilityLabel="Xóa biến thể"
                        >
                          <Ionicons
                            name="trash-outline"
                            size={17}
                            color={BRAND.danger}
                          />
                        </Pressable>
                      </View>
                    ))}
                  </View>

                  <View style={styles.divider} />

                  {/* 2. Món thêm / Tùy chọn */}
                  <View style={styles.subBlock}>
                    <View style={styles.subHead}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.subTitle}>Món thêm / Tùy chọn</Text>
                        <Text style={styles.subHint}>
                          VD: Trân châu, Thêm trứng, Ít đá
                        </Text>
                      </View>
                      <Pressable
                        style={styles.miniAddBtn}
                        onPress={onAddAddon}
                        accessibilityRole="button"
                        accessibilityLabel="Thêm món thêm"
                      >
                        <Ionicons name="add" size={15} color={BRAND.tealDark} />
                        <Text style={styles.miniAddLabel}>Thêm món thêm</Text>
                      </Pressable>
                    </View>

                    {addons.map((a) => (
                      <View key={a.key} style={styles.addonWrap}>
                        <View style={styles.optRow}>
                          <TextInput
                            style={[styles.optInput, { flex: 1.35 }]}
                            value={a.name}
                            onChangeText={(val) =>
                              onUpdateAddon(a.key, { name: val })
                            }
                            placeholder="Tên (vd. Trân châu)"
                            placeholderTextColor="#94A3B8"
                          />
                          <View style={[styles.inputSuffixWrap, styles.optPriceWrap]}>
                            <TextInput
                              style={styles.optPriceInput}
                              value={a.price}
                              onChangeText={(val) =>
                                onUpdateAddon(a.key, {
                                  price: val.replace(/[^\d]/g, ''),
                                })
                              }
                              keyboardType="numeric"
                              placeholder="0"
                              placeholderTextColor="#94A3B8"
                            />
                            <Text style={styles.unitSuffix}>đ</Text>
                          </View>
                          <Pressable
                            style={styles.removeOptBtn}
                            onPress={() => onRemoveAddon(a.key)}
                            accessibilityLabel="Xóa món thêm"
                          >
                            <Ionicons
                              name="trash-outline"
                              size={17}
                              color={BRAND.danger}
                            />
                          </Pressable>
                        </View>
                        <Pressable
                          style={[
                            styles.reqPill,
                            a.isRequired && styles.reqPillActive,
                          ]}
                          onPress={() =>
                            onUpdateAddon(a.key, { isRequired: !a.isRequired })
                          }
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: a.isRequired }}
                        >
                          <Ionicons
                            name={
                              a.isRequired ? 'checkbox' : 'square-outline'
                            }
                            size={15}
                            color={
                              a.isRequired ? BRAND.tealDark : BRAND.textMuted
                            }
                          />
                          <Text
                            style={[
                              styles.reqPillLabel,
                              a.isRequired && styles.reqPillLabelActive,
                            ]}
                          >
                            Bắt buộc chọn
                          </Text>
                        </Pressable>
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}
            </View>

            {error ? (
              <View style={styles.errorBox}>
                <Ionicons
                  name="alert-circle-outline"
                  size={16}
                  color={BRAND.danger}
                />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {/* Primary Submit Button */}
            <Pressable
              style={({ pressed }) => [
                styles.submitBtn,
                pressed && styles.submitBtnPressed,
                saving && { opacity: 0.7 },
              ]}
              onPress={() => void onSubmit()}
              disabled={saving}
              accessibilityRole="button"
              accessibilityLabel={isEdit ? 'Lưu thay đổi' : 'Thêm món'}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.submitLabel}>
                  {isEdit ? 'Lưu thay đổi' : 'Thêm món'}
                </Text>
              )}
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      )}

      {/* Modal chọn Nhóm thực đơn / Danh mục món */}
      <Modal
        visible={pickerMode !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setPickerMode(null)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setPickerMode(null)}
        >
          <Pressable
            style={styles.modalSheet}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>
                {pickerMode === 'section'
                  ? 'Chọn nhóm thực đơn'
                  : 'Chọn danh mục món'}
              </Text>
              <Pressable onPress={() => setPickerMode(null)} hitSlop={8}>
                <Ionicons name="close" size={22} color={BRAND.text} />
              </Pressable>
            </View>

            <ScrollView style={{ maxHeight: 340 }}>
              {pickerMode === 'section' ? (
                sections.length === 0 ? (
                  <Text style={styles.modalEmpty}>
                    Quán chưa có nhóm thực đơn nào. Vui lòng quay lại tab Thực đơn để tạo nhóm trước.
                  </Text>
                ) : (
                  sections.map((sec) => {
                    const active = sec.id === sectionId;
                    return (
                      <Pressable
                        key={sec.id}
                        style={[
                          styles.optionRow,
                          active && styles.optionRowActive,
                        ]}
                        onPress={() => {
                          setSectionId(sec.id);
                          if (error) setError(null);
                          setPickerMode(null);
                        }}
                      >
                        <Text
                          style={[
                            styles.optionLabel,
                            active && styles.optionLabelActive,
                          ]}
                        >
                          {sec.name}
                        </Text>
                        {active ? (
                          <Ionicons
                            name="checkmark-circle"
                            size={20}
                            color={BRAND.tealDark}
                          />
                        ) : null}
                      </Pressable>
                    );
                  })
                )
              ) : adminCategories.length === 0 ? (
                <Text style={styles.modalEmpty}>
                  Chưa có danh mục món nào đang hoạt động từ hệ thống.
                </Text>
              ) : (
                adminCategories.map((cat) => {
                  const active = cat.id === catalogueId;
                  return (
                    <Pressable
                      key={cat.id}
                      style={[
                        styles.optionRow,
                        active && styles.optionRowActive,
                      ]}
                      onPress={() => {
                        setCatalogueId(cat.id);
                        if (error) setError(null);
                        setPickerMode(null);
                      }}
                    >
                      <Text
                        style={[
                          styles.optionLabel,
                          active && styles.optionLabelActive,
                        ]}
                      >
                        {cat.name}
                      </Text>
                      {active ? (
                        <Ionicons
                          name="checkmark-circle"
                          size={20}
                          color={BRAND.tealDark}
                        />
                      ) : null}
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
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
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BRAND.border,
    backgroundColor: '#FFFFFF',
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: BRAND.text,
  },
  content: {
    paddingHorizontal: 14,
    paddingTop: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 12,
  },
  photoWrap: {
    position: 'relative',
    width: 84,
    height: 84,
  },
  photoBox: {
    width: 84,
    height: 84,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: BRAND.teal,
    backgroundColor: BRAND.tealSoft,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoPreview: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  photoPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  photoHint: {
    fontSize: 11,
    fontWeight: '700',
    color: BRAND.tealDark,
  },
  cameraBadge: {
    position: 'absolute',
    right: -5,
    bottom: -5,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: BRAND.tealDark,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removePhotoBadge: {
    position: 'absolute',
    right: -4,
    top: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  togglesCol: {
    flex: 1,
    gap: 6,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  toggleLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: BRAND.text,
  },
  field: {
    marginBottom: 10,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: BRAND.text,
    marginBottom: 5,
  },
  required: {
    color: BRAND.danger,
  },
  input: {
    height: 44,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: BRAND.border,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    fontSize: 14.5,
    color: BRAND.text,
  },
  textArea: {
    height: 58,
    paddingTop: 9,
    paddingBottom: 9,
  },
  twoCol: {
    flexDirection: 'row',
    gap: 10,
  },
  inputSuffixWrap: {
    height: 44,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: BRAND.border,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 11,
  },
  inputInner: {
    flex: 1,
    fontSize: 14.5,
    color: BRAND.text,
    paddingVertical: 0,
  },
  unitSuffix: {
    fontSize: 13,
    fontWeight: '700',
    color: BRAND.textMuted,
    marginLeft: 5,
  },
  selectBox: {
    height: 44,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: BRAND.border,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  selectText: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '600',
    color: BRAND.text,
  },
  selectPlaceholder: {
    fontWeight: '500',
    color: '#94A3B8',
  },
  accordionCard: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BRAND.border,
    backgroundColor: '#FAFEFE',
    marginTop: 2,
    marginBottom: 12,
    overflow: 'hidden',
  },
  accordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 8,
  },
  accordionTitleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  accordionTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: BRAND.text,
    flexShrink: 1,
  },
  countBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    backgroundColor: BRAND.tealSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countBadgeText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: BRAND.tealDark,
  },
  accordionBody: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: BRAND.border,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
  },
  subBlock: {
    gap: 8,
  },
  subHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  subTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: BRAND.text,
  },
  subHint: {
    fontSize: 11.5,
    color: BRAND.textMuted,
    marginTop: 1,
  },
  miniAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: BRAND.tealSoft,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  miniAddLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: BRAND.tealDark,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: BRAND.border,
    marginVertical: 12,
  },
  optRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  optInput: {
    height: 40,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: BRAND.border,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    fontSize: 13.5,
    color: BRAND.text,
  },
  optPriceWrap: {
    flex: 1,
    height: 40,
    borderRadius: 9,
    paddingHorizontal: 9,
  },
  optPriceInput: {
    flex: 1,
    fontSize: 13.5,
    color: BRAND.text,
    paddingVertical: 0,
  },
  removeOptBtn: {
    width: 32,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addonWrap: {
    gap: 5,
  },
  reqPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  reqPillActive: {
    backgroundColor: BRAND.tealSoft,
  },
  reqPillLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: BRAND.textMuted,
  },
  reqPillLabelActive: {
    color: BRAND.tealDark,
    fontWeight: '700',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 10,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: BRAND.danger,
  },
  submitBtn: {
    height: 48,
    borderRadius: 999,
    backgroundColor: BRAND.tealDark,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  submitBtnPressed: {
    backgroundColor: BRAND.teal,
  },
  submitLabel: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
    paddingBottom: 26,
  },
  modalHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  modalTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    color: BRAND.text,
  },
  modalEmpty: {
    fontSize: 14,
    color: BRAND.textMuted,
    textAlign: 'center',
    paddingVertical: 20,
    lineHeight: 20,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 11,
    marginBottom: 5,
  },
  optionRowActive: {
    backgroundColor: BRAND.tealSoft,
  },
  optionLabel: {
    fontSize: 14.5,
    fontWeight: '600',
    color: BRAND.text,
  },
  optionLabelActive: {
    fontWeight: '800',
    color: BRAND.tealDark,
  },
});

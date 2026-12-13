import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getSupabase, isSupabaseMockMode } from '@ridefood/supabase';
import {
  createMenuSection,
  deleteMenuSection,
  formatVnd,
  loadAdminFoodCategories,
  loadMyRestaurant,
  loadPartnerMenu,
  saveMenuItem,
  toggleMenuItemAvailable,
  type AdminFoodCategoryOption,
  type PartnerMenuItem,
  type PartnerMenuSection,
  type PartnerRestaurant,
} from '../../src/features/partner/partnerApi';
import { useAuth } from '../../src/providers/AppProviders';
import { BRAND } from '../../src/theme/brand';

export default function MenuTabScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  const [restaurant, setRestaurant] = useState<PartnerRestaurant | null>(null);
  const [sections, setSections] = useState<PartnerMenuSection[]>([]);
  const [items, setItems] = useState<PartnerMenuItem[]>([]);
  const [adminCategories, setAdminCategories] = useState<AdminFoodCategoryOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSectionId, setSelectedSectionId] = useState<string>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');

  // Section modal (Nhóm thực đơn riêng của quán)
  const [sectionModalOpen, setSectionModalOpen] = useState(false);
  const [newSectionName, setNewSectionName] = useState('');
  const [savingSection, setSavingSection] = useState(false);

  // Item modal (bắt buộc chọn cả Nhóm thực đơn + Danh mục món hệ thống)
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editItemId, setEditItemId] = useState<string | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [itemSectionId, setItemSectionId] = useState<string | null>(null);
  const [itemCatalogueId, setItemCatalogueId] = useState<string | null>(null);
  const [itemError, setItemError] = useState<string | null>(null);
  const [savingItem, setSavingItem] = useState(false);

  const loadData = useCallback(async () => {
    if (!user?.id) return;
    try {
      const [r, globalCats] = await Promise.all([
        loadMyRestaurant(user.id),
        loadAdminFoodCategories().catch(() => [] as AdminFoodCategoryOption[]),
      ]);
      setRestaurant(r);
      setAdminCategories(globalCats);
      if (r) {
        const res = await loadPartnerMenu(r.id);
        setSections(res.sections);
        setItems(res.items);
      }
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Tự động tải lại thực đơn khi quay về từ màn hình Thêm món / Chỉnh sửa món
  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData]),
  );

  // Đồng bộ Realtime khi Admin cập nhật Danh mục món hệ thống
  useEffect(() => {
    if (isSupabaseMockMode()) return;
    const sb = getSupabase();
    const channel = sb
      .channel(`partner-menu-catalogue-${Date.now()}`)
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

  const catalogueNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of adminCategories) map.set(c.id, c.name);
    return map;
  }, [adminCategories]);

  const filteredSections = useMemo(() => {
    if (selectedSectionId === 'all') return sections;
    return sections.filter((s) => s.id === selectedSectionId);
  }, [sections, selectedSectionId]);

  const itemsBySection = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map = new Map<string, PartnerMenuItem[]>();
    for (const item of items) {
      if (q && !item.name.toLowerCase().includes(q)) continue;
      const key = item.categoryId ?? 'uncategorized';
      const arr = map.get(key) ?? [];
      arr.push(item);
      map.set(key, arr);
    }
    return map;
  }, [items, query]);

  const onCreateSection = async () => {
    if (!restaurant || !newSectionName.trim() || savingSection) return;
    setSavingSection(true);
    try {
      await createMenuSection(restaurant.id, newSectionName, sections.length + 1);
      setNewSectionName('');
      await loadData();
    } catch (e) {
      Alert.alert(
        'Lỗi',
        e instanceof Error ? e.message : 'Không tạo được nhóm thực đơn',
      );
    } finally {
      setSavingSection(false);
    }
  };

  const onDeleteSection = async (id: string) => {
    try {
      await deleteMenuSection(id);
      if (selectedSectionId === id) setSelectedSectionId('all');
      await loadData();
    } catch (e) {
      Alert.alert(
        'Lỗi',
        e instanceof Error ? e.message : 'Không xóa được nhóm thực đơn',
      );
    }
  };

  const openAddItem = (presetSectionId?: string) => {
    router.push({
      pathname: '/menu/add',
      params: presetSectionId ? { sectionId: presetSectionId } : {},
    });
  };

  const openEditItem = (item: PartnerMenuItem) => {
    router.push({
      pathname: '/menu/add',
      params: { itemId: item.id },
    });
  };

  const canSaveItem = Boolean(
    itemName.trim() && itemSectionId && itemCatalogueId && !savingItem,
  );

  const onSaveItem = async () => {
    if (!restaurant || savingItem) return;
    if (!itemName.trim()) {
      setItemError('Vui lòng nhập tên món');
      return;
    }
    if (!itemSectionId) {
      setItemError('Vui lòng chọn nhóm thực đơn của quán');
      return;
    }
    if (!itemCatalogueId) {
      setItemError('Vui lòng chọn danh mục món hệ thống');
      return;
    }
    setItemError(null);
    setSavingItem(true);
    try {
      await saveMenuItem({
        id: editItemId,
        restaurantId: restaurant.id,
        categoryId: itemSectionId,
        catalogueId: itemCatalogueId,
        name: itemName,
        description: itemDesc,
        priceMinor: Number(itemPrice.replace(/[^\d]/g, '')) || 0,
      });
      setItemModalOpen(false);
      await loadData();
    } catch (e) {
      setItemError(
        e instanceof Error ? e.message : 'Không lưu được món ăn',
      );
    } finally {
      setSavingItem(false);
    }
  };

  const onToggleAvailable = async (item: PartnerMenuItem, val: boolean) => {
    setItems((prev) =>
      prev.map((x) => (x.id === item.id ? { ...x, isAvailable: val } : x)),
    );
    try {
      await toggleMenuItemAvailable(item.id, val);
    } catch {
      await loadData();
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={BRAND.tealDark} size="large" />
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top + 10 }]}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Thực đơn</Text>
          <Text style={styles.subtitle}>
            {items.length} món · {sections.length} nhóm thực đơn
          </Text>
        </View>
        <Pressable
          style={styles.searchCircle}
          onPress={() => setSearchOpen((v) => !v)}
        >
          <Ionicons name="search-outline" size={20} color={BRAND.text} />
        </Pressable>
      </View>

      {searchOpen ? (
        <View style={styles.searchBar}>
          <Ionicons name="search-outline" size={18} color={BRAND.textMuted} />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Tìm tên món ăn..."
            placeholderTextColor="#94A3B8"
          />
          {query ? (
            <Pressable onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={18} color={BRAND.textMuted} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {/* Empty state */}
      {sections.length === 0 ? (
        <View style={styles.emptyWrap}>
          <View style={styles.emptyIcon}>
            <Ionicons name="book-outline" size={32} color={BRAND.tealDark} />
          </View>
          <Text style={styles.emptyTitle}>Chưa có nhóm thực đơn nào</Text>
          <Text style={styles.emptySub}>
            Nhóm thực đơn giúp sắp xếp các món ăn trong quán, ví dụ Món nổi bật, Đồ
            uống hoặc Combo. Tạo nhóm thực đơn trước rồi thêm món vào.
          </Text>
          <Pressable
            style={styles.primaryBtn}
            onPress={() => setSectionModalOpen(true)}
          >
            <Text style={styles.primaryBtnLabel}>Tạo nhóm thực đơn</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.pillsRow}
            style={{ maxHeight: 48 }}
          >
            <Pressable
              style={[
                styles.pill,
                selectedSectionId === 'all' && styles.pillActive,
              ]}
              onPress={() => setSelectedSectionId('all')}
            >
              <Text
                style={[
                  styles.pillText,
                  selectedSectionId === 'all' && styles.pillTextActive,
                ]}
              >
                Tất cả · {items.length}
              </Text>
            </Pressable>
            {sections.map((s) => (
              <Pressable
                key={s.id}
                style={[
                  styles.pill,
                  selectedSectionId === s.id && styles.pillActive,
                ]}
                onPress={() => setSelectedSectionId(s.id)}
              >
                <Text
                  style={[
                    styles.pillText,
                    selectedSectionId === s.id && styles.pillTextActive,
                  ]}
                >
                  {s.name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          <ScrollView contentContainerStyle={styles.listContent}>
            {filteredSections.map((sec, idx) => {
              const secItems = itemsBySection.get(sec.id) ?? [];
              return (
                <View key={sec.id} style={styles.sectionBlock}>
                  <View style={styles.sectionHead}>
                    <Text style={styles.sectionName}>{sec.name}</Text>
                    {idx === 0 ? (
                      <Pressable onPress={() => setSectionModalOpen(true)}>
                        <Text style={styles.manageLink}>Quản lý nhóm thực đơn</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  {secItems.length === 0 ? (
                    <Text style={styles.sectionEmpty}>
                      Chưa có món nào trong nhóm thực đơn này
                    </Text>
                  ) : (
                    secItems.map((it) => {
                      const catLabel = it.catalogueId
                        ? catalogueNameById.get(it.catalogueId)
                        : null;
                      return (
                        <Pressable
                          key={it.id}
                          style={styles.itemCard}
                          onPress={() => openEditItem(it)}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={styles.itemName}>{it.name}</Text>
                            {catLabel ? (
                              <View style={styles.catBadge}>
                                <Text style={styles.catBadgeText}>{catLabel}</Text>
                              </View>
                            ) : null}
                            {it.description ? (
                              <Text style={styles.itemDesc} numberOfLines={1}>
                                {it.description}
                              </Text>
                            ) : null}
                            <Text style={styles.itemPrice}>
                              {formatVnd(it.priceMinor)}
                            </Text>
                          </View>
                          <Switch
                            value={it.isAvailable}
                            onValueChange={(v) => void onToggleAvailable(it, v)}
                            trackColor={{ false: '#CBD5E1', true: BRAND.tealDark }}
                            thumbColor="#FFFFFF"
                          />
                        </Pressable>
                      );
                    })
                  )}
                </View>
              );
            })}
          </ScrollView>

          <Pressable style={styles.fab} onPress={() => openAddItem()}>
            <Ionicons name="add" size={20} color="#fff" />
            <Text style={styles.fabLabel}>Thêm món</Text>
          </Pressable>
        </>
      )}

      {/* Manage / Create Section Modal (Nhóm thực đơn riêng của quán) */}
      <Modal
        visible={sectionModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setSectionModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Quản lý nhóm thực đơn</Text>
              <Pressable onPress={() => setSectionModalOpen(false)}>
                <Ionicons name="close" size={22} color={BRAND.text} />
              </Pressable>
            </View>
            <View style={styles.addRow}>
              <TextInput
                style={[styles.modalInput, { flex: 1 }]}
                value={newSectionName}
                onChangeText={setNewSectionName}
                placeholder="Tên nhóm mới (vd. Món nổi bật, Đồ uống)"
                placeholderTextColor="#94A3B8"
              />
              <Pressable
                style={styles.addSmallBtn}
                onPress={() => void onCreateSection()}
                disabled={savingSection}
              >
                <Text style={styles.addSmallLabel}>Thêm</Text>
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 240, marginTop: 12 }}>
              {sections.map((s) => (
                <View key={s.id} style={styles.secManageRow}>
                  <Text style={styles.secManageName}>{s.name}</Text>
                  <Pressable onPress={() => void onDeleteSection(s.id)}>
                    <Ionicons name="trash-outline" size={18} color={BRAND.danger} />
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Add / Edit Item Modal — bắt buộc Nhóm thực đơn + Danh mục món hệ thống */}
      <Modal
        visible={itemModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setItemModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <ScrollView
            contentContainerStyle={styles.modalScrollWrap}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.modalCard}>
              <View style={styles.modalHead}>
                <Text style={styles.modalTitle}>
                  {editItemId ? 'Chỉnh sửa món' : 'Thêm món mới'}
                </Text>
                <Pressable onPress={() => setItemModalOpen(false)}>
                  <Ionicons name="close" size={22} color={BRAND.text} />
                </Pressable>
              </View>

              <Text style={styles.fieldLabel}>Tên món *</Text>
              <TextInput
                style={styles.modalInput}
                value={itemName}
                onChangeText={setItemName}
                placeholder="Ví dụ: Cà phê sữa đá"
                placeholderTextColor="#94A3B8"
              />

              <Text style={styles.fieldLabel}>Giá bán (đ) *</Text>
              <TextInput
                style={styles.modalInput}
                value={itemPrice}
                onChangeText={setItemPrice}
                keyboardType="numeric"
                placeholder="Ví dụ: 29000"
                placeholderTextColor="#94A3B8"
              />

              <Text style={styles.fieldLabel}>Mô tả ngắn</Text>
              <TextInput
                style={styles.modalInput}
                value={itemDesc}
                onChangeText={setItemDesc}
                placeholder="Thành phần, ghi chú..."
                placeholderTextColor="#94A3B8"
              />

              <Text style={styles.fieldLabel}>Nhóm thực đơn của quán *</Text>
              {sections.length === 0 ? (
                <Text style={styles.warnHint}>
                  Quán chưa có nhóm thực đơn nào. Vui lòng tạo nhóm thực đơn trước.
                </Text>
              ) : (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{ marginBottom: 12 }}
                >
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {sections.map((s) => (
                      <Pressable
                        key={s.id}
                        style={[
                          styles.pill,
                          itemSectionId === s.id && styles.pillActive,
                        ]}
                        onPress={() => {
                          setItemSectionId(s.id);
                          setItemError(null);
                        }}
                      >
                        <Text
                          style={[
                            styles.pillText,
                            itemSectionId === s.id && styles.pillTextActive,
                          ]}
                        >
                          {s.name}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </ScrollView>
              )}

              <Text style={styles.fieldLabel}>Danh mục món hệ thống *</Text>
              {adminCategories.length === 0 ? (
                <Text style={styles.warnHint}>
                  Hệ thống chưa có danh mục món nào đang hoạt động. Vui lòng liên hệ
                  quản trị viên thêm tại Danh mục món.
                </Text>
              ) : (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{ marginBottom: 14 }}
                >
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {adminCategories.map((c) => (
                      <Pressable
                        key={c.id}
                        style={[
                          styles.pill,
                          itemCatalogueId === c.id && styles.pillActive,
                        ]}
                        onPress={() => {
                          setItemCatalogueId(c.id);
                          setItemError(null);
                        }}
                      >
                        <Text
                          style={[
                            styles.pillText,
                            itemCatalogueId === c.id && styles.pillTextActive,
                          ]}
                        >
                          {c.name}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </ScrollView>
              )}

              {itemError ? <Text style={styles.errorText}>{itemError}</Text> : null}

              <Pressable
                style={[styles.primaryBtn, !canSaveItem && styles.btnDisabled]}
                onPress={() => void onSaveItem()}
                disabled={!canSaveItem}
              >
                {savingItem ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.primaryBtnLabel}>Lưu món</Text>
                )}
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BRAND.surface },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: BRAND.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  title: { fontSize: 26, fontWeight: '800', color: BRAND.text },
  subtitle: { fontSize: 13, color: BRAND.textMuted, marginTop: 2 },
  searchCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: BRAND.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: BRAND.surfaceMuted,
    marginHorizontal: 16,
    marginBottom: 10,
    borderRadius: 12,
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 14, color: BRAND.text },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  emptyIcon: {
    width: 68,
    height: 68,
    borderRadius: 18,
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
    marginTop: 8,
    marginBottom: 22,
    lineHeight: 20,
  },
  pillsRow: { paddingHorizontal: 16, gap: 8, alignItems: 'center' },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: BRAND.border,
    backgroundColor: BRAND.surface,
  },
  pillActive: {
    backgroundColor: BRAND.tealDark,
    borderColor: BRAND.tealDark,
  },
  pillText: { fontSize: 13, fontWeight: '700', color: BRAND.text },
  pillTextActive: { color: '#fff' },
  listContent: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 96 },
  sectionBlock: { marginBottom: 22 },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sectionName: { fontSize: 18, fontWeight: '800', color: BRAND.text },
  manageLink: { fontSize: 14, fontWeight: '700', color: BRAND.tealDark },
  sectionEmpty: { fontSize: 14, color: BRAND.textMuted },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: BRAND.border,
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
  },
  itemName: { fontSize: 15, fontWeight: '700', color: BRAND.text },
  catBadge: {
    alignSelf: 'flex-start',
    backgroundColor: BRAND.tealSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    marginTop: 4,
  },
  catBadgeText: { fontSize: 11, fontWeight: '700', color: BRAND.tealDark },
  itemDesc: { fontSize: 12, color: BRAND.textMuted, marginTop: 3 },
  itemPrice: { fontSize: 14, fontWeight: '800', color: BRAND.tealDark, marginTop: 4 },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: BRAND.tealDark,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 999,
    elevation: 4,
  },
  fabLabel: { color: '#fff', fontSize: 15, fontWeight: '800' },
  primaryBtn: {
    height: 50,
    borderRadius: 999,
    backgroundColor: BRAND.tealDark,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  btnDisabled: { backgroundColor: '#9ED7DD' },
  primaryBtnLabel: { color: '#fff', fontSize: 15, fontWeight: '800' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    justifyContent: 'flex-end',
  },
  modalScrollWrap: {
    flexGrow: 1,
    justifyContent: 'flex-end',
  },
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
    marginBottom: 14,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: BRAND.text },
  addRow: { flexDirection: 'row', gap: 8 },
  modalInput: {
    backgroundColor: BRAND.surfaceMuted,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
    color: BRAND.text,
    marginBottom: 10,
  },
  addSmallBtn: {
    backgroundColor: BRAND.tealDark,
    borderRadius: 12,
    paddingHorizontal: 16,
    justifyContent: 'center',
    height: 44,
  },
  addSmallLabel: { color: '#fff', fontWeight: '700', fontSize: 14 },
  secManageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BRAND.border,
  },
  secManageName: { fontSize: 15, fontWeight: '600', color: BRAND.text },
  fieldLabel: { fontSize: 13, fontWeight: '700', color: BRAND.text, marginBottom: 6 },
  warnHint: { fontSize: 12, color: BRAND.warmAccent, marginBottom: 12, lineHeight: 18 },
  errorText: { fontSize: 13, color: BRAND.danger, fontWeight: '600', marginBottom: 10 },
});

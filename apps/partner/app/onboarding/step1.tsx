import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Redirect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getSupabase, isSupabaseMockMode } from '@ridefood/supabase';
import { useOnboarding } from '../../src/features/onboarding/OnboardingContext';
import {
  OSM_MIN_QUERY_CHARS,
  requestCurrentGpsPosition,
  reverseGeocodeOsm,
  searchOsmAddressSuggestions,
  type OsmPlaceSuggestion,
} from '../../src/features/partner/osmGeocode';
import {
  loadAdminFoodCategories,
  type AdminFoodCategoryOption,
} from '../../src/features/partner/partnerApi';
import { useAuth } from '../../src/providers/AppProviders';
import { BRAND } from '../../src/theme/brand';

function pickImageWeb(onDone: (dataUrl: string) => void) {
  if (Platform.OS !== 'web' || typeof document === 'undefined') {
    Alert.alert(
      'Chọn ảnh',
      'Trên ứng dụng di động, bạn có thể dán đường dẫn ảnh hoặc tải lên từ trình duyệt web.',
    );
    return;
  }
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

export default function OnboardingStep1Screen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isAuthenticated, isReady } = useAuth();
  const { draft, patchDraft } = useOnboarding();

  // Live Danh mục món từ apps/admin (`public.menu_categories`)
  const [liveCategories, setLiveCategories] = useState<AdminFoodCategoryOption[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);

  // Live OpenStreetMap autocomplete suggestions
  const [searchQuery, setSearchQuery] = useState(draft.address || '');
  const [suggestions, setSuggestions] = useState<OsmPlaceSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const suppressNextSearchRef = useRef(false);

  // GPS Định vị tự động
  const [locating, setLocating] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const fetchCategories = useCallback(async () => {
    setCategoriesError(null);
    try {
      const list = await loadAdminFoodCategories();
      setLiveCategories(list);
    } catch (e) {
      setCategoriesError(
        e instanceof Error ? e.message : 'Không tải được danh mục món ăn.',
      );
    } finally {
      setCategoriesLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchCategories();
  }, [fetchCategories]);

  useEffect(() => {
    if (isSupabaseMockMode()) return;
    const sb = getSupabase();
    const channel = sb
      .channel(`partner-step1-categories-${Date.now()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'food_categories' },
        () => {
          void fetchCategories();
        },
      )
      .subscribe();
    return () => {
      void sb.removeChannel(channel);
    };
  }, [fetchCategories]);

  // Debounced OpenStreetMap Nominatim address suggestions
  useEffect(() => {
    if (suppressNextSearchRef.current) {
      suppressNextSearchRef.current = false;
      return;
    }
    const q = searchQuery.trim();
    if (q.length < OSM_MIN_QUERY_CHARS) {
      setSuggestions([]);
      setSearchError(null);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      setSearching(true);
      setSearchError(null);
      void searchOsmAddressSuggestions(q, { signal: controller.signal, limit: 5 })
        .then((list) => {
          if (!controller.signal.aborted) {
            setSuggestions(list);
            if (list.length === 0) {
              setSearchError('Không tìm thấy địa chỉ phù hợp trên OpenStreetMap.');
            }
          }
        })
        .catch((e: unknown) => {
          if (controller.signal.aborted) return;
          setSuggestions([]);
          setSearchError(
            e instanceof Error
              ? e.message
              : 'Không thể tải gợi ý địa chỉ từ OpenStreetMap.',
          );
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, 450);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);

  if (isReady && !isAuthenticated) {
    return <Redirect href="/auth/login" />;
  }

  const toggleCuisine = (catName: string) => {
    const exists = draft.cuisines.includes(catName);
    patchDraft({
      cuisines: exists
        ? draft.cuisines.filter((c) => c !== catName)
        : [...draft.cuisines, catName],
    });
  };

  const onSelectSuggestion = (item: OsmPlaceSuggestion) => {
    suppressNextSearchRef.current = true;
    setSearchQuery(item.address);
    setSuggestions([]);
    setSearchError(null);
    setGpsError(null);
    patchDraft({
      lat: item.lat,
      lng: item.lng,
      address: item.address,
    });
  };

  const onAutoLocate = async () => {
    if (locating) return;
    setLocating(true);
    setGpsError(null);
    setSearchError(null);
    try {
      const pos = await requestCurrentGpsPosition();
      const addr = await reverseGeocodeOsm(pos.lat, pos.lng);
      suppressNextSearchRef.current = true;
      setSearchQuery(addr);
      setSuggestions([]);
      patchDraft({
        lat: pos.lat,
        lng: pos.lng,
        address: addr,
      });
    } catch (e) {
      const msg =
        e instanceof Error
          ? e.message
          : 'Không thể định vị GPS tự động. Vui lòng thử lại.';
      setGpsError(msg);
    } finally {
      setLocating(false);
    }
  };

  const onNext = () => {
    if (!draft.name.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập tên quán.');
      return;
    }
    router.push('/onboarding/step2');
  };

  const osmEmbedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${(draft.lng - 0.006).toFixed(5)}%2C${(draft.lat - 0.005).toFixed(5)}%2C${(draft.lng + 0.006).toFixed(5)}%2C${(draft.lat + 0.005).toFixed(5)}&layer=mapnik&marker=${draft.lat.toFixed(5)}%2C${draft.lng.toFixed(5)}`;

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={BRAND.text} />
        </Pressable>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: '50%' }]} />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 16) + 96 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.stepLabel}>Bước 1 trên 2</Text>
        <Text style={styles.heading}>Thông tin quán</Text>
        <Text style={styles.subHeading}>Cho chúng tôi biết về quán của bạn</Text>

        {/* Logo quán */}
        <View style={styles.logoRow}>
          <Pressable
            style={styles.logoBox}
            onPress={() => pickImageWeb((url) => patchDraft({ logoUrl: url }))}
          >
            {draft.logoUrl ? (
              <>
                <Image source={{ uri: draft.logoUrl }} style={styles.logoImg} />
                <Pressable
                  style={styles.removeBadge}
                  onPress={() => patchDraft({ logoUrl: null })}
                  hitSlop={6}
                >
                  <Ionicons name="close" size={14} color="#fff" />
                </Pressable>
              </>
            ) : (
              <Ionicons name="camera-outline" size={26} color={BRAND.tealDark} />
            )}
          </Pressable>
          <View style={styles.logoMeta}>
            <Text style={styles.fieldTitle}>Logo quán</Text>
            <Text style={styles.fieldHint}>Ảnh vuông, tối thiểu 400×400px</Text>
          </View>
        </View>

        {/* Ảnh bìa */}
        <Text style={styles.fieldTitle}>Ảnh bìa</Text>
        <Pressable
          style={styles.coverBox}
          onPress={() => pickImageWeb((url) => patchDraft({ coverUrl: url }))}
        >
          {draft.coverUrl ? (
            <>
              <Image source={{ uri: draft.coverUrl }} style={styles.coverImg} />
              <Pressable
                style={styles.removeBadge}
                onPress={() => patchDraft({ coverUrl: null })}
                hitSlop={6}
              >
                <Ionicons name="close" size={14} color="#fff" />
              </Pressable>
            </>
          ) : (
            <View style={styles.coverEmpty}>
              <Ionicons name="image-outline" size={28} color={BRAND.tealDark} />
              <Text style={styles.coverEmptyText}>Chạm để tải ảnh bìa quán</Text>
            </View>
          )}
        </Pressable>

        {/* Tên quán */}
        <Text style={styles.fieldLabel}>Tên quán</Text>
        <TextInput
          style={styles.input}
          value={draft.name}
          onChangeText={(v) => patchDraft({ name: v })}
          placeholder="Ví dụ: Bún Bò Huế Cô Ba"
          placeholderTextColor="#94A3B8"
        />

        {/* Tên chủ sở hữu */}
        <Text style={styles.fieldLabel}>Tên chủ sở hữu</Text>
        <TextInput
          style={styles.input}
          value={draft.ownerName}
          onChangeText={(v) => patchDraft({ ownerName: v })}
          placeholder="Ví dụ: Nguyễn Thị Hoa"
          placeholderTextColor="#94A3B8"
        />

        {/* Loại hình ẩm thực — đồng bộ trực tiếp từ Danh mục món (apps/admin) */}
        <Text style={styles.fieldLabel}>Loại hình ẩm thực</Text>
        {categoriesLoading ? (
          <View style={styles.catStateRow}>
            <ActivityIndicator size="small" color={BRAND.tealDark} />
            <Text style={styles.catStateText}>Đang tải danh mục món...</Text>
          </View>
        ) : categoriesError ? (
          <View style={styles.catStateRow}>
            <Text style={styles.errorText}>{categoriesError}</Text>
            <Pressable onPress={() => void fetchCategories()}>
              <Text style={styles.retryLink}>Thử lại</Text>
            </Pressable>
          </View>
        ) : liveCategories.length === 0 ? (
          <Text style={styles.catStateText}>
            Chưa có danh mục món nào đang hoạt động.
          </Text>
        ) : (
          <View style={styles.chipsWrap}>
            {liveCategories.map((cat) => {
              const active = draft.cuisines.includes(cat.name);
              return (
                <Pressable
                  key={cat.id}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => toggleCuisine(cat.name)}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {cat.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}

        {/* Địa chỉ quán (OpenStreetMap autocomplete + Định vị tự động) */}
        <Text style={styles.fieldLabel}>Địa chỉ quán</Text>
        <View style={styles.searchRow}>
          <Ionicons name="search-outline" size={18} color={BRAND.textMuted} />
          <TextInput
            style={styles.searchInput}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Tìm địa chỉ trên OpenStreetMap (tối thiểu 3 ký tự)..."
            placeholderTextColor="#94A3B8"
            returnKeyType="search"
          />
          {searching ? (
            <ActivityIndicator size="small" color={BRAND.tealDark} />
          ) : searchQuery.length > 0 ? (
            <Pressable
              onPress={() => {
                setSearchQuery('');
                setSuggestions([]);
                setSearchError(null);
              }}
              hitSlop={6}
            >
              <Ionicons name="close-circle" size={18} color={BRAND.textMuted} />
            </Pressable>
          ) : null}
        </View>

        {suggestions.length > 0 ? (
          <View style={styles.suggestionsCard}>
            {suggestions.map((item, idx) => (
              <Pressable
                key={item.id}
                style={[
                  styles.suggestionRow,
                  idx > 0 && styles.suggestionBorder,
                ]}
                onPress={() => onSelectSuggestion(item)}
              >
                <Ionicons name="location-outline" size={18} color={BRAND.tealDark} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.suggestionTitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={styles.suggestionAddr} numberOfLines={2}>
                    {item.address}
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>
        ) : null}

        {searchError ? <Text style={styles.errorText}>{searchError}</Text> : null}

        <View style={styles.mapCard}>
          {Platform.OS === 'web' ? (
            <iframe
              key={`${draft.lat.toFixed(5)},${draft.lng.toFixed(5)}`}
              title="Bản đồ OpenStreetMap"
              src={osmEmbedUrl}
              style={{ width: '100%', height: 190, border: 0 }}
            />
          ) : (
            <View style={styles.mapNativeFallback}>
              <Ionicons name="map-outline" size={28} color={BRAND.tealDark} />
              <Text style={styles.mapCoords}>
                OpenStreetMap · {draft.lat.toFixed(5)}, {draft.lng.toFixed(5)}
              </Text>
            </View>
          )}
        </View>

        {/* Nút Định vị tự động (GPS) thay thế ô nhập chi tiết cũ */}
        <Pressable
          style={[styles.gpsBtn, locating && { opacity: 0.7 }]}
          onPress={() => void onAutoLocate()}
          disabled={locating}
        >
          {locating ? (
            <ActivityIndicator size="small" color={BRAND.tealDark} />
          ) : (
            <Ionicons name="locate-outline" size={19} color={BRAND.tealDark} />
          )}
          <Text style={styles.gpsBtnText}>
            {locating ? 'Đang định vị GPS...' : 'Định vị tự động'}
          </Text>
        </Pressable>

        {gpsError ? <Text style={styles.errorText}>{gpsError}</Text> : null}

        {draft.address ? (
          <View style={styles.resolvedPreview}>
            <Ionicons name="location" size={16} color={BRAND.tealDark} />
            <Text style={styles.resolvedPreviewText}>{draft.address}</Text>
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}>
        <Pressable style={styles.primaryBtn} onPress={onNext}>
          <Text style={styles.primaryBtnLabel}>Tiếp theo</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BRAND.surface },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  backBtn: { padding: 4 },
  progressTrack: {
    flex: 1,
    height: 4,
    borderRadius: 99,
    backgroundColor: BRAND.border,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: BRAND.tealDark,
    borderRadius: 99,
  },
  content: { paddingHorizontal: 16, paddingTop: 6 },
  stepLabel: { fontSize: 13, color: BRAND.textMuted, fontWeight: '600' },
  heading: { fontSize: 26, fontWeight: '800', color: BRAND.text, marginTop: 4 },
  subHeading: { fontSize: 14, color: BRAND.textMuted, marginTop: 4, marginBottom: 18 },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 18 },
  logoBox: {
    width: 76,
    height: 76,
    borderRadius: 16,
    backgroundColor: BRAND.tealSoft,
    borderWidth: 1,
    borderColor: BRAND.tealSoftStrong,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logoImg: { width: '100%', height: '100%' },
  logoMeta: { flex: 1 },
  fieldTitle: { fontSize: 14, fontWeight: '700', color: BRAND.text, marginBottom: 4 },
  fieldHint: { fontSize: 12, color: BRAND.textMuted },
  coverBox: {
    height: 132,
    borderRadius: 16,
    backgroundColor: BRAND.tealSoft,
    borderWidth: 1,
    borderColor: BRAND.tealSoftStrong,
    overflow: 'hidden',
    marginBottom: 16,
  },
  coverImg: { width: '100%', height: '100%' },
  coverEmpty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  coverEmptyText: { fontSize: 13, fontWeight: '600', color: BRAND.tealDark },
  removeBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(15,23,42,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: BRAND.text,
    marginBottom: 6,
    marginTop: 8,
  },
  input: {
    backgroundColor: BRAND.surfaceMuted,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15,
    color: BRAND.text,
    marginBottom: 8,
  },
  catStateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    marginBottom: 10,
  },
  catStateText: {
    fontSize: 13,
    color: BRAND.textMuted,
    marginBottom: 10,
  },
  retryLink: {
    fontSize: 13,
    fontWeight: '700',
    color: BRAND.tealDark,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: BRAND.border,
    backgroundColor: BRAND.surface,
  },
  chipActive: {
    borderColor: BRAND.tealDark,
    backgroundColor: BRAND.tealSoft,
  },
  chipText: { fontSize: 13, fontWeight: '600', color: BRAND.textSecondary },
  chipTextActive: { color: BRAND.tealDark, fontWeight: '700' },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: BRAND.surfaceMuted,
    borderRadius: 12,
    paddingHorizontal: 12,
    gap: 8,
    marginBottom: 8,
  },
  searchInput: { flex: 1, paddingVertical: 11, fontSize: 14, color: BRAND.text },
  suggestionsCard: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BRAND.border,
    backgroundColor: BRAND.surface,
    marginBottom: 10,
    overflow: 'hidden',
  },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  suggestionBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: BRAND.border,
  },
  suggestionTitle: { fontSize: 14, fontWeight: '700', color: BRAND.text },
  suggestionAddr: { fontSize: 12, color: BRAND.textMuted, marginTop: 2 },
  mapCard: {
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: BRAND.border,
    marginBottom: 10,
  },
  mapNativeFallback: {
    height: 150,
    backgroundColor: BRAND.tealSoft,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  mapCoords: { fontSize: 13, fontWeight: '600', color: BRAND.tealDark },
  gpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 46,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: BRAND.tealDark,
    backgroundColor: BRAND.tealSoft,
    marginBottom: 8,
  },
  gpsBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: BRAND.tealDark,
  },
  resolvedPreview: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: BRAND.surfaceMuted,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 2,
  },
  resolvedPreviewText: {
    flex: 1,
    fontSize: 13,
    color: BRAND.textSecondary,
    lineHeight: 18,
  },
  errorText: {
    fontSize: 12,
    color: BRAND.danger,
    fontWeight: '600',
    marginBottom: 8,
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: BRAND.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: BRAND.border,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  primaryBtn: {
    height: 52,
    borderRadius: 999,
    backgroundColor: BRAND.tealDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnLabel: { color: '#fff', fontSize: 16, fontWeight: '800' },
});

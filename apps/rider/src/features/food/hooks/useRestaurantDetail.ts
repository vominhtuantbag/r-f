import { useCallback, useEffect, useState } from 'react';
import { getSupabase, isSupabaseMockMode } from '@ridefood/supabase';

export interface WeeklyHourRow {
  day: string;
  open: string;
  close: string;
  enabled: boolean;
}

export interface ShopPromoCard {
  id: string;
  code: string;
  title: string;
  condition: string;
  terms: string;
  source: 'restaurant' | 'platform';
  discountLabel: string;
  validToLabel: string;
  remainingForRider: number | null;
  maxUsesPerRider: number | null;
  remainingQuantity: number | null;
  voucherCode: string | null;
  minOrderMinor: number;
}

export interface ShopMenuSection {
  id: string;
  name: string;
  sortOrder: number;
}

export interface ShopDishVariant {
  id: string;
  name: string;
  priceDeltaMinor: number;
}

export interface ShopDishAddon {
  id: string;
  name: string;
  priceMinor: number;
  isRequired: boolean;
}

export interface ShopDishItem {
  id: string;
  restaurantId: string;
  sectionId: string | null;
  name: string;
  description: string | null;
  imageUrl: string | null;
  priceMinor: number;
  salePriceMinor: number | null;
  isAvailable: boolean;
  isFeatured: boolean;
  isPopular: boolean;
  prepTimeMinutes: number;
  variants: ShopDishVariant[];
  addons: ShopDishAddon[];
}

export interface ShopDetailData {
  id: string;
  name: string;
  description: string | null;
  address: string;
  logoUrl: string | null;
  coverUrl: string | null;
  isOpen: boolean;
  ratingAvg: number;
  ratingCount: number;
  etaMinutes: number;
  distanceKm: number | null;
  todayHoursLabel: string;
  weeklyHours: WeeklyHourRow[];
  promos: ShopPromoCard[];
  sections: ShopMenuSection[];
  dishes: ShopDishItem[];
  popularDishes: ShopDishItem[];
}

const DEFAULT_WEEK_HOURS: WeeklyHourRow[] = [
  { day: 'Thứ Hai', open: '06:00', close: '22:00', enabled: true },
  { day: 'Thứ Ba', open: '06:00', close: '22:00', enabled: true },
  { day: 'Thứ Tư', open: '06:00', close: '22:00', enabled: true },
  { day: 'Thứ Năm', open: '06:00', close: '22:00', enabled: true },
  { day: 'Thứ Sáu', open: '06:00', close: '22:00', enabled: true },
  { day: 'Thứ Bảy', open: '06:00', close: '22:00', enabled: true },
  { day: 'Chủ Nhật', open: '06:00', close: '22:00', enabled: true },
];

export function formatVnd(amount: number): string {
  const n = Math.max(0, Math.round(amount));
  return `${n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')} đ`;
}

function parseLocationPoint(loc: unknown): { lat: number; lng: number } | null {
  if (!loc) return null;
  if (typeof loc === 'string') {
    const m = loc.match(/POINT\(([-\d.]+)\s+([-\d.]+)\)/i);
    if (m) {
      const lng = Number(m[1]);
      const lat = Number(m[2]);
      if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
    }
  }
  if (typeof loc === 'object' && loc !== null) {
    const obj = loc as { coordinates?: unknown; lat?: unknown; lng?: unknown };
    if (Array.isArray(obj.coordinates) && obj.coordinates.length >= 2) {
      const lng = Number(obj.coordinates[0]);
      const lat = Number(obj.coordinates[1]);
      if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
    }
    if (typeof obj.lat === 'number' && typeof obj.lng === 'number') {
      return { lat: obj.lat, lng: obj.lng };
    }
  }
  return null;
}

/** Khoảng cách Haversine theo tọa độ OpenStreetMap (km). */
function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sin1 = Math.sin(dLat / 2);
  const sin2 = Math.sin(dLng / 2);
  const h =
    sin1 * sin1 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sin2 * sin2;
  return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))) * 10) / 10;
}

function resolveTodayHours(hours: WeeklyHourRow[]): string {
  const jsDay = new Date().getDay();
  const idx = jsDay === 0 ? 6 : jsDay - 1;
  const today = hours[idx];
  if (!today || !today.enabled || !today.open || !today.close) {
    return 'Nghỉ hôm nay';
  }
  return `${today.open} – ${today.close}`;
}

export function useRestaurantDetail(
  restaurantId: string | undefined,
  userPoint?: { lat: number; lng: number } | null,
) {
  const [data, setData] = useState<ShopDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!restaurantId) {
      setLoading(false);
      return;
    }
    if (isSupabaseMockMode()) {
      setData(null);
      setError('Chưa kết nối được dữ liệu quán ăn.');
      setLoading(false);
      return;
    }

    setError(null);
    try {
      const sb = getSupabase() as any;

      const [restRes, secRes, metaRes, restDiscRes, promoRes] = await Promise.all([
        sb
          .from('restaurants')
          .select(
            'id, name, description, address, logo_url, cover_url, is_open, rating_avg, rating_count, eta_minutes, location',
          )
          .eq('id', restaurantId)
          .maybeSingle(),
        sb
          .from('menu_categories')
          .select('id, name, sort_order')
          .eq('restaurant_id', restaurantId)
          .order('sort_order', { ascending: true })
          .order('name', { ascending: true }),
        sb
          .from('app_settings')
          .select('key, value')
          .in('key', ['partner_restaurant_meta', 'admin_restaurant_meta']),
        sb
          .from('restaurant_discounts')
          .select(
            'id, title, discount_type, discount_value, min_order_minor, starts_at, expires_at, is_active',
          )
          .eq('restaurant_id', restaurantId)
          .eq('is_active', true),
        sb
          .from('promo_codes')
          .select(
            'id, code, discount_type, discount_value, min_order_minor, applies_to, starts_at, expires_at, is_active',
          )
          .eq('is_active', true)
          .in('applies_to', ['food', 'both']),
      ]);

      if (restRes.error || !restRes.data) {
        setData(null);
        setError('Không tìm thấy thông tin quán ăn này.');
        return;
      }

      const rest = restRes.data;

      // Tải danh sách món (có fallback nếu cột mở rộng chưa được migrate)
      let itemsRes = await sb
        .from('menu_items')
        .select(
          'id, restaurant_id, category_id, name, description, image_url, price_minor, sale_price_minor, is_available, is_featured, prep_time_minutes',
        )
        .eq('restaurant_id', restaurantId)
        .order('created_at', { ascending: true });

      if (itemsRes.error) {
        itemsRes = await sb
          .from('menu_items')
          .select(
            'id, restaurant_id, category_id, name, description, image_url, price_minor, is_available',
          )
          .eq('restaurant_id', restaurantId)
          .order('created_at', { ascending: true });
      }

      const rawItems = (itemsRes.data ?? []) as any[];
      const itemIds = rawItems.map((i) => String(i.id));

      const variantsByItem = new Map<string, ShopDishVariant[]>();
      const addonsByItem = new Map<string, ShopDishAddon[]>();
      const orderCountByItem = new Map<string, number>();

      if (itemIds.length > 0) {
        const [varRes, addonRes, orderItemRes] = await Promise.all([
          sb
            .from('menu_item_variants')
            .select('id, menu_item_id, name, price_delta_minor, is_available')
            .in('menu_item_id', itemIds)
            .eq('is_available', true),
          sb
            .from('menu_addons')
            .select('id, menu_item_id, name, price_minor, is_available')
            .in('menu_item_id', itemIds)
            .eq('is_available', true),
          sb
            .from('food_order_items')
            .select('menu_item_id, quantity')
            .in('menu_item_id', itemIds)
            .limit(500),
        ]);

        for (const v of (varRes.data ?? []) as any[]) {
          const mid = String(v.menu_item_id);
          const arr = variantsByItem.get(mid) ?? [];
          arr.push({
            id: String(v.id),
            name: String(v.name ?? ''),
            priceDeltaMinor: Number(v.price_delta_minor ?? 0),
          });
          variantsByItem.set(mid, arr);
        }

        for (const a of (addonRes.data ?? []) as any[]) {
          const mid = String(a.menu_item_id);
          const arr = addonsByItem.get(mid) ?? [];
          const rawName = String(a.name ?? '');
          const isRequired = rawName.startsWith('[Bắt buộc] ');
          arr.push({
            id: String(a.id),
            name: isRequired ? rawName.replace(/^\[Bắt buộc\]\s*/, '') : rawName,
            priceMinor: Number(a.price_minor ?? 0),
            isRequired,
          });
          addonsByItem.set(mid, arr);
        }

        for (const oi of (orderItemRes.data ?? []) as any[]) {
          const mid = String(oi.menu_item_id ?? '');
          if (!mid) continue;
          orderCountByItem.set(
            mid,
            (orderCountByItem.get(mid) ?? 0) + Number(oi.quantity ?? 1),
          );
        }
      }

      // Giờ mở cửa từ app_settings (Partner ưu tiên trước Admin)
      let weeklyHours: WeeklyHourRow[] = DEFAULT_WEEK_HOURS;
      const metaRows = (metaRes.data ?? []) as Array<{ key: string; value: any }>;
      const partnerMetaMap = metaRows.find((m) => m.key === 'partner_restaurant_meta')?.value;
      const adminMetaMap = metaRows.find((m) => m.key === 'admin_restaurant_meta')?.value;
      const pEntry = partnerMetaMap?.[restaurantId];
      const aEntry = adminMetaMap?.[restaurantId];

      if (Array.isArray(pEntry?.openingHours) && pEntry.openingHours.length === 7) {
        weeklyHours = pEntry.openingHours.map((d: any) => ({
          day: String(d.label ?? d.day ?? ''),
          open: String(d.open ?? '06:00'),
          close: String(d.close ?? '22:00'),
          enabled: d.enabled !== false,
        }));
      } else if (Array.isArray(aEntry?.hours) && aEntry.hours.length === 7) {
        weeklyHours = aEntry.hours.map((d: any) => ({
          day: String(d.day ?? ''),
          open: String(d.open ?? ''),
          close: String(d.close ?? ''),
          enabled: Boolean(d.open && d.close),
        }));
      }

      // Mã ưu đãi & giảm giá đang còn hiệu lực
      const nowMs = Date.now();
      const promos: ShopPromoCard[] = [];
      let storePromoRows: any[] | null = null;
      try {
        const { rpcListStorePromosForRider } = await import('@ridefood/supabase');
        const listed = await rpcListStorePromosForRider(restaurantId);
        if (Array.isArray(listed)) storePromoRows = listed;
      } catch {
        storePromoRows = null;
      }
      const storeSource =
        storePromoRows ??
        ((restDiscRes.data ?? []) as any[]).filter((d) => {
          if (d.starts_at && Date.parse(d.starts_at) > nowMs) return false;
          if (d.expires_at && Date.parse(d.expires_at) < nowMs) return false;
          return true;
        });
      for (const d of storeSource) {
        const val = Number(d.discount_value ?? 0);
        const summary =
          d.discount_type === 'fixed'
            ? `Giảm ${formatVnd(val)}`
            : `Giảm ${val}%`;
        const minOrder = Number(d.min_order_minor ?? 0);
        const expires = d.expires_at ? new Date(String(d.expires_at)) : null;
        const hsd =
          expires && !Number.isNaN(expires.getTime())
            ? expires.toLocaleDateString('vi-VN')
            : '';
        const terms = String(d.terms_description ?? '').trim();
        const minText =
          minOrder > 0 ? `Đơn từ ${formatVnd(minOrder)}` : 'Không giới hạn đơn';
        const hasCode = Boolean(d.voucher_code);
        promos.push({
          id: `rd-${d.id}`,
          code: hasCode ? String(d.voucher_code) : 'ƯU ĐÃI QUÁN',
          title: String(d.title || summary),
          condition: minText,
          terms: terms || minText,
          source: 'restaurant',
          discountLabel: summary,
          validToLabel: hsd,
          remainingForRider:
            hasCode && d.remaining_for_rider != null
              ? Number(d.remaining_for_rider)
              : null,
          maxUsesPerRider:
            hasCode && d.max_uses_per_rider != null
              ? Number(d.max_uses_per_rider)
              : null,
          remainingQuantity:
            hasCode && d.remaining_quantity != null
              ? Number(d.remaining_quantity)
              : null,
          voucherCode: hasCode ? String(d.voucher_code) : null,
          minOrderMinor: minOrder,
        });
      }
      for (const p of (promoRes.data ?? []) as any[]) {
        if (p.starts_at && Date.parse(p.starts_at) > nowMs) continue;
        if (p.expires_at && Date.parse(p.expires_at) < nowMs) continue;
        const val = Number(p.discount_value ?? 0);
        const summary =
          p.discount_type === 'fixed'
            ? `Giảm ${formatVnd(val)} cho đơn đồ ăn`
            : `Giảm ${val}% đơn đồ ăn`;
        const minOrder = Number(p.min_order_minor ?? 0);
        const expires = p.expires_at ? new Date(String(p.expires_at)) : null;
        promos.push({
          id: `pc-${p.id}`,
          code: String(p.code ?? 'KHUYẾN MÃI'),
          title: summary,
          condition:
            minOrder > 0 ? `Đơn từ ${formatVnd(minOrder)}` : 'Không giới hạn đơn',
          terms:
            minOrder > 0
              ? `Áp dụng cho đơn đồ ăn từ ${formatVnd(minOrder)}.`
              : 'Áp dụng cho đơn đồ ăn.',
          source: 'platform',
          discountLabel: summary,
          validToLabel:
            expires && !Number.isNaN(expires.getTime())
              ? expires.toLocaleDateString('vi-VN')
              : '',
          remainingForRider: null,
          maxUsesPerRider: null,
          remainingQuantity: null,
          voucherCode: p.code ? String(p.code) : null,
          minOrderMinor: minOrder,
        });
      }

      // Danh sách món & nhóm thực đơn
      const dishes: ShopDishItem[] = rawItems.map((r) => {
        const id = String(r.id);
        const orderCnt = orderCountByItem.get(id) ?? 0;
        const isFeatured = Boolean(r.is_featured);
        return {
          id,
          restaurantId: String(r.restaurant_id),
          sectionId: r.category_id ? String(r.category_id) : null,
          name: String(r.name ?? ''),
          description: (r.description as string | null) ?? null,
          imageUrl: (r.image_url as string | null) ?? null,
          priceMinor: Number(r.price_minor ?? 0),
          salePriceMinor:
            r.sale_price_minor != null && Number(r.sale_price_minor) > 0
              ? Number(r.sale_price_minor)
              : null,
          isAvailable: r.is_available !== false,
          isFeatured,
          isPopular: isFeatured || orderCnt >= 2,
          prepTimeMinutes:
            r.prep_time_minutes != null ? Number(r.prep_time_minutes) : 15,
          variants: variantsByItem.get(id) ?? [],
          addons: addonsByItem.get(id) ?? [],
        };
      });

      const sections: ShopMenuSection[] = ((secRes.data ?? []) as any[]).map((s) => ({
        id: String(s.id),
        name: String(s.name ?? ''),
        sortOrder: Number(s.sort_order ?? 0),
      }));

      // Món phổ biến (ưu tiên nổi bật / nhiều đơn, fallback tối đa 6 món đang bán)
      const featuredOrOrdered = dishes
        .filter((d) => d.isAvailable && d.isPopular)
        .sort(
          (a, b) =>
            (orderCountByItem.get(b.id) ?? 0) - (orderCountByItem.get(a.id) ?? 0),
        );
      const popularDishes = (
        featuredOrOrdered.length > 0
          ? featuredOrOrdered
          : dishes.filter((d) => d.isAvailable)
      ).slice(0, 8);

      const restPoint = parseLocationPoint(rest.location);
      const distanceKm =
        restPoint && userPoint ? haversineKm(userPoint, restPoint) : null;

      setData({
        id: String(rest.id),
        name: String(rest.name ?? 'Quán ăn'),
        description: (rest.description as string | null) ?? null,
        address: String(rest.address ?? ''),
        logoUrl: (rest.logo_url as string | null) ?? null,
        coverUrl: (rest.cover_url as string | null) ?? null,
        isOpen: rest.is_open !== false,
        ratingAvg: Number(rest.rating_avg ?? 5.0) || 5.0,
        ratingCount: Number(rest.rating_count ?? 0),
        etaMinutes: Number(rest.eta_minutes ?? 25) || 25,
        distanceKm,
        todayHoursLabel: resolveTodayHours(weeklyHours),
        weeklyHours,
        promos,
        sections,
        dishes,
        popularDishes,
      });
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Không tải được dữ liệu quán ăn.',
      );
    } finally {
      setLoading(false);
    }
  }, [restaurantId, userPoint]);

  useEffect(() => {
    void load();
  }, [load]);

  return { data, loading, error, reload: load };
}

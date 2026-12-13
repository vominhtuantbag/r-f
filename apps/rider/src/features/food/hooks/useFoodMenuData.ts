import { useCallback, useEffect, useMemo, useState } from 'react';
import { getSupabase, isSupabaseMockMode } from '@ridefood/supabase';
import type { Currency, Restaurant } from '@ridefood/types';
import { useApi, useAuth } from '../../../providers/AppProviders';
import { createEmptyFoodMenuData } from '../data/foodMenuMock';
import type {
  FoodCategory,
  FoodDishCard,
  FoodMenuScreenData,
  FoodMerchantCard,
  FoodMerchantSort,
  FoodPromoBanner,
} from '../types';

interface LiveMenuItemRow {
  id: string;
  restaurant_id: string;
  category_id: string | null;
  catalogue_id: string | null;
  name: string;
  description: string | null;
  image_url: string | null;
  price_minor: number;
  is_available: boolean;
  created_at?: string;
}

interface LivePromoRow {
  id: string;
  code: string;
  discount_type: 'percentage' | 'fixed';
  discount_value: number;
  min_order_minor?: number | null;
  max_discount_minor?: number | null;
  applies_to?: string | null;
  starts_at?: string | null;
  expires_at?: string | null;
}

interface LiveRestaurantDiscountRow {
  id: string;
  restaurant_id: string;
  menu_item_id: string | null;
  title: string;
  discount_type: 'percentage' | 'fixed';
  discount_value: number;
  min_order_minor?: number | null;
  max_discount_minor?: number | null;
  starts_at?: string | null;
  expires_at?: string | null;
}

function membershipRankForTier(tier: string | null | undefined): number {
  switch (tier) {
    case 'cao_cap':
      return 1;
    case 'tieu_chuan':
      return 2;
    case 'co_ban':
      return 3;
    default:
      return 99;
  }
}

function mapRestaurantToMerchant(
  r: Restaurant,
  index: number,
  categoryIds: string[],
): FoodMerchantCard {
  const tier = r.partnerPlanTier ?? null;
  const status = r.partnerPlanStatus ?? null;
  const activePaid =
    status === 'active' &&
    (tier === 'cao_cap' || tier === 'tieu_chuan' || tier === 'co_ban');
  return {
    id: r.id,
    name: r.name,
    imageUrl: r.coverUrl ?? r.logoUrl,
    rating: r.ratingAvg || 5,
    etaMinutes: r.etaMinutes || 30,
    distanceKm: Number((0.6 + (index % 7) * 0.35).toFixed(1)),
    isOpen: r.isOpen,
    isHot: r.ratingAvg >= 4.7,
    categoryIds: ['all', ...categoryIds],
    membershipRank: activePaid ? membershipRankForTier(tier) : 99,
    membershipTier: activePaid ? tier : null,
  };
}

function buildDishCard(
  row: LiveMenuItemRow,
  restaurant: Restaurant,
  currency: Currency,
  opts?: {
    idSuffix?: string;
    promo?: LivePromoRow | null;
  },
): FoodDishCard {
  const basePrice = Math.max(0, Math.round(Number(row.price_minor) || 0));
  let priceMinor = basePrice;
  let originalPriceMinor: number | null = null;
  let discountPercent: number | null = null;

  if (opts?.promo && basePrice > 0) {
    const p = opts.promo;
    if (p.discount_type === 'percentage' && p.discount_value > 0) {
      const pct = Math.min(80, Math.round(Number(p.discount_value)));
      let disc = Math.round((basePrice * pct) / 100);
      if (p.max_discount_minor && p.max_discount_minor > 0) {
        disc = Math.min(disc, Number(p.max_discount_minor));
      }
      if (disc > 0 && disc < basePrice) {
        originalPriceMinor = basePrice;
        priceMinor = basePrice - disc;
        discountPercent = Math.max(1, Math.round((disc / basePrice) * 100));
      }
    } else if (p.discount_type === 'fixed' && p.discount_value > 0) {
      const disc = Math.min(Math.round(basePrice * 0.6), Math.round(Number(p.discount_value)));
      if (disc > 0 && disc < basePrice) {
        originalPriceMinor = basePrice;
        priceMinor = basePrice - disc;
        discountPercent = Math.max(1, Math.round((disc / basePrice) * 100));
      }
    }
  }

  return {
    id: opts?.idSuffix ? `${row.id}-${opts.idSuffix}` : row.id,
    menuItemId: row.id,
    restaurantId: restaurant.id,
    restaurantName: restaurant.name,
    name: row.name,
    imageUrl: row.image_url ?? restaurant.coverUrl ?? restaurant.logoUrl ?? null,
    priceMinor,
    originalPriceMinor,
    discountPercent,
    currency: restaurant.currency ?? currency,
    isClosed: !restaurant.isOpen,
    isFavorite: false,
    categoryId: row.catalogue_id ?? 'all',
  };
}

export function useFoodMenuData() {
  const { api } = useApi();
  const { market, setMarket } = useAuth();
  const [data, setData] = useState<FoodMenuScreenData>(() =>
    createEmptyFoodMenuData(),
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [categoryId, setCategoryId] = useState('all');
  const [merchantSort, setMerchantSort] = useState<FoodMerchantSort>('nearby');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let activeMarket = market;
      if (!activeMarket) {
        const markets = await api.markets.list();
        activeMarket = markets.data[0] ?? null;
        if (activeMarket) setMarket(activeMarket);
      }

      if (!activeMarket?.id) {
        setData(createEmptyFoodMenuData());
        return;
      }

      const res = await api.food.restaurants({
        marketId: activeMarket.id,
        q: query.trim() || undefined,
        page: 1,
      });
      const restaurants = res.data;
      const restaurantMap = new Map(restaurants.map((r) => [r.id, r]));
      const restaurantIds = restaurants.map((r) => r.id);
      const currency = restaurants[0]?.currency ?? activeMarket.currency;

      let menuRows: LiveMenuItemRow[] = [];
      let categoryRows: Array<{ id: string; name: string; image_url?: string | null }> = [];
      let activePromos: LivePromoRow[] = [];
      let activeRestaurantDiscounts: LiveRestaurantDiscountRow[] = [];
      const orderCounts = new Map<string, number>();

      if (!isSupabaseMockMode()) {
        const sb = getSupabase() as any;
        const [itemsRes, catsRes, promosRes, restDiscRes, popRes] = await Promise.all([
          restaurantIds.length > 0
            ? sb
                .from('menu_items')
                .select(
                  'id, restaurant_id, category_id, catalogue_id, name, description, image_url, price_minor, is_available, created_at',
                )
                .in('restaurant_id', restaurantIds)
                .eq('is_available', true)
                .order('created_at', { ascending: false })
                .limit(120)
            : Promise.resolve({ data: [], error: null }),
          sb
            .from('food_categories')
            .select('id, name, image_url, sort_order')
            .eq('is_active', true)
            .order('sort_order', { ascending: true })
            .order('name', { ascending: true })
            .limit(30),
          sb
            .from('promo_codes')
            .select(
              'id, code, discount_type, discount_value, min_order_minor, max_discount_minor, applies_to, starts_at, expires_at',
            )
            .eq('is_active', true)
            .in('applies_to', ['food', 'both'])
            .limit(10),
          restaurantIds.length > 0
            ? sb
                .from('restaurant_discounts')
                .select(
                  'id, restaurant_id, menu_item_id, title, discount_type, discount_value, min_order_minor, max_discount_minor, starts_at, expires_at',
                )
                .in('restaurant_id', restaurantIds)
                .eq('is_active', true)
                .limit(50)
            : Promise.resolve({ data: [], error: null }),
          restaurantIds.length > 0
            ? sb.from('food_order_items').select('menu_item_id, quantity').limit(200)
            : Promise.resolve({ data: [], error: null }),
        ]);

        const nowMs = Date.now();
        const isLiveWindow = (s?: string | null, e?: string | null) =>
          (!s || Date.parse(s) <= nowMs) && (!e || Date.parse(e) >= nowMs);

        if (!itemsRes.error && Array.isArray(itemsRes.data)) {
          menuRows = itemsRes.data as LiveMenuItemRow[];
        }
        if (!catsRes.error && Array.isArray(catsRes.data)) {
          categoryRows = catsRes.data as Array<{
            id: string;
            name: string;
            image_url?: string | null;
          }>;
        }
        if (!promosRes.error && Array.isArray(promosRes.data)) {
          activePromos = (promosRes.data as LivePromoRow[]).filter((p) =>
            isLiveWindow(p.starts_at, p.expires_at),
          );
        }
        if (!restDiscRes.error && Array.isArray(restDiscRes.data)) {
          activeRestaurantDiscounts = (
            restDiscRes.data as LiveRestaurantDiscountRow[]
          ).filter((d) => isLiveWindow(d.starts_at, d.expires_at));
        }
        if (!popRes.error && Array.isArray(popRes.data)) {
          for (const oi of popRes.data as Array<{
            menu_item_id?: string;
            quantity?: number;
          }>) {
            if (!oi.menu_item_id) continue;
            orderCounts.set(
              oi.menu_item_id,
              (orderCounts.get(oi.menu_item_id) ?? 0) + (Number(oi.quantity) || 1),
            );
          }
        }
      }

      // Build category chips from Admin-managed active Catalogue (`public.food_categories`)
      const categories: FoodCategory[] = [
        { id: 'all', label: 'Tất cả', imageUrl: null, emoji: '🍽️' },
      ];
      for (const c of categoryRows) {
        const label = c.name.trim();
        if (!label) continue;
        categories.push({
          id: c.id,
          label,
          imageUrl: c.image_url ?? null,
          emoji: '🍜',
        });
        if (categories.length >= 12) break;
      }

      // Map restaurant -> its dishes' Admin catalogueIds for filtering
      const catsByRestaurant = new Map<string, Set<string>>();
      for (const m of menuRows) {
        if (!m.catalogue_id) continue;
        const set = catsByRestaurant.get(m.restaurant_id) ?? new Set<string>();
        set.add(m.catalogue_id);
        catsByRestaurant.set(m.restaurant_id, set);
      }

      const merchants = restaurants.map((r, i) =>
        mapRestaurantToMerchant(r, i, Array.from(catsByRestaurant.get(r.id) ?? [])),
      );

      // 1) Gợi ý món hôm nay: món đang bán từ quán đang mở, ưu tiên món mới
      const suggestionsSource = [...menuRows]
        .sort((a, b) => {
          const rA = restaurantMap.get(a.restaurant_id);
          const rB = restaurantMap.get(b.restaurant_id);
          const openDiff = Number(Boolean(rB?.isOpen)) - Number(Boolean(rA?.isOpen));
          if (openDiff !== 0) return openDiff;
          return Date.parse(b.created_at ?? '') - Date.parse(a.created_at ?? '');
        })
        .slice(0, 12);

      const suggestionsDishes: FoodDishCard[] = suggestionsSource
        .map((row) => {
          const rest = restaurantMap.get(row.restaurant_id);
          return rest ? buildDishCard(row, rest, currency, { idSuffix: 'sug' }) : null;
        })
        .filter((d): d is FoodDishCard => Boolean(d));

      // 2) Món phổ biến: xếp hạng theo lượt đặt thực tế, fallback theo rating quán khi ít đơn
      const popularSource = [...menuRows]
        .sort((a, b) => {
          const countDiff = (orderCounts.get(b.id) ?? 0) - (orderCounts.get(a.id) ?? 0);
          if (countDiff !== 0) return countDiff;
          const rA = restaurantMap.get(a.restaurant_id);
          const rB = restaurantMap.get(b.restaurant_id);
          const ratingDiff = (rB?.ratingAvg ?? 0) - (rA?.ratingAvg ?? 0);
          if (ratingDiff !== 0) return ratingDiff;
          return (rB?.ratingCount ?? 0) - (rA?.ratingCount ?? 0);
        })
        .slice(0, 12);

      const popularDishes: FoodDishCard[] = popularSource
        .map((row) => {
          const rest = restaurantMap.get(row.restaurant_id);
          return rest ? buildDishCard(row, rest, currency, { idSuffix: 'pop' }) : null;
        })
        .filter((d): d is FoodDishCard => Boolean(d));

      // 3) Ưu đãi hôm nay: ưu tiên giảm giá riêng của quán (`restaurant_discounts`),
      //    nếu món không có ưu đãi quán mới fallback mã sàn (`promo_codes`) — không cộng dồn trùng
      const primaryPromo = activePromos[0] ?? null;
      const findBestOffer = (row: LiveMenuItemRow, idx: number): LivePromoRow | null => {
        const dishDisc = activeRestaurantDiscounts.find(
          (d) => d.restaurant_id === row.restaurant_id && d.menu_item_id === row.id,
        );
        if (dishDisc) {
          return {
            id: dishDisc.id,
            code: dishDisc.title,
            discount_type: dishDisc.discount_type,
            discount_value: dishDisc.discount_value,
            max_discount_minor: dishDisc.max_discount_minor,
          };
        }
        const storeDisc = activeRestaurantDiscounts.find(
          (d) => d.restaurant_id === row.restaurant_id && !d.menu_item_id,
        );
        if (storeDisc) {
          return {
            id: storeDisc.id,
            code: storeDisc.title,
            discount_type: storeDisc.discount_type,
            discount_value: storeDisc.discount_value,
            max_discount_minor: storeDisc.max_discount_minor,
          };
        }
        return activePromos.length
          ? activePromos[idx % activePromos.length]!
          : primaryPromo;
      };

      const dealsSource = [...menuRows]
        .sort((a, b) => {
          const hasA = activeRestaurantDiscounts.some(
            (d) => d.restaurant_id === a.restaurant_id,
          );
          const hasB = activeRestaurantDiscounts.some(
            (d) => d.restaurant_id === b.restaurant_id,
          );
          if (hasA !== hasB) return Number(hasB) - Number(hasA);
          return Number(a.price_minor ?? 0) - Number(b.price_minor ?? 0);
        })
        .slice(0, 12);

      const dealsDishes: FoodDishCard[] = dealsSource
        .map((row, idx) => {
          const rest = restaurantMap.get(row.restaurant_id);
          if (!rest) return null;
          return buildDishCard(row, rest, currency, {
            idSuffix: 'deal',
            promo: findBestOffer(row, idx),
          });
        })
        .filter((d): d is FoodDishCard => Boolean(d));

      // Live promo banners từ promo_codes đang hoạt động
      const banners: FoodPromoBanner[] = activePromos.slice(0, 3).map((p) => ({
        id: p.id,
        title:
          p.discount_type === 'percentage'
            ? `Giảm ${p.discount_value}% đơn đồ ăn`
            : `Giảm ${Number(p.discount_value).toLocaleString('vi-VN')}đ đơn đồ ăn`,
        subtitle: `Nhập mã ${p.code} khi đặt món ngay hôm nay`,
        imageUrl: null,
        accent: '#1BA8B5',
      }));

      setData((prev) => ({
        ...prev,
        locationLabel: activeMarket?.name || prev.locationLabel,
        currency,
        banners,
        categories,
        merchants,
        suggestions: {
          ...prev.suggestions,
          title: 'Gợi ý món hôm nay',
          dishes: suggestionsDishes,
        },
        popular: {
          ...prev.popular,
          title: 'Món phổ biến',
          dishes: popularDishes,
        },
        deals: {
          ...prev.deals,
          title: 'Ưu đãi hôm nay',
          dishes: dealsDishes,
        },
      }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được danh sách quán');
      setData(createEmptyFoodMenuData(market?.name));
    } finally {
      setLoading(false);
    }
  }, [api.food, api.markets, market, query, setMarket]);

  useEffect(() => {
    void load();
  }, [load]);

  // Realtime sync khi quán thêm/cập nhật món ăn hoặc Admin đổi Danh mục món
  useEffect(() => {
    if (isSupabaseMockMode()) return;
    const sb = getSupabase();
    const channel = sb
      .channel(`rider-food-menu-${Date.now()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'menu_items' },
        () => {
          void load();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'food_categories' },
        () => {
          void load();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'restaurant_discounts' },
        () => {
          void load();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'promo_codes' },
        () => {
          void load();
        },
      )
      .subscribe();
    return () => {
      void sb.removeChannel(channel);
    };
  }, [load]);

  const toggleFavorite = useCallback((dishId: string) => {
    setData((prev) => {
      const flip = (dishes: FoodDishCard[]) =>
        dishes.map((d) => (d.id === dishId ? { ...d, isFavorite: !d.isFavorite } : d));
      return {
        ...prev,
        suggestions: { ...prev.suggestions, dishes: flip(prev.suggestions.dishes) },
        popular: { ...prev.popular, dishes: flip(prev.popular.dishes) },
        deals: { ...prev.deals, dishes: flip(prev.deals.dishes) },
      };
    });
  }, []);

  const filterDishes = useCallback(
    (dishes: FoodDishCard[]) => {
      const q = query.trim().toLowerCase();
      return dishes.filter((d) => {
        const catOk = categoryId === 'all' || d.categoryId === categoryId;
        if (!catOk) return false;
        if (!q) return true;
        return (
          d.name.toLowerCase().includes(q) ||
          d.restaurantName.toLowerCase().includes(q)
        );
      });
    },
    [categoryId, query],
  );

  const filtered = useMemo(() => {
    const suggestions = filterDishes(data.suggestions.dishes);
    const popular = filterDishes(data.popular.dishes);
    const deals = filterDishes(data.deals.dishes);
    const q = query.trim().toLowerCase();

    let merchants = data.merchants.filter((m) => {
      const catOk =
        categoryId === 'all' ||
        m.categoryIds.includes(categoryId) ||
        m.categoryIds.includes('all');
      if (!catOk) return false;
      if (!q) return true;
      return m.name.toLowerCase().includes(q);
    });

    // Gợi ý: Cao cấp (1) → Tiêu chuẩn (2) → Cơ bản (3) → còn lại; rồi theo chip sort
    merchants = [...merchants].sort((a, b) => {
      const rankA = a.membershipRank ?? 99;
      const rankB = b.membershipRank ?? 99;
      if (rankA !== rankB) return rankA - rankB;
      if (merchantSort === 'rating') return b.rating - a.rating;
      if (merchantSort === 'hot') return Number(b.isHot) - Number(a.isHot) || b.rating - a.rating;
      return a.distanceKm - b.distanceKm;
    });

    return { suggestions, popular, deals, merchants };
  }, [categoryId, data, filterDishes, merchantSort, query]);

  return {
    data,
    filtered,
    loading,
    error,
    query,
    setQuery,
    categoryId,
    setCategoryId,
    merchantSort,
    setMerchantSort,
    toggleFavorite,
    reload: load,
  };
}

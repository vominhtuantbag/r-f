import { useCallback, useEffect, useMemo, useState } from 'react';
import { getEnv } from '@ridefood/config';
import type { Restaurant } from '@ridefood/types';
import { useApi, useAuth } from '../../../providers/AppProviders';
import { createEmptyFoodMenuData } from '../data/foodMenuMock';
import type {
  FoodDishCard,
  FoodMenuScreenData,
  FoodMerchantCard,
  FoodMerchantSort,
} from '../types';

function mapRestaurantToMerchant(r: Restaurant, index: number): FoodMerchantCard {
  return {
    id: r.id,
    name: r.name,
    imageUrl: r.coverUrl ?? r.logoUrl,
    rating: r.ratingAvg || 5,
    etaMinutes: r.etaMinutes || 30,
    distanceKm: Number((0.6 + (index % 7) * 0.35).toFixed(1)),
    isOpen: r.isOpen,
    isHot: r.ratingAvg >= 4.7,
    categoryIds: ['all'],
  };
}

function remapDishRestaurants(
  dishes: FoodDishCard[],
  restaurants: Restaurant[],
): FoodDishCard[] {
  if (!restaurants.length) return dishes;
  const bySlugHint = (name: string) =>
    restaurants.find((r) => name.toLowerCase().includes(r.name.toLowerCase().slice(0, 6)));
  return dishes.map((d, i) => {
    const match =
      restaurants.find((r) => r.id === d.restaurantId) ??
      bySlugHint(d.restaurantName) ??
      restaurants[i % restaurants.length];
    if (!match) return d;
    return {
      ...d,
      restaurantId: match.id,
      restaurantName: match.name,
      isClosed: d.isClosed || !match.isOpen,
      currency: match.currency,
    };
  });
}

export function useFoodMenuData() {
  const env = getEnv({ appVariant: 'rider' });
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
        marketId: activeMarket?.id ?? '',
        q: query.trim() || undefined,
        page: 1,
      });
      const list = res.data;
      setData((prev) => {
        const merchants = list.map(mapRestaurantToMerchant);
        const currency = list[0]?.currency ?? activeMarket?.currency ?? prev.currency;
        const live = !env.isMockMode;
        return {
          ...prev,
          locationLabel: activeMarket?.name || prev.locationLabel,
          currency,
          merchants,
          // Live catalog: chỉ hiện quán từ Supabase; món sẽ có khi admin/partner thêm menu_items.
          suggestions: {
            ...prev.suggestions,
            dishes: live ? [] : remapDishRestaurants(prev.suggestions.dishes, list),
          },
          popular: {
            ...prev.popular,
            dishes: live ? [] : remapDishRestaurants(prev.popular.dishes, list),
          },
          deals: {
            ...prev.deals,
            dishes: live ? [] : remapDishRestaurants(prev.deals.dishes, list),
          },
        };
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được danh sách quán');
      setData(createEmptyFoodMenuData(market?.name));
    } finally {
      setLoading(false);
    }
  }, [api.food, api.markets, env.isMockMode, market, query, setMarket]);

  useEffect(() => {
    void load();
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

    merchants = [...merchants].sort((a, b) => {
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

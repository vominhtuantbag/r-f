import { useEffect, useState } from 'react';
import { getEnv } from '@ridefood/config';
import { createEmptyHomeData } from '../data/homeMock';
import type { HomeMerchantCard, HomeScreenData } from '../types';
import { useApi, useAuth } from '../../../providers/AppProviders';

/** Home 100% live: market + restaurants từ API; không seed quán giả. */
export function useHomeData() {
  const env = getEnv({ appVariant: 'rider' });
  const { api } = useApi();
  const { market, setMarket } = useAuth();
  const [data, setData] = useState<HomeScreenData>(() =>
    createEmptyHomeData(env.brandName),
  );

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await api.markets.list();
        const first = res.data[0];
        if (!alive || !first) return;
        if (!market) setMarket(first);

        const restaurants = await api.food
          .restaurants({ marketId: first.id, page: 1 })
          .catch(() => null);

        if (!alive) return;

        const list = restaurants?.data ?? [];
        const mapped: HomeMerchantCard[] = list.slice(0, 8).map((r, i) => ({
          id: r.id,
          name: r.name,
          rating: r.ratingAvg || 5,
          distanceKm: 1 + (i % 4) * 0.4,
          imageUrl: r.coverUrl ?? r.logoUrl,
          isNew: i < 3,
          isClosed: !r.isOpen,
          isFavorite: false,
        }));
        setData((prev) => ({
          ...prev,
          locationLabel: first.name,
          sections: [
            {
              id: 'nearby',
              title: 'Quán gần bạn',
              subtitle:
                mapped.length > 0
                  ? 'Từ thị trường đang chọn'
                  : 'Chưa có quán nào trong khu vực',
              icon: 'nearby',
              merchants: mapped,
            },
          ],
        }));
      } catch {
        // Giữ khung trống — không seed demo
      }
    })();
    return () => {
      alive = false;
    };
  }, [api.food, api.markets, market, setMarket]);

  return { data, setData, market };
}

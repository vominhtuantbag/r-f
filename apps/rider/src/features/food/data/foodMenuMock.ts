import type { Currency } from '@ridefood/types';
import type { FoodMenuScreenData } from '../types';

const VND: Currency = {
  code: 'VND',
  symbol: '₫',
  decimalPlaces: 0,
  name: 'Vietnamese Dong',
};

/** Khung Food live — không seed món/quán giả. */
export function createEmptyFoodMenuData(
  locationLabel = 'Đang xác định…',
): FoodMenuScreenData {
  return {
    locationCaption: 'Giao đến',
    locationLabel,
    searchPlaceholder: 'Hôm nay ăn gì nhỉ?',
    notificationCount: 0,
    banners: [],
    categories: [{ id: 'all', label: 'Tất cả', imageUrl: null, emoji: '🍽️' }],
    suggestions: { id: 'suggestions', title: 'Gợi ý món hôm nay', dishes: [] },
    popular: { id: 'popular', title: 'Món phổ biến', dishes: [] },
    deals: { id: 'deals', title: 'Ưu đãi hôm nay', dishes: [] },
    merchants: [],
    currency: VND,
  };
}

/** @deprecated Dùng createEmptyFoodMenuData. */
export function createFoodMenuMockData(locationLabel?: string): FoodMenuScreenData {
  return createEmptyFoodMenuData(locationLabel);
}

export const FOOD_CATEGORIES = [
  { id: 'all', label: 'Tất cả', imageUrl: null as string | null, emoji: '🍽️' },
];

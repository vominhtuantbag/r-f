import type { Currency } from '@ridefood/types';

export type FoodMerchantSort = 'nearby' | 'rating' | 'hot';

export interface FoodPromoBanner {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string | null;
  accent: string;
}

export interface FoodCategory {
  id: string;
  label: string;
  imageUrl: string | null;
  emoji?: string;
}

export interface FoodDishCard {
  id: string;
  menuItemId: string;
  restaurantId: string;
  restaurantName: string;
  name: string;
  imageUrl: string | null;
  priceMinor: number;
  originalPriceMinor: number | null;
  discountPercent: number | null;
  currency: Currency;
  isClosed: boolean;
  isFavorite: boolean;
  categoryId: string;
}

export interface FoodMerchantCard {
  id: string;
  name: string;
  imageUrl: string | null;
  rating: number;
  etaMinutes: number;
  distanceKm: number;
  isOpen: boolean;
  isHot?: boolean;
  categoryIds: string[];
  /** 1 = Cao cấp, 2 = Tiêu chuẩn, 3 = Cơ bản, 99 = Mặc định */
  membershipRank?: number;
  membershipTier?: string | null;
}

export interface FoodDishSection {
  id: string;
  title: string;
  dishes: FoodDishCard[];
}

export interface FoodMenuScreenData {
  locationCaption: string;
  locationLabel: string;
  searchPlaceholder: string;
  notificationCount: number;
  banners: FoodPromoBanner[];
  categories: FoodCategory[];
  suggestions: FoodDishSection;
  popular: FoodDishSection;
  deals: FoodDishSection;
  merchants: FoodMerchantCard[];
  currency: Currency;
}

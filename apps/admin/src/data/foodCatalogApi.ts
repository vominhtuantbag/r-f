import { getSupabase, isSupabaseMockMode, type Json } from '@ridefood/supabase';
import { assertAdminWritable } from '../lib/adminWriteGate';
import { cloneJson, createAdminModuleStore } from '../lib/adminModuleStore';
import type { LatLng } from '../lib/geo';
import { loadMarketOptions } from './marketsRepo';
import {
  deleteRegion,
  loadMarkets,
  loadRegions,
  saveRegion,
  setRegionActive,
  type AdminMarketOption,
  type AdminRegion,
  type DistanceUnit,
} from './regionsApi';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

function regionToFoodRegion(r: AdminRegion, caption = ''): AdminFoodRegion {
  return {
    id: r.id,
    name: r.name,
    caption,
    marketId: r.marketId,
    marketName: r.marketName,
    currencyCode: r.currencyCode,
    distanceUnit: r.distanceUnit,
    timezone: r.timezone,
    isActive: r.isActive,
    restaurantCount: 0,
    polygon: r.polygon.map((p) => ({ ...p })),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

/* ─── Categories ─── */

export interface AdminFoodCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  isActive: boolean;
  imageDataUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FoodCategoryInput {
  name: string;
  description: string;
  isActive: boolean;
  imageDataUrl: string | null;
}

const CATEGORY_SEED: Array<Omit<AdminFoodCategory, 'createdAt' | 'updatedAt'>> = [
  {
    id: 'cat-mon-a',
    name: 'Món Á',
    slug: 'mon-a',
    description: 'Ẩm thực châu Á và món fusion',
    isActive: true,
    imageDataUrl: null,
  },
  {
    id: 'cat-bbq',
    name: 'Nướng & BBQ',
    slug: 'nuong-bbq',
    description: 'Thịt nướng, xiên que và đặc sản BBQ',
    isActive: true,
    imageDataUrl: null,
  },
  {
    id: 'cat-do-uong',
    name: 'Đồ uống',
    slug: 'do-uong',
    description: 'Nước ngọt, nước ép và sinh tố',
    isActive: true,
    imageDataUrl: null,
  },
  {
    id: 'cat-sang',
    name: 'Bữa sáng & Brunch',
    slug: 'bua-sang-brunch',
    description: 'Món sáng và brunch',
    isActive: true,
    imageDataUrl: null,
  },
  {
    id: 'cat-burger',
    name: 'Burger',
    slug: 'burger',
    description: 'Burger bò, gà và chay',
    isActive: true,
    imageDataUrl: null,
  },
  {
    id: 'cat-hoa',
    name: 'Món Hoa',
    slug: 'mon-hoa',
    description: 'Mì, cơm và món Trung Hoa',
    isActive: true,
    imageDataUrl: null,
  },
  {
    id: 'cat-cafe',
    name: 'Cà phê & Trà',
    slug: 'ca-phe-tra',
    description: 'Cà phê nóng/lạnh, trà và latte',
    isActive: true,
    imageDataUrl: null,
  },
  {
    id: 'cat-trang-mieng',
    name: 'Tráng miệng',
    slug: 'trang-mieng',
    description: 'Bánh ngọt, pastry và món ngọt',
    isActive: true,
    imageDataUrl: null,
  },
  {
    id: 'cat-nhanh',
    name: 'Đồ ăn nhanh',
    slug: 'do-an-nhanh',
    description: 'Món nhanh, tiện lợi',
    isActive: true,
    imageDataUrl: null,
  },
  {
    id: 'cat-lanh-manh',
    name: 'Món lành mạnh',
    slug: 'mon-lanh-manh',
    description: 'Món dinh dưỡng, ít calo',
    isActive: true,
    imageDataUrl: null,
  },
  {
    id: 'cat-kem',
    name: 'Kem lạnh',
    slug: 'kem-lanh',
    description: 'Kem và món đông lạnh',
    isActive: true,
    imageDataUrl: null,
  },
  {
    id: 'cat-an',
    name: 'Món Ấn',
    slug: 'mon-an',
    description: 'Cà ri, biryani và gia vị Ấn Độ',
    isActive: true,
    imageDataUrl: null,
  },
  {
    id: 'cat-nhat',
    name: 'Món Nhật',
    slug: 'mon-nhat',
    description: 'Sushi, ramen và ẩm thực Nhật',
    isActive: true,
    imageDataUrl: null,
  },
  {
    id: 'cat-mexico',
    name: 'Món Mexico',
    slug: 'mon-mexico',
    description: 'Tacos, burritos và nachos',
    isActive: true,
    imageDataUrl: null,
  },
  {
    id: 'cat-trung-dong',
    name: 'Trung Đông',
    slug: 'trung-dong',
    description: 'Shawarma, falafel và kebab',
    isActive: true,
    imageDataUrl: null,
  },
  {
    id: 'cat-viet',
    name: 'Món Việt',
    slug: 'mon-viet',
    description: 'Phở, cơm tấm và đặc sản Việt',
    isActive: true,
    imageDataUrl: null,
  },
  {
    id: 'cat-pasta',
    name: 'Mì Ý / Pasta',
    slug: 'mi-y-pasta',
    description: 'Pasta Ý truyền thống',
    isActive: true,
    imageDataUrl: null,
  },
  {
    id: 'cat-pizza',
    name: 'Pizza',
    slug: 'pizza',
    description: 'Pizza phô mai và nhiều topping',
    isActive: true,
    imageDataUrl: null,
  },
  {
    id: 'cat-salad',
    name: 'Gỏi / Salad',
    slug: 'goi-salad',
    description: 'Salad và gỏi tươi',
    isActive: true,
    imageDataUrl: null,
  },
  {
    id: 'cat-banh-mi',
    name: 'Bánh mì & Sandwiches',
    slug: 'banh-mi-sandwiches',
    description: 'Bánh mì và sandwich nhanh',
    isActive: true,
    imageDataUrl: null,
  },
  {
    id: 'cat-hai-san',
    name: 'Hải sản',
    slug: 'hai-san',
    description: 'Cá, tôm và hải sản tươi',
    isActive: true,
    imageDataUrl: null,
  },
  {
    id: 'cat-an-vat',
    name: 'Ăn vặt',
    slug: 'an-vat',
    description: 'Đồ ăn vặt và snack',
    isActive: true,
    imageDataUrl: null,
  },
  {
    id: 'cat-thai',
    name: 'Món Thái',
    slug: 'mon-thai',
    description: 'Ẩm thực Thái cay và đậm vị',
    isActive: true,
    imageDataUrl: null,
  },
  {
    id: 'cat-chay',
    name: 'Món chay',
    slug: 'mon-chay',
    description: 'Món chay và thuần chay',
    isActive: true,
    imageDataUrl: null,
  },
  {
    id: 'cat-steak',
    name: 'Bít tết',
    slug: 'bit-tet',
    description: 'Thịt bò cao cấp theo yêu cầu',
    isActive: true,
    imageDataUrl: null,
  },
];

let categoryStore: AdminFoodCategory[] = CATEGORY_SEED.map((c) => ({
  ...c,
  createdAt: '2025-01-01T00:00:00.000Z',
  updatedAt: '2025-01-01T00:00:00.000Z',
}));

/* ─── Food regions ─── */

export interface AdminFoodRegion {
  id: string;
  name: string;
  caption: string;
  marketId: string;
  marketName: string;
  currencyCode: string;
  distanceUnit: DistanceUnit;
  timezone: string;
  isActive: boolean;
  restaurantCount: number;
  polygon: LatLng[];
  createdAt: string;
  updatedAt: string;
}

export interface FoodRegionInput {
  name: string;
  caption: string;
  marketId: string;
  distanceUnit: DistanceUnit;
  timezone: string;
  isActive: boolean;
  polygon: LatLng[];
}

function rect(center: LatLng, dLat = 0.015, dLng = 0.015): LatLng[] {
  return [
    { lat: center.lat - dLat, lng: center.lng - dLng },
    { lat: center.lat - dLat, lng: center.lng + dLng },
    { lat: center.lat + dLat, lng: center.lng + dLng },
    { lat: center.lat + dLat, lng: center.lng - dLng },
  ];
}

const FOOD_REGION_SEED: AdminFoodRegion[] = [
  {
    id: 'fr-hcm-q1',
    name: 'Quận 1',
    caption: 'Trung tâm TP.HCM',
    marketId: 'mkt-hcm-001',
    marketName: 'TP. Hồ Chí Minh',
    currencyCode: 'VND',
    distanceUnit: 'km',
    timezone: 'Asia/Ho_Chi_Minh',
    isActive: true,
    restaurantCount: 12,
    polygon: rect({ lat: 10.7769, lng: 106.7009 }),
    createdAt: '2025-02-01T00:00:00.000Z',
    updatedAt: '2025-02-01T00:00:00.000Z',
  },
  {
    id: 'fr-hcm-td',
    name: 'Thủ Đức',
    caption: 'Khu vực phía Đông',
    marketId: 'mkt-hcm-001',
    marketName: 'TP. Hồ Chí Minh',
    currencyCode: 'VND',
    distanceUnit: 'km',
    timezone: 'Asia/Ho_Chi_Minh',
    isActive: true,
    restaurantCount: 8,
    polygon: rect({ lat: 10.8494, lng: 106.7537 }, 0.02, 0.02),
    createdAt: '2025-02-02T00:00:00.000Z',
    updatedAt: '2025-02-02T00:00:00.000Z',
  },
  {
    id: 'fr-hcm-btn',
    name: 'Bình Thạnh',
    caption: 'Ven sông Sài Gòn',
    marketId: 'mkt-hcm-001',
    marketName: 'TP. Hồ Chí Minh',
    currencyCode: 'VND',
    distanceUnit: 'km',
    timezone: 'Asia/Ho_Chi_Minh',
    isActive: true,
    restaurantCount: 5,
    polygon: rect({ lat: 10.8106, lng: 106.7091 }),
    createdAt: '2025-02-03T00:00:00.000Z',
    updatedAt: '2025-02-03T00:00:00.000Z',
  },
  {
    id: 'fr-hn-hk',
    name: 'Hoàn Kiếm',
    caption: 'Trung tâm Hà Nội',
    marketId: 'mkt-hn-001',
    marketName: 'Hà Nội',
    currencyCode: 'VND',
    distanceUnit: 'km',
    timezone: 'Asia/Ho_Chi_Minh',
    isActive: true,
    restaurantCount: 9,
    polygon: rect({ lat: 21.0285, lng: 105.8542 }),
    createdAt: '2025-02-04T00:00:00.000Z',
    updatedAt: '2025-02-04T00:00:00.000Z',
  },
  {
    id: 'fr-hn-cg',
    name: 'Cầu Giấy',
    caption: 'Khu văn phòng / sinh viên',
    marketId: 'mkt-hn-001',
    marketName: 'Hà Nội',
    currencyCode: 'VND',
    distanceUnit: 'km',
    timezone: 'Asia/Ho_Chi_Minh',
    isActive: true,
    restaurantCount: 3,
    polygon: rect({ lat: 21.036, lng: 105.79 }),
    createdAt: '2025-02-05T00:00:00.000Z',
    updatedAt: '2025-02-05T00:00:00.000Z',
  },
  {
    id: 'fr-hcm-q7',
    name: 'Quận 7',
    caption: 'Phú Mỹ Hưng / Nam Sài Gòn',
    marketId: 'mkt-hcm-001',
    marketName: 'TP. Hồ Chí Minh',
    currencyCode: 'VND',
    distanceUnit: 'km',
    timezone: 'Asia/Ho_Chi_Minh',
    isActive: true,
    restaurantCount: 4,
    polygon: rect({ lat: 10.7292, lng: 106.7216 }),
    createdAt: '2025-02-06T00:00:00.000Z',
    updatedAt: '2025-02-06T00:00:00.000Z',
  },
];

const foodRegionModule = createAdminModuleStore<AdminFoodRegion[]>({
  key: 'food-regions',
  seed: FOOD_REGION_SEED.map((r) => ({
    ...r,
    polygon: r.polygon.map((p) => ({ ...p })),
  })),
  clone: cloneJson,
});

function readFoodRegions(): AdminFoodRegion[] {
  return foodRegionModule.load();
}

function writeFoodRegions(next: AdminFoodRegion[]): void {
  foodRegionModule.save(next);
}

/* ─── Delivery types ─── */

export type CommissionType = 'fixed' | 'percent';

export interface DistanceBand {
  id: string;
  fromKm: number;
  toKm: number;
  priceMinor: number;
}

export interface AdminDeliveryType {
  id: string;
  name: string;
  regionIds: string[];
  regionNames: string[];
  taxPercent: number;
  platformFeeMinor: number;
  minOrderMinor: number;
  minOrderFeeMinor: number;
  commissionType: CommissionType;
  commissionValue: number;
  isActive: boolean;
  imageDataUrl: string | null;
  bands: DistanceBand[];
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryTypeInput {
  name: string;
  regionIds: string[];
  taxPercent: number;
  platformFeeMinor: number;
  minOrderMinor: number;
  minOrderFeeMinor: number;
  commissionType: CommissionType;
  commissionValue: number;
  isActive: boolean;
  imageDataUrl: string | null;
  bands: Array<{ fromKm: number; toKm: number; priceMinor: number }>;
}

export const COMMISSION_TYPE_LABELS: Record<CommissionType, string> = {
  fixed: 'Cố định',
  percent: 'Phần trăm (%)',
};

function band(id: string, fromKm: number, toKm: number, priceMinor: number): DistanceBand {
  return { id, fromKm, toKm, priceMinor };
}

const DELIVERY_SEED: AdminDeliveryType[] = [
  {
    id: 'dt-chuan',
    name: 'Giao nhanh tiêu chuẩn',
    regionIds: ['fr-hcm-q1', 'fr-hcm-td', 'fr-hcm-btn'],
    regionNames: ['Quận 1', 'Thủ Đức', 'Bình Thạnh'],
    taxPercent: 8,
    platformFeeMinor: 5000,
    minOrderMinor: 30000,
    minOrderFeeMinor: 10000,
    commissionType: 'percent',
    commissionValue: 15,
    isActive: true,
    imageDataUrl: null,
    bands: [
      band('b1', 0, 3, 15000),
      band('b2', 3, 7, 25000),
      band('b3', 7, 15, 40000),
    ],
    createdAt: '2025-03-01T00:00:00.000Z',
    updatedAt: '2025-03-01T00:00:00.000Z',
  },
  {
    id: 'dt-hoa-toc',
    name: 'Giao hỏa tốc',
    regionIds: ['fr-hcm-q1', 'fr-hn-hk'],
    regionNames: ['Quận 1', 'Hoàn Kiếm'],
    taxPercent: 8,
    platformFeeMinor: 8000,
    minOrderMinor: 50000,
    minOrderFeeMinor: 15000,
    commissionType: 'percent',
    commissionValue: 18,
    isActive: true,
    imageDataUrl: null,
    bands: [
      band('b1', 0, 2, 25000),
      band('b2', 2, 5, 40000),
    ],
    createdAt: '2025-03-02T00:00:00.000Z',
    updatedAt: '2025-03-02T00:00:00.000Z',
  },
  {
    id: 'dt-tiet-kiem',
    name: 'Giao tiết kiệm',
    regionIds: ['fr-hn-cg', 'fr-hcm-q7'],
    regionNames: ['Cầu Giấy', 'Quận 7'],
    taxPercent: 5,
    platformFeeMinor: 3000,
    minOrderMinor: 20000,
    minOrderFeeMinor: 5000,
    commissionType: 'fixed',
    commissionValue: 5000,
    isActive: true,
    imageDataUrl: null,
    bands: [band('b1', 0, 10, 12000)],
    createdAt: '2025-03-03T00:00:00.000Z',
    updatedAt: '2025-03-03T00:00:00.000Z',
  },
];

let deliveryStore: AdminDeliveryType[] = DELIVERY_SEED.map((d) => ({
  ...d,
  regionIds: [...d.regionIds],
  regionNames: [...d.regionNames],
  bands: d.bands.map((b) => ({ ...b })),
}));

/* ─── Shared helpers ─── */

function assertMockWritable(): void {
  assertAdminWritable();
}

export function slugifyVi(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, (m) => (m === 'Đ' ? 'D' : 'd'))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function shortInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || '??';
}

export function emptyDistanceBand(): DistanceBand {
  return {
    id: `band-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    fromKm: 0,
    toKm: 5,
    priceMinor: 15000,
  };
}

export function fileToDataUrl(file: File, maxBytes = 2 * 1024 * 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > maxBytes) {
      reject(new Error(`Ảnh vượt quá ${Math.round(maxBytes / 1024)} KB.`));
      return;
    }
    if (!file.type.startsWith('image/')) {
      reject(new Error('Vui lòng chọn tệp ảnh PNG/JPG/WEBP.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh.'));
    reader.readAsDataURL(file);
  });
}

export async function loadFoodMarkets(): Promise<AdminMarketOption[]> {
  try {
    const options = await loadMarketOptions();
    if (options.length) return options;
  } catch {
    /* fall through */
  }
  return loadMarkets();
}

/* ─── Category CRUD (menu_categories: id, restaurant_id, name, sort_order) ─── */

const MENU_CATEGORY_SELECT = 'id, restaurant_id, name, sort_order';

type MenuCategoryRow = {
  id: string;
  restaurant_id: string;
  name: string;
  sort_order: number;
};

function menuCategoryToAdmin(row: MenuCategoryRow): AdminFoodCategory {
  const now = '1970-01-01T00:00:00.000Z';
  return {
    id: row.id,
    name: row.name,
    slug: slugifyVi(row.name),
    // description / isActive / image are Admin UI-only — not in menu_categories
    description: '',
    isActive: true,
    imageDataUrl: null,
    createdAt: now,
    updatedAt: now,
  };
}

async function resolveRestaurantIdForCategory(): Promise<string> {
  const { data, error } = await getSupabase()
    .from('restaurants')
    .select('id')
    .order('name', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Không tìm quán để gắn danh mục: ${error.message}`);
  if (!data?.id) {
    throw new Error('Cần có ít nhất một quán ăn trước khi tạo danh mục món.');
  }
  return String(data.id);
}

export async function loadFoodCategories(): Promise<AdminFoodCategory[]> {
  if (isSupabaseMockMode()) {
    return [...categoryStore].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }

  const { data, error } = await getSupabase()
    .from('menu_categories')
    .select(MENU_CATEGORY_SELECT)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });
  if (error) throw new Error(`Không tải danh mục món: ${error.message}`);
  return ((data as MenuCategoryRow[] | null) ?? [])
    .map(menuCategoryToAdmin)
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}

export async function getFoodCategory(id: string): Promise<AdminFoodCategory | null> {
  if (isSupabaseMockMode()) {
    return categoryStore.find((c) => c.id === id) ?? null;
  }

  const { data, error } = await getSupabase()
    .from('menu_categories')
    .select(MENU_CATEGORY_SELECT)
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(`Không tải danh mục món: ${error.message}`);
  if (!data) return null;
  const mapped = menuCategoryToAdmin(data as MenuCategoryRow);
  // Preserve UI-only fields from the in-memory seed mirror when editing the same id is unlikely;
  // form may still show empty description / always-active for live rows.
  return mapped;
}

export async function saveFoodCategory(
  input: FoodCategoryInput,
  editId?: string | null,
): Promise<AdminFoodCategory> {
  const name = input.name.trim();
  if (!name) throw new Error('Vui lòng nhập tên danh mục.');
  const slug = slugifyVi(name);
  if (!slug) throw new Error('Không tạo được đường dẫn tĩnh từ tên danh mục.');

  assertMockWritable();

  if (!isSupabaseMockMode()) {
    const sb = getSupabase();

    if (editId) {
      if (!isUuid(editId)) throw new Error('Không tìm thấy danh mục.');
      const { data, error } = await sb
        .from('menu_categories')
        .update({ name })
        .eq('id', editId)
        .select(MENU_CATEGORY_SELECT)
        .maybeSingle();
      if (error) throw new Error(`Không cập nhật danh mục: ${error.message}`);
      if (!data) throw new Error('Không tìm thấy danh mục.');
      const mapped = menuCategoryToAdmin(data as MenuCategoryRow);
      mapped.description = input.description.trim();
      mapped.isActive = input.isActive;
      mapped.imageDataUrl = input.imageDataUrl;
      mapped.slug = slug;
      return mapped;
    }

    const restaurantId = await resolveRestaurantIdForCategory();
    const { data: maxRow } = await sb
      .from('menu_categories')
      .select('sort_order')
      .eq('restaurant_id', restaurantId)
      .order('sort_order', { ascending: false })
      .limit(1)
      .maybeSingle();
    const sortOrder = (Number(maxRow?.sort_order) || 0) + 1;

    const { data, error } = await sb
      .from('menu_categories')
      .insert({ restaurant_id: restaurantId, name, sort_order: sortOrder })
      .select(MENU_CATEGORY_SELECT)
      .maybeSingle();
    if (error) throw new Error(`Không tạo danh mục: ${error.message}`);
    if (!data) throw new Error('Không tạo được danh mục.');
    const mapped = menuCategoryToAdmin(data as MenuCategoryRow);
    mapped.description = input.description.trim();
    mapped.isActive = input.isActive;
    mapped.imageDataUrl = input.imageDataUrl;
    mapped.slug = slug;
    return mapped;
  }

  const dup = categoryStore.find((c) => c.slug === slug && c.id !== editId);
  if (dup) throw new Error('Đường dẫn tĩnh đã tồn tại. Vui lòng chọn tên khác.');

  const now = new Date().toISOString();

  if (editId) {
    const idx = categoryStore.findIndex((c) => c.id === editId);
    if (idx < 0) throw new Error('Không tìm thấy danh mục.');
    const next: AdminFoodCategory = {
      ...categoryStore[idx]!,
      name,
      slug,
      description: input.description.trim(),
      isActive: input.isActive,
      imageDataUrl: input.imageDataUrl,
      updatedAt: now,
    };
    categoryStore[idx] = next;
    return next;
  }

  const row: AdminFoodCategory = {
    id: `cat-${Date.now()}`,
    name,
    slug,
    description: input.description.trim(),
    isActive: input.isActive,
    imageDataUrl: input.imageDataUrl,
    createdAt: now,
    updatedAt: now,
  };
  categoryStore = [...categoryStore, row];
  return row;
}

export async function setFoodCategoryActive(id: string, isActive: boolean): Promise<void> {
  assertMockWritable();
  if (!isSupabaseMockMode()) {
    // menu_categories has no is_active column — soft status is Admin UI-only.
    if (!isUuid(id)) throw new Error('Không tìm thấy danh mục.');
    const { data, error } = await getSupabase()
      .from('menu_categories')
      .select('id')
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(`Không cập nhật trạng thái danh mục: ${error.message}`);
    if (!data) throw new Error('Không tìm thấy danh mục.');
    void isActive;
    return;
  }
  const idx = categoryStore.findIndex((c) => c.id === id);
  if (idx < 0) throw new Error('Không tìm thấy danh mục.');
  categoryStore[idx] = { ...categoryStore[idx]!, isActive, updatedAt: new Date().toISOString() };
}

export async function deleteFoodCategory(id: string): Promise<void> {
  assertMockWritable();
  if (!isSupabaseMockMode()) {
    if (!isUuid(id)) throw new Error('Không tìm thấy danh mục.');
    const { error } = await getSupabase().from('menu_categories').delete().eq('id', id);
    if (error) throw new Error(`Không xóa danh mục: ${error.message}`);
    return;
  }
  categoryStore = categoryStore.filter((c) => c.id !== id);
}

/* ─── Food region CRUD ─── */

export async function loadFoodRegions(): Promise<AdminFoodRegion[]> {
  if (!isSupabaseMockMode()) {
    const zones = await loadRegions();
    const seedIds = new Set(FOOD_REGION_SEED.map((r) => r.id));
    const local = readFoodRegions().filter((r) => !seedIds.has(r.id));
    const captions = new Map(local.map((r) => [r.id, r.caption]));
    const fromDb = zones.map((z) =>
      regionToFoodRegion(
        z,
        captions.get(z.id) ?? local.find((r) => r.name === z.name)?.caption ?? '',
      ),
    );
    const dbIds = new Set(fromDb.map((r) => r.id));
    const dbNames = new Set(fromDb.map((r) => r.name.toLowerCase()));
    const localOnly = local.filter(
      (r) => !dbIds.has(r.id) && !dbNames.has(r.name.toLowerCase()),
    );
    return [...fromDb, ...localOnly].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }
  return readFoodRegions().sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}

export async function getFoodRegion(id: string): Promise<AdminFoodRegion | null> {
  const all = await loadFoodRegions();
  return all.find((r) => r.id === id) ?? null;
}

export async function saveFoodRegion(
  input: FoodRegionInput,
  editId?: string | null,
): Promise<AdminFoodRegion> {
  const name = input.name.trim();
  if (!name) throw new Error('Vui lòng nhập tên khu vực.');
  if (!input.marketId) throw new Error('Vui lòng chọn thị trường.');
  if (input.polygon.length > 0 && input.polygon.length < 3) {
    throw new Error('Đa giác ranh giới cần tối thiểu 3 điểm.');
  }

  assertMockWritable();
  const markets = await loadFoodMarkets();
  const market = markets.find((m) => m.id === input.marketId);
  const now = new Date().toISOString();
  const polygon =
    input.polygon.length >= 3
      ? input.polygon.map((p) => ({ lat: p.lat, lng: p.lng }))
      : rect({ lat: 10.7769, lng: 106.7009 });

  if (!isSupabaseMockMode()) {
    const saved = await saveRegion(
      {
        name,
        marketId: input.marketId,
        distanceUnit: input.distanceUnit,
        timezone: input.timezone,
        isActive: input.isActive,
        taxPercent: 0,
        polygon,
      },
      editId && isUuid(editId) ? editId : null,
    );
    const row = regionToFoodRegion(saved, input.caption.trim());
    const store = readFoodRegions().filter(
      (r) => r.id !== editId && r.id !== row.id && r.name.toLowerCase() !== name.toLowerCase(),
    );
    writeFoodRegions([...store, row]);
    syncDeliveryRegionNames();
    return row;
  }

  const store = readFoodRegions();

  if (editId) {
    const idx = store.findIndex((r) => r.id === editId);
    if (idx < 0) throw new Error('Không tìm thấy khu vực.');
    const prev = store[idx]!;
    const next: AdminFoodRegion = {
      ...prev,
      name,
      caption: input.caption.trim(),
      marketId: input.marketId,
      marketName: market?.label.split(' · ')[0] ?? market?.countryLabel ?? prev.marketName,
      currencyCode: market?.currencyCode ?? prev.currencyCode,
      distanceUnit: input.distanceUnit,
      timezone: input.timezone,
      isActive: input.isActive,
      polygon,
      updatedAt: now,
    };
    const updated = [...store];
    updated[idx] = next;
    writeFoodRegions(updated);
    syncDeliveryRegionNames();
    return next;
  }

  const row: AdminFoodRegion = {
    id: `fr-${Date.now()}`,
    name,
    caption: input.caption.trim(),
    marketId: input.marketId,
    marketName: market?.label.split(' · ')[0] ?? market?.countryLabel ?? '—',
    currencyCode: market?.currencyCode ?? 'VND',
    distanceUnit: input.distanceUnit,
    timezone: input.timezone,
    isActive: input.isActive,
    restaurantCount: 0,
    polygon,
    createdAt: now,
    updatedAt: now,
  };
  writeFoodRegions([...store, row]);
  return row;
}

export async function setFoodRegionActive(id: string, isActive: boolean): Promise<void> {
  assertMockWritable();
  if (!isSupabaseMockMode()) {
    await setRegionActive(id, isActive);
    const store = readFoodRegions();
    const idx = store.findIndex((r) => r.id === id);
    if (idx >= 0) {
      const updated = [...store];
      updated[idx] = { ...updated[idx]!, isActive, updatedAt: new Date().toISOString() };
      writeFoodRegions(updated);
    }
    return;
  }
  const store = readFoodRegions();
  const idx = store.findIndex((r) => r.id === id);
  if (idx < 0) throw new Error('Không tìm thấy khu vực.');
  const updated = [...store];
  updated[idx] = {
    ...updated[idx]!,
    isActive,
    updatedAt: new Date().toISOString(),
  };
  writeFoodRegions(updated);
}

export async function deleteFoodRegion(id: string): Promise<void> {
  assertMockWritable();
  if (!isSupabaseMockMode()) {
    await deleteRegion(id);
  }
  const store = readFoodRegions().filter((r) => r.id !== id);
  writeFoodRegions(store);
  deliveryStore = deliveryStore.map((d) => {
    const regionIds = d.regionIds.filter((rid) => rid !== id);
    return {
      ...d,
      regionIds,
      regionNames: regionIds.map(
        (rid) => store.find((r) => r.id === rid)?.name ?? rid,
      ),
    };
  });
}

function syncDeliveryRegionNames() {
  const store = readFoodRegions();
  deliveryStore = deliveryStore.map((d) => ({
    ...d,
    regionNames: d.regionIds.map(
      (rid) => store.find((r) => r.id === rid)?.name ?? rid,
    ),
  }));
}

/* ─── Delivery type CRUD ─── */

const DELIVERY_TYPE_SELECT =
  'id, code, name, description, is_active, sort_order, image_url, config, created_at, updated_at';

type DeliveryConfig = {
  regionIds?: string[];
  regionNames?: string[];
  taxPercent?: number;
  platformFeeMinor?: number;
  minOrderMinor?: number;
  minOrderFeeMinor?: number;
  commissionType?: CommissionType;
  commissionValue?: number;
  bands?: DistanceBand[];
};

type DeliveryTypeRow = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  is_active: boolean;
  sort_order: number;
  image_url: string | null;
  config?: DeliveryConfig | null;
  created_at: string;
  updated_at: string;
};

function deliveryRowToAdmin(row: DeliveryTypeRow): AdminDeliveryType {
  const cfg = (row.config && typeof row.config === 'object' ? row.config : {}) as DeliveryConfig;
  const bands =
    Array.isArray(cfg.bands) && cfg.bands.length > 0
      ? cfg.bands.map((b, i) => ({
          id: b.id || `band-${i}`,
          fromKm: Number(b.fromKm) || 0,
          toKm: Number(b.toKm) || 0,
          priceMinor: Number(b.priceMinor) || 0,
        }))
      : [emptyDistanceBand()];
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    regionIds: Array.isArray(cfg.regionIds) ? cfg.regionIds.map(String) : [],
    regionNames: Array.isArray(cfg.regionNames) ? cfg.regionNames.map(String) : [],
    taxPercent: Number(cfg.taxPercent) || 0,
    platformFeeMinor: Number(cfg.platformFeeMinor) || 0,
    minOrderMinor: Number(cfg.minOrderMinor) || 0,
    minOrderFeeMinor: Number(cfg.minOrderFeeMinor) || 0,
    commissionType: cfg.commissionType === 'fixed' ? 'fixed' : 'percent',
    commissionValue: Number(cfg.commissionValue) || 0,
    isActive: Boolean(row.is_active),
    imageDataUrl: row.image_url ? String(row.image_url) : null,
    bands,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function buildDeliveryConfig(
  input: DeliveryTypeInput,
  regionNames: string[],
  bands: DistanceBand[],
): DeliveryConfig {
  return {
    regionIds: [...input.regionIds],
    regionNames,
    taxPercent: input.taxPercent,
    platformFeeMinor: input.platformFeeMinor,
    minOrderMinor: input.minOrderMinor,
    minOrderFeeMinor: input.minOrderFeeMinor,
    commissionType: input.commissionType,
    commissionValue: input.commissionValue,
    bands,
  };
}

export async function loadDeliveryTypes(): Promise<AdminDeliveryType[]> {
  if (isSupabaseMockMode()) {
    return [...deliveryStore].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }

  const { data, error } = await getSupabase()
    .from('food_delivery_types')
    .select(DELIVERY_TYPE_SELECT)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });
  if (error) throw new Error(`Không tải loại hình giao đồ ăn: ${error.message}`);
  return ((data ?? []) as DeliveryTypeRow[]).map(deliveryRowToAdmin);
}

export async function getDeliveryType(id: string): Promise<AdminDeliveryType | null> {
  if (isSupabaseMockMode()) {
    return deliveryStore.find((d) => d.id === id) ?? null;
  }

  const { data, error } = await getSupabase()
    .from('food_delivery_types')
    .select(DELIVERY_TYPE_SELECT)
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(`Không tải loại hình giao đồ ăn: ${error.message}`);
  if (!data) return null;
  return deliveryRowToAdmin(data as DeliveryTypeRow);
}

export async function saveDeliveryType(
  input: DeliveryTypeInput,
  editId?: string | null,
): Promise<AdminDeliveryType> {
  const name = input.name.trim();
  if (!name) throw new Error('Vui lòng nhập tên dịch vụ.');
  const mockMode = isSupabaseMockMode();
  if (mockMode) {
    if (!input.regionIds.length) throw new Error('Vui lòng chọn ít nhất một khu vực áp dụng.');
    if (input.bands.length === 0) {
      throw new Error('Vui lòng thêm ít nhất một khung giá theo khoảng cách.');
    }
    for (const b of input.bands) {
      if (b.toKm <= b.fromKm) {
        throw new Error('Trong mỗi khung giá, «Đến (KM)» phải lớn hơn «Từ (KM)».');
      }
    }
  }

  assertMockWritable();
  const now = new Date().toISOString();
  const foodRegions = mockMode
    ? readFoodRegions()
    : await loadFoodRegions().catch(() => [] as AdminFoodRegion[]);
  const regionNames = input.regionIds.map(
    (rid) => foodRegions.find((r) => r.id === rid)?.name ?? rid,
  );
  const bands: DistanceBand[] = input.bands.map((b, i) => ({
    id: `band-${Date.now()}-${i}`,
    fromKm: b.fromKm,
    toKm: b.toKm,
    priceMinor: b.priceMinor,
  }));

  if (mockMode) {
    if (editId) {
      const idx = deliveryStore.findIndex((d) => d.id === editId);
      if (idx < 0) throw new Error('Không tìm thấy loại hình giao đồ ăn.');
      const next: AdminDeliveryType = {
        ...deliveryStore[idx]!,
        name,
        regionIds: [...input.regionIds],
        regionNames,
        taxPercent: input.taxPercent,
        platformFeeMinor: input.platformFeeMinor,
        minOrderMinor: input.minOrderMinor,
        minOrderFeeMinor: input.minOrderFeeMinor,
        commissionType: input.commissionType,
        commissionValue: input.commissionValue,
        isActive: input.isActive,
        imageDataUrl: input.imageDataUrl,
        bands,
        updatedAt: now,
      };
      deliveryStore[idx] = next;
      return next;
    }

    const row: AdminDeliveryType = {
      id: `dt-${Date.now()}`,
      name,
      regionIds: [...input.regionIds],
      regionNames,
      taxPercent: input.taxPercent,
      platformFeeMinor: input.platformFeeMinor,
      minOrderMinor: input.minOrderMinor,
      minOrderFeeMinor: input.minOrderFeeMinor,
      commissionType: input.commissionType,
      commissionValue: input.commissionValue,
      isActive: input.isActive,
      imageDataUrl: input.imageDataUrl,
      bands,
      createdAt: now,
      updatedAt: now,
    };
    deliveryStore = [...deliveryStore, row];
    return row;
  }

  if (!input.regionIds.length) throw new Error('Vui lòng chọn ít nhất một khu vực áp dụng.');
  if (input.bands.length === 0) {
    throw new Error('Vui lòng thêm ít nhất một khung giá theo khoảng cách.');
  }
  for (const b of input.bands) {
    if (b.toKm <= b.fromKm) {
      throw new Error('Trong mỗi khung giá, «Đến (KM)» phải lớn hơn «Từ (KM)».');
    }
  }

  const code = slugifyVi(name) || `delivery-${Date.now()}`;
  const description =
    regionNames.length > 0 ? `Khu vực: ${regionNames.join(', ')}` : '';
  const config = JSON.parse(JSON.stringify(buildDeliveryConfig(input, regionNames, bands))) as Json;
  const payload = {
    code,
    name,
    description,
    is_active: Boolean(input.isActive),
    image_url: input.imageDataUrl,
    config,
  };

  if (editId) {
    const { data, error } = await getSupabase()
      .from('food_delivery_types')
      .update(payload)
      .eq('id', editId)
      .select(DELIVERY_TYPE_SELECT)
      .maybeSingle();
    if (error) throw new Error(`Không cập nhật loại hình giao đồ ăn: ${error.message}`);
    if (!data) throw new Error('Không tìm thấy loại hình giao đồ ăn.');
    return deliveryRowToAdmin(data as DeliveryTypeRow);
  }

  const { data: existing } = await getSupabase()
    .from('food_delivery_types')
    .select('sort_order')
    .order('sort_order', { ascending: false })
    .limit(1)
    .maybeSingle();
  const sortOrder = Number((existing as { sort_order?: number } | null)?.sort_order ?? -1) + 1;

  const { data, error } = await getSupabase()
    .from('food_delivery_types')
    .insert({ ...payload, sort_order: sortOrder })
    .select(DELIVERY_TYPE_SELECT)
    .maybeSingle();
  if (error) throw new Error(`Không tạo loại hình giao đồ ăn: ${error.message}`);
  if (!data) throw new Error('Không tạo được loại hình giao đồ ăn.');
  return deliveryRowToAdmin(data as DeliveryTypeRow);
}

export async function setDeliveryTypeActive(id: string, isActive: boolean): Promise<void> {
  assertMockWritable();

  if (isSupabaseMockMode()) {
    const idx = deliveryStore.findIndex((d) => d.id === id);
    if (idx < 0) throw new Error('Không tìm thấy loại hình giao đồ ăn.');
    deliveryStore[idx] = { ...deliveryStore[idx]!, isActive, updatedAt: new Date().toISOString() };
    return;
  }

  const { error } = await getSupabase()
    .from('food_delivery_types')
    .update({ is_active: isActive })
    .eq('id', id);
  if (error) throw new Error(`Không cập nhật trạng thái: ${error.message}`);
}

export async function deleteDeliveryType(id: string): Promise<void> {
  assertMockWritable();

  if (isSupabaseMockMode()) {
    deliveryStore = deliveryStore.filter((d) => d.id !== id);
    return;
  }

  const { error } = await getSupabase().from('food_delivery_types').delete().eq('id', id);
  if (error) throw new Error(`Không xóa loại hình giao đồ ăn: ${error.message}`);
}

/** Base fare shown in list = first band price (or platform fee fallback). */
export function deliveryBaseFare(d: AdminDeliveryType): number {
  return d.bands[0]?.priceMinor ?? d.platformFeeMinor;
}

export function formatCommission(d: AdminDeliveryType): string {
  if (d.commissionType === 'percent') return `${d.commissionValue}%`;
  return new Intl.NumberFormat('vi-VN').format(d.commissionValue);
}

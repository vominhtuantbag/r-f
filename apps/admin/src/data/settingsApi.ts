import { assertAdminWritable } from '../lib/adminWriteGate';
import { createAdminModuleStore, cloneJson } from '../lib/adminModuleStore';
import { canUseAppSettings, fetchAppSetting, upsertAppSetting } from './appSettingsRepo';

function delay(ms = 160): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/* ── Brand ── */

export interface BrandSettings {
  brandName: string;
  primaryColor: string;
  logoDataUrl: string | null;
  faviconDataUrl: string | null;
  supportPhone: string;
  supportEmail: string;
  adminTheme: string;
}

const ADMIN_THEMES = [
  '#334155',
  '#b91c1c',
  '#92400e',
  '#1b4d3e',
  '#1d4ed8',
  '#7c3aed',
  '#c026d3',
  '#db2777',
] as const;

export const ADMIN_THEME_SWATCHES = [...ADMIN_THEMES];

const brandSeed: BrandSettings = {
  brandName: 'Hỏa Tiễn',
  primaryColor: '#1b4d3e',
  logoDataUrl: null,
  faviconDataUrl: null,
  supportPhone: '1900 0000',
  supportEmail: 'hotro@hoatien.vn',
  adminTheme: '#1b4d3e',
};

const brandModule = createAdminModuleStore({
  key: 'settings-brand',
  seed: brandSeed,
  clone: cloneJson,
});

function mapBrandingRow(raw: Record<string, unknown> | null): BrandSettings {
  const base = brandModule.load();
  if (!raw) return base;
  return {
    brandName: String(raw.brandName ?? raw.name ?? base.brandName),
    primaryColor: String(raw.primaryColor ?? raw.primary ?? base.primaryColor),
    logoDataUrl: (raw.logoDataUrl as string | null | undefined) ?? base.logoDataUrl,
    faviconDataUrl: (raw.faviconDataUrl as string | null | undefined) ?? base.faviconDataUrl,
    supportPhone: String(raw.supportPhone ?? base.supportPhone),
    supportEmail: String(raw.supportEmail ?? base.supportEmail),
    adminTheme: String(raw.adminTheme ?? raw.primaryColor ?? raw.primary ?? base.adminTheme),
  };
}

export async function loadBrandSettings(): Promise<BrandSettings> {
  await delay();
  if (canUseAppSettings()) {
    try {
      const row = await fetchAppSetting<Record<string, unknown>>('branding');
      return mapBrandingRow(row);
    } catch (e) {
      throw e instanceof Error ? e : new Error('Không tải được thương hiệu từ Supabase');
    }
  }
  return brandModule.load();
}

export async function saveBrandSettings(input: BrandSettings): Promise<void> {
  await delay(220);
  assertAdminWritable('lưu thương hiệu');
  if (!input.brandName.trim()) throw new Error('Vui lòng nhập tên thương hiệu');
  const next = { ...input, brandName: input.brandName.trim() };
  if (canUseAppSettings()) {
    await upsertAppSetting('branding', {
      name: next.brandName,
      brandName: next.brandName,
      primary: next.primaryColor,
      primaryColor: next.primaryColor,
      logoDataUrl: next.logoDataUrl,
      faviconDataUrl: next.faviconDataUrl,
      supportPhone: next.supportPhone,
      supportEmail: next.supportEmail,
      adminTheme: next.adminTheme,
    });
    return;
  }
  brandModule.save(next);
}

/* ── Localisation ── */

export type TextDirection = 'ltr' | 'rtl';

export interface LanguageRow {
  id: string;
  code: string;
  nameEn: string;
  nativeName: string;
  direction: TextDirection;
  websitePct: number;
  status: 'default' | 'active' | 'off';
}

export interface LocalisationSettings {
  timeZone: string;
  allowAppLanguageChoice: boolean;
  languages: LanguageRow[];
}

const localisationSeed: LocalisationSettings = {
  timeZone: 'Asia/Ho_Chi_Minh',
  allowAppLanguageChoice: true,
  languages: [
    {
      id: 'vi',
      code: 'vi',
      nameEn: 'Vietnamese',
      nativeName: 'Tiếng Việt',
      direction: 'ltr',
      websitePct: 100,
      status: 'default',
    },
    {
      id: 'en',
      code: 'en',
      nameEn: 'English',
      nativeName: 'English',
      direction: 'ltr',
      websitePct: 100,
      status: 'active',
    },
    {
      id: 'zh',
      code: 'zh',
      nameEn: 'Chinese',
      nativeName: '中文',
      direction: 'ltr',
      websitePct: 40,
      status: 'off',
    },
  ],
};

const localisationModule = createAdminModuleStore({
  key: 'settings-localisation',
  seed: localisationSeed,
  clone: cloneJson,
});

export const TIMEZONE_OPTIONS = [
  'Asia/Ho_Chi_Minh',
  'Asia/Bangkok',
  'Asia/Singapore',
  'Asia/Jakarta',
  'Asia/Tokyo',
  'UTC',
];

export async function loadLocalisationSettings(): Promise<LocalisationSettings> {
  await delay();
  if (canUseAppSettings()) {
    const [adminLoc, defaults] = await Promise.all([
      fetchAppSetting<LocalisationSettings>('admin_localisation'),
      fetchAppSetting<{ timezone?: string; locale?: string; currency?: string }>('defaults'),
    ]);
    if (adminLoc?.languages?.length) return cloneJson(adminLoc);
    const base = localisationModule.load();
    if (defaults?.timezone) base.timeZone = defaults.timezone;
    return base;
  }
  return localisationModule.load();
}

export async function saveLocalisationSettings(input: LocalisationSettings): Promise<void> {
  await delay(200);
  assertAdminWritable('lưu bản địa hóa');
  const next = {
    ...input,
    languages: input.languages.map((l) => ({ ...l })),
  };
  if (canUseAppSettings()) {
    await upsertAppSetting('admin_localisation', next);
    await upsertAppSetting('defaults', {
      locale: next.languages.find((l) => l.status === 'default')?.code ?? 'vi',
      currency: 'VND',
      timezone: next.timeZone,
    });
    return;
  }
  localisationModule.save(next);
}

/* ── Modules ── */

export interface ModulesSettings {
  rides: boolean;
  parcels: boolean;
  intercity: boolean;
  food: boolean;
  subscriptions: boolean;
}

const modulesSeed: ModulesSettings = {
  rides: true,
  parcels: true,
  intercity: false,
  food: true,
  subscriptions: true,
};

const modulesModule = createAdminModuleStore({
  key: 'settings-modules',
  seed: modulesSeed,
  clone: cloneJson,
});

export async function loadModulesSettings(): Promise<ModulesSettings> {
  await delay();
  if (canUseAppSettings()) {
    const remote = await fetchAppSetting<Partial<ModulesSettings>>('modules');
    if (remote) return { ...modulesModule.load(), ...remote };
  }
  return modulesModule.load();
}

export async function saveModulesSettings(input: ModulesSettings): Promise<void> {
  await delay(180);
  assertAdminWritable('lưu module');
  if (canUseAppSettings()) {
    await upsertAppSetting('modules', { ...input });
    return;
  }
  modulesModule.save({ ...input });
}

/* ── Rides ── */

export type RidePricingMode = 'fixed' | 'bidding';

export interface RidesSettings {
  pricingMode: RidePricingMode;
  searchTimeMinutes: number;
  startRadiusKm: number;
  radiusIncreaseKm: number;
  requireStartCode: boolean;
}

const ridesSeed: RidesSettings = {
  pricingMode: 'fixed',
  searchTimeMinutes: 5,
  startRadiusKm: 20,
  radiusIncreaseKm: 1,
  requireStartCode: false,
};

const ridesModule = createAdminModuleStore({
  key: 'settings-rides',
  seed: ridesSeed,
  clone: cloneJson,
});

export async function loadRidesSettings(): Promise<RidesSettings> {
  await delay();
  if (canUseAppSettings()) {
    const remote = await fetchAppSetting<Partial<RidesSettings>>('rides_settings');
    if (remote) return { ...ridesModule.load(), ...remote };
  }
  return ridesModule.load();
}

export async function saveRidesSettings(input: RidesSettings): Promise<void> {
  await delay(200);
  assertAdminWritable('lưu cài đặt đặt xe');
  if (canUseAppSettings()) {
    await upsertAppSetting('rides_settings', { ...input });
    return;
  }
  ridesModule.save({ ...input });
}

/* ── Parcels ── */

export type ParcelProofType = 'pin' | 'signature' | 'photo';

export interface ParcelsSettings {
  sizeDocument: number;
  sizeSmall: number;
  sizeMedium: number;
  sizeLarge: number;
  sizeXl: number;
  defaultProof: ParcelProofType;
  requireProof: boolean;
  requirePickupPhoto: boolean;
  allowCod: boolean;
  codFeePercent: number;
  codMaxAmount: number;
  offerInsurance: boolean;
  insurancePremiumPercent: number;
  insuranceMaxValue: number;
  maxWeightKg: number;
  deliveryAttempts: number;
  returnFeePercent: number;
  freeWaitingMinutes: number;
  maxDropoffs: number;
  allowMultipleDropoffs: boolean;
  prohibitedItems: string;
}

const parcelsSeed: ParcelsSettings = {
  sizeDocument: 0.85,
  sizeSmall: 1,
  sizeMedium: 1.25,
  sizeLarge: 1.6,
  sizeXl: 2.2,
  defaultProof: 'pin',
  requireProof: true,
  requirePickupPhoto: true,
  allowCod: false,
  codFeePercent: 1,
  codMaxAmount: 5_000_000,
  offerInsurance: false,
  insurancePremiumPercent: 2,
  insuranceMaxValue: 10_000_000,
  maxWeightKg: 150,
  deliveryAttempts: 2,
  returnFeePercent: 50,
  freeWaitingMinutes: 5,
  maxDropoffs: 3,
  allowMultipleDropoffs: true,
  prohibitedItems:
    'Tiền mặt, séc và thẻ ngân hàng. Vũ khí, đạn dược và chất nổ. Chất dễ cháy, chất độc và hàng nguy hiểm. Động vật sống, thực phẩm dễ hỏng không đóng gói đúng quy cách.',
};

const parcelsModule = createAdminModuleStore({
  key: 'settings-parcels',
  seed: parcelsSeed,
  clone: cloneJson,
});

export const PARCEL_PROOF_LABELS: Record<ParcelProofType, string> = {
  pin: 'Mã PIN người nhận',
  signature: 'Chữ ký người nhận',
  photo: 'Ảnh giao hàng',
};

export async function loadParcelsSettings(): Promise<ParcelsSettings> {
  await delay();
  if (canUseAppSettings()) {
    const remote = await fetchAppSetting<Partial<ParcelsSettings>>('parcels_settings');
    if (remote) return { ...parcelsModule.load(), ...remote };
  }
  return parcelsModule.load();
}

export async function saveParcelsSettings(input: ParcelsSettings): Promise<void> {
  await delay(220);
  assertAdminWritable('lưu cài đặt giao hàng');
  if (canUseAppSettings()) {
    await upsertAppSetting('parcels_settings', { ...input });
    return;
  }
  parcelsModule.save({ ...input });
}

/* ── Surge ── */

export interface SurgeThreshold {
  id: string;
  ratio: number;
  multiplier: number;
}

export interface PeakWindow {
  id: string;
  label: string;
  dayFrom: number;
  dayTo: number;
  timeFrom: string;
  timeTo: string;
  multiplier: number;
}

export interface SurgeSettings {
  demandEnabled: boolean;
  minMultiplier: number;
  maxMultiplier: number;
  radiusStepExtra: number;
  thresholds: SurgeThreshold[];
  peakEnabled: boolean;
  peaks: PeakWindow[];
}

const surgeSeed: SurgeSettings = {
  demandEnabled: false,
  minMultiplier: 1,
  maxMultiplier: 2,
  radiusStepExtra: 0.1,
  thresholds: [],
  peakEnabled: false,
  peaks: [],
};

const surgeModule = createAdminModuleStore({
  key: 'settings-surge',
  seed: surgeSeed,
  clone: cloneJson,
});

export async function loadSurgeSettings(): Promise<SurgeSettings> {
  await delay();
  if (canUseAppSettings()) {
    const remote = await fetchAppSetting<Partial<SurgeSettings>>('surge_settings');
    if (remote) {
      const base = surgeModule.load();
      return {
        ...base,
        ...remote,
        thresholds: remote.thresholds?.map((t) => ({ ...t })) ?? base.thresholds,
        peaks: remote.peaks?.map((p) => ({ ...p })) ?? base.peaks,
      };
    }
  }
  return surgeModule.load();
}

export async function saveSurgeSettings(input: SurgeSettings): Promise<void> {
  await delay(220);
  assertAdminWritable('lưu cài đặt tăng giá');
  if (input.minMultiplier > input.maxMultiplier) {
    throw new Error('Hệ số tối thiểu không được lớn hơn hệ số tối đa');
  }
  const next = {
    ...input,
    thresholds: input.thresholds.map((t) => ({ ...t })),
    peaks: input.peaks.map((p) => ({ ...p })),
  };
  if (canUseAppSettings()) {
    await upsertAppSetting('surge_settings', next);
    return;
  }
  surgeModule.save(next);
}

/* ── Food delivery ── */

export interface FoodDeliverySettings {
  autoAssignDriver: boolean;
  maxPrepMinutes: number;
  freeDeliveryMinOrderMinor: number;
  defaultDeliveryFeeMinor: number;
  requirePickupPhoto: boolean;
  allowScheduledOrders: boolean;
}

const foodDeliverySeed: FoodDeliverySettings = {
  autoAssignDriver: true,
  maxPrepMinutes: 45,
  freeDeliveryMinOrderMinor: 150_000,
  defaultDeliveryFeeMinor: 15_000,
  requirePickupPhoto: true,
  allowScheduledOrders: false,
};

const foodDeliveryModule = createAdminModuleStore({
  key: 'settings-food-delivery',
  seed: foodDeliverySeed,
  clone: cloneJson,
});

export async function loadFoodDeliverySettings(): Promise<FoodDeliverySettings> {
  await delay();
  if (canUseAppSettings()) {
    const remote = await fetchAppSetting<Partial<FoodDeliverySettings>>('food_delivery_settings');
    if (remote) return { ...foodDeliveryModule.load(), ...remote };
  }
  return foodDeliveryModule.load();
}

export async function saveFoodDeliverySettings(input: FoodDeliverySettings): Promise<void> {
  await delay(200);
  assertAdminWritable('lưu cài đặt giao đồ ăn');
  if (input.maxPrepMinutes < 5) {
    throw new Error('Thời gian chuẩn bị tối thiểu là 5 phút');
  }
  const next = { ...input };
  if (canUseAppSettings()) {
    await upsertAppSetting('food_delivery_settings', next);
    return;
  }
  foodDeliveryModule.save(next);
}

export function readImageAsDataUrl(file: File, maxMb = 2): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > maxMb * 1024 * 1024) {
      reject(new Error(`Tệp tối đa ${maxMb}MB`));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Không đọc được tệp'));
    reader.readAsDataURL(file);
  });
}

export const WEEKDAY_LABELS = [
  'Chủ nhật',
  'Thứ hai',
  'Thứ ba',
  'Thứ tư',
  'Thứ năm',
  'Thứ sáu',
  'Thứ bảy',
];

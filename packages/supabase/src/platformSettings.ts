import type { Json } from './database.types';
import { getSupabase, isSupabaseMockMode } from './client';

export type MapProvider = 'osm' | 'google';

export interface PlatformModules {
  rides: boolean;
  parcels: boolean;
  intercity: boolean;
  food: boolean;
  subscriptions: boolean;
}

export interface PlatformIntegrations {
  mapProvider: MapProvider;
}

export interface PlatformBranding {
  name: string;
  brandName?: string;
  primary: string;
  primaryColor?: string;
  secondary?: string;
  supportPhone?: string;
  supportEmail?: string;
  logoDataUrl?: string | null;
}

export interface WebsiteFaqRow {
  id: string;
  question: string;
  answer: string;
  sortOrder: number;
  isActive: boolean;
  updatedAt?: string;
}

export interface LandingContentPayload {
  bannerTitle: string;
  bannerSubtitle: string;
  rideTitle?: string;
  rideDescription?: string;
  foodTitle?: string;
  foodDescription?: string;
  footerAbout?: string;
  footerCopyright?: string;
  faqTeaserTitle?: string;
  faqTeaserBody?: string;
  socialFacebook?: string;
  socialZalo?: string;
  socialYoutube?: string;
  [key: string]: unknown;
}

export interface CmsPageRow {
  id: string;
  slug: string;
  title: string;
  bodyMarkdown: string;
  locale: string;
  isPublished: boolean;
  updatedAt: string;
}

export interface PlatformConfig {
  branding: PlatformBranding;
  modules: PlatformModules;
  integrations: PlatformIntegrations;
  landing: LandingContentPayload | null;
  faqs: WebsiteFaqRow[];
}

const DEFAULT_MODULES: PlatformModules = {
  rides: true,
  parcels: true,
  intercity: false,
  food: true,
  subscriptions: true,
};

const DEFAULT_INTEGRATIONS: PlatformIntegrations = {
  mapProvider: 'osm',
};

const DEFAULT_BRANDING: PlatformBranding = {
  name: 'Hỏa Tiễn',
  primary: '#1b4d3e',
  secondary: '#2d6a4f',
  supportPhone: '1900 0000',
  supportEmail: 'hotro@hoatien.vn',
};

async function readSetting<T>(key: string): Promise<T | null> {
  if (isSupabaseMockMode()) return null;
  const { data, error } = await getSupabase()
    .from('app_settings')
    .select('value')
    .eq('key', key)
    .maybeSingle();
  if (error || !data?.value) return null;
  return data.value as T;
}

export async function fetchAppSettingValue<T>(key: string): Promise<T | null> {
  return readSetting<T>(key);
}

export async function upsertAppSettingValue(key: string, value: unknown): Promise<void> {
  if (isSupabaseMockMode()) {
    throw new Error('Chế độ mock — không ghi app_settings.');
  }
  const { error } = await getSupabase()
    .from('app_settings')
    .upsert(
      {
        key,
        value: value as Json,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' },
    );
  if (error) throw new Error(`Không lưu «${key}»: ${error.message}`);
}

export async function loadPlatformBranding(): Promise<PlatformBranding> {
  const raw = await readSetting<Record<string, unknown>>('branding');
  if (!raw) return { ...DEFAULT_BRANDING };
  return {
    name: String(raw.brandName ?? raw.name ?? DEFAULT_BRANDING.name),
    brandName: String(raw.brandName ?? raw.name ?? DEFAULT_BRANDING.name),
    primary: String(raw.primaryColor ?? raw.primary ?? DEFAULT_BRANDING.primary),
    primaryColor: String(raw.primaryColor ?? raw.primary ?? DEFAULT_BRANDING.primary),
    secondary: raw.secondary ? String(raw.secondary) : DEFAULT_BRANDING.secondary,
    supportPhone: raw.supportPhone ? String(raw.supportPhone) : DEFAULT_BRANDING.supportPhone,
    supportEmail: raw.supportEmail ? String(raw.supportEmail) : DEFAULT_BRANDING.supportEmail,
    logoDataUrl: (raw.logoDataUrl as string | null | undefined) ?? null,
  };
}

export async function loadPlatformModules(): Promise<PlatformModules> {
  const raw = await readSetting<Partial<PlatformModules>>('modules');
  return { ...DEFAULT_MODULES, ...(raw ?? {}) };
}

export async function loadPlatformIntegrations(): Promise<PlatformIntegrations> {
  const raw = await readSetting<Partial<PlatformIntegrations>>('integrations');
  const mapProvider = raw?.mapProvider === 'google' ? 'google' : 'osm';
  return { ...DEFAULT_INTEGRATIONS, ...raw, mapProvider };
}

export async function loadLandingContent(): Promise<LandingContentPayload | null> {
  return readSetting<LandingContentPayload>('landing_content');
}

export async function loadWebsiteFaqs(): Promise<WebsiteFaqRow[]> {
  const raw = await readSetting<WebsiteFaqRow[]>('website_faqs');
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((f) => f && f.isActive !== false)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
}

export async function loadPublishedCmsPages(): Promise<CmsPageRow[]> {
  if (isSupabaseMockMode()) return [];
  const { data, error } = await getSupabase()
    .from('cms_pages')
    .select('*')
    .eq('is_published', true)
    .eq('locale', 'vi')
    .order('slug');
  if (error) throw new Error(`Không tải trang CMS: ${error.message}`);
  return (data ?? []).map((r) => ({
    id: r.id,
    slug: r.slug,
    title: r.title,
    bodyMarkdown: r.body_markdown,
    locale: r.locale,
    isPublished: r.is_published,
    updatedAt: r.updated_at,
  }));
}

export async function loadPlatformConfig(): Promise<PlatformConfig> {
  const [branding, modules, integrations, landing, faqs] = await Promise.all([
    loadPlatformBranding(),
    loadPlatformModules(),
    loadPlatformIntegrations(),
    loadLandingContent(),
    loadWebsiteFaqs(),
  ]);
  return { branding, modules, integrations, landing, faqs };
}

export async function submitLandingLead(input: {
  name: string;
  email?: string;
  phone?: string;
  topic?: string;
  message: string;
}): Promise<void> {
  if (isSupabaseMockMode()) {
    throw new Error('Chế độ demo — không gửi được liên hệ thật. Bật Supabase live để thử.');
  }
  const name = input.name.trim();
  const message = input.message.trim();
  if (!name) throw new Error('Vui lòng nhập họ và tên');
  if (!message) throw new Error('Vui lòng nhập nội dung');
  const { error } = await getSupabase().from('landing_leads').insert({
    name,
    email: input.email?.trim() || null,
    phone: input.phone?.trim() || null,
    topic: input.topic?.trim() || 'general',
    message,
    status: 'new',
    source: 'landing',
  });
  if (error) throw new Error(`Không gửi được liên hệ: ${error.message}`);
}

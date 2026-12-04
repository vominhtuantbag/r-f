import { getSupabase } from '@ridefood/supabase';
import { assertAdminWritable } from '../lib/adminWriteGate';
import { canUseAppSettings, fetchAppSetting, upsertAppSetting } from './appSettingsRepo';

/* ─── Landing ─── */

export interface LandingFeature {
  id: string;
  title: string;
  description: string;
  imageDataUrl: string | null;
}

export interface LandingContent {
  bannerTitle: string;
  bannerSubtitle: string;
  bannerImageDataUrl: string | null;
  rideTitle: string;
  rideDescription: string;
  rideImageDataUrl: string | null;
  foodTitle: string;
  foodDescription: string;
  foodImageDataUrl: string | null;
  features: LandingFeature[];
  statTrips: string;
  statHappyCustomers: string;
  statPartners: string;
  statAvgMinutes: string;
  footerAbout: string;
  footerCopyright: string;
  socialFacebook: string;
  socialZalo: string;
  socialYoutube: string;
  faqTeaserTitle: string;
  faqTeaserBody: string;
}

const defaultLanding: LandingContent = {
  bannerTitle: 'Hỏa Tiễn: Gọi Xe & Đặt Đồ Ăn',
  bannerSubtitle:
    'Xe ôm / xe 2 bánh với lộ trình trực tiếp, cộng thêm hàng trăm quán ngon giao nhanh và ưu đãi mỗi ngày.',
  bannerImageDataUrl: null,
  rideTitle: 'Đặt xe',
  rideDescription: 'Gọi xe ôm hoặc xe 2 bánh nhanh chóng, giá minh bạch trước khi đặt.',
  rideImageDataUrl: null,
  foodTitle: 'Giao đồ ăn',
  foodDescription: 'Đặt món từ quán yêu thích, theo dõi giao hàng trực tiếp đến cửa.',
  foodImageDataUrl: null,
  features: [
    {
      id: 'f1',
      title: 'Giá rõ ràng',
      description: 'Xem giá trước khi xác nhận — không phụ phí ẩn.',
      imageDataUrl: null,
    },
    {
      id: 'f2',
      title: 'Theo dõi trực tiếp',
      description: 'Biết tài xế hoặc shipper đang ở đâu trên bản đồ.',
      imageDataUrl: null,
    },
    {
      id: 'f3',
      title: 'Thanh toán linh hoạt',
      description: 'Tiền mặt hoặc ví Hỏa Tiễn — chọn cách tiện nhất.',
      imageDataUrl: null,
    },
  ],
  statTrips: '1.2M+',
  statHappyCustomers: '98%',
  statPartners: '5.000+',
  statAvgMinutes: '15',
  footerAbout: 'Hỏa Tiễn — nền tảng gọi xe và giao đồ ăn tại Việt Nam.',
  footerCopyright: '© Hỏa Tiễn. Bảo lưu mọi quyền.',
  socialFacebook: 'https://facebook.com/',
  socialZalo: '',
  socialYoutube: '',
  faqTeaserTitle: 'Câu hỏi thường gặp',
  faqTeaserBody: 'Tìm nhanh câu trả lời về đặt xe, giao đồ ăn, thanh toán và hỗ trợ.',
};

let landingStore: LandingContent = structuredClone(defaultLanding);

/* ─── CMS Pages ─── */

export type CmsPageType =
  | 'about'
  | 'cookie'
  | 'privacy'
  | 'refund'
  | 'terms';

export interface CmsPage {
  id: string;
  title: string;
  type: CmsPageType;
  bodyHtml: string;
  updatedAt: string;
}

export const CMS_PAGE_TYPE_LABELS: Record<CmsPageType, string> = {
  about: 'Giới thiệu',
  cookie: 'Chính sách Cookie',
  privacy: 'Quyền riêng tư',
  refund: 'Hoàn tiền & hủy',
  terms: 'Điều khoản',
};

function monthsAgo(n: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() - n);
  return d.toISOString();
}

function yearsAgo(n: number): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() - n);
  return d.toISOString();
}

let pagesStore: CmsPage[] = [
  {
    id: 'p-about',
    title: 'Giới thiệu về chúng tôi',
    type: 'about',
    bodyHtml: '<p>Hỏa Tiễn kết nối khách hàng với tài xế và đối tác quán ăn trên cùng một ứng dụng.</p>',
    updatedAt: yearsAgo(1),
  },
  {
    id: 'p-cookie',
    title: 'Chính sách Cookie',
    type: 'cookie',
    bodyHtml: '<p>Chúng tôi sử dụng cookie để cải thiện trải nghiệm duyệt web của bạn.</p>',
    updatedAt: monthsAgo(3),
  },
  {
    id: 'p-privacy',
    title: 'Chính sách quyền riêng tư',
    type: 'privacy',
    bodyHtml: '<p>Chúng tôi bảo vệ dữ liệu cá nhân theo quy định pháp luật Việt Nam.</p>',
    updatedAt: monthsAgo(5),
  },
  {
    id: 'p-refund',
    title: 'Chính sách hoàn tiền & hủy đơn',
    type: 'refund',
    bodyHtml: '<p>Bạn có thể hủy chuyến hoặc đơn theo điều kiện hiển thị trên ứng dụng.</p>',
    updatedAt: monthsAgo(5),
  },
  {
    id: 'p-terms',
    title: 'Điều khoản & điều kiện',
    type: 'terms',
    bodyHtml: '<p>Khi sử dụng Hỏa Tiễn, bạn đồng ý với các điều khoản dịch vụ sau.</p>',
    updatedAt: monthsAgo(5),
  },
];

/* ─── FAQs ─── */

export interface WebsiteFaq {
  id: string;
  question: string;
  answer: string;
  sortOrder: number;
  isActive: boolean;
  updatedAt: string;
}

let faqsStore: WebsiteFaq[] = [];

function delay(ms = 160): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function slugOfType(type: CmsPageType): string {
  return type;
}

function typeOfSlug(slug: string): CmsPageType {
  if (slug === 'about' || slug === 'cookie' || slug === 'privacy' || slug === 'refund' || slug === 'terms') {
    return slug;
  }
  return 'about';
}

export async function loadLandingContent(): Promise<LandingContent> {
  await delay();
  if (canUseAppSettings()) {
    const remote = await fetchAppSetting<Partial<LandingContent>>('landing_content');
    if (remote) {
      return { ...structuredClone(defaultLanding), ...remote, features: remote.features ?? defaultLanding.features };
    }
  }
  return structuredClone(landingStore);
}

export async function saveLandingContent(next: LandingContent): Promise<void> {
  await delay(220);
  assertAdminWritable('lưu trang giới thiệu');
  if (canUseAppSettings()) {
    await upsertAppSetting('landing_content', next);
    return;
  }
  landingStore = structuredClone(next);
}

export async function loadCmsPages(): Promise<CmsPage[]> {
  await delay();
  if (canUseAppSettings()) {
    const { data, error } = await getSupabase().from('cms_pages').select('*').order('slug');
    if (error) throw new Error(`Không tải trang CMS: ${error.message}`);
    if (data?.length) {
      return data.map((r) => ({
        id: r.id,
        title: r.title,
        type: typeOfSlug(r.slug),
        bodyHtml: r.body_markdown,
        updatedAt: r.updated_at,
      }));
    }
  }
  return pagesStore.map((p) => ({ ...p }));
}

export async function getCmsPage(id: string): Promise<CmsPage | null> {
  await delay(80);
  if (canUseAppSettings()) {
    const { data, error } = await getSupabase().from('cms_pages').select('*').eq('id', id).maybeSingle();
    if (error) throw new Error(`Không tải trang: ${error.message}`);
    if (data) {
      return {
        id: data.id,
        title: data.title,
        type: typeOfSlug(data.slug),
        bodyHtml: data.body_markdown,
        updatedAt: data.updated_at,
      };
    }
  }
  const row = pagesStore.find((p) => p.id === id);
  return row ? { ...row } : null;
}

export async function saveCmsPage(
  id: string,
  patch: { title: string; bodyHtml: string },
): Promise<void> {
  await delay(200);
  assertAdminWritable('lưu trang CMS');
  if (!patch.title.trim()) throw new Error('Vui lòng nhập tiêu đề');
  if (canUseAppSettings()) {
    const existing = await getCmsPage(id);
    const slug = existing ? slugOfType(existing.type) : typeOfSlug(id.replace(/^p-/, ''));
    const { error } = await getSupabase()
      .from('cms_pages')
      .upsert(
        {
          slug,
          title: patch.title.trim(),
          body_markdown: patch.bodyHtml,
          locale: 'vi',
          is_published: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'slug' },
      );
    if (error) throw new Error(`Không lưu trang CMS: ${error.message}`);
    return;
  }
  const idx = pagesStore.findIndex((p) => p.id === id);
  const existing = idx >= 0 ? pagesStore[idx] : undefined;
  if (!existing) throw new Error('Không tìm thấy trang');
  pagesStore[idx] = {
    ...existing,
    title: patch.title.trim(),
    bodyHtml: patch.bodyHtml,
    updatedAt: new Date().toISOString(),
  };
}

async function loadFaqStore(): Promise<WebsiteFaq[]> {
  if (canUseAppSettings()) {
    const remote = await fetchAppSetting<WebsiteFaq[]>('website_faqs');
    if (Array.isArray(remote)) return remote.map((f) => ({ ...f }));
  }
  return faqsStore.map((f) => ({ ...f }));
}

async function persistFaqs(next: WebsiteFaq[]): Promise<void> {
  if (canUseAppSettings()) {
    await upsertAppSetting('website_faqs', next);
    return;
  }
  faqsStore = next.map((f) => ({ ...f }));
}

export async function loadFaqs(): Promise<WebsiteFaq[]> {
  await delay();
  return (await loadFaqStore()).sort(
    (a, b) => a.sortOrder - b.sortOrder || a.question.localeCompare(b.question, 'vi'),
  );
}

export async function getFaq(id: string): Promise<WebsiteFaq | null> {
  await delay(80);
  const row = (await loadFaqStore()).find((f) => f.id === id);
  return row ? { ...row } : null;
}

export async function saveFaq(
  input: {
    question: string;
    answer: string;
    sortOrder: number;
    isActive: boolean;
  },
  id?: string,
): Promise<WebsiteFaq> {
  await delay(200);
  assertAdminWritable('lưu FAQ');
  if (!input.question.trim()) throw new Error('Vui lòng nhập câu hỏi');
  if (!input.answer.trim()) throw new Error('Vui lòng nhập câu trả lời');
  const now = new Date().toISOString();
  const store = await loadFaqStore();
  if (id) {
    const idx = store.findIndex((f) => f.id === id);
    const existing = idx >= 0 ? store[idx] : undefined;
    if (!existing) throw new Error('Không tìm thấy FAQ');
    const updated: WebsiteFaq = {
      ...existing,
      question: input.question.trim(),
      answer: input.answer.trim(),
      sortOrder: input.sortOrder,
      isActive: input.isActive,
      updatedAt: now,
    };
    store[idx] = updated;
    await persistFaqs(store);
    return { ...updated };
  }
  const row: WebsiteFaq = {
    id: `faq-${Date.now()}`,
    question: input.question.trim(),
    answer: input.answer.trim(),
    sortOrder: input.sortOrder,
    isActive: input.isActive,
    updatedAt: now,
  };
  await persistFaqs([...store, row]);
  return { ...row };
}

export async function deleteFaq(id: string): Promise<void> {
  await delay(120);
  assertAdminWritable('xóa FAQ');
  const store = await loadFaqStore();
  await persistFaqs(store.filter((f) => f.id !== id));
}

export async function toggleFaqActive(id: string): Promise<void> {
  await delay(100);
  assertAdminWritable('cập nhật FAQ');
  const store = await loadFaqStore();
  await persistFaqs(
    store.map((f) =>
      f.id === id ? { ...f, isActive: !f.isActive, updatedAt: new Date().toISOString() } : f,
    ),
  );
}

/** Read image file as data URL; rejects if > 2MB or not image. */
export function readImageAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Chỉ hỗ trợ tệp ảnh JPG hoặc PNG'));
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      reject(new Error('Ảnh tối đa 2MB'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Không đọc được tệp'));
    reader.readAsDataURL(file);
  });
}

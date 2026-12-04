import {
  isSupabaseMockMode,
  loadLandingContent,
  loadPlatformBranding,
  loadPlatformModules,
  loadWebsiteFaqs,
  submitLandingLead,
  subscribeAppSettings,
  type LandingContentPayload,
  type PlatformBranding,
  type PlatformModules,
  type WebsiteFaqRow,
} from '@ridefood/supabase';
import { landingEnv } from '../config/env';

export interface LandingCmsState {
  brandName: string;
  supportPhone: string;
  supportEmail: string;
  primaryColor: string;
  modules: PlatformModules;
  landing: LandingContentPayload | null;
  faqs: WebsiteFaqRow[];
  source: 'supabase' | 'fallback';
}

const FALLBACK_FAQS: WebsiteFaqRow[] = [
  {
    id: 'faq-1',
    question: 'Hỏa Tiễn hỗ trợ hình thức thanh toán nào?',
    answer:
      'Bạn có thể thanh toán tiền mặt khi nhận chuyến/đơn, hoặc dùng ví Hỏa Tiễn (khi đã nạp).',
    sortOrder: 1,
    isActive: true,
  },
  {
    id: 'faq-2',
    question: 'Hỏa Tiễn đang hoạt động ở những khu vực nào?',
    answer:
      'Chúng tôi mở dần theo từng thị trường. Trong ứng dụng, hệ thống gợi ý điểm đón/giao theo khu vực đang phủ sóng.',
    sortOrder: 2,
    isActive: true,
  },
  {
    id: 'faq-3',
    question: 'Làm sao để đăng ký làm tài xế hoặc đối tác quán ăn?',
    answer: 'Mở cổng Tài xế hoặc Đối tác và hoàn tất hồ sơ theo hướng dẫn trên ứng dụng.',
    sortOrder: 3,
    isActive: true,
  },
  {
    id: 'faq-4',
    question: 'Tôi có cần cài app điện thoại không?',
    answer: 'Không bắt buộc. Bạn có thể dùng bản Web; bản mobile sẵn sàng khi cần.',
    sortOrder: 4,
    isActive: true,
  },
];

export function fallbackCmsState(): LandingCmsState {
  return {
    brandName: landingEnv.brandName || 'Hỏa Tiễn',
    supportPhone: '1900 0000',
    supportEmail: 'hotro@hoatien.vn',
    primaryColor: '#1b4d3e',
    modules: {
      rides: true,
      parcels: true,
      intercity: false,
      food: true,
      subscriptions: true,
    },
    landing: {
      bannerTitle: `${landingEnv.brandName || 'Hỏa Tiễn'}: Gọi Xe & Đặt Đồ Ăn`,
      bannerSubtitle:
        'Xe ôm / xe 2 bánh với lộ trình trực tiếp, cộng thêm hàng trăm quán ngon giao nhanh và ưu đãi mỗi ngày.',
      footerAbout: 'Hỏa Tiễn — nền tảng gọi xe và giao đồ ăn tại Việt Nam.',
      footerCopyright: '© Hỏa Tiễn. Bảo lưu mọi quyền.',
    },
    faqs: FALLBACK_FAQS,
    source: 'fallback',
  };
}

export async function loadLandingCms(): Promise<LandingCmsState> {
  if (isSupabaseMockMode()) return fallbackCmsState();
  try {
    const [branding, modules, landing, faqs] = await Promise.all([
      loadPlatformBranding(),
      loadPlatformModules(),
      loadLandingContent(),
      loadWebsiteFaqs(),
    ]);
    return {
      brandName: branding.brandName || branding.name || landingEnv.brandName,
      supportPhone: branding.supportPhone || '1900 0000',
      supportEmail: branding.supportEmail || 'hotro@hoatien.vn',
      primaryColor: branding.primaryColor || branding.primary,
      modules,
      landing,
      faqs: faqs.length ? faqs : FALLBACK_FAQS,
      source: 'supabase',
    };
  } catch {
    return fallbackCmsState();
  }
}

export function subscribeLandingCmsRefresh(onRefresh: () => void): () => void {
  if (isSupabaseMockMode()) return () => undefined;
  const subs = [
    subscribeAppSettings(() => onRefresh(), 'branding'),
    subscribeAppSettings(() => onRefresh(), 'landing_content'),
    subscribeAppSettings(() => onRefresh(), 'website_faqs'),
    subscribeAppSettings(() => onRefresh(), 'modules'),
    subscribeAppSettings(() => onRefresh(), 'integrations'),
  ];
  return () => {
    for (const s of subs) void s.unsubscribe();
  };
}

export { submitLandingLead };

export type { PlatformBranding, WebsiteFaqRow, LandingContentPayload };

import { assertAdminWritable } from '../lib/adminWriteGate';
import { canUseAppSettings, fetchAppSetting, upsertAppSetting } from './appSettingsRepo';
import {
  deleteMarketRow,
  loadMarketRows,
  saveMarketRow,
  type MarketRow,
} from './marketsRepo';

export type { MarketRow } from './marketsRepo';

function delay(ms = 150): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function gateWrite(action = 'lưu cài đặt'): void {
  assertAdminWritable(action);
}

/* ── Markets (persisted via marketsRepo → Supabase + KV) ── */

export async function loadMarkets(): Promise<MarketRow[]> {
  return loadMarketRows();
}

export async function saveMarket(
  input: Omit<MarketRow, 'id' | 'rideRegions' | 'foodRegions' | 'gatewaysLabel'>,
  id?: string,
): Promise<void> {
  gateWrite('lưu thị trường');
  await saveMarketRow(input, id);
}

export async function deleteMarket(id: string): Promise<void> {
  gateWrite('xóa thị trường');
  await deleteMarketRow(id);
}

/* ── Currencies ── */

export interface CurrencyRate {
  code: string;
  name: string;
  symbol: string;
  rateToReport: number;
}

export interface CurrenciesSettings {
  reportingCurrency: string;
  allowWalletConversion: boolean;
  conversionFeePercent: number;
  rates: CurrencyRate[];
}

let currenciesStore: CurrenciesSettings = {
  reportingCurrency: 'VND',
  allowWalletConversion: true,
  conversionFeePercent: 0,
  rates: [
    { code: 'VND', name: 'Đồng Việt Nam', symbol: 'đ', rateToReport: 1 },
    { code: 'USD', name: 'Đô la Mỹ', symbol: '$', rateToReport: 25400 },
    { code: 'SGD', name: 'Đô la Singapore', symbol: 'S$', rateToReport: 18800 },
    { code: 'EUR', name: 'Euro', symbol: '€', rateToReport: 27500 },
  ],
};

export async function loadCurrenciesSettings(): Promise<CurrenciesSettings> {
  await delay();
  return {
    ...currenciesStore,
    rates: currenciesStore.rates.map((r) => ({ ...r })),
  };
}

export async function saveCurrenciesSettings(input: CurrenciesSettings): Promise<void> {
  await delay(200);
  gateWrite();
  currenciesStore = {
    ...input,
    rates: input.rates.map((r) => ({ ...r })),
  };
}

/* ── Payments ── */

export type GatewayId =
  | 'stripe'
  | 'paypal'
  | 'razorpay'
  | 'myfatoorah'
  | 'paystack'
  | 'bkash'
  | 'card_machine'
  | 'momo'
  | 'vnpay';

export interface PaymentGateway {
  id: GatewayId;
  name: string;
  description: string;
  enabled: boolean;
  testMode: boolean;
  hasCredentials: boolean;
}

export interface PaymentsSettings {
  gateways: PaymentGateway[];
  minTopUp: number;
  maxTopUp: number;
  minDriverBalance: number;
}

let paymentsStore: PaymentsSettings = {
  gateways: [
    {
      id: 'stripe',
      name: 'Stripe',
      description: 'Thẻ quốc tế và ví Stripe.',
      enabled: true,
      testMode: true,
      hasCredentials: false,
    },
    {
      id: 'paypal',
      name: 'PayPal',
      description: 'Thanh toán PayPal cho khách hàng.',
      enabled: false,
      testMode: true,
      hasCredentials: true,
    },
    {
      id: 'razorpay',
      name: 'Razorpay',
      description: 'Cổng thanh toán khu vực Nam Á.',
      enabled: true,
      testMode: true,
      hasCredentials: false,
    },
    {
      id: 'myfatoorah',
      name: 'MyFatoorah',
      description: 'Cổng thanh toán khu vực Trung Đông.',
      enabled: true,
      testMode: true,
      hasCredentials: false,
    },
    {
      id: 'paystack',
      name: 'Paystack',
      description: 'Cổng thanh toán châu Phi.',
      enabled: false,
      testMode: true,
      hasCredentials: true,
    },
    {
      id: 'bkash',
      name: 'bKash',
      description: 'Ví di động bKash.',
      enabled: true,
      testMode: true,
      hasCredentials: false,
    },
    {
      id: 'card_machine',
      name: 'Máy quẹt thẻ',
      description: 'Thanh toán bằng máy POS vật lý trên xe.',
      enabled: false,
      testMode: true,
      hasCredentials: true,
    },
    {
      id: 'momo',
      name: 'MoMo',
      description: 'Ví MoMo cho thị trường Việt Nam.',
      enabled: false,
      testMode: true,
      hasCredentials: false,
    },
    {
      id: 'vnpay',
      name: 'VNPay',
      description: 'Cổng VNPay / QR nội địa.',
      enabled: false,
      testMode: true,
      hasCredentials: false,
    },
  ],
  minTopUp: 10000,
  maxTopUp: 5_000_000,
  minDriverBalance: -100000,
};

export async function loadPaymentsSettings(): Promise<PaymentsSettings> {
  await delay();
  if (canUseAppSettings()) {
    const remote = await fetchAppSetting<Partial<PaymentsSettings> & Record<string, unknown>>(
      'payments',
    );
    if (remote) {
      const base = {
        ...paymentsStore,
        gateways: paymentsStore.gateways.map((g) => ({ ...g })),
      };
      if (Array.isArray(remote.gateways) && remote.gateways.length) {
        return {
          gateways: remote.gateways as PaymentGateway[],
          minTopUp: Number(remote.minTopUp ?? base.minTopUp),
          maxTopUp: Number(remote.maxTopUp ?? base.maxTopUp),
          minDriverBalance: Number(remote.minDriverBalance ?? base.minDriverBalance),
        };
      }
      // Legacy seed shape: { stripe: true, paypal: true, ... }
      return {
        ...base,
        gateways: base.gateways.map((g) => ({
          ...g,
          enabled: typeof remote[g.id] === 'boolean' ? Boolean(remote[g.id]) : g.enabled,
        })),
      };
    }
  }
  return {
    ...paymentsStore,
    gateways: paymentsStore.gateways.map((g) => ({ ...g })),
  };
}

export async function savePaymentsSettings(input: PaymentsSettings): Promise<void> {
  await delay(200);
  gateWrite('lưu cổng thanh toán');
  const next = {
    ...input,
    gateways: input.gateways.map((g) => ({ ...g })),
  };
  if (canUseAppSettings()) {
    await upsertAppSetting('payments', next);
    return;
  }
  paymentsStore = next;
}

/* ── Notifications ── */

export type NotifCategory =
  | 'rides'
  | 'parcels'
  | 'drivers'
  | 'wallet'
  | 'promos'
  | 'support'
  | 'other';

export interface NotifTemplate {
  id: string;
  category: NotifCategory;
  eventKey: string;
  eventLabel: string;
  audience: string;
  title: string;
  body: string;
}

export const NOTIF_CATEGORY_LABELS: Record<NotifCategory, string> = {
  rides: 'Đặt xe',
  parcels: 'Giao bưu kiện',
  drivers: 'Tài xế',
  wallet: 'Ví tiền',
  promos: 'Khuyến mãi',
  support: 'Hỗ trợ',
  other: 'Khác',
};

let notifStore: NotifTemplate[] = [
  {
    id: 'n1',
    category: 'rides',
    eventKey: 'new_ride_request',
    eventLabel: 'Yêu cầu chuyến xe mới',
    audience: 'Tài xế',
    title: 'Chuyến mới gần bạn',
    body: 'Có yêu cầu chuyến xe mới. Nhận ngay trước khi hết.',
  },
  {
    id: 'n2',
    category: 'rides',
    eventKey: 'searching_for_driver',
    eventLabel: 'Đang tìm tài xế',
    audience: 'Khách hàng',
    title: 'Đang tìm tài xế…',
    body: 'Chúng tôi đang tìm tài xế phù hợp cho chuyến của bạn.',
  },
  {
    id: 'n3',
    category: 'rides',
    eventKey: 'bid_received',
    eventLabel: 'Tài xế đã báo giá',
    audience: 'Khách hàng',
    title: 'Có báo giá mới',
    body: 'Tài xế đã gửi mức giá cho chuyến của bạn. Hãy chọn một đề nghị.',
  },
  {
    id: 'n4',
    category: 'rides',
    eventKey: 'your_driver_assigned',
    eventLabel: 'Tài xế đã được chỉ định',
    audience: 'Khách hàng',
    title: 'Tài xế {driver_name} đang đến',
    body: 'Tài xế đã nhận chuyến #{id}. Theo dõi trên bản đồ.',
  },
  {
    id: 'n5',
    category: 'rides',
    eventKey: 'driver_arrived_at_pickup',
    eventLabel: 'Đã đến điểm đón',
    audience: 'Khách hàng',
    title: 'Tài xế đã đến',
    body: 'Tài xế {driver_name} đang chờ bạn tại điểm đón.',
  },
  {
    id: 'n6',
    category: 'rides',
    eventKey: 'ride_started',
    eventLabel: 'Chuyến xe bắt đầu',
    audience: 'Khách hàng',
    title: 'Chuyến xe đã bắt đầu',
    body: 'Chúc bạn thượng lộ bình an.',
  },
  {
    id: 'n7',
    category: 'rides',
    eventKey: 'sos_alert_sent_to_contacts',
    eventLabel: 'Báo cáo sự cố (SOS)',
    audience: 'Liên hệ khẩn cấp',
    title: 'Cảnh báo SOS từ {customer_name}',
    body: 'Khách hàng đã kích hoạt SOS trên chuyến #{id}.',
  },
  {
    id: 'n8',
    category: 'wallet',
    eventKey: 'wallet_topped_up',
    eventLabel: 'Nạp ví thành công',
    audience: 'Khách hàng',
    title: 'Đã nạp {amount} vào ví',
    body: 'Số dư ví của bạn đã được cập nhật.',
  },
  {
    id: 'n9',
    category: 'support',
    eventKey: 'ticket_replied',
    eventLabel: 'Nhân viên đã phản hồi ticket',
    audience: 'Khách hàng',
    title: 'Có phản hồi mới cho ticket {ticket}',
    body: 'Mở ứng dụng để xem câu trả lời từ đội hỗ trợ.',
  },
];

export async function loadNotificationTemplates(): Promise<NotifTemplate[]> {
  await delay();
  return notifStore.map((t) => ({ ...t }));
}

export async function saveNotificationTemplate(row: NotifTemplate): Promise<void> {
  await delay(120);
  gateWrite();
  const idx = notifStore.findIndex((t) => t.id === row.id);
  if (idx < 0) throw new Error('Không tìm thấy mẫu thông báo');
  notifStore[idx] = { ...row };
}

/* ── Email ── */

export interface EmailSettings {
  fromName: string;
  fromAddress: string;
  method: 'smtp' | 'mailgun' | 'ses';
  smtpHost: string;
  smtpPort: number;
  encryption: 'none' | 'tls' | 'ssl';
  username: string;
  password: string;
}

let emailStore: EmailSettings = {
  fromName: 'Hỏa Tiễn',
  fromAddress: 'noreply@hoatien.vn',
  method: 'smtp',
  smtpHost: '127.0.0.1',
  smtpPort: 587,
  encryption: 'tls',
  username: '',
  password: '',
};

export async function loadEmailSettings(): Promise<EmailSettings> {
  await delay();
  return { ...emailStore };
}

export async function saveEmailSettings(input: EmailSettings): Promise<void> {
  await delay(200);
  gateWrite();
  if (!input.fromName.trim() || !input.fromAddress.trim()) {
    throw new Error('Vui lòng nhập tên và địa chỉ người gửi');
  }
  emailStore = { ...input };
}

export async function sendTestEmail(): Promise<void> {
  await delay(400);
}

/* ── SMS ── */

export type SmsProvider = 'firebase' | 'twilio' | 'twofactor';

export interface SmsSettings {
  phoneLoginProvider: SmsProvider;
  twilioAccountSid: string;
  twilioAuthToken: string;
  twilioFrom: string;
  twoFactorApiKey: string;
  twoFactorSenderId: string;
  twoFactorTemplate: string;
  twoFactorOtpTemplate: string;
}

let smsStore: SmsSettings = {
  phoneLoginProvider: 'firebase',
  twilioAccountSid: '',
  twilioAuthToken: '',
  twilioFrom: '',
  twoFactorApiKey: '',
  twoFactorSenderId: 'HOATIEN',
  twoFactorTemplate: '',
  twoFactorOtpTemplate: '',
};

export const SMS_PROVIDER_LABELS: Record<SmsProvider, string> = {
  firebase: 'Firebase Phone Auth',
  twilio: 'Twilio',
  twofactor: '2Factor.in',
};

export async function loadSmsSettings(): Promise<SmsSettings> {
  await delay();
  return { ...smsStore };
}

export async function saveSmsSettings(input: SmsSettings): Promise<void> {
  await delay(220);
  gateWrite();
  smsStore = { ...input };
}

/* ── Support SLA ── */

export interface SupportSlaSettings {
  firstReplyMinutes: number;
  resolveHours: number;
}

let supportSlaStore: SupportSlaSettings = {
  firstReplyMinutes: 15,
  resolveHours: 24,
};

export async function loadSupportSlaSettings(): Promise<SupportSlaSettings> {
  await delay();
  return { ...supportSlaStore };
}

export async function saveSupportSlaSettings(input: SupportSlaSettings): Promise<void> {
  await delay(180);
  gateWrite();
  if (input.firstReplyMinutes < 1) throw new Error('Thời gian phản hồi đầu phải ≥ 1 phút');
  if (input.resolveHours < 1) throw new Error('Thời gian xử lý phải ≥ 1 giờ');
  supportSlaStore = { ...input };
}

/* ── Integrations (maps + AI + Firebase + chat) ── */

export type MapProvider = 'osm' | 'google';
export type AiProvider = 'openai' | 'gemini' | 'claude';

export interface AiFeature {
  id: string;
  title: string;
  description: string;
  enabled: boolean;
  model: string; // '' = same as default
}

export interface AiUsageRow {
  id: string;
  at: string;
  feature: string;
  model: string;
  result: string;
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
}

export interface IntegrationsSettings {
  mapProvider: MapProvider;
  googleServerKey: string;
  googleBrowserKey: string;
  firebaseProjectId: string;
  firebaseServiceAccountName: string | null;
  aiProvider: AiProvider;
  aiModel: string;
  aiApiKey: string;
  aiConnected: boolean;
  aiFeatures: AiFeature[];
  aiMonthlyCapUsd: number;
  aiSpentUsd: number;
  aiCalls: number;
  aiUsage: AiUsageRow[];
  chatEnabled: boolean;
  chatwootId: string;
  chatwootKey: string;
}

/** Current API model IDs (deprecated gpt-4o / gemini-2.5 / claude-4 removed). */
const AI_MODELS: Record<AiProvider, string[]> = {
  openai: ['gpt-6.2-sol', 'gpt-6.2-astra', 'gpt-6.1-terra', 'gpt-6-luna'],
  gemini: [
    'gemini-4-hydrogen',
    'gemini-4-carbon',
    'gemini-4-neon',
    'gemini-4-argon',
    'gemini-3.5-flash-lite',
  ],
  claude: [
    'claude-sonnet-5-5',
    'claude-opus-5-5',
    'claude-haiku-5-5',
    'claude-fable-5-2',
  ],
};

const AI_MODEL_LABELS: Record<string, string> = {
  'gpt-6.2-sol': 'GPT-6.2 Sol — hàng ngày / agent',
  'gpt-6.2-astra': 'GPT-6.2 Astra — flagship reasoning',
  'gpt-6.1-terra': 'GPT-6.1 Terra — nhanh, vision',
  'gpt-6-luna': 'GPT-6 Luna — tiết kiệm / volume',
  'gemini-4-hydrogen': 'Gemini 4 Hydrogen — mặc định đa năng',
  'gemini-4-carbon': 'Gemini 4 Carbon — reasoning mạnh',
  'gemini-4-neon': 'Gemini 4 Neon — frontier reasoning',
  'gemini-4-argon': 'Gemini 4 Argon — nhanh & tiết kiệm token',
  'gemini-3.5-flash-lite': 'Gemini 3.5 Flash-Lite — volume thấp chi phí',
  'claude-sonnet-5-5': 'Claude Sonnet 5.5 — cân bằng tốc độ/chất lượng',
  'claude-opus-5-5': 'Claude Opus 5.5 — agentic / knowledge',
  'claude-haiku-5-5': 'Claude Haiku 5.5 — nhanh, latency thấp',
  'claude-fable-5-2': 'Claude Fable 5.2 — reasoning dài hạn',
};

/** Map retired model IDs → current replacements. */
const LEGACY_AI_MODEL_MAP: Record<string, string> = {
  'gpt-4o-mini': 'gpt-6-luna',
  'gpt-4o': 'gpt-6.2-sol',
  'gpt-4.1': 'gpt-6.2-sol',
  'gpt-4.1-mini': 'gpt-6-luna',
  'gpt-5': 'gpt-6.2-sol',
  'gpt-5-mini': 'gpt-6-luna',
  'gemini-1.5-flash': 'gemini-3.5-flash-lite',
  'gemini-1.5-pro': 'gemini-4-carbon',
  'gemini-2.0-flash': 'gemini-4-hydrogen',
  'gemini-2.5-flash': 'gemini-4-hydrogen',
  'gemini-2.5-pro': 'gemini-4-carbon',
  'claude-3-5-sonnet': 'claude-sonnet-5-5',
  'claude-3-5-haiku': 'claude-haiku-5-5',
  'claude-3-opus': 'claude-opus-5-5',
  'claude-sonnet-4': 'claude-sonnet-5-5',
  'claude-sonnet-4-5': 'claude-sonnet-5-5',
  'claude-haiku': 'claude-haiku-5-5',
  'claude-haiku-4-5': 'claude-haiku-5-5',
  'claude-opus-4': 'claude-opus-5-5',
  'claude-opus-4-5': 'claude-opus-5-5',
};

export function aiModelsFor(provider: AiProvider): string[] {
  return AI_MODELS[provider];
}

export function aiModelLabel(modelId: string): string {
  return AI_MODEL_LABELS[modelId] ?? modelId;
}

export function normalizeAiModel(provider: AiProvider, model: string | null | undefined): string {
  const catalog = AI_MODELS[provider];
  const raw = (model ?? '').trim();
  if (!raw) return catalog[0]!;
  if (catalog.includes(raw)) return raw;
  const mapped = LEGACY_AI_MODEL_MAP[raw];
  if (mapped && catalog.includes(mapped)) return mapped;
  return catalog[0]!;
}

function normalizeIntegrationsAi(settings: IntegrationsSettings): IntegrationsSettings {
  const provider: AiProvider =
    settings.aiProvider === 'openai' || settings.aiProvider === 'claude' || settings.aiProvider === 'gemini'
      ? settings.aiProvider
      : 'gemini';
  const aiModel = normalizeAiModel(provider, settings.aiModel);
  const allowed = new Set(aiModelsFor(provider));
  return {
    ...settings,
    aiProvider: provider,
    aiModel,
    aiFeatures: settings.aiFeatures.map((f) => ({
      ...f,
      model: f.model && allowed.has(f.model) ? f.model : f.model ? normalizeAiModel(provider, f.model) : '',
    })),
    aiUsage: settings.aiUsage.map((u) => ({
      ...u,
      model: normalizeAiModel(provider, u.model),
    })),
  };
}

function hoursAgo(n: number): string {
  return new Date(Date.now() - n * 3600000).toISOString();
}

let integrationsStore: IntegrationsSettings = {
  mapProvider: 'osm',
  googleServerKey: '',
  googleBrowserKey: '',
  firebaseProjectId: 'hoatien-demo',
  firebaseServiceAccountName: null,
  aiProvider: 'gemini',
  aiModel: 'gemini-4-hydrogen',
  aiApiKey: '',
  aiConnected: false,
  aiFeatures: [
    {
      id: 'setup_pricing',
      title: 'Gợi ý giá & vùng hoạt động mới',
      description: 'Gợi ý cấu hình giá, dịch vụ và chính sách cho thị trường mới.',
      enabled: true,
      model: '',
    },
    {
      id: 'marketing_menu',
      title: 'Tạo nội dung tiếp thị & thực đơn',
      description: 'Viết thông báo đẩy, ưu đãi và mô tả món ăn nhanh chóng.',
      enabled: true,
      model: '',
    },
    {
      id: 'market_summary',
      title: 'Tóm tắt tình hình thị trường',
      description: 'Viết bản tóm tắt hiệu suất và xu hướng tại mục Phân tích thị trường.',
      enabled: true,
      model: '',
    },
    {
      id: 'support_assist',
      title: 'Trợ lý bàn hỗ trợ',
      description: 'Phân tích ticket hỗ trợ, tóm tắt hội thoại và gợi ý câu trả lời cho nhân viên.',
      enabled: true,
      model: '',
    },
    {
      id: 'ticket_triage',
      title: 'Phân loại ticket tự động',
      description: 'Tự động đánh giá mức độ ưu tiên và gắn thẻ danh mục khi có ticket mới.',
      enabled: false,
      model: '',
    },
    {
      id: 'moderation',
      title: 'Kiểm duyệt đánh giá & nội dung',
      description: 'Phát hiện ngôn từ vi phạm trong đánh giá của khách hàng và tài xế.',
      enabled: false,
      model: '',
    },
    {
      id: 'mask_pii',
      title: 'Ẩn danh số điện thoại & email',
      description: 'Tự động che thông tin liên hệ nhạy cảm trong nội dung trao đổi công khai.',
      enabled: true,
      model: '',
    },
  ],
  aiMonthlyCapUsd: 10,
  aiSpentUsd: 0.28,
  aiCalls: 88,
  aiUsage: [
    {
      id: 'u1',
      at: hoursAgo(20),
      feature: 'Tóm tắt tình hình thị trường',
      model: 'gemini-4-hydrogen',
      result: 'OK',
      tokensIn: 174,
      tokensOut: 722,
      costUsd: 0.02,
    },
    {
      id: 'u2',
      at: hoursAgo(30),
      feature: 'Trợ lý bàn hỗ trợ',
      model: 'gemini-4-hydrogen',
      result: 'OK',
      tokensIn: 410,
      tokensOut: 180,
      costUsd: 0.01,
    },
  ],
  chatEnabled: false,
  chatwootId: '',
  chatwootKey: '',
};

/** Readable by map screens. */
export function getActiveMapProvider(): MapProvider {
  return integrationsStore.mapProvider;
}

export async function loadIntegrationsSettings(): Promise<IntegrationsSettings> {
  await delay();
  if (canUseAppSettings()) {
    const remote = await fetchAppSetting<Partial<IntegrationsSettings>>('integrations');
    if (remote) {
      return normalizeIntegrationsAi({
        ...integrationsStore,
        ...remote,
        mapProvider: remote.mapProvider === 'google' ? 'google' : 'osm',
        aiFeatures: (remote.aiFeatures ?? integrationsStore.aiFeatures).map((f) => ({ ...f })),
        aiUsage: (remote.aiUsage ?? integrationsStore.aiUsage).map((u) => ({ ...u })),
      });
    }
  }
  return normalizeIntegrationsAi({
    ...integrationsStore,
    aiFeatures: integrationsStore.aiFeatures.map((f) => ({ ...f })),
    aiUsage: integrationsStore.aiUsage.map((u) => ({ ...u })),
  });
}

export async function saveIntegrationsSettings(input: IntegrationsSettings): Promise<void> {
  await delay(240);
  gateWrite('lưu tích hợp');
  const next = normalizeIntegrationsAi({
    ...input,
    aiFeatures: input.aiFeatures.map((f) => ({ ...f })),
    aiUsage: input.aiUsage.map((u) => ({ ...u })),
  });
  if (canUseAppSettings()) {
    await upsertAppSetting('integrations', {
      mapProvider: next.mapProvider,
      googleServerKey: next.googleServerKey,
      googleBrowserKey: next.googleBrowserKey,
      firebaseProjectId: next.firebaseProjectId,
      aiProvider: next.aiProvider,
      aiModel: next.aiModel,
      chatEnabled: next.chatEnabled,
    });
  }
  integrationsStore = next;
}

export async function testAiConnection(input: {
  provider: AiProvider;
  model: string;
  apiKey: string;
}): Promise<void> {
  await delay(500);
  if (!input.apiKey.trim()) throw new Error('Vui lòng nhập khóa API');
  integrationsStore = { ...integrationsStore, aiConnected: true, aiApiKey: input.apiKey };
}

/* ── Realtime ── */

export type RealtimeProvider = 'firebase' | 'pusher';

export interface RealtimeSettings {
  provider: RealtimeProvider;
  pusherAppId: string;
  pusherCluster: string;
  pusherKey: string;
  pusherSecret: string;
}

let realtimeStore: RealtimeSettings = {
  provider: 'firebase',
  pusherAppId: '1234567',
  pusherCluster: 'ap1',
  pusherKey: '',
  pusherSecret: '',
};

export async function loadRealtimeSettings(): Promise<RealtimeSettings> {
  await delay();
  return { ...realtimeStore };
}

export async function saveRealtimeSettings(input: RealtimeSettings): Promise<void> {
  await delay(200);
  gateWrite();
  if (input.provider === 'pusher' && (!input.pusherAppId || !input.pusherKey)) {
    throw new Error('Vui lòng điền App ID và Key của Pusher');
  }
  realtimeStore = { ...input };
}

/* ── Security ── */

export type TwoFactorPolicy = 'optional' | 'owners' | 'everyone';

export interface SecuritySettings {
  twoFactorPolicy: TwoFactorPolicy;
  lockoutAttempts: number;
  lockoutMinutes: number;
  inactivityMinutes: number | null;
  maxSessionHours: number | null;
}

let securityStore: SecuritySettings = {
  twoFactorPolicy: 'optional',
  lockoutAttempts: 5,
  lockoutMinutes: 15,
  inactivityMinutes: null,
  maxSessionHours: null,
};

export async function loadSecuritySettings(): Promise<SecuritySettings> {
  await delay();
  return { ...securityStore };
}

export async function saveSecuritySettings(input: SecuritySettings): Promise<void> {
  await delay(200);
  gateWrite();
  if (input.lockoutAttempts < 3 || input.lockoutAttempts > 20) {
    throw new Error('Số lần sai phải từ 3 đến 20');
  }
  if (input.lockoutMinutes < 1 || input.lockoutMinutes > 1440) {
    throw new Error('Thời gian khóa tối đa 1440 phút (1 ngày)');
  }
  securityStore = { ...input };
}

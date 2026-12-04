import type {
  DriverDocType,
  DriverOnboardingDocConfig,
  DriverOnboardingVehicleFieldConfig,
} from '@ridefood/types';

/** Fallback khi Admin/config chưa sync — vẫn đủ 4 giấy tờ bắt buộc. */
export const DEFAULT_ONBOARDING_DOCS: DriverOnboardingDocConfig[] = [
  {
    id: 'doc-gplx',
    key: 'license',
    name: 'Giấy phép lái xe',
    description: 'Mặt trước, chụp rõ nét',
    requiresExpiry: true,
    sortOrder: 1,
  },
  {
    id: 'doc-cccd',
    key: 'id_card',
    name: 'CCCD / CMND',
    description: 'Chụp rõ nét hai mặt trên một ảnh hoặc tải lên từng mặt',
    requiresExpiry: false,
    sortOrder: 2,
  },
  {
    id: 'doc-cavet',
    key: 'vehicle_registration',
    name: 'Giấy đăng ký xe (Cà vẹt)',
    description: 'Giấy chứng nhận đăng ký phương tiện',
    requiresExpiry: false,
    sortOrder: 3,
  },
  {
    id: 'doc-portrait',
    key: 'profile_photo',
    name: 'Ảnh chân dung',
    description: 'Ảnh chụp rõ khuôn mặt của bạn',
    requiresExpiry: false,
    sortOrder: 4,
  },
];

export const DEFAULT_VEHICLE_FIELDS: DriverOnboardingVehicleFieldConfig[] = [
  {
    id: 'vreq-service',
    key: 'service_kind',
    name: 'Loại dịch vụ',
    dataType: 'text',
    sortOrder: 1,
  },
  {
    id: 'vreq-make-model',
    key: 'make_model',
    name: 'Hãng & dòng xe',
    dataType: 'text',
    sortOrder: 2,
  },
  {
    id: 'vreq-plate',
    key: 'plate',
    name: 'Biển số xe',
    dataType: 'text',
    sortOrder: 3,
  },
  {
    id: 'vreq-color',
    key: 'color',
    name: 'Màu sắc xe',
    dataType: 'text',
    sortOrder: 4,
  },
  {
    id: 'vreq-photo',
    key: 'photo',
    name: 'Hình ảnh phương tiện',
    dataType: 'file',
    sortOrder: 5,
  },
];

/** @deprecated Dùng DEFAULT_ONBOARDING_DOCS */
export const REQUIRED_DOC_SLOTS: {
  type: DriverDocType;
  title: string;
  subtitle: string;
}[] = DEFAULT_ONBOARDING_DOCS.map((d) => ({
  type: d.key,
  title: `${d.name} *`,
  subtitle: d.description,
}));

export const SERVICE_KIND_OPTIONS: { value: string; label: string }[] = [
  { value: 'bike_standard', label: 'Xe máy — Tiêu chuẩn' },
  { value: 'car_4', label: 'Ô tô — 4 chỗ' },
  { value: 'car_7', label: 'Ô tô — 7 chỗ' },
  { value: 'delivery', label: 'Giao hàng' },
  { value: 'truck', label: 'Xe tải' },
];

export const VEHICLE_COLOR_PRESETS = ['Trắng', 'Đen', 'Đỏ', 'Xám', 'Xanh'] as const;

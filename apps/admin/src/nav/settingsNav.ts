export interface SettingsNavItem {
  to: string;
  label: string;
  end?: boolean;
}

export interface SettingsNavGroup {
  group: string;
  items: SettingsNavItem[];
}

/** Inner settings navigation — 100% Vietnamese labels. */
export const SETTINGS_NAV: SettingsNavGroup[] = [
  {
    group: 'THƯƠNG HIỆU',
    items: [
      { to: '/settings/brand', label: 'Thương hiệu & trang' },
      { to: '/settings/localisation', label: 'Ngôn ngữ & địa phương' },
    ],
  },
  {
    group: 'DỊCH VỤ',
    items: [
      { to: '/settings/modules', label: 'Mô-đun' },
      { to: '/settings/rides', label: 'Đặt xe' },
      { to: '/settings/parcels', label: 'Giao hàng' },
      { to: '/settings/food-delivery', label: 'Giao đồ ăn' },
      { to: '/settings/surge', label: 'Giá đột biến' },
    ],
  },
  {
    group: 'TIỀN TỆ & TÀI CHÍNH',
    items: [
      { to: '/settings/markets', label: 'Thị trường' },
      { to: '/settings/currencies', label: 'Tiền tệ & tỷ giá' },
      { to: '/settings/payments', label: 'Thanh toán' },
      { to: '/settings/referrals', label: 'Giới thiệu bạn bè' },
    ],
  },
  {
    group: 'NHẮN TIN & HỖ TRỢ',
    items: [
      { to: '/settings/notifications', label: 'Thông báo' },
      { to: '/settings/email', label: 'Email' },
      { to: '/settings/sms', label: 'SMS' },
      { to: '/settings/support', label: 'Hỗ trợ' },
    ],
  },
  {
    group: 'KẾT NỐI',
    items: [
      { to: '/settings/integrations', label: 'Tích hợp' },
      { to: '/settings/realtime', label: 'Thời gian thực' },
    ],
  },
  {
    group: 'QUẢN TRỊ',
    items: [{ to: '/settings/security', label: 'Bảo mật' }],
  },
];

export function settingsCrumbLabel(pathname: string): string {
  for (const g of SETTINGS_NAV) {
    for (const item of g.items) {
      if (pathname === item.to || pathname.startsWith(`${item.to}/`)) return item.label;
    }
  }
  return 'Cài đặt';
}

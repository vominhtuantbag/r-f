import type { HomeScreenData } from '../types';

/** Khung Home live — không seed quán/banner giả. */
export function createEmptyHomeData(brandName = 'Hỏa Tiễn'): HomeScreenData {
  return {
    locationCaption: 'Giao đến',
    locationLabel: 'Đang xác định…',
    promoCount: 0,
    searchPlaceholder: `Tìm món ăn, đặt xe ${brandName}...`,
    services: [
      { id: 'bike', label: 'Gọi xe máy', icon: 'bike', tint: '#D6F4F7' },
      { id: 'parcel', label: 'Gửi hàng', icon: 'parcel', tint: '#FFE8C8' },
      { id: 'food', label: 'Đồ ăn', icon: 'food', tint: '#FFE4D6' },
      { id: 'grocery', label: 'Đi chợ hộ', icon: 'grocery', tint: '#E4F7E2' },
      { id: 'retail', label: 'Tiêu dùng', icon: 'retail', tint: '#EDE4FF' },
      { id: 'pet', label: 'Chăm sóc pet', icon: 'pet', tint: '#FFE8F0' },
    ],
    banners: [],
    sections: [
      {
        id: 'nearby',
        title: 'Quán gần bạn',
        subtitle: 'Dữ liệu từ thị trường đang chọn',
        icon: 'nearby',
        merchants: [],
      },
    ],
    voucher: {
      eyebrow: 'Ưu đãi',
      title: 'Chưa có mã giảm giá',
      subtitle: 'Mã khuyến mãi sẽ hiện khi hệ thống phát hành',
      ctaLabel: 'Xem sau',
    },
    partnerCta: {
      title: `Đối tác ${brandName}`,
      subtitle: 'Mở quán trên nền tảng',
    },
  };
}

/** @deprecated Dùng createEmptyHomeData — không còn seed demo. */
export const createHomeMockData = createEmptyHomeData;

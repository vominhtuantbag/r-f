export interface AdminNavChild {
  to: string;
  label: string;
  end?: boolean;
}

export interface AdminNavItem {
  to: string;
  label: string;
  end?: boolean;
  badgeKey?:
    | 'ridesWaiting'
    | 'driversReview'
    | 'restaurantsReview'
    | 'withdrawals'
    | 'disputes'
    | 'membershipPending';
  action?: 'logout';
  children?: AdminNavChild[];
}

export interface AdminNavGroup {
  id: string;
  label: string;
  items: AdminNavItem[];
}

export const ADMIN_NAV: AdminNavGroup[] = [
  {
    id: 'overview',
    label: 'TỔNG QUAN',
    items: [
      { to: '/', label: 'Bảng điều khiển', end: true },
      { to: '/dispatch', label: 'Điều phối chuyến' },
      { to: '/live-map', label: 'Bản đồ trực tiếp' },
    ],
  },
  {
    id: 'rides',
    label: 'ĐẶT XE',
    items: [
      { to: '/rides', label: 'Chuyến xe', badgeKey: 'ridesWaiting' },
      { to: '/regions', label: 'Vùng hoạt động' },
      { to: '/vehicles', label: 'Phương tiện' },
      { to: '/vehicle-requirements', label: 'Yêu cầu phương tiện' },
    ],
  },
  {
    id: 'people',
    label: 'TÀI XẾ & KHÁCH HÀNG',
    items: [
      { to: '/riders', label: 'Khách hàng' },
      { to: '/drivers', label: 'Tài xế', badgeKey: 'driversReview' },
      { to: '/documents', label: 'Giấy tờ hồ sơ' },
      { to: '/compliance', label: 'Tuân thủ quy định' },
      { to: '/reviews', label: 'Đánh giá' },
      { to: '/badges', label: 'Thành tích' },
      { to: '/levels', label: 'Cấp bậc' },
    ],
  },
  {
    id: 'food',
    label: 'ĐỒ ĂN & GIAO HÀNG',
    items: [
      { to: '/food-orders', label: 'Đơn đồ ăn' },
      { to: '/restaurants', label: 'Quán ăn / Đối tác', badgeKey: 'restaurantsReview' },
      {
        to: '/partner-memberships',
        label: 'Gói hội viên đối tác',
        badgeKey: 'membershipPending',
      },
      { to: '/categories', label: 'Danh mục món' },
      { to: '/food-regions', label: 'Khu vực giao đồ ăn' },
      { to: '/food-delivery', label: 'Hệ thống giao đồ ăn' },
      { to: '/city-routes', label: 'Chuyến liên tỉnh' },
      { to: '/time-slots', label: 'Chuyến theo giờ' },
    ],
  },
  {
    id: 'growth',
    label: 'ƯU ĐÃI & CHIẾN DỊCH',
    items: [
      { to: '/promos', label: 'Mã khuyến mãi' },
      { to: '/referrals', label: 'Giới thiệu bạn bè' },
      { to: '/campaigns', label: 'Chiến dịch thông báo' },
      { to: '/subscriptions', label: 'Gói hội viên Rider' },
    ],
  },
  {
    id: 'finance',
    label: 'TÀI CHÍNH & ĐỐI SOÁT',
    items: [
      { to: '/finance/earnings', label: 'Thu nhập' },
      { to: '/payouts', label: 'Chi trả tài xế' },
      {
        to: '/finance/driver-withdrawals',
        label: 'Tài xế rút tiền',
        badgeKey: 'withdrawals',
      },
      { to: '/finance/restaurant-withdrawals', label: 'Quán rút tiền' },
      { to: '/finance/reports', label: 'Báo cáo tài chính' },
      { to: '/finance/wallet-ledger', label: 'Sổ cái ví' },
    ],
  },
  {
    id: 'support',
    label: 'HỖ TRỢ & KHIẾU NẠI',
    items: [
      { to: '/support', label: 'Hỗ trợ khách hàng' },
      { to: '/disputes', label: 'Khiếu nại tranh chấp', badgeKey: 'disputes' },
      { to: '/website', label: 'Trang giới thiệu' },
    ],
  },
  {
    id: 'system',
    label: 'HỆ THỐNG',
    items: [
      { to: '/settings', label: 'Cài đặt hệ thống' },
      { to: '/team', label: 'Đội ngũ nhân sự' },
      { to: '/audit-log', label: 'Nhật ký kiểm toán' },
      { to: '/system-health', label: 'Trạng thái hệ thống' },
      { to: '/profile', label: 'Hồ sơ của tôi' },
      { to: '#logout', label: 'Đăng xuất', action: 'logout' },
    ],
  },
];

export const PAGE_TITLES: Record<string, { title: string; subtitle: string }> = {
  '/': {
    title: 'Bảng điều khiển',
    subtitle: 'Giám sát & điều hành đặt xe + đồ ăn theo thời gian thực',
  },
  '/dispatch': {
    title: 'Điều phối chuyến',
    subtitle: 'Gán tài xế và xử lý chuyến đang chờ',
  },
  '/live-map': {
    title: 'Bản đồ trực tiếp',
    subtitle: 'Theo dõi vị trí tài xế và đơn đang chạy',
  },
  '/rides': {
    title: 'Chuyến xe',
    subtitle: 'Tìm kiếm, lọc và can thiệp trạng thái chuyến',
  },
  '/regions': {
    title: 'Danh sách vùng',
    subtitle: 'Quản lý khu vực phục vụ, múi giờ và tiền tệ',
  },
  '/regions/add': {
    title: 'Thêm vùng',
    subtitle: 'Tạo vùng hoạt động mới và vẽ ranh giới trên bản đồ',
  },
  '/regions/edit': {
    title: 'Chỉnh sửa vùng',
    subtitle: 'Cập nhật thông tin và ranh giới vùng hoạt động',
  },
  '/vehicles': {
    title: 'Danh sách xe',
    subtitle: 'Quản lý loại phương tiện, giá cước và hoa hồng',
  },
  '/vehicles/add': {
    title: 'Thêm xe',
    subtitle: 'Tạo loại phương tiện mới và bảng giá theo vùng',
  },
  '/vehicles/edit': {
    title: 'Chỉnh sửa xe',
    subtitle: 'Cập nhật loại phương tiện và bảng giá theo vùng',
  },
  '/vehicle-requirements': {
    title: 'Danh sách yêu cầu',
    subtitle: 'Các trường thông tin tài xế cần cung cấp khi đăng ký xe',
  },
  '/vehicle-requirements/add': {
    title: 'Thêm yêu cầu',
    subtitle: 'Tạo trường yêu cầu mới cho hồ sơ phương tiện',
  },
  '/vehicle-requirements/edit': {
    title: 'Chỉnh sửa yêu cầu',
    subtitle: 'Cập nhật tên, loại dữ liệu và trạng thái yêu cầu',
  },
  '/riders': {
    title: 'Khách hàng',
    subtitle: 'Hồ sơ, lịch sử chuyến và khóa tài khoản',
  },
  '/riders/add': {
    title: 'Thêm khách hàng',
    subtitle: 'Tạo tài khoản khách hàng mới',
  },
  '/riders/edit': {
    title: 'Chi tiết khách hàng',
    subtitle: 'Xem và cập nhật thông tin khách hàng',
  },
  '/drivers': {
    title: 'Tài xế',
    subtitle: 'Duyệt hồ sơ, khóa tài khoản và theo dõi chuyến',
  },
  '/drivers/add': {
    title: 'Thêm tài xế',
    subtitle: 'Tạo tài khoản tài xế và gán vùng hoạt động',
  },
  '/drivers/edit': {
    title: 'Chỉnh sửa tài xế',
    subtitle: 'Cập nhật thông tin và cấp phép tài xế',
  },
  '/documents': {
    title: 'Giấy tờ hồ sơ',
    subtitle:
      'Danh mục loại giấy tờ / tuân thủ — bắt buộc cho tài xế và quán; xét duyệt hồ sơ tại Tài xế',
  },
  '/documents/add': {
    title: 'Thêm giấy tờ',
    subtitle: 'Tạo loại giấy tờ mới cần tải lên và xét duyệt',
  },
  '/documents/edit': {
    title: 'Chỉnh sửa giấy tờ',
    subtitle: 'Cập nhật loại giấy tờ và phạm vi áp dụng theo vùng',
  },
  '/compliance': {
    title: 'Tuân thủ quy định',
    subtitle: 'Chuyển tới danh mục giấy tờ hồ sơ (catalog tuân thủ)',
  },
  '/reviews': {
    title: 'Đánh giá',
    subtitle: 'Quản lý đánh giá tài xế, khách hàng và quán / shop',
  },
  '/badges': {
    title: 'Thành tích',
    subtitle: 'Định nghĩa huy hiệu, điểm XP và điều kiện đạt',
  },
  '/badges/add': {
    title: 'Thêm thành tích',
    subtitle: 'Tạo thành tích mới và cấu hình điều kiện',
  },
  '/badges/edit': {
    title: 'Chỉnh sửa thành tích',
    subtitle: 'Cập nhật thông tin và điều kiện thành tích',
  },
  '/deletion-requests': {
    title: 'Yêu cầu xóa tài khoản',
    subtitle: 'Xử lý yêu cầu xóa dữ liệu người dùng',
  },
  '/levels': {
    title: 'Cấp bậc',
    subtitle: 'Lộ trình thăng hạng tài xế và cơ chế reset hàng tháng',
  },
  '/levels/add': {
    title: 'Thêm cấp bậc',
    subtitle: 'Tạo định nghĩa cấp bậc mới cho tài xế',
  },
  '/levels/edit': {
    title: 'Chỉnh sửa cấp bậc',
    subtitle: 'Cập nhật XP, mô tả và quyền lợi cấp bậc',
  },
  '/food-orders': {
    title: 'Đơn đồ ăn',
    subtitle: 'Theo dõi trạng thái và chi tiết đơn giao',
  },
  '/restaurants': {
    title: 'Quán ăn / Đối tác',
    subtitle: 'Duyệt, tạm ngưng và quản lý trạng thái quán',
  },
  '/restaurants/add': {
    title: 'Thêm quán ăn',
    subtitle: 'Tạo hồ sơ quán ăn / đối tác mới',
  },
  '/restaurants/edit': {
    title: 'Chỉnh sửa quán ăn',
    subtitle: 'Cập nhật thông tin và danh mục quán ăn',
  },
  '/categories': {
    title: 'Danh mục món',
    subtitle: 'Nhóm món và sắp xếp hiển thị menu',
  },
  '/categories/add': {
    title: 'Thêm danh mục',
    subtitle: 'Tạo danh mục món ăn mới cho quán / đối tác',
  },
  '/categories/edit': {
    title: 'Chỉnh sửa danh mục',
    subtitle: 'Cập nhật tên, mô tả và trạng thái danh mục',
  },
  '/food-regions': {
    title: 'Khu vực giao đồ ăn',
    subtitle: 'Phạm vi giao hàng và phí giao theo vùng',
  },
  '/food-regions/add': {
    title: 'Thêm khu vực',
    subtitle: 'Tạo khu vực giao đồ ăn và ranh giới bản đồ',
  },
  '/food-regions/edit': {
    title: 'Chỉnh sửa khu vực',
    subtitle: 'Cập nhật thị trường, múi giờ và đa giác',
  },
  '/food-delivery': {
    title: 'Hệ thống giao đồ ăn',
    subtitle: 'Loại hình giao và khung giá theo khoảng cách',
  },
  '/food-delivery/add': {
    title: 'Thêm hệ thống giao đồ ăn',
    subtitle: 'Cấu hình phí, hoa hồng và khung giá KM',
  },
  '/food-delivery/edit': {
    title: 'Chỉnh sửa hệ thống giao đồ ăn',
    subtitle: 'Cập nhật dịch vụ giao và bảng giá',
  },
  '/city-routes': {
    title: 'Chuyến liên tỉnh',
    subtitle: 'Tuyến và giá cước liên tỉnh',
  },
  '/city-routes/add': {
    title: 'Thêm tuyến liên tỉnh',
    subtitle: 'Điểm đi, điểm đến và giá cơ sở',
  },
  '/city-routes/edit': {
    title: 'Chỉnh sửa tuyến liên tỉnh',
    subtitle: 'Cập nhật tuyến, tọa độ và giá cước',
  },
  '/time-slots': {
    title: 'Chuyến theo giờ',
    subtitle: 'Khung giờ cố định theo thị trường, giá cơ sở và sức chứa',
  },
  '/time-slots/add': {
    title: 'Thêm khung giờ',
    subtitle: 'Đặt giờ, ngày trong tuần và giá cơ sở',
  },
  '/time-slots/edit': {
    title: 'Chỉnh sửa khung giờ',
    subtitle: 'Cập nhật lịch, giá và trạng thái hoạt động',
  },
  '/promos': {
    title: 'Mã khuyến mãi',
    subtitle: 'Mã giảm giá, lượt dùng và trạng thái',
  },
  '/promos/add': {
    title: 'Thêm khuyến mãi',
    subtitle: 'Tạo mã giảm giá mới cho đặt xe và giao đồ ăn',
  },
  '/promos/edit': {
    title: 'Chỉnh sửa khuyến mãi',
    subtitle: 'Cập nhật mức giảm, hạn dùng và vùng áp dụng',
  },
  '/referrals': {
    title: 'Giới thiệu bạn bè',
    subtitle: 'Theo dõi mã mời và trạng thái thưởng ví',
  },
  '/settings/referrals': {
    title: 'Cài đặt giới thiệu',
    subtitle: 'Bật chương trình và mức thưởng theo thị trường',
  },
  '/campaigns': {
    title: 'Chiến dịch thông báo',
    subtitle: 'Gửi thông báo đẩy theo phân khúc',
  },
  '/campaigns/add': {
    title: 'Thêm chiến dịch thông báo',
    subtitle: 'Soạn nội dung, chọn đối tượng và lịch gửi',
  },
  '/campaigns/edit': {
    title: 'Chỉnh sửa chiến dịch thông báo',
    subtitle: 'Cập nhật nội dung hoặc lịch trình gửi',
  },
  '/partner-memberships': {
    title: 'Gói hội viên đối tác',
    subtitle: 'Duyệt đăng ký Cơ bản / Tiêu chuẩn / Cao cấp và cấp voucher',
  },
  '/subscriptions': {
    title: 'Gói hội viên Rider',
    subtitle: 'Gói ưu đãi theo tháng / năm cho khách',
  },
  '/subscriptions/add': {
    title: 'Thêm gói hội viên Rider',
    subtitle: 'Giá, chu kỳ và ưu đãi giảm cước / giao đồ ăn',
  },
  '/subscriptions/edit': {
    title: 'Chỉnh sửa gói hội viên Rider',
    subtitle: 'Cập nhật giá, thị trường và tính năng',
  },
  '/earnings': {
    title: 'Thu nhập',
    subtitle: 'Số dư ví tài xế và quán ăn',
  },
  '/finance/earnings': {
    title: 'Thu nhập',
    subtitle: 'Số dư ví tài xế và quán ăn có thể rút',
  },
  '/payouts': {
    title: 'Chi trả tài xế',
    subtitle: 'Chuyển tới duyệt rút tiền tài xế',
  },
  '/driver-withdrawals': {
    title: 'Tài xế rút tiền',
    subtitle: 'Duyệt yêu cầu rút tiền tài xế',
  },
  '/finance/driver-withdrawals': {
    title: 'Tài xế rút tiền',
    subtitle: 'Duyệt yêu cầu rút tiền tài xế',
  },
  '/restaurant-withdrawals': {
    title: 'Quán rút tiền',
    subtitle: 'Duyệt yêu cầu rút tiền đối tác quán',
  },
  '/finance/restaurant-withdrawals': {
    title: 'Quán rút tiền',
    subtitle: 'Duyệt yêu cầu rút tiền đối tác quán',
  },
  '/finance-reports': {
    title: 'Báo cáo tài chính',
    subtitle: 'Báo cáo doanh thu theo kỳ',
  },
  '/finance/reports': {
    title: 'Báo cáo tài chính',
    subtitle: 'Doanh thu, thanh toán và công nợ theo kỳ',
  },
  '/wallet-ledger': {
    title: 'Sổ cái ví',
    subtitle: 'Biến động nạp / chi / hoàn ví',
  },
  '/finance/wallet-ledger': {
    title: 'Sổ cái ví',
    subtitle: 'Ghi có / ghi nợ ví khách hàng và tài xế',
  },
  '/support': {
    title: 'Hỗ trợ khách hàng',
    subtitle: 'Ticket, câu trả lời mẫu và nhân viên hỗ trợ',
  },
  '/support/agents/add': {
    title: 'Thêm nhân viên hỗ trợ',
    subtitle: 'Tạo tài khoản nhân viên bàn hỗ trợ',
  },
  '/support/agents/edit': {
    title: 'Chỉnh sửa nhân viên hỗ trợ',
    subtitle: 'Cập nhật vai trò và hạn mức hoàn tiền',
  },
  '/disputes': {
    title: 'Khiếu nại tranh chấp',
    subtitle:
      'Khiếu nại liên quan đến chuyến xe và đơn đồ ăn, tiếp nhận từ ticket hỗ trợ hoặc do đội ngũ mở',
  },
  '/website': {
    title: 'Trang giới thiệu',
    subtitle: 'Landing, danh sách trang và FAQs',
  },
  '/website/pages/edit': {
    title: 'Chỉnh sửa trang',
    subtitle: 'Cập nhật tiêu đề và nội dung trang công khai',
  },
  '/website/faqs/add': {
    title: 'Thêm FAQ',
    subtitle: 'Thêm câu hỏi thường gặp cho website và ứng dụng',
  },
  '/website/faqs/edit': {
    title: 'Chỉnh sửa FAQ',
    subtitle: 'Cập nhật câu hỏi thường gặp',
  },
  '/settings': {
    title: 'Cài đặt hệ thống',
    subtitle: 'Thương hiệu, dịch vụ, tiền tệ và kết nối',
  },
  '/settings/brand': {
    title: 'Thương hiệu & Trang',
    subtitle: 'Tên, logo và màu sắc thương hiệu',
  },
  '/settings/localisation': {
    title: 'Ngôn ngữ & Địa phương',
    subtitle: 'Múi giờ và ngôn ngữ hỗ trợ',
  },
  '/settings/modules': {
    title: 'Mô-đun dịch vụ',
    subtitle: 'Bật/tắt dịch vụ khách hàng có thể đặt',
  },
  '/settings/rides': {
    title: 'Đặt xe',
    subtitle: 'Định giá, tìm tài xế và mã bắt đầu chuyến',
  },
  '/settings/parcels': {
    title: 'Giao hàng',
    subtitle: 'Giá, xác nhận giao, COD và bảo hiểm',
  },
  '/settings/surge': {
    title: 'Giá đột biến',
    subtitle: 'Tăng giá theo nhu cầu và giờ cao điểm',
  },
  '/settings/food-delivery': {
    title: 'Giao đồ ăn',
    subtitle: 'Điều phối, phí giao mặc định và xác nhận lấy hàng',
  },
  '/team': {
    title: 'Đội ngũ nhân sự',
    subtitle: 'Tài khoản quản trị và phân quyền',
  },
  '/team/add': {
    title: 'Thêm nhân sự',
    subtitle: 'Tạo tài khoản thành viên đội ngũ',
  },
  '/team/edit': {
    title: 'Chỉnh sửa nhân sự',
    subtitle: 'Cập nhật tài khoản và vai trò',
  },
  '/team/roles': {
    title: 'Vai trò',
    subtitle: 'Quy định quyền xem và thay đổi của từng thành viên',
  },
  '/team/roles/add': {
    title: 'Thêm vai trò',
    subtitle: 'Tạo vai trò mới và chọn quyền hạn',
  },
  '/team/roles/edit': {
    title: 'Chỉnh sửa vai trò',
    subtitle: 'Cập nhật tên, mô tả và quyền hạn',
  },
  '/audit-log': {
    title: 'Nhật ký kiểm toán',
    subtitle: 'Mọi thay đổi do quản trị viên thực hiện, sắp xếp mới nhất trước',
  },
  '/auditing': {
    title: 'Nhật ký kiểm toán',
    subtitle: 'Mọi thay đổi do quản trị viên thực hiện, sắp xếp mới nhất trước',
  },
  '/system-health': {
    title: 'Trạng thái hệ thống',
    subtitle: 'Sức khỏe dịch vụ và realtime',
  },
  '/profile': {
    title: 'Hồ sơ của tôi',
    subtitle: 'Thông tin tài khoản và bảo mật đăng nhập',
  },
};

export function resolvePageMeta(pathname: string): { title: string; subtitle: string } {
  if (PAGE_TITLES[pathname]) return PAGE_TITLES[pathname]!;
  const hit = Object.entries(PAGE_TITLES)
    .filter(([key]) => key !== '/' && pathname.startsWith(key))
    .sort((a, b) => b[0].length - a[0].length)[0];
  return hit?.[1] ?? PAGE_TITLES['/']!;
}

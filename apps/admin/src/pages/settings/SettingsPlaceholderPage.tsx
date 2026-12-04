import { useLocation } from 'react-router-dom';
import { settingsCrumbLabel } from '../../nav/settingsNav';
import '../ops/ops-shared.css';

export function SettingsPlaceholderPage() {
  const { pathname } = useLocation();
  const label = settingsCrumbLabel(pathname);

  return (
    <div className="settings-main">
      <header className="settings-block-head">
        <h2>{label}</h2>
        <p>
          Mục cài đặt này đang được hoàn thiện. Các thay đổi cấu hình chi tiết sẽ sớm có trên trang
          quản trị Hỏa Tiễn.
        </p>
      </header>
      <div className="empty-state-card" style={{ margin: '0.5rem 0 1rem' }}>
        <h2>Sắp ra mắt</h2>
        <p>Bạn vẫn có thể dùng các mục Thương hiệu, Ngôn ngữ, Mô-đun, Đặt xe, Giao hàng và Giá đột biến.</p>
      </div>
    </div>
  );
}

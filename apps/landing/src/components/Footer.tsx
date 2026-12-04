import { landingEnv } from '../config/env';
import { useLandingCms } from '../data/CmsContext';
import './Footer.css';

export function Footer() {
  const year = new Date().getFullYear();
  const { brandName, supportPhone, supportEmail, landing } = useLandingCms();

  return (
    <footer className="footer">
      <div className="container footer__grid">
        <div>
          <div className="footer__brand">
            <span className="footer__mark">H</span>
            <div>
              <strong>{brandName}</strong>
              <small>Ride &amp; Food</small>
            </div>
          </div>
          <p className="footer__blurb">
            {landing?.footerAbout ||
              'Nền tảng gọi xe và đặt đồ ăn tiếng Việt — nhanh, rõ giá, giao tận nơi.'}
          </p>
        </div>

        <div>
          <h3>Liên kết</h3>
          <a href="#dich-vu">Dịch vụ</a>
          <a href="#he-sinh-thai">Hệ sinh thái</a>
          <a href="#faq">FAQ</a>
          <a href="#lien-he">Liên hệ</a>
          <a href={landingEnv.riderWebUrl}>Mở Rider Web</a>
        </div>

        <div>
          <h3>Liên hệ</h3>
          <p>Hotline: {supportPhone}</p>
          <p>Email: {supportEmail}</p>
          <p>Giờ hỗ trợ: 07:00 – 22:00</p>
        </div>

        <div>
          <h3>Pháp lý</h3>
          <a href="#faq">Điều khoản sử dụng</a>
          <a href="#faq">Chính sách bảo mật</a>
        </div>
      </div>

      <div className="container footer__bottom">
        <span>
          {landing?.footerCopyright || `© ${year} ${brandName}. Giữ mọi quyền.`}
        </span>
        <span>Gọi Xe · Đặt Đồ Ăn · Tiếng Việt</span>
      </div>
    </footer>
  );
}

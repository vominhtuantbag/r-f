import { landingEnv } from '../config/env';
import { useLandingCms } from '../data/CmsContext';
import { DeviceMockup } from './DeviceMockup';
import './Hero.css';

export function Hero() {
  const { brandName, landing, modules } = useLandingCms();
  const title =
    landing?.bannerTitle || `${brandName}: Gọi Xe & Đặt Đồ Ăn`;
  const subtitle =
    landing?.bannerSubtitle ||
    'Xe ôm / xe 2 bánh với lộ trình trực tiếp, cộng thêm hàng trăm quán ngon giao nhanh và ưu đãi mỗi ngày.';

  return (
    <section className="hero" id="top">
      <div className="container hero__grid">
        <div className="hero__copy">
          <p className="section-kicker">Ride &amp; Food · Một ứng dụng</p>
          <h1 className="hero__title">
            {title}
            <span> nhanh — rõ giá — giao tận nơi</span>
          </h1>
          <p className="hero__lead">{subtitle}</p>
          <div className="hero__actions">
            <a className="btn btn-primary" href={landingEnv.riderWebUrl}>
              {modules.rides || modules.food
                ? 'Đặt xe & Đặt món trên Web'
                : 'Mở ứng dụng khách hàng'}
            </a>
            <a className="btn btn-secondary" href="#he-sinh-thai">
              Đăng ký Tài xế / Đối tác
            </a>
          </div>
          <ul className="hero__bullets">
            <li>Giá minh bạch trước khi đặt</li>
            <li>Theo dõi hành trình trực tiếp</li>
            <li>Thanh toán tiền mặt hoặc ví</li>
          </ul>
        </div>
        <div className="hero__visual">
          <DeviceMockup />
        </div>
      </div>
    </section>
  );
}

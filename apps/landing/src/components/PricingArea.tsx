import { landingEnv } from '../config/env';
import './PricingArea.css';

export function PricingArea() {
  return (
    <section className="section pricing" id="bang-gia">
      <div className="container pricing__panel">
        <div>
          <p className="section-kicker">Bảng giá &amp; Khu vực</p>
          <h2 className="section-title">Giá rõ trước khi đặt — phủ sóng khu vực đang mở</h2>
          <p className="section-lead">
            Cước xe tính theo lộ trình thực tế; phí giao đồ ăn hiển thị trước khi xác nhận. Khu vực
            hoạt động mở dần theo từng thị trường — kiểm tra ngay trong app Web.
          </p>
          <ul className="pricing__list">
            <li>Xe 2 bánh / xe ôm: ước tính giá trước, không phí ẩn</li>
            <li>Đồ ăn: phí ship &amp; ưu đãi hiện rõ trên từng đơn</li>
            <li>Khu vực: ưu tiên nội thành &amp; các thị xã đang phủ sóng GOXE</li>
          </ul>
        </div>
        <div className="pricing__cta">
          <p>Xem giá &amp; khu vực khả dụng trên ứng dụng Rider</p>
          <a className="btn btn-primary" href={landingEnv.riderWebUrl}>
            Đặt xe ngay
          </a>
        </div>
      </div>
    </section>
  );
}

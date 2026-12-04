import './DeviceMockup.css';

/** Lightweight UI mock — Gọi Xe + Đồ Ăn screens without external assets. */
export function DeviceMockup() {
  return (
    <div className="mock" aria-hidden>
      <div className="mock__glow" />
      <div className="mock__phone mock__phone--back">
        <div className="mock__screen mock__screen--food">
          <div className="mock__bar">
            <span>Đồ Ăn</span>
            <em>Giao đến · Sông Đốc</em>
          </div>
          <div className="mock__search">Hôm nay ăn gì nhỉ?</div>
          <div className="mock__banner" />
          <div className="mock__chips">
            <i>Cơm</i>
            <i>Trà sữa</i>
            <i>Bún / Phở</i>
          </div>
          <div className="mock__dish">
            <b>Phở bò tái</b>
            <span>55.000 đ</span>
          </div>
          <div className="mock__dish">
            <b>Trà Lựu Đỏ</b>
            <span>39.000 đ</span>
          </div>
        </div>
      </div>

      <div className="mock__phone mock__phone--front">
        <div className="mock__screen mock__screen--ride">
          <div className="mock__bar">
            <span>Đặt xe</span>
            <em>Nhập điểm đón, điểm đến</em>
          </div>
          <div className="mock__route">
            <div>
              <small>Điểm đón</small>
              <strong>Vị trí hiện tại</strong>
            </div>
            <div>
              <small>Điểm đến</small>
              <strong>Bạn muốn đi đến đâu?</strong>
            </div>
          </div>
          <div className="mock__map">
            <span className="mock__pin mock__pin--a" />
            <span className="mock__pin mock__pin--b" />
            <span className="mock__line" />
          </div>
          <div className="mock__fare">
            <span>Xe 2 bánh</span>
            <strong>Tổng thanh toán · minh bạch</strong>
          </div>
          <div className="mock__cta">ĐẶT XE</div>
        </div>
      </div>
    </div>
  );
}

import './Services.css';

const SERVICES = [
  {
    id: 'goi-xe',
    title: 'Gọi Xe Nhanh Chóng',
    lead: 'Xe ôm / xe 2 bánh — đặt trong vài chạm, biết giá trước khi đi.',
    points: [
      'Xem trước giá minh bạch theo lộ trình',
      'Theo dõi hành trình trực tiếp trên bản đồ',
      'Ưu tiên tài xế quen khi họ đang gần bạn',
    ],
  },
  {
    id: 'do-an',
    title: 'Đặt Đồ Ăn Tận Nơi',
    lead: 'Hàng trăm quán ngon gần bạn, ship nhanh và ưu đãi mỗi ngày.',
    points: [
      'Khám phá quán & món theo danh mục gần bạn',
      'Mã giảm giá / ưu đãi cập nhật hằng ngày',
      'Giỏ hàng gộp đơn tiện lợi, thanh toán linh hoạt',
    ],
  },
] as const;

export function Services() {
  return (
    <section className="section services" id="dich-vu">
      <div className="container">
        <p className="section-kicker">Dịch vụ nổi bật</p>
        <h2 className="section-title">Hai dịch vụ — một trải nghiệm GOXE</h2>
        <p className="section-lead">
          Di chuyển trong thành phố hay đói bụng giữa buổi — mở GOXE là có cả Gọi Xe lẫn Đặt Đồ Ăn.
        </p>

        <div className="services__grid">
          {SERVICES.map((s) => (
            <article key={s.id} className="service-card" id={s.id}>
              <div className={`service-card__icon service-card__icon--${s.id}`} aria-hidden />
              <h3>{s.title}</h3>
              <p>{s.lead}</p>
              <ul>
                {s.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

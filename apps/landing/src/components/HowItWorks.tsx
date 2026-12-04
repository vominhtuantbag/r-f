import './HowItWorks.css';

const STEPS = [
  {
    n: '01',
    title: 'Chọn dịch vụ',
    body: 'Gọi Xe (xe ôm / xe 2 bánh) hoặc Đồ Ăn — chọn đúng nhu cầu trong một lần mở app.',
  },
  {
    n: '02',
    title: 'Xác nhận điểm & giá',
    body: 'Nhập điểm đón/giao hoặc chọn quán. Xem giá minh bạch trước khi bấm xác nhận.',
  },
  {
    n: '03',
    title: 'Theo dõi & nhận tận nơi',
    body: 'Bám sát hành trình trên bản đồ. Tài xế/đơn giao đến — bạn chỉ việc nhận.',
  },
] as const;

export function HowItWorks() {
  return (
    <section className="section how" id="cach-dung">
      <div className="container">
        <p className="section-kicker">Đơn giản hoá</p>
        <h2 className="section-title">Đặt chuyến &amp; Đặt món chỉ trong 3 bước</h2>
        <p className="section-lead">
          Quy trình gọn, tiếng Việt rõ ràng — dành cho cả người mới dùng lần đầu.
        </p>

        <ol className="how__grid">
          {STEPS.map((step) => (
            <li key={step.n} className="how__step">
              <span className="how__n">{step.n}</span>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

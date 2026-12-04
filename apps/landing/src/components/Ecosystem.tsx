import { landingEnv } from '../config/env';
import './Ecosystem.css';

const ROLES = [
  {
    id: 'khach-hang',
    anchor: undefined,
    title: 'Khách hàng (Rider)',
    body: 'Đặt xe ôm, đặt đồ ăn, theo dõi đơn và thanh toán linh hoạt ngay trên Web.',
    cta: 'Mở ứng dụng Rider',
    hrefKey: 'rider' as const,
  },
  {
    id: 'tai-xe',
    anchor: 'tai-xe',
    title: 'Tài xế (Driver)',
    body: 'Nhận chuyến gần bạn, thu nhập rõ ràng theo ca — linh hoạt thời gian chạy.',
    cta: 'Đăng ký / Mở Driver',
    hrefKey: 'driver' as const,
  },
  {
    id: 'doi-tac',
    anchor: 'doi-tac',
    title: 'Đối tác Quán ăn (Partner)',
    body: 'Đưa quán lên GOXE, nhận đơn online, quản lý menu và trạng thái quán.',
    cta: 'Đăng ký / Mở Partner',
    hrefKey: 'partner' as const,
  },
] as const;

function resolveHref(key: 'rider' | 'driver' | 'partner'): string {
  if (key === 'rider') return landingEnv.riderWebUrl;
  if (key === 'driver') return landingEnv.driverWebUrl;
  return landingEnv.partnerWebUrl;
}

export function Ecosystem() {
  return (
    <section className="section ecosystem" id="he-sinh-thai">
      <div className="container">
        <p className="section-kicker">Hệ sinh thái GOXE</p>
        <h2 className="section-title">Ba vai trò — cùng một nền tảng</h2>
        <p className="section-lead">
          Dù bạn là khách đặt xe/đặt món, tài xế, hay chủ quán — mỗi cổng Web đều sẵn sàng.
        </p>

        <div className="ecosystem__grid">
          {ROLES.map((role) => (
            <article
              key={role.id}
              className="eco-card"
              id={role.anchor}
            >
              <h3>{role.title}</h3>
              <p>{role.body}</p>
              <a className="btn btn-primary" href={resolveHref(role.hrefKey)}>
                {role.cta}
              </a>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

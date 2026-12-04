import { Link } from 'react-router-dom';
import { resolvePageMeta } from '../nav/menu';

interface Props {
  path: string;
  hints?: string[];
}

/** Navigable Vietnamese module shell for routes not yet fully wired to live tables. */
export function ModulePlaceholder({ path, hints = [] }: Props) {
  const meta = resolvePageMeta(path);
  const isTimeSlots = path === '/time-slots';
  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>{meta.title}</h2>
      <p className="muted">{meta.subtitle}</p>
      <p>
        {isTimeSlots
          ? 'Không có bảng time-slots trong schema. Chuyến đặt trước được lưu trên rides.scheduled_at — quản lý qua danh sách chuyến xe.'
          : 'Mô-đun đã sẵn sàng điều hướng. Dữ liệu chi tiết sẽ nối tiếp từ Supabase / mock seed khi bảng tương ứng được kích hoạt.'}
      </p>
      {hints.length > 0 ? (
        <ul>
          {hints.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>
      ) : null}
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.75rem' }}>
        <Link to="/" className="btn btn-ghost">
          Về bảng điều khiển
        </Link>
        <Link to="/rides" className="btn">
          Xem chuyến xe
        </Link>
      </div>
    </div>
  );
}

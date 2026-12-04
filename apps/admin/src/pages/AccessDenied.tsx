import { useAuth } from '../auth/AuthContext';

export function AccessDenied() {
  const { deniedMessage, clearDenied, signOut } = useAuth();

  return (
    <div className="auth-screen">
      <div className="auth-card" style={{ textAlign: 'center' }}>
        <div
          className="badge badge-danger"
          style={{ margin: '0 auto 0.75rem', padding: '0.35rem 0.75rem' }}
        >
          Truy cập bị từ chối
        </div>
        <h1>Không đủ quyền</h1>
        <p className="lead">
          {deniedMessage || 'Tài khoản không có quyền Quản trị viên'}
        </p>
        <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center' }}>
          <button
            type="button"
            className="btn"
            onClick={() => {
              void signOut().then(() => clearDenied());
            }}
          >
            Quay lại đăng nhập
          </button>
        </div>
      </div>
    </div>
  );
}

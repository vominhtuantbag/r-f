import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { AccessDenied } from '../pages/AccessDenied';

export function RequireStaff() {
  const { status } = useAuth();

  if (status === 'loading') {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <p className="muted">Đang kiểm tra phiên đăng nhập…</p>
        </div>
      </div>
    );
  }

  if (status === 'denied') {
    return <AccessDenied />;
  }

  if (status !== 'authenticated') {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}

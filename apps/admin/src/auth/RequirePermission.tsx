import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { usePermissions } from './PermissionsContext';
import { canAccessPath } from './permissions';

/**
 * Chặn route /admin/* theo quyền hiệu lực của nhân sự đang đăng nhập.
 * Đặt bên trong RequireStaff + PermissionsProvider.
 */
export function RequirePermission() {
  const { pathname } = useLocation();
  const { ready, permissionIds, fullAccess, homePath } = usePermissions();

  if (!ready) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <p className="muted">Đang tải quyền truy cập…</p>
        </div>
      </div>
    );
  }

  if (!canAccessPath(pathname, permissionIds, fullAccess)) {
    return <Navigate to={homePath} replace />;
  }

  return <Outlet />;
}

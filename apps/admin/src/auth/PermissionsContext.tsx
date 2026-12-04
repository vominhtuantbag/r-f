import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from './AuthContext';
import {
  clearAdminPermissionGate,
  setAdminPermissionGate,
} from './adminPermissionGate';
import {
  DRIVER_MANAGE_PERMISSION,
  DRIVER_VIEW_PERMISSION,
  filterNavByPermissions,
  firstAllowedPath,
  hasAnyPermission,
  loadRoleForUser,
  resolvePermissionIds,
  type PermissionId,
} from './permissions';
import { ADMIN_NAV, type AdminNavGroup } from '../nav/menu';

interface PermissionsContextValue {
  ready: boolean;
  fullAccess: boolean;
  permissionIds: Set<string>;
  nav: AdminNavGroup[];
  homePath: string;
  can: (...anyOf: PermissionId[]) => boolean;
  canManageDrivers: boolean;
  canViewDrivers: boolean;
}

const PermissionsContext = createContext<PermissionsContextValue | null>(null);

export function PermissionsProvider({ children }: { children: ReactNode }) {
  const { user, status } = useAuth();
  const [ready, setReady] = useState(false);
  const [fullAccess, setFullAccess] = useState(false);
  const [permissionIds, setPermissionIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (status === 'loading') {
        setReady(false);
        return;
      }
      if (status !== 'authenticated' || !user) {
        if (!cancelled) {
          clearAdminPermissionGate();
          setPermissionIds(new Set());
          setFullAccess(false);
          setReady(true);
        }
        return;
      }

      setReady(false);
      const role = await loadRoleForUser(user);
      if (cancelled) return;
      const resolved = resolvePermissionIds(user, role);
      setAdminPermissionGate({ fullAccess: resolved.fullAccess, ids: resolved.ids });
      setPermissionIds(resolved.ids);
      setFullAccess(resolved.fullAccess);
      setReady(true);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [user, status]);

  const can = useCallback(
    (...anyOf: PermissionId[]) => hasAnyPermission(permissionIds, fullAccess, anyOf),
    [permissionIds, fullAccess],
  );

  const nav = useMemo(
    () => filterNavByPermissions(ADMIN_NAV, permissionIds, fullAccess),
    [permissionIds, fullAccess],
  );

  const homePath = useMemo(
    () => firstAllowedPath(permissionIds, fullAccess),
    [permissionIds, fullAccess],
  );

  const value = useMemo<PermissionsContextValue>(
    () => ({
      ready,
      fullAccess,
      permissionIds,
      nav,
      homePath,
      can,
      canManageDrivers: can(DRIVER_MANAGE_PERMISSION),
      canViewDrivers: can(DRIVER_VIEW_PERMISSION, DRIVER_MANAGE_PERMISSION),
    }),
    [ready, fullAccess, permissionIds, nav, homePath, can],
  );

  return (
    <PermissionsContext.Provider value={value}>{children}</PermissionsContext.Provider>
  );
}

export function usePermissions(): PermissionsContextValue {
  const ctx = useContext(PermissionsContext);
  if (!ctx) throw new Error('usePermissions must be used within PermissionsProvider');
  return ctx;
}

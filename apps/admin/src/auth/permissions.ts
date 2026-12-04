import type { User } from '@ridefood/types';
import { isAdminRole } from '@ridefood/supabase';
import {
  ALL_PERMISSION_IDS,
  MANAGER_PERMISSION_IDS,
  getRole,
  type TeamRole,
} from '../data/teamApi';
import type { AdminNavGroup, AdminNavItem } from '../nav/menu';

export type PermissionId = string;

/** Quyền tối thiểu cho support_agent khi chưa có snapshot / vai trò UI. */
const DEFAULT_SUPPORT_PERMISSIONS = [
  'overview.dashboard',
  'support.tickets_view',
  'support.tickets_manage',
  'disputes.view',
  'disputes.manage',
  'people.riders_view',
  'rides.view',
  'food.view',
] as const;

/**
 * Map đường dẫn → cần ÍT NHẤT một permission trong `anyOf`.
 * `anyOf: []` = luôn cho phép (hồ sơ / đăng xuất).
 */
export const ROUTE_PERMISSION_RULES: Array<{
  match: (pathname: string) => boolean;
  anyOf: PermissionId[];
}> = [
  { match: (p) => p === '/' || p === '', anyOf: ['overview.dashboard', 'overview.market'] },
  {
    match: (p) => p.startsWith('/dispatch'),
    anyOf: ['rides.dispatch_phone', 'rides.view'],
  },
  {
    match: (p) => p.startsWith('/live-map'),
    anyOf: ['rides.view', 'overview.dashboard'],
  },
  { match: (p) => p.startsWith('/rides'), anyOf: ['rides.view', 'rides.cancel_sos_refund'] },
  {
    match: (p) =>
      p.startsWith('/regions') ||
      p.startsWith('/vehicles') ||
      p.startsWith('/vehicle-requirements'),
    anyOf: ['fleet.manage'],
  },
  {
    match: (p) => p.startsWith('/riders'),
    anyOf: ['people.riders_view', 'people.riders_manage'],
  },
  {
    match: (p) => p === '/drivers/add' || p.startsWith('/drivers/edit'),
    anyOf: ['people.drivers_manage'],
  },
  {
    match: (p) => p.startsWith('/drivers'),
    anyOf: ['people.drivers_view', 'people.drivers_manage'],
  },
  {
    match: (p) => p.startsWith('/documents') || p.startsWith('/compliance'),
    anyOf: ['people.documents', 'people.drivers_view'],
  },
  {
    match: (p) => p.startsWith('/reviews'),
    anyOf: ['people.reviews_view', 'people.reviews_moderate'],
  },
  {
    match: (p) => p.startsWith('/badges') || p.startsWith('/levels'),
    anyOf: ['growth.promos'],
  },
  {
    match: (p) =>
      p.startsWith('/food-orders') ||
      p.startsWith('/restaurants') ||
      p.startsWith('/categories') ||
      p.startsWith('/food-regions') ||
      p.startsWith('/food-delivery'),
    anyOf: ['food.view', 'food.manage'],
  },
  {
    match: (p) => p.startsWith('/city-routes') || p.startsWith('/time-slots'),
    anyOf: ['intercity.manage'],
  },
  {
    match: (p) => p.startsWith('/promos') || p.startsWith('/subscriptions'),
    anyOf: ['growth.promos'],
  },
  { match: (p) => p.startsWith('/campaigns'), anyOf: ['growth.campaigns'] },
  { match: (p) => p.startsWith('/referrals'), anyOf: ['growth.referrals'] },
  {
    match: (p) =>
      p.startsWith('/finance') ||
      p === '/earnings' ||
      p === '/payouts' ||
      p.includes('withdrawals') ||
      p === '/wallet-ledger' ||
      p === '/finance-reports',
    anyOf: [
      'finance.withdrawals_view',
      'finance.withdrawals_manage',
      'finance.reports',
    ],
  },
  {
    match: (p) => p.startsWith('/support'),
    anyOf: ['support.tickets_view', 'support.tickets_manage'],
  },
  {
    match: (p) => p.startsWith('/disputes'),
    anyOf: ['disputes.view', 'disputes.manage'],
  },
  { match: (p) => p.startsWith('/website'), anyOf: ['support.website'] },
  { match: (p) => p.startsWith('/settings'), anyOf: ['admin.settings'] },
  { match: (p) => p.startsWith('/team'), anyOf: ['admin.team'] },
  { match: (p) => p.startsWith('/audit'), anyOf: ['admin.audit'] },
  {
    match: (p) => p.startsWith('/system-health') || p.startsWith('/failed-jobs'),
    anyOf: ['admin.health', 'admin.jobs'],
  },
  { match: (p) => p.startsWith('/profile'), anyOf: [] },
];

/** Map từng mục sidebar → permission (OR). */
export const NAV_ITEM_PERMISSIONS: Record<string, PermissionId[]> = {
  '/': ['overview.dashboard', 'overview.market'],
  '/dispatch': ['rides.dispatch_phone', 'rides.view'],
  '/live-map': ['rides.view', 'overview.dashboard'],
  '/rides': ['rides.view', 'rides.cancel_sos_refund'],
  '/regions': ['fleet.manage'],
  '/vehicles': ['fleet.manage'],
  '/vehicle-requirements': ['fleet.manage'],
  '/riders': ['people.riders_view', 'people.riders_manage'],
  '/drivers': ['people.drivers_view', 'people.drivers_manage'],
  '/documents': ['people.documents', 'people.drivers_view'],
  '/compliance': ['people.documents', 'people.drivers_view'],
  '/reviews': ['people.reviews_view', 'people.reviews_moderate'],
  '/badges': ['growth.promos'],
  '/levels': ['growth.promos'],
  '/food-orders': ['food.view', 'food.manage'],
  '/restaurants': ['food.view', 'food.manage'],
  '/categories': ['food.view', 'food.manage'],
  '/food-regions': ['food.view', 'food.manage'],
  '/food-delivery': ['food.view', 'food.manage'],
  '/city-routes': ['intercity.manage'],
  '/time-slots': ['intercity.manage'],
  '/promos': ['growth.promos'],
  '/referrals': ['growth.referrals'],
  '/campaigns': ['growth.campaigns'],
  '/subscriptions': ['growth.promos'],
  '/finance/earnings': ['finance.withdrawals_view', 'finance.reports'],
  '/payouts': ['finance.withdrawals_view', 'finance.withdrawals_manage'],
  '/finance/driver-withdrawals': ['finance.withdrawals_view', 'finance.withdrawals_manage'],
  '/finance/restaurant-withdrawals': [
    'finance.withdrawals_view',
    'finance.withdrawals_manage',
  ],
  '/finance/reports': ['finance.reports'],
  '/finance/wallet-ledger': ['finance.reports'],
  '/support': ['support.tickets_view', 'support.tickets_manage'],
  '/disputes': ['disputes.view', 'disputes.manage'],
  '/website': ['support.website'],
  '/settings': ['admin.settings'],
  '/team': ['admin.team'],
  '/audit-log': ['admin.audit'],
  '/system-health': ['admin.health', 'admin.jobs'],
  '/profile': [],
};

export function normalizePermissionIds(ids: Iterable<string> | null | undefined): string[] {
  const allowed = new Set(ALL_PERMISSION_IDS);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of ids ?? []) {
    const id = String(raw).trim();
    if (!id || !allowed.has(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

export function resolvePermissionIds(
  user: User | null | undefined,
  role: TeamRole | null,
): {
  ids: Set<string>;
  fullAccess: boolean;
} {
  if (!user) return { ids: new Set(), fullAccess: false };

  if (user.role === 'superadmin') {
    return { ids: new Set(ALL_PERMISSION_IDS), fullAccess: true };
  }

  if (role?.isEverything) {
    return { ids: new Set(ALL_PERMISSION_IDS), fullAccess: true };
  }

  const fromProfile = normalizePermissionIds(user.staffPermissionIds);
  if (fromProfile.length > 0) {
    return { ids: new Set(fromProfile), fullAccess: false };
  }

  if (role?.permissionIds?.length) {
    return { ids: new Set(normalizePermissionIds(role.permissionIds)), fullAccess: false };
  }

  // Fallback theo profiles.role khi chưa gán staff_role_key / snapshot
  if (user.role === 'support_agent') {
    return { ids: new Set(DEFAULT_SUPPORT_PERMISSIONS), fullAccess: false };
  }
  if (user.role === 'admin' && isAdminRole(user.role) && !user.staffRoleKey) {
    // Admin bootstrap chưa gán vai trò UI → quyền Manager (không gồm admin.*)
    return { ids: new Set(MANAGER_PERMISSION_IDS), fullAccess: false };
  }

  return { ids: new Set(), fullAccess: false };
}

export async function loadRoleForUser(user: User | null): Promise<TeamRole | null> {
  if (!user?.staffRoleKey) return null;
  try {
    return await getRole(user.staffRoleKey);
  } catch {
    return null;
  }
}

export function hasAnyPermission(
  granted: Set<string>,
  fullAccess: boolean,
  anyOf: PermissionId[],
): boolean {
  if (fullAccess) return true;
  if (anyOf.length === 0) return true;
  return anyOf.some((id) => granted.has(id));
}

export function canAccessPath(
  pathname: string,
  granted: Set<string>,
  fullAccess: boolean,
): boolean {
  const path = pathname.split('?')[0] || '/';
  const rule = ROUTE_PERMISSION_RULES.find((r) => r.match(path));
  if (!rule) {
    return fullAccess;
  }
  return hasAnyPermission(granted, fullAccess, rule.anyOf);
}

export function filterNavByPermissions(
  nav: AdminNavGroup[],
  granted: Set<string>,
  fullAccess: boolean,
): AdminNavGroup[] {
  return nav
    .map((group) => {
      const items = group.items
        .map((item) => filterNavItem(item, granted, fullAccess))
        .filter((x): x is AdminNavItem => Boolean(x));
      return { ...group, items };
    })
    .filter((g) => g.items.length > 0);
}

function filterNavItem(
  item: AdminNavItem,
  granted: Set<string>,
  fullAccess: boolean,
): AdminNavItem | null {
  if (item.action === 'logout') return item;
  const required = NAV_ITEM_PERMISSIONS[item.to] ?? [];
  if (!hasAnyPermission(granted, fullAccess, required)) return null;
  if (item.children?.length) {
    const children = item.children.filter((c) => {
      const req = NAV_ITEM_PERMISSIONS[c.to] ?? required;
      return hasAnyPermission(granted, fullAccess, req);
    });
    return { ...item, children };
  }
  return item;
}

export function firstAllowedPath(granted: Set<string>, fullAccess: boolean): string {
  if (hasAnyPermission(granted, fullAccess, ['overview.dashboard', 'overview.market'])) {
    return '/';
  }
  for (const [to, anyOf] of Object.entries(NAV_ITEM_PERMISSIONS)) {
    if (to === '/profile') continue;
    if (hasAnyPermission(granted, fullAccess, anyOf)) return to;
  }
  return '/profile';
}

export const DRIVER_MANAGE_PERMISSION = 'people.drivers_manage';
export const DRIVER_VIEW_PERMISSION = 'people.drivers_view';

export const PERMISSION_DENIED_VI =
  'Bạn không có quyền thực hiện thao tác này. Liên hệ quản trị viên nếu cần cấp quyền.';

export const DRIVER_CREATE_DENIED_VI =
  'Bạn không có quyền tạo tài khoản tài xế. Cần quyền «Duyệt, sửa, khóa và nạp tiền cho tài xế».';

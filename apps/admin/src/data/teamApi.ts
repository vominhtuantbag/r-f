import {
  getSupabase,
  isSupabaseMockMode,
  provisionStaffAccount,
  type StaffProvisionRole,
} from '@ridefood/supabase';
import { adminUsesSupabase } from '../lib/adminDataMode';
import { assertAdminWritable } from '../lib/adminWriteGate';
import { createAdminModuleStore, cloneJson } from '../lib/adminModuleStore';

/* ─── Permissions catalog ─── */

export type PermissionGroupId =
  | 'overview'
  | 'rides'
  | 'people'
  | 'fleet'
  | 'food'
  | 'intercity'
  | 'growth'
  | 'finance'
  | 'disputes'
  | 'support'
  | 'admin';

export interface PermissionDef {
  id: string;
  group: PermissionGroupId;
  label: string;
}

export const PERMISSION_GROUPS: Array<{ id: PermissionGroupId; title: string }> = [
  { id: 'overview', title: 'Tổng quan' },
  { id: 'rides', title: 'Đặt xe' },
  { id: 'people', title: 'Người dùng & Tài xế' },
  { id: 'fleet', title: 'Đội xe & Vùng' },
  { id: 'food', title: 'Giao đồ ăn' },
  { id: 'intercity', title: 'Liên tỉnh' },
  { id: 'growth', title: 'Tăng trưởng' },
  { id: 'finance', title: 'Tài chính' },
  { id: 'disputes', title: 'Khiếu nại' },
  { id: 'support', title: 'Hỗ trợ & Website' },
  { id: 'admin', title: 'Quản trị hệ thống' },
];

export const PERMISSIONS: PermissionDef[] = [
  { id: 'overview.dashboard', group: 'overview', label: 'Xem bảng điều khiển' },
  { id: 'overview.market', group: 'overview', label: 'Xem phân tích thị trường' },
  {
    id: 'overview.export_csv',
    group: 'overview',
    label: 'Xuất danh sách ra CSV (chỉ danh sách vai trò được phép xem)',
  },

  { id: 'rides.view', group: 'rides', label: 'Xem chuyến xe và nhật ký đặt chuyến' },
  {
    id: 'rides.cancel_sos_refund',
    group: 'rides',
    label: 'Hủy chuyến, xử lý cảnh báo SOS và hoàn tiền chuyến',
  },
  { id: 'rides.dispatch_phone', group: 'rides', label: 'Điều phối chuyến qua điện thoại' },

  { id: 'people.riders_view', group: 'people', label: 'Xem khách hàng' },
  {
    id: 'people.riders_manage',
    group: 'people',
    label: 'Thêm, sửa, khóa và nạp tiền cho khách hàng',
  },
  { id: 'people.drivers_view', group: 'people', label: 'Xem tài xế và tuân thủ hồ sơ' },
  {
    id: 'people.drivers_manage',
    group: 'people',
    label: 'Duyệt, sửa, khóa và nạp tiền cho tài xế',
  },
  { id: 'people.documents', group: 'people', label: 'Quản lý các loại giấy tờ bắt buộc' },
  { id: 'people.deletion_view', group: 'people', label: 'Xem yêu cầu xóa tài khoản' },
  {
    id: 'people.deletion_manage',
    group: 'people',
    label: 'Xóa tài khoản khách hàng, tài xế, đối tác và từ chối yêu cầu xóa',
  },
  { id: 'people.reviews_view', group: 'people', label: 'Xem đánh giá tài xế và quán ăn' },
  { id: 'people.reviews_moderate', group: 'people', label: 'Ẩn và khôi phục đánh giá' },

  {
    id: 'fleet.manage',
    group: 'fleet',
    label: 'Quản lý vùng hoạt động, loại phương tiện và yêu cầu phương tiện',
  },

  { id: 'food.view', group: 'food', label: 'Xem đơn đồ ăn và quán ăn' },
  {
    id: 'food.manage',
    group: 'food',
    label:
      'Quản lý quán ăn, danh mục món, khu vực giao đồ ăn và loại hình giao hàng; hoàn tiền đơn đồ ăn',
  },

  {
    id: 'intercity.manage',
    group: 'intercity',
    label: 'Quản lý tuyến đường liên tỉnh và khung giờ',
  },

  {
    id: 'growth.promos',
    group: 'growth',
    label: 'Quản lý mã khuyến mãi, gói hội viên, thành tích và cấp bậc',
  },
  {
    id: 'growth.campaigns',
    group: 'growth',
    label: 'Gửi chiến dịch thông báo đẩy tới khách hàng, tài xế và đối tác quán ăn',
  },
  {
    id: 'growth.referrals',
    group: 'growth',
    label: 'Xem lượt giới thiệu và hủy lượt chờ xử lý',
  },

  {
    id: 'finance.withdrawals_view',
    group: 'finance',
    label: 'Xem yêu cầu rút tiền, thu nhập và lịch sử chi trả',
  },
  {
    id: 'finance.withdrawals_manage',
    group: 'finance',
    label: 'Duyệt, từ chối và chi trả rút tiền; tạm giữ chi trả; lên lịch email báo cáo tài chính',
  },
  {
    id: 'finance.reports',
    group: 'finance',
    label: 'Xem báo cáo tài chính và sổ cái ví',
  },

  {
    id: 'disputes.view',
    group: 'disputes',
    label: 'Xem khiếu nại trên chuyến xe và đơn đồ ăn',
  },
  {
    id: 'disputes.manage',
    group: 'disputes',
    label: 'Mở, phân công, rà soát và quyết định xử lý khiếu nại',
  },

  { id: 'support.tickets_view', group: 'support', label: 'Xem mọi ticket hỗ trợ' },
  {
    id: 'support.tickets_manage',
    group: 'support',
    label:
      'Phản hồi, phân công và xử lý ticket hỗ trợ; quản lý nhân viên hỗ trợ và câu trả lời mẫu',
  },
  {
    id: 'support.website',
    group: 'support',
    label: 'Quản lý trang giới thiệu, FAQs và yêu cầu liên hệ',
  },

  {
    id: 'admin.settings',
    group: 'admin',
    label: 'Thay đổi cài đặt (thanh toán, tích hợp, thương hiệu)',
  },
  { id: 'admin.team', group: 'admin', label: 'Quản lý thành viên đội ngũ và vai trò' },
  { id: 'admin.audit', group: 'admin', label: 'Xem nhật ký kiểm toán' },
  { id: 'admin.health', group: 'admin', label: 'Xem tình trạng hệ thống và tác vụ lỗi' },
  { id: 'admin.jobs', group: 'admin', label: 'Chạy lại và xóa các tác vụ lỗi' },
];

export const ALL_PERMISSION_IDS = PERMISSIONS.map((p) => p.id);

/** Manager defaults: everything except administration group. */
export const MANAGER_PERMISSION_IDS = PERMISSIONS.filter((p) => p.group !== 'admin').map(
  (p) => p.id,
);

export function permissionLabel(id: string): string {
  return PERMISSIONS.find((p) => p.id === id)?.label ?? id;
}

/* ─── Roles ─── */

export interface TeamRole {
  id: string;
  name: string;
  description: string;
  /** Built-in system role (Owner) cannot be deleted; permissions may be locked. */
  isSystem: boolean;
  /** Full access — ignore permission list. */
  isEverything: boolean;
  permissionIds: string[];
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  roleId: string;
  isActive: boolean;
  lastSignedInAt: string | null;
  /** Marks the seeded current admin account. */
  isCurrentUser: boolean;
}

function hoursAgo(n: number): string {
  return new Date(Date.now() - n * 3600000).toISOString();
}

const rolesSeed: TeamRole[] = [
  {
    id: 'role-owner',
    name: 'Chủ sở hữu (superadmin)',
    description:
      'Toàn quyền truy cập (profiles.role = superadmin), bao gồm tài khoản quản trị và cài đặt.',
    isSystem: true,
    isEverything: true,
    permissionIds: [...ALL_PERMISSION_IDS],
  },
  {
    id: 'role-manager',
    name: 'Quản lý',
    description: 'Vận hành hằng ngày. Không thể thay đổi cài đặt hoặc tài khoản quản trị.',
    isSystem: false,
    isEverything: false,
    permissionIds: [...MANAGER_PERMISSION_IDS],
  },
  {
    id: 'role-dispatcher',
    name: 'Điều phối viên',
    description: 'Điều phối chuyến và hỗ trợ vận hành đặt xe.',
    isSystem: false,
    isEverything: false,
    permissionIds: [
      'overview.dashboard',
      'rides.view',
      'rides.cancel_sos_refund',
      'rides.dispatch_phone',
      'people.riders_view',
      'people.drivers_view',
      'fleet.manage',
    ],
  },
  {
    id: 'role-support',
    name: 'Nhân viên hỗ trợ',
    description: 'Xử lý ticket hỗ trợ và khiếu nại cơ bản.',
    isSystem: false,
    isEverything: false,
    permissionIds: [
      'overview.dashboard',
      'support.tickets_view',
      'support.tickets_manage',
      'disputes.view',
      'people.riders_view',
      'rides.view',
      'food.view',
    ],
  },
];

const membersSeed: TeamMember[] = [
  {
    id: 'm-admin',
    name: 'Admin',
    email: 'admin@demo.com',
    roleId: 'role-owner',
    isActive: true,
    lastSignedInAt: hoursAgo(1),
    isCurrentUser: true,
  },
];

const rolesModule = createAdminModuleStore({
  key: 'team-roles',
  seed: rolesSeed,
  clone: cloneJson,
});
const membersModule = createAdminModuleStore({
  key: 'team-members',
  seed: membersSeed,
  clone: cloneJson,
});

let rolesStore = rolesModule.load();
let membersStore = membersModule.load();

function refreshTeamStores(): void {
  rolesStore = rolesModule.load();
  membersStore = membersModule.load();
}

function persistTeamStores(): void {
  rolesModule.save(rolesStore);
  membersModule.save(membersStore);
}

function delay(ms = 160): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function assertWritable(): void {
  assertAdminWritable('lưu đội ngũ');
}

function useLiveStaff(): boolean {
  return adminUsesSupabase() && !isSupabaseMockMode();
}

/** Map vai trò UI → profiles.role (Supabase). */
export function mapTeamRoleToStaffRole(role: TeamRole): StaffProvisionRole {
  const name = role.name.toLowerCase();
  if (
    role.isEverything ||
    role.id === 'role-owner' ||
    name.includes('chủ sở hữu') ||
    name.includes('superadmin') ||
    name.includes('super admin')
  ) {
    return 'superadmin';
  }
  if (
    role.id === 'role-support' ||
    name.includes('hỗ trợ') ||
    name.includes('support')
  ) {
    return 'support_agent';
  }
  return 'admin';
}

function defaultRoleIdForStaffRole(role: string): string {
  if (role === 'superadmin') return 'role-owner';
  if (role === 'support_agent') return 'role-support';
  return 'role-manager';
}

function profileFullName(first: string, last: string, email: string): string {
  const full = `${last} ${first}`.trim() || first.trim() || last.trim();
  return full || email.split('@')[0] || 'Nhân sự';
}

type StaffProfileRow = {
  id: string;
  role: string;
  email: string | null;
  first_name: string;
  last_name: string;
  is_active: boolean;
  staff_role_key: string | null;
  updated_at?: string;
};

async function currentAuthUserId(): Promise<string | null> {
  const { data } = await getSupabase().auth.getUser();
  return data.user?.id ?? null;
}

function mapProfileToMember(
  row: StaffProfileRow,
  me: string | null,
): TeamMember {
  return {
    id: row.id,
    name: profileFullName(row.first_name, row.last_name, row.email ?? ''),
    email: (row.email ?? '').toLowerCase(),
    roleId: row.staff_role_key || defaultRoleIdForStaffRole(row.role),
    isActive: row.is_active,
    lastSignedInAt: row.updated_at ?? null,
    isCurrentUser: Boolean(me && me === row.id),
  };
}

async function loadLiveTeamMembers(): Promise<TeamMember[]> {
  const sb = getSupabase();
  const me = await currentAuthUserId();
  const { data, error } = await sb
    .from('profiles')
    .select(
      'id, role, email, first_name, last_name, is_active, staff_role_key, updated_at, created_at',
    )
    .in('role', ['superadmin', 'admin', 'support_agent'])
    .order('created_at', { ascending: false });
  if (error) {
    throw new Error(
      error.message ||
        'Không tải được danh sách nhân sự từ Supabase. Kiểm tra RLS / migration staff.',
    );
  }
  return ((data ?? []) as StaffProfileRow[]).map((row) => mapProfileToMember(row, me));
}

async function getLiveTeamMember(id: string): Promise<TeamMember | null> {
  const sb = getSupabase();
  const me = await currentAuthUserId();
  const { data, error } = await sb
    .from('profiles')
    .select(
      'id, role, email, first_name, last_name, is_active, staff_role_key, updated_at',
    )
    .eq('id', id)
    .in('role', ['superadmin', 'admin', 'support_agent'])
    .maybeSingle();
  if (error) throw new Error(error.message || 'Không tải được nhân sự');
  if (!data) return null;
  return mapProfileToMember(data as StaffProfileRow, me);
}

function splitName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: 'Nhân sự', lastName: '' };
  if (parts.length === 1) return { firstName: parts[0]!, lastName: '' };
  return { lastName: parts[0]!, firstName: parts.slice(1).join(' ') };
}

export function roleOptionLabel(role: TeamRole): string {
  return `${role.name} — ${role.description}`;
}

export function shortInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}

export async function loadRoles(): Promise<TeamRole[]> {
  await delay();
  refreshTeamStores();
  return rolesStore.map((r) => ({ ...r, permissionIds: [...r.permissionIds] }));
}

export async function getRole(id: string): Promise<TeamRole | null> {
  await delay(80);
  refreshTeamStores();
  const row = rolesStore.find((r) => r.id === id);
  return row ? { ...row, permissionIds: [...row.permissionIds] } : null;
}

async function syncLiveStaffPermissionSnapshots(
  roleId: string,
  permissionIds: string[],
): Promise<void> {
  if (!useLiveStaff()) return;
  const members = await loadLiveTeamMembers();
  const targets = members.filter((m) => m.roleId === roleId);
  if (targets.length === 0) return;
  const supabase = getSupabase();
  const perms = [...new Set(permissionIds.filter(Boolean))];
  for (const member of targets) {
    const role = rolesStore.find((r) => r.id === member.roleId);
    if (!role) continue;
    const staffRole = mapTeamRoleToStaffRole(role);
    const { firstName, lastName } = splitName(member.name);
    const { error } = await supabase.rpc('admin_update_staff', {
      p_user_id: member.id,
      p_role: staffRole,
      p_first_name: firstName,
      p_last_name: lastName,
      p_email: member.email,
      p_is_active: member.isActive,
      p_staff_role_key: roleId,
      p_permission_ids: role.isEverything ? [] : perms,
    });
    if (error) {
      throw new Error(
        `Đã lưu vai trò nhưng không đồng bộ quyền cho ${member.email}: ${error.message}`,
      );
    }
  }
}

export async function saveRole(
  input: {
    name: string;
    description: string;
    permissionIds: string[];
  },
  id?: string,
): Promise<TeamRole> {
  await delay(200);
  assertWritable();
  refreshTeamStores();
  const name = input.name.trim();
  if (!name) throw new Error('Vui lòng nhập tên vai trò');
  if (id) {
    const idx = rolesStore.findIndex((r) => r.id === id);
    const existing = idx >= 0 ? rolesStore[idx] : undefined;
    if (!existing) throw new Error('Không tìm thấy vai trò');
    if (existing.isEverything) {
      const updated: TeamRole = {
        ...existing,
        name: existing.isSystem ? existing.name : name,
        description: input.description.trim(),
      };
      rolesStore[idx] = updated;
      persistTeamStores();
      return { ...updated, permissionIds: [...updated.permissionIds] };
    }
    const updated: TeamRole = {
      ...existing,
      name,
      description: input.description.trim(),
      permissionIds: [...new Set(input.permissionIds)],
    };
    rolesStore[idx] = updated;
    persistTeamStores();
    await syncLiveStaffPermissionSnapshots(updated.id, updated.permissionIds);
    return { ...updated, permissionIds: [...updated.permissionIds] };
  }
  const row: TeamRole = {
    id: `role-${Date.now()}`,
    name,
    description: input.description.trim(),
    isSystem: false,
    isEverything: false,
    permissionIds: [...new Set(input.permissionIds)],
  };
  rolesStore = [...rolesStore, row];
  persistTeamStores();
  return { ...row, permissionIds: [...row.permissionIds] };
}

export async function deleteRole(id: string): Promise<void> {
  await delay(120);
  assertWritable();
  refreshTeamStores();
  const role = rolesStore.find((r) => r.id === id);
  if (!role) throw new Error('Không tìm thấy vai trò');
  if (role.isSystem || role.isEverything) {
    throw new Error('Không thể xóa vai trò hệ thống');
  }
  const inUse = membersStore.some((m) => m.roleId === id);
  if (inUse) throw new Error('Không thể xóa vai trò đang được gán cho nhân sự');
  rolesStore = rolesStore.filter((r) => r.id !== id);
  persistTeamStores();
}

export function memberCountByRole(roleId: string, members: TeamMember[]): number {
  return members.filter((m) => m.roleId === roleId).length;
}

export async function loadTeamMembers(): Promise<TeamMember[]> {
  if (useLiveStaff()) {
    return loadLiveTeamMembers();
  }
  await delay();
  refreshTeamStores();
  return membersStore.map((m) => ({ ...m }));
}

export async function getTeamMember(id: string): Promise<TeamMember | null> {
  if (useLiveStaff()) {
    return getLiveTeamMember(id);
  }
  await delay(80);
  refreshTeamStores();
  const row = membersStore.find((m) => m.id === id);
  return row ? { ...row } : null;
}

export async function saveTeamMember(
  input: {
    name: string;
    email: string;
    password?: string;
    confirmPassword?: string;
    roleId: string;
    isActive: boolean;
  },
  id?: string,
): Promise<TeamMember> {
  assertWritable();
  refreshTeamStores();
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (!name) throw new Error('Vui lòng nhập họ và tên');
  if (!email || !email.includes('@')) throw new Error('Vui lòng nhập email hợp lệ');
  if (!input.roleId) throw new Error('Vui lòng chọn vai trò');
  const role = rolesStore.find((r) => r.id === input.roleId);
  if (!role) throw new Error('Vai trò không hợp lệ');

  if (useLiveStaff()) {
    const staffRole = mapTeamRoleToStaffRole(role);
    const { firstName, lastName } = splitName(name);

    if (!id) {
      if (!input.password || input.password.length < 8) {
        throw new Error('Mật khẩu tối thiểu 8 ký tự');
      }
      if (input.password !== input.confirmPassword) {
        throw new Error('Mật khẩu xác nhận không khớp');
      }
      const permissionIds = role.isEverything
        ? []
        : [...new Set(role.permissionIds.filter(Boolean))];
      const provisioned = await provisionStaffAccount({
        email,
        password: input.password,
        fullName: name,
        role: staffRole,
        staffRoleKey: role.id,
        permissionIds,
        isActive: input.isActive,
      });
      const created = await getLiveTeamMember(provisioned.userId);
      if (!created) {
        return {
          id: provisioned.userId,
          name,
          email,
          roleId: role.id,
          isActive: input.isActive,
          lastSignedInAt: null,
          isCurrentUser: false,
        };
      }
      return created;
    }

    if (input.password) {
      throw new Error(
        'Đổi mật khẩu nhân sự hiện tại cần Supabase Dashboard (Authentication → Users) hoặc Edge Function service_role — portal không dùng service role trên trình duyệt.',
      );
    }

    const permissionIds = role.isEverything
      ? []
      : [...new Set(role.permissionIds.filter(Boolean))];
    const { error } = await getSupabase().rpc('admin_update_staff', {
      p_user_id: id,
      p_role: staffRole,
      p_first_name: firstName,
      p_last_name: lastName,
      p_email: email,
      p_is_active: input.isActive,
      p_staff_role_key: role.id,
      p_permission_ids: permissionIds,
    });
    if (error) {
      throw new Error(error.message || 'Không cập nhật được nhân sự trên Supabase');
    }
    const updated = await getLiveTeamMember(id);
    if (!updated) throw new Error('Đã lưu nhưng không đọc lại được nhân sự');
    return updated;
  }

  await delay(220);
  if (!id) {
    if (!input.password || input.password.length < 8) {
      throw new Error('Mật khẩu tối thiểu 8 ký tự');
    }
    if (input.password !== input.confirmPassword) {
      throw new Error('Mật khẩu xác nhận không khớp');
    }
    if (membersStore.some((m) => m.email.toLowerCase() === email)) {
      throw new Error('Email đã được sử dụng');
    }
    const row: TeamMember = {
      id: `m-${Date.now()}`,
      name,
      email,
      roleId: input.roleId,
      isActive: input.isActive,
      lastSignedInAt: null,
      isCurrentUser: false,
    };
    membersStore = [...membersStore, row];
    persistTeamStores();
    return { ...row };
  }

  const idx = membersStore.findIndex((m) => m.id === id);
  const existing = idx >= 0 ? membersStore[idx] : undefined;
  if (!existing) throw new Error('Không tìm thấy nhân sự');
  if (input.password) {
    if (input.password.length < 8) throw new Error('Mật khẩu tối thiểu 8 ký tự');
    if (input.password !== input.confirmPassword) {
      throw new Error('Mật khẩu xác nhận không khớp');
    }
  }
  if (membersStore.some((m) => m.id !== id && m.email.toLowerCase() === email)) {
    throw new Error('Email đã được sử dụng');
  }
  const updatedLocal: TeamMember = {
    ...existing,
    name,
    email,
    roleId: input.roleId,
    isActive: input.isActive,
  };
  membersStore[idx] = updatedLocal;
  persistTeamStores();
  return { ...updatedLocal };
}

export async function deleteTeamMember(id: string): Promise<void> {
  assertWritable();
  if (useLiveStaff()) {
    const me = await currentAuthUserId();
    if (me && me === id) {
      throw new Error('Không thể xóa tài khoản đang đăng nhập');
    }
    const { error } = await getSupabase().rpc('admin_deactivate_staff', {
      p_user_id: id,
    });
    if (error) {
      throw new Error(error.message || 'Không vô hiệu hóa được nhân sự trên Supabase');
    }
    return;
  }

  await delay(120);
  refreshTeamStores();
  const row = membersStore.find((m) => m.id === id);
  if (!row) throw new Error('Không tìm thấy nhân sự');
  if (row.isCurrentUser) throw new Error('Không thể xóa tài khoản đang đăng nhập');
  const role = rolesStore.find((r) => r.id === row.roleId);
  if (role?.isEverything) throw new Error('Không thể xóa tài khoản Chủ sở hữu');
  membersStore = membersStore.filter((m) => m.id !== id);
  persistTeamStores();
}

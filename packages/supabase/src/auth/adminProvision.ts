import { getEnv } from '@ridefood/config';
import type { User, UserRole } from '@ridefood/types';
import {
  createMemoryAuthStorage,
  createSupabaseClient,
  getSupabase,
  isSupabaseMockMode,
} from '../client';
import { demoUsers, getMockStore, newId } from '../mock';
import { isStaffRole } from './profile';
import { normalizeVnPhone, toSupabaseAuthPhone } from './phone';

export type StaffProvisionRole = Extract<
  UserRole,
  'superadmin' | 'admin' | 'support_agent'
>;

export interface ProvisionDriverInput {
  phone: string;
  password: string;
  firstName: string;
  lastName: string;
  email?: string | null;
  marketId: string;
  locale?: string;
}

export interface ProvisionDriverResult {
  userId: string;
  phone: string;
  mocked: boolean;
}

function mapProvisionError(error: { message?: string; status?: number }): Error {
  const msg = (error.message || '').toLowerCase();
  if (msg.includes('already') || msg.includes('registered') || error.status === 422) {
    return new Error('Số điện thoại này đã có tài khoản. Dùng số khác hoặc đặt lại mật khẩu.');
  }
  if (msg.includes('phone') && (msg.includes('provider') || msg.includes('disabled'))) {
    return new Error(
      'Supabase Phone Auth chưa bật. Dashboard → Authentication → Providers → Phone.',
    );
  }
  if (msg.includes('password')) {
    return new Error(error.message || 'Mật khẩu không hợp lệ (tối thiểu 6–8 ký tự tùy cấu hình).');
  }
  return new Error(error.message || 'Không tạo được tài khoản đăng nhập cho tài xế');
}

/**
 * Create a driver Auth user (phone + password) without displacing the admin session.
 * Uses an ephemeral anon client (memory storage), then staff RPC to finalize profile/drivers.
 */
export async function provisionDriverAccount(
  input: ProvisionDriverInput,
): Promise<ProvisionDriverResult> {
  const phone = normalizeVnPhone(input.phone);
  const authPhone = toSupabaseAuthPhone(phone);
  const password = input.password;
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  const fullName = `${lastName} ${firstName}`.trim() || firstName || 'Tài xế';

  if (!phone) throw new Error('Vui lòng nhập số điện thoại');
  if (!password || password.length < 6) {
    throw new Error('Mật khẩu tối thiểu 6 ký tự');
  }
  if (!input.marketId) throw new Error('Vui lòng chọn thị trường');

  if (isSupabaseMockMode()) {
    const store = getMockStore();
    const existing = store.users.find(
      (u) => u.role === 'driver' && u.phone.replace(/\D/g, '') === phone.replace(/\D/g, ''),
    );
    if (existing) {
      return { userId: existing.id, phone: existing.phone, mocked: true };
    }
    const id = newId('usr');
    const now = new Date().toISOString();
    const user: User = {
      ...demoUsers.driver,
      id,
      role: 'driver',
      phone,
      phoneVerified: true,
      firstName: firstName || demoUsers.driver.firstName,
      lastName: lastName || demoUsers.driver.lastName,
      email: input.email ?? null,
      marketId: input.marketId,
      createdAt: now,
      updatedAt: now,
    };
    store.users.push(user);
    return { userId: id, phone, mocked: true };
  }

  const admin = getSupabase();
  const {
    data: { session: adminSession },
  } = await admin.auth.getSession();
  if (!adminSession) {
    throw new Error('Phiên quản trị đã hết hạn. Đăng nhập lại Admin rồi thử.');
  }

  const env = getEnv();
  const ephemeral = createSupabaseClient({
    supabaseUrl: env.supabaseUrl,
    supabaseAnonKey: env.supabaseAnonKey,
    persistSession: false,
    storage: createMemoryAuthStorage(),
    detectSessionInUrl: false,
  });

  let userId: string | null = null;
  try {
    const { data, error } = await ephemeral.auth.signUp({
      phone: authPhone,
      password,
      options: {
        data: {
          role: 'driver',
          first_name: firstName,
          last_name: lastName,
          full_name: fullName,
          phone,
          locale: input.locale ?? 'vi',
          market_id: input.marketId,
        },
      },
    });
    if (error) throw mapProvisionError(error);
    userId = data.user?.id ?? null;
    if (!userId) {
      throw new Error('Supabase không trả về user id sau khi tạo tài xế');
    }
  } finally {
    try {
      await ephemeral.auth.signOut();
    } catch {
      // ignore
    }
  }

  // Ensure admin session still active on the primary client
  const {
    data: { session: stillAdmin },
  } = await admin.auth.getSession();
  if (!stillAdmin) {
    const { error: restoreErr } = await admin.auth.setSession({
      access_token: adminSession.access_token,
      refresh_token: adminSession.refresh_token,
    });
    if (restoreErr) {
      throw new Error(
        'Đã tạo tài xế nhưng phiên Admin bị mất. Đăng nhập lại Admin; tài xế có thể đã tồn tại trong Authentication → Users.',
      );
    }
  }

  const { error: finalizeErr } = await admin.rpc('admin_finalize_driver', {
    p_user_id: userId,
    p_market_id: input.marketId,
    p_first_name: firstName,
    p_last_name: lastName,
    p_phone: phone,
    p_email: input.email?.trim() || null,
  });

  if (finalizeErr) {
    // Auth user exists; surface a clear ops message
    throw new Error(
      `${finalizeErr.message}. Tài khoản Auth có thể đã tạo — chạy migration admin_finalize_driver hoặc kiểm tra Authentication → Users.`,
    );
  }

  return { userId, phone, mocked: false };
}

export interface ProvisionStaffInput {
  email: string;
  password: string;
  fullName: string;
  /** profiles.role — superadmin | admin | support_agent */
  role: StaffProvisionRole;
  /** UI role id (role-owner, …) stored on profiles.staff_role_key */
  staffRoleKey?: string | null;
  /** Snapshot quyền portal (profiles.staff_permission_ids). */
  permissionIds?: string[] | null;
  isActive?: boolean;
  locale?: string;
}

export interface ProvisionStaffResult {
  userId: string;
  email: string;
  role: StaffProvisionRole;
  mocked: boolean;
}

function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: 'Nhân sự', lastName: '' };
  if (parts.length === 1) return { firstName: parts[0]!, lastName: '' };
  return {
    lastName: parts[0]!,
    firstName: parts.slice(1).join(' '),
  };
}

function mapStaffProvisionError(error: { message?: string; status?: number }): Error {
  const msg = (error.message || '').toLowerCase();
  if (msg.includes('already') || msg.includes('registered') || error.status === 422) {
    return new Error('Email này đã có tài khoản. Dùng email khác hoặc đặt lại mật khẩu.');
  }
  if (msg.includes('password')) {
    return new Error(error.message || 'Mật khẩu không hợp lệ (tối thiểu 8 ký tự).');
  }
  if (msg.includes('email') && msg.includes('confirm')) {
    return new Error(
      'Supabase đang yêu cầu xác nhận email. Tắt Confirm email trong Authentication → Providers → Email (local/dev), hoặc dùng magic link.',
    );
  }
  return new Error(error.message || 'Không tạo được tài khoản nhân sự');
}

/**
 * Create a staff Auth user (email + password) without displacing the admin session.
 * Ephemeral anon client → signUp → admin_finalize_staff RPC.
 */
export async function provisionStaffAccount(
  input: ProvisionStaffInput,
): Promise<ProvisionStaffResult> {
  const email = input.email.trim().toLowerCase();
  const password = input.password;
  const { firstName, lastName } = splitFullName(input.fullName);
  const role = input.role;
  const isActive = input.isActive !== false;

  if (!email || !email.includes('@')) throw new Error('Vui lòng nhập email hợp lệ');
  if (!password || password.length < 8) {
    throw new Error('Mật khẩu tối thiểu 8 ký tự');
  }
  if (!isStaffRole(role)) {
    throw new Error('Vai trò nhân sự không hợp lệ');
  }

  if (isSupabaseMockMode()) {
    const store = getMockStore();
    const existing = store.users.find(
      (u) => (u.email ?? '').toLowerCase() === email && isStaffRole(u.role),
    );
    if (existing) {
      return {
        userId: existing.id,
        email,
        role: existing.role as StaffProvisionRole,
        mocked: true,
      };
    }
    const id = newId('usr');
    const now = new Date().toISOString();
    const user: User = {
      ...demoUsers.admin,
      id,
      role,
      email,
      phone: '',
      phoneVerified: false,
      firstName,
      lastName,
      staffRoleKey: input.staffRoleKey ?? null,
      staffPermissionIds: input.permissionIds ?? [],
      createdAt: now,
      updatedAt: now,
    };
    store.users.push(user);
    return { userId: id, email, role, mocked: true };
  }

  const admin = getSupabase();
  const {
    data: { session: adminSession },
  } = await admin.auth.getSession();
  if (!adminSession) {
    throw new Error('Phiên quản trị đã hết hạn. Đăng nhập lại Admin rồi thử.');
  }

  const env = getEnv();
  const ephemeral = createSupabaseClient({
    supabaseUrl: env.supabaseUrl,
    supabaseAnonKey: env.supabaseAnonKey,
    persistSession: false,
    storage: createMemoryAuthStorage(),
    detectSessionInUrl: false,
  });

  let userId: string | null = null;
  try {
    const { data, error } = await ephemeral.auth.signUp({
      email,
      password,
      options: {
        data: {
          role,
          first_name: firstName,
          last_name: lastName,
          full_name: input.fullName.trim(),
          locale: input.locale ?? 'vi',
          staff_role_key: input.staffRoleKey ?? null,
        },
      },
    });
    if (error) throw mapStaffProvisionError(error);
    userId = data.user?.id ?? null;
    if (!userId) {
      throw new Error('Supabase không trả về user id sau khi tạo nhân sự');
    }
  } finally {
    try {
      await ephemeral.auth.signOut();
    } catch {
      // ignore
    }
  }

  const {
    data: { session: stillAdmin },
  } = await admin.auth.getSession();
  if (!stillAdmin) {
    const { error: restoreErr } = await admin.auth.setSession({
      access_token: adminSession.access_token,
      refresh_token: adminSession.refresh_token,
    });
    if (restoreErr) {
      throw new Error(
        'Đã tạo tài khoản Auth nhưng phiên Admin bị mất. Đăng nhập lại Admin; kiểm tra Authentication → Users.',
      );
    }
  }

  const { error: finalizeErr } = await admin.rpc('admin_finalize_staff', {
    p_user_id: userId,
    p_role: role,
    p_first_name: firstName,
    p_last_name: lastName,
    p_email: email,
    p_is_active: isActive,
    p_staff_role_key: input.staffRoleKey ?? null,
    p_permission_ids: input.permissionIds ?? [],
  });

  if (finalizeErr) {
    throw new Error(
      `${finalizeErr.message}. Tài khoản Auth có thể đã tạo — chạy migration admin_finalize_staff hoặc kiểm tra Authentication → Users.`,
    );
  }

  return { userId, email, role, mocked: false };
}

export interface ProvisionRiderInput {
  phone: string;
  password: string;
  firstName: string;
  lastName: string;
  email?: string | null;
  marketId?: string | null;
  locale?: string;
  isActive?: boolean;
}

export interface ProvisionRiderResult {
  userId: string;
  phone: string;
  mocked: boolean;
}

/**
 * Create a rider Auth user (phone + password) without displacing the admin session.
 * Ephemeral anon client → signUp → admin_finalize_rider RPC.
 */
export async function provisionRiderAccount(
  input: ProvisionRiderInput,
): Promise<ProvisionRiderResult> {
  const phone = normalizeVnPhone(input.phone);
  const authPhone = toSupabaseAuthPhone(phone);
  const password = input.password;
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  const fullName = `${lastName} ${firstName}`.trim() || firstName || 'Khách hàng';
  const isActive = input.isActive !== false;

  if (!phone) throw new Error('Vui lòng nhập số điện thoại');
  if (!password || password.length < 6) {
    throw new Error('Mật khẩu tối thiểu 6 ký tự');
  }

  if (isSupabaseMockMode()) {
    const store = getMockStore();
    const existing = store.users.find(
      (u) => u.role === 'rider' && u.phone.replace(/\D/g, '') === phone.replace(/\D/g, ''),
    );
    if (existing) {
      return { userId: existing.id, phone: existing.phone, mocked: true };
    }
    const id = newId('usr');
    const now = new Date().toISOString();
    const user: User = {
      ...demoUsers.rider,
      id,
      role: 'rider',
      phone,
      phoneVerified: true,
      firstName: firstName || demoUsers.rider.firstName,
      lastName: lastName || demoUsers.rider.lastName,
      email: input.email ?? null,
      marketId: input.marketId ?? store.markets[0]?.id ?? null,
      createdAt: now,
      updatedAt: now,
    };
    store.users.push(user);
    return { userId: id, phone, mocked: true };
  }

  const admin = getSupabase();
  const {
    data: { session: adminSession },
  } = await admin.auth.getSession();
  if (!adminSession) {
    throw new Error('Phiên quản trị đã hết hạn. Đăng nhập lại Admin rồi thử.');
  }

  const env = getEnv();
  const ephemeral = createSupabaseClient({
    supabaseUrl: env.supabaseUrl,
    supabaseAnonKey: env.supabaseAnonKey,
    persistSession: false,
    storage: createMemoryAuthStorage(),
    detectSessionInUrl: false,
  });

  let userId: string | null = null;
  try {
    const { data, error } = await ephemeral.auth.signUp({
      phone: authPhone,
      password,
      options: {
        data: {
          role: 'rider',
          first_name: firstName,
          last_name: lastName,
          full_name: fullName,
          phone,
          locale: input.locale ?? 'vi',
          market_id: input.marketId ?? null,
        },
      },
    });
    if (error) throw mapProvisionError(error);
    userId = data.user?.id ?? null;
    if (!userId) {
      throw new Error('Supabase không trả về user id sau khi tạo khách hàng');
    }
  } finally {
    try {
      await ephemeral.auth.signOut();
    } catch {
      // ignore
    }
  }

  const {
    data: { session: stillAdmin },
  } = await admin.auth.getSession();
  if (!stillAdmin) {
    const { error: restoreErr } = await admin.auth.setSession({
      access_token: adminSession.access_token,
      refresh_token: adminSession.refresh_token,
    });
    if (restoreErr) {
      throw new Error(
        'Đã tạo khách hàng nhưng phiên Admin bị mất. Đăng nhập lại Admin; kiểm tra Authentication → Users.',
      );
    }
  }

  const { error: finalizeErr } = await admin.rpc('admin_finalize_rider', {
    p_user_id: userId,
    p_first_name: firstName,
    p_last_name: lastName,
    p_phone: phone,
    p_email: input.email?.trim() || null,
    p_market_id: input.marketId ?? null,
    p_is_active: isActive,
  });

  if (finalizeErr) {
    throw new Error(
      `${finalizeErr.message}. Tài khoản Auth có thể đã tạo — chạy migration admin_finalize_rider hoặc kiểm tra Authentication → Users.`,
    );
  }

  return { userId, phone, mocked: false };
}

export interface ProvisionPartnerInput {
  phone: string;
  password: string;
  fullName: string;
  email?: string | null;
  marketId?: string | null;
  locale?: string;
}

/**
 * Create a Partner (restaurant owner) Auth user (phone + password) without displacing
 * the admin session. Uses an ephemeral anon client (no service_role_key on client).
 */
export async function provisionPartnerAccount(
  input: ProvisionPartnerInput,
): Promise<ProvisionDriverResult> {
  const phone = normalizeVnPhone(input.phone);
  const authPhone = toSupabaseAuthPhone(phone);
  const password = input.password;
  const fullName = input.fullName.trim() || 'Chủ quán';
  const parts = fullName.split(/\s+/).filter(Boolean);
  const firstName = parts.length > 1 ? parts[parts.length - 1]! : fullName;
  const lastName = parts.length > 1 ? parts.slice(0, -1).join(' ') : '';

  if (!phone) throw new Error('Vui lòng nhập số điện thoại để tạo tài khoản quán');
  if (!password || password.length < 6) {
    throw new Error('Mật khẩu tối thiểu 6 ký tự');
  }

  if (isSupabaseMockMode()) {
    const store = getMockStore();
    const existing = store.users.find(
      (u) => u.role === 'partner' && u.phone.replace(/\D/g, '') === phone.replace(/\D/g, ''),
    );
    if (existing) {
      return { userId: existing.id, phone: existing.phone, mocked: true };
    }
    const id = newId('usr');
    const now = new Date().toISOString();
    const user: User = {
      ...demoUsers.partner,
      id,
      role: 'partner',
      phone,
      phoneVerified: true,
      firstName,
      lastName,
      email: input.email ?? null,
      marketId: input.marketId ?? demoUsers.partner.marketId,
      createdAt: now,
      updatedAt: now,
    };
    store.users.unshift(user);
    return { userId: id, phone, mocked: true };
  }

  const admin = getSupabase();
  const {
    data: { session: adminSession },
  } = await admin.auth.getSession();
  if (!adminSession) {
    throw new Error('Phiên quản trị đã hết hạn. Đăng nhập lại Admin rồi thử.');
  }

  const env = getEnv();
  const ephemeral = createSupabaseClient({
    supabaseUrl: env.supabaseUrl,
    supabaseAnonKey: env.supabaseAnonKey,
    persistSession: false,
    storage: createMemoryAuthStorage(),
    detectSessionInUrl: false,
  });

  let userId: string | null = null;
  try {
    const { data, error } = await ephemeral.auth.signUp({
      phone: authPhone,
      password,
      options: {
        data: {
          role: 'partner',
          first_name: firstName,
          last_name: lastName,
          full_name: fullName,
          phone,
          locale: input.locale ?? 'vi',
          market_id: input.marketId ?? null,
        },
      },
    });
    if (error) throw mapProvisionError(error);
    userId = data.user?.id ?? null;
    if (!userId) {
      throw new Error('Supabase không trả về user id sau khi tạo tài khoản đối tác');
    }
  } finally {
    try {
      await ephemeral.auth.signOut();
    } catch {
      // ignore
    }
  }

  const {
    data: { session: stillAdmin },
  } = await admin.auth.getSession();
  if (!stillAdmin) {
    const { error: restoreErr } = await admin.auth.setSession({
      access_token: adminSession.access_token,
      refresh_token: adminSession.refresh_token,
    });
    if (restoreErr) {
      throw new Error(
        'Đã tạo tài khoản đối tác nhưng phiên Admin bị mất. Đăng nhập lại Admin.',
      );
    }
  }

  await (admin as any)
    .from('profiles')
    .upsert(
      {
        id: userId,
        role: 'partner',
        first_name: firstName,
        last_name: lastName,
        phone,
        email: input.email?.trim() || null,
        market_id: input.marketId ?? null,
        locale: input.locale ?? 'vi',
        is_active: true,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' },
    );

  return { userId, phone, mocked: false };
}

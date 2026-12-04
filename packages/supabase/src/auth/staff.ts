import type { AuthSession, User } from '@ridefood/types';
import { getSupabase, isSupabaseMockMode } from '../client';
import { demoUsers, findUserByPhone, getMockStore } from '../mock';
import { assertStaffAccess, fetchProfile, isStaffRole } from './profile';
import { normalizeVnPhone, toSupabaseAuthPhone } from './phone';
import { buildAuthSessionFromSupabase, signOut } from './session';

function mockTokens(userId: string) {
  return {
    accessToken: `mock-access-${userId}`,
    refreshToken: `mock-refresh-${userId}`,
    tokenType: 'Bearer' as const,
    expiresIn: 86_400,
  };
}

export interface SignInStaffOptions {
  /** Email or phone (VN formats accepted). */
  identifier: string;
  password: string;
}

/**
 * Staff (admin / support_agent) sign-in.
 * Accepts email+password or phone+password. Non-staff sessions are signed out.
 */
export async function signInStaffWithPassword(
  options: SignInStaffOptions,
): Promise<AuthSession> {
  const raw = options.identifier.trim();
  const looksEmail = raw.includes('@');

  if (isSupabaseMockMode()) {
    await new Promise((r) => setTimeout(r, 200));
    const store = getMockStore();
    let user: User | undefined;
    if (looksEmail) {
      const email = raw.toLowerCase();
      user = store.users.find((u) => (u.email ?? '').toLowerCase() === email);
      if (!user && (email === 'admin@goxe.vn' || email.startsWith('admin@'))) {
        user = demoUsers.admin;
      }
      if (!user && (email === 'support@goxe.vn' || email.startsWith('support@'))) {
        user = demoUsers.support;
      }
    } else {
      const phone = normalizeVnPhone(raw);
      user = findUserByPhone(phone);
      if (!user && phone.endsWith('901112233')) user = demoUsers.admin;
    }

    if (!user || !isStaffRole(user.role)) {
      throw new Error('Tài khoản không có quyền Quản trị viên');
    }
    // Any non-empty password accepted in mock for local ops demos.
    if (!options.password.trim()) {
      throw new Error('Vui lòng nhập mật khẩu');
    }
    store.currentUserId = user.id;
    return { user, tokens: mockTokens(user.id) };
  }

  const supabase = getSupabase();
  const credentials = looksEmail
    ? { email: raw, password: options.password }
    : { phone: toSupabaseAuthPhone(raw), password: options.password };

  const { data, error } = await supabase.auth.signInWithPassword(credentials);
  if (error) {
    const msg = error.message || 'Đăng nhập thất bại';
    const lower = msg.toLowerCase();
    if (
      lower.includes('invalid login') ||
      lower.includes('invalid credentials') ||
      lower.includes('email not confirmed')
    ) {
      throw new Error(
        'Sai email/mật khẩu hoặc tài khoản chưa có trên Supabase Auth. ' +
          'Local: bật VITE_MOCK_MODE=true trong apps/admin/.env rồi dùng admin@goxe.vn + mật khẩu bất kỳ.',
      );
    }
    throw new Error(msg);
  }
  if (!data.session) throw new Error('Đăng nhập thất bại — không có phiên');

  const session = await buildAuthSessionFromSupabase(data.session);
  try {
    assertStaffAccess(session.user);
  } catch (e) {
    await signOut();
    throw e instanceof Error ? e : new Error('Tài khoản không có quyền Quản trị viên');
  }
  return session;
}

/** Re-check profile role after session restore. */
export async function ensureStaffSessionUser(userId: string): Promise<User> {
  const profile = await fetchProfile(userId);
  assertStaffAccess(profile);
  return profile;
}

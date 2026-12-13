import type { AuthSession } from '@ridefood/types';
import {
  isSupabaseMockMode,
  signInWithPhonePassword,
  signOut as supabaseSignOut,
} from '@ridefood/supabase';
import { normalizePhone } from './validation';

export interface SignInPartnerInput {
  phone: string;
  password: string;
}

/**
 * Partner phone+password sign-in via Supabase Phone Auth.
 */
export async function signInPartner(input: SignInPartnerInput): Promise<AuthSession> {
  const phone = normalizePhone(input.phone);
  const password = input.password;

  const session = await signInWithPhonePassword({
    phone,
    password,
    role: 'partner',
  });

  if (
    session.user.role !== 'partner' &&
    session.user.role !== 'admin' &&
    session.user.role !== 'superadmin'
  ) {
    if (!isSupabaseMockMode()) {
      try {
        await supabaseSignOut();
      } catch {
        // ignore
      }
    }
    throw new Error('Tài khoản này không phải đối tác quán ăn. Vui lòng dùng đúng ứng dụng.');
  }

  return session;
}

export function authErrorMessage(error: unknown, fallback = 'Đăng nhập thất bại'): string {
  const raw = error instanceof Error ? error.message.trim() : '';
  if (!raw) return fallback;
  const lower = raw.toLowerCase();
  if (
    lower.includes('already registered') ||
    lower.includes('already exists') ||
    lower.includes('phone_exists')
  ) {
    return 'Số điện thoại này đã được đăng ký tài khoản. Vui lòng đăng nhập hoặc dùng số khác.';
  }
  if (lower.includes('invalid login credentials')) {
    return 'Số điện thoại hoặc mật khẩu chưa chính xác.';
  }
  if (lower.includes('user is banned')) {
    return 'Tài khoản này đã bị vô hiệu hóa. Vui lòng đăng ký lại hoặc liên hệ hỗ trợ.';
  }
  if (
    lower.includes('database error finding user') ||
    lower.includes('database error querying schema')
  ) {
    return 'Hệ thống đang đồng bộ lại dữ liệu tài khoản. Vui lòng thử đăng nhập lại sau ít phút hoặc liên hệ hỗ trợ.';
  }
  if (lower.includes('password should be at least')) {
    return 'Mật khẩu tối thiểu 6 ký tự.';
  }
  return raw;
}

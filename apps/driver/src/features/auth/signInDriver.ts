import type { AuthSession } from '@ridefood/types';
import {
  isSupabaseMockMode,
  signInWithPhonePassword,
  signOut as supabaseSignOut,
} from '@ridefood/supabase';
import { normalizePhone } from './validation';

export interface SignInDriverInput {
  phone: string;
  password: string;
}

/**
 * Driver phone+password sign-in.
 * Uses Supabase Phone Auth (or mock store when MOCK_MODE / no project keys).
 */
export async function signInDriver(input: SignInDriverInput): Promise<AuthSession> {
  const phone = normalizePhone(input.phone);
  const password = input.password;

  const session = await signInWithPhonePassword({
    phone,
    password,
    role: 'driver',
  });

  if (session.user.role !== 'driver') {
    if (!isSupabaseMockMode()) {
      try {
        await supabaseSignOut();
      } catch {
        // ignore
      }
    }
    throw new Error('Tài khoản này không phải tài xế. Vui lòng dùng app đúng vai trò.');
  }

  return session;
}

export function authErrorMessage(error: unknown, fallback = 'Đăng nhập thất bại'): string {
  if (error instanceof Error && error.message.trim()) return error.message;
  return fallback;
}

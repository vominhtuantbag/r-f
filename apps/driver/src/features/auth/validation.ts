import { isValidVnPhone, normalizeVnPhone } from '@ridefood/supabase';

export function normalizePhone(raw: string): string {
  return normalizeVnPhone(raw);
}

export { isValidVnPhone };

export function validateLogin(input: {
  phone: string;
  password: string;
}): string | null {
  if (!input.phone.trim()) return 'Vui lòng nhập số điện thoại';
  if (!isValidVnPhone(input.phone)) {
    return 'Số điện thoại không hợp lệ (10 số, ví dụ 0987123456)';
  }
  if (!input.password.trim()) return 'Vui lòng nhập mật khẩu';
  return null;
}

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
  if (!input.password) return 'Vui lòng nhập mật khẩu';
  return null;
}

export function validateRegister(input: {
  fullName: string;
  phone: string;
  password: string;
  passwordConfirm: string;
  acceptedTerms: boolean;
  showReferral: boolean;
  referralCode: string;
}): string | null {
  if (!input.fullName.trim()) return 'Vui lòng nhập họ tên';
  if (!input.phone.trim()) return 'Vui lòng nhập số điện thoại';
  if (!isValidVnPhone(input.phone)) {
    return 'Số điện thoại không hợp lệ (10 số, ví dụ 0987123456)';
  }
  if (input.password.length < 8) return 'Mật khẩu tối thiểu 8 ký tự';
  if (input.password !== input.passwordConfirm) return 'Mật khẩu nhập lại không khớp';
  if (!input.acceptedTerms) {
    return 'Vui lòng đồng ý với QUY CHẾ SỬ DỤNG và CHÍNH SÁCH BẢO MẬT của Hỏa Tiễn';
  }
  if (input.showReferral && !input.referralCode.trim()) {
    return 'Vui lòng nhập mã giới thiệu hoặc tắt tuỳ chọn';
  }
  return null;
}

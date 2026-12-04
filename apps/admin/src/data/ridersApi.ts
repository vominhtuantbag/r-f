import { getMockStore, isSupabaseMockMode } from '@ridefood/supabase';
import type { User } from '@ridefood/types';
import { assertAdminWritable } from '../lib/adminWriteGate';
import { adminUsesSampleData } from '../lib/adminDataMode';
import { kvLoad, kvSave } from '../lib/localKvStore';
import { loadRiders, setUserActive, type AdminUserRow } from './adminApi';

export type RiderGender = 'male' | 'female' | 'other';

export interface AdminRider extends AdminUserRow {
  avatarUrl: string | null;
  gender: RiderGender;
  countryCode: string;
  countryLabel: string;
  phonePrefix: string;
}

export interface RiderInput {
  fullName: string;
  phone: string;
  phonePrefix: string;
  email: string;
  gender: RiderGender;
  countryCode: string;
  avatarDataUrl: string | null;
  isActive?: boolean;
  /** Bắt buộc khi tạo mới (đăng nhập apps/rider). */
  password?: string;
  confirmPassword?: string;
}

/** Chỉ Việt Nam — giữ export để tương thích form cũ. */
export const COUNTRY_OPTIONS: { code: string; label: string; prefix: string }[] = [
  { code: 'VN', label: 'Việt Nam', prefix: '' },
];

export const DEFAULT_COUNTRY_CODE = 'VN';
export const DEFAULT_COUNTRY_LABEL = 'Việt Nam';

export const GENDER_LABELS: Record<RiderGender, string> = {
  male: 'Nam',
  female: 'Nữ',
  other: 'Khác',
};

interface RiderExtra {
  gender: RiderGender;
  countryCode: string;
  avatarUrl: string | null;
}

const extras = new Map<string, RiderExtra>();
const customRiders: AdminRider[] = kvLoad<AdminRider[]>('riders-custom', []);
let demoSeeded = false;

function persistCustomRiders(): void {
  if (adminUsesSampleData()) return;
  kvSave('riders-custom', customRiders);
}

const VI_LAST = [
  'Nguyễn',
  'Trần',
  'Lê',
  'Phạm',
  'Hoàng',
  'Huỳnh',
  'Phan',
  'Vũ',
  'Võ',
  'Đặng',
  'Bùi',
  'Đỗ',
  'Hồ',
  'Ngô',
  'Dương',
];
const VI_FIRST = [
  'Minh Anh',
  'Thảo',
  'Hùng',
  'Lan',
  'Đức',
  'Hương',
  'Tuấn',
  'Mai',
  'Quang',
  'Linh',
  'Nam',
  'Hà',
  'Phúc',
  'Trang',
  'Khoa',
  'Vy',
  'Bảo',
  'My',
  'Dũng',
  'Chi',
];

function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: '', lastName: '' };
  if (parts.length === 1) return { firstName: parts[0]!, lastName: '' };
  return { lastName: parts[0]!, firstName: parts.slice(1).join(' ') };
}

export function fullNameOf(r: Pick<AdminUserRow, 'firstName' | 'lastName'>): string {
  return `${r.lastName} ${r.firstName}`.trim();
}

export function maskEmail(email: string | null | undefined): string {
  if (!email) return '—';
  const [local, domain] = email.split('@');
  if (!local || !domain) return '—';
  const head = local[0] ?? '•';
  const tld = domain.includes('.') ? domain.slice(domain.lastIndexOf('.')) : '';
  return `${head}${'•'.repeat(Math.max(4, Math.min(8, local.length - 1)))}@${'•'.repeat(4)}${tld}`;
}

export function maskPhone(phone: string | null | undefined): string {
  if (!phone || !phone.trim()) return '—';
  const digits = phone.replace(/\D/g, '');
  const local =
    digits.startsWith('84') && digits.length >= 11
      ? `0${digits.slice(2)}`
      : digits.startsWith('0')
        ? digits.slice(0, 10)
        : digits.length === 9
          ? `0${digits}`
          : digits;
  const last2 = local.slice(-2) || '••';
  if (local.length >= 4) {
    return `${local.slice(0, 2)}${'•'.repeat(Math.max(4, local.length - 4))}${last2}`;
  }
  return `${'•'.repeat(8)}${last2}`;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

export function riderInitials(r: Pick<AdminUserRow, 'firstName' | 'lastName'>): string {
  return initials(fullNameOf(r));
}

function toAdminRider(u: AdminUserRow, avatarFromUser?: string | null): AdminRider {
  const meta = extras.get(u.id) ?? {
    gender: 'male' as const,
    countryCode: 'VN',
    avatarUrl: avatarFromUser ?? null,
  };
  if (!extras.has(u.id)) extras.set(u.id, meta);
  return {
    ...u,
    avatarUrl: meta.avatarUrl,
    gender: meta.gender,
    countryCode: 'VN',
    countryLabel: 'Việt Nam',
    phonePrefix: '',
  };
}

function seedDemoRiders(): void {
  if (demoSeeded || !isSupabaseMockMode()) return;
  demoSeeded = true;
  const store = getMockStore();
  const existing = new Set(store.users.filter((u) => u.role === 'rider').map((u) => u.id));
  const now = Date.now();
  for (let i = 0; i < 46; i++) {
    const id = `usr-rider-demo-${String(i + 1).padStart(3, '0')}`;
    if (existing.has(id)) continue;
    const lastName = VI_LAST[i % VI_LAST.length]!;
    const firstName = VI_FIRST[i % VI_FIRST.length]!;
    const gender: RiderGender = i % 5 === 0 ? 'other' : i % 2 === 0 ? 'female' : 'male';
    const phone = `09${String(10000000 + i).slice(0, 8)}`;
    const daysAgo = (i % 60) + 1;
    const user: User = {
      id,
      role: 'rider',
      email: `${firstName.replace(/\s+/g, '').toLowerCase()}${i}@mail.vn`,
      phone,
      phoneVerified: true,
      firstName,
      lastName,
      avatarUrl: null,
      locale: 'vi',
      marketId: store.markets[0]?.id ?? null,
      walletBalanceMinor: 0,
      createdAt: new Date(now - daysAgo * 86400_000).toISOString(),
      updatedAt: new Date(now - daysAgo * 3600_000).toISOString(),
    };
    store.users.push(user);
    extras.set(id, { gender, countryCode: 'VN', avatarUrl: null });
  }
}

export async function loadAdminRiders(): Promise<AdminRider[]> {
  seedDemoRiders();
  const base = await loadRiders();
  const store = isSupabaseMockMode() ? getMockStore() : null;
  const fromStore = base.map((u) => {
    const avatar = store?.users.find((x) => x.id === u.id)?.avatarUrl ?? null;
    return toAdminRider(u, avatar);
  });
  const ids = new Set(fromStore.map((r) => r.id));
  return [...fromStore, ...customRiders.filter((r) => !ids.has(r.id))].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

export async function getAdminRider(id: string): Promise<AdminRider | null> {
  const all = await loadAdminRiders();
  return all.find((r) => r.id === id) ?? null;
}

export async function saveRider(input: RiderInput, editId?: string | null): Promise<AdminRider> {
  const { firstName, lastName } = splitFullName(input.fullName);
  if (!firstName && !lastName) throw new Error('Vui lòng nhập họ và tên.');
  const phone = input.phone.trim();
  const email = input.email.trim();
  if (!phone && !email) throw new Error('Vui lòng nhập số điện thoại hoặc địa chỉ email.');

  assertAdminWritable('lưu khách hàng');
  const now = new Date().toISOString();
  const { normalizeVnPhone, provisionRiderAccount, getSupabase } = await import(
    '@ridefood/supabase'
  );
  const normalizedPhone = phone ? normalizeVnPhone(phone) : '';
  if (phone && !/^0\d{9}$/.test(normalizedPhone)) {
    throw new Error('Số điện thoại phải gồm 10 số, ví dụ 0987123456.');
  }

  const passwordTrimmed = input.password?.trim() ?? '';
  if (!editId) {
    if (!normalizedPhone) {
      throw new Error('Số điện thoại bắt buộc để khách hàng đăng nhập app Rider.');
    }
    if (!passwordTrimmed || passwordTrimmed.length < 6) {
      throw new Error('Vui lòng nhập mật khẩu đăng nhập (tối thiểu 6 ký tự).');
    }
    if (passwordTrimmed !== (input.confirmPassword ?? '').trim()) {
      throw new Error('Mật khẩu xác nhận không khớp.');
    }
  }

  if (!isSupabaseMockMode()) {
    if (editId) {
      const { error } = await getSupabase().rpc('admin_update_rider', {
        p_rider_id: editId,
        p_first_name: firstName,
        p_last_name: lastName,
        p_phone: normalizedPhone || null,
        p_email: email || null,
        p_is_active: input.isActive !== false,
      });
      if (error) throw new Error(error.message || 'Không cập nhật được khách hàng.');
      extras.set(editId, {
        gender: input.gender,
        countryCode: 'VN',
        avatarUrl: input.avatarDataUrl ?? extras.get(editId)?.avatarUrl ?? null,
      });
      const updated = await getAdminRider(editId);
      if (!updated) throw new Error('Đã lưu nhưng không đọc lại được khách hàng.');
      return {
        ...updated,
        avatarUrl: input.avatarDataUrl ?? updated.avatarUrl,
        gender: input.gender,
      };
    }

    const provisioned = await provisionRiderAccount({
      phone: normalizedPhone,
      password: passwordTrimmed,
      firstName: firstName || input.fullName.trim(),
      lastName,
      email: email || null,
      isActive: input.isActive !== false,
    });
    extras.set(provisioned.userId, {
      gender: input.gender,
      countryCode: 'VN',
      avatarUrl: input.avatarDataUrl,
    });
    const created = await getAdminRider(provisioned.userId);
    if (created) {
      return {
        ...created,
        avatarUrl: input.avatarDataUrl ?? created.avatarUrl,
        gender: input.gender,
      };
    }
    return {
      id: provisioned.userId,
      role: 'rider',
      firstName: firstName || input.fullName.trim(),
      lastName,
      phone: provisioned.phone,
      email: email || null,
      isActive: true,
      completedTrips: 0,
      orderCount: 0,
      createdAt: now,
      avatarUrl: input.avatarDataUrl,
      gender: input.gender,
      countryCode: 'VN',
      countryLabel: 'Việt Nam',
      phonePrefix: '',
    };
  }

  const store = getMockStore();

  if (editId) {
    const idx = store.users.findIndex((u) => u.id === editId);
    if (idx < 0) throw new Error('Không tìm thấy khách hàng.');
    const prev = store.users[idx]!;
    store.users[idx] = {
      ...prev,
      firstName: firstName || prev.firstName,
      lastName: lastName || prev.lastName,
      phone: normalizedPhone || prev.phone,
      email: email || null,
      avatarUrl: input.avatarDataUrl ?? prev.avatarUrl,
      updatedAt: now,
    };
    extras.set(editId, {
      gender: input.gender,
      countryCode: 'VN',
      avatarUrl: input.avatarDataUrl ?? extras.get(editId)?.avatarUrl ?? null,
    });
    const all = await loadAdminRiders();
    return all.find((r) => r.id === editId)!;
  }

  const id = `usr-rider-${Date.now()}`;
  const user: User = {
    id,
    role: 'rider',
    email: email || null,
    phone: normalizedPhone || '0900000000',
    phoneVerified: Boolean(normalizedPhone),
    firstName: firstName || input.fullName.trim(),
    lastName,
    avatarUrl: input.avatarDataUrl,
    locale: 'vi',
    marketId: store.markets[0]?.id ?? null,
    walletBalanceMinor: 0,
    createdAt: now,
    updatedAt: now,
  };
  store.users.push(user);
  extras.set(id, {
    gender: input.gender,
    countryCode: 'VN',
    avatarUrl: input.avatarDataUrl,
  });
  const all = await loadAdminRiders();
  return all.find((r) => r.id === id)!;
}

export async function setRiderActive(id: string, isActive: boolean): Promise<void> {
  await setUserActive(id, isActive);
  const c = customRiders.find((r) => r.id === id);
  if (c) c.isActive = isActive;
}

export async function deleteRider(id: string): Promise<void> {
  assertAdminWritable('xóa khách hàng');
  if (!isSupabaseMockMode()) {
    const { getSupabase } = await import('@ridefood/supabase');
    // Soft-delete: khóa tài khoản (không xóa Auth — tránh mất lịch sử chuyến)
    const { error } = await getSupabase()
      .from('profiles')
      .update({ is_active: false })
      .eq('id', id)
      .eq('role', 'rider');
    if (error) throw new Error(error.message || 'Không khóa được khách hàng.');
    extras.delete(id);
    return;
  }
  const store = getMockStore();
  store.users = store.users.filter((u) => u.id !== id);
  const i = customRiders.findIndex((r) => r.id === id);
  if (i >= 0) customRiders.splice(i, 1);
  extras.delete(id);
  persistCustomRiders();
}

export function fileToDataUrl(file: File, maxBytes = 2 * 1024 * 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > maxBytes) {
      reject(new Error(`Ảnh vượt quá ${Math.round(maxBytes / 1024)} KB.`));
      return;
    }
    if (!file.type.startsWith('image/')) {
      reject(new Error('Vui lòng chọn tệp ảnh.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh.'));
    reader.readAsDataURL(file);
  });
}

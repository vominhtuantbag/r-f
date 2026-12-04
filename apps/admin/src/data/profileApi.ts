import { assertAdminWritable } from '../lib/adminWriteGate';
import { createAdminModuleStore, cloneJson } from '../lib/adminModuleStore';

export interface ProfileSession {
  id: string;
  deviceLabel: string;
  ipMasked: string;
  isCurrent: boolean;
}

export interface ProfileSignIn {
  id: string;
  deviceLabel: string;
  ipMasked: string;
  at: string;
}

export interface AdminProfile {
  name: string;
  email: string;
  twoFactorEnabled: boolean;
  sessions: ProfileSession[];
  recentSignIns: ProfileSignIn[];
}

function hoursAgo(n: number): string {
  return new Date(Date.now() - n * 3600000).toISOString();
}

function daysAgo(n: number): string {
  return new Date(Date.now() - n * 86400000).toISOString();
}

const profileSeed: AdminProfile = {
  name: 'Admin',
  email: 'admin@demo.com',
  twoFactorEnabled: false,
  sessions: [
    {
      id: 's-current',
      deviceLabel: 'Chrome trên Windows',
      ipMasked: '2402:800:6•••:••••',
      isCurrent: true,
    },
  ],
  recentSignIns: [
    {
      id: 'si1',
      deviceLabel: 'Chrome trên Windows',
      ipMasked: '2402:800:6•••:••••',
      at: hoursAgo(2),
    },
    {
      id: 'si2',
      deviceLabel: 'Chrome trên iOS',
      ipMasked: '171.224.•••.••',
      at: hoursAgo(7),
    },
    {
      id: 'si3',
      deviceLabel: 'Firefox trên Windows',
      ipMasked: '14.185.•••.••',
      at: daysAgo(1),
    },
    {
      id: 'si4',
      deviceLabel: 'Chrome trên Android',
      ipMasked: '113.161.•••.••',
      at: daysAgo(1),
    },
    {
      id: 'si5',
      deviceLabel: 'Opera trên Windows',
      ipMasked: '27.76.•••.••',
      at: daysAgo(2),
    },
    {
      id: 'si6',
      deviceLabel: 'Chrome trên Windows',
      ipMasked: '2402:800:6•••:••••',
      at: daysAgo(2),
    },
  ],
};

const profileModule = createAdminModuleStore({
  key: 'admin-profile',
  seed: profileSeed,
  clone: cloneJson,
});

/** Mật khẩu hiện tại dùng để xác thực ở chế độ mock / lưu cục bộ. */
const MOCK_CURRENT_PASSWORD = 'password123';

function delay(ms = 160): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export async function loadAdminProfile(): Promise<AdminProfile> {
  await delay();
  return profileModule.load();
}

export async function updateProfileInfo(input: {
  name: string;
  email: string;
}): Promise<void> {
  await delay(200);
  assertAdminWritable('cập nhật hồ sơ');
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (!name) throw new Error('Vui lòng nhập họ và tên');
  if (!email) throw new Error('Vui lòng nhập email');
  const cur = profileModule.load();
  profileModule.save({ ...cur, name, email });
}

export async function updatePassword(input: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<void> {
  await delay(220);
  assertAdminWritable('đổi mật khẩu');
  if (!input.currentPassword) throw new Error('Vui lòng nhập mật khẩu hiện tại');
  if (input.currentPassword !== MOCK_CURRENT_PASSWORD) {
    throw new Error('Mật khẩu hiện tại không đúng');
  }
  if (!input.newPassword || input.newPassword.length < 8) {
    throw new Error('Mật khẩu mới tối thiểu 8 ký tự');
  }
  if (input.newPassword !== input.confirmPassword) {
    throw new Error('Mật khẩu xác nhận không khớp');
  }
}

export async function enableTwoFactor(): Promise<void> {
  await delay(180);
  assertAdminWritable('bật xác thực hai bước');
  const cur = profileModule.load();
  profileModule.save({ ...cur, twoFactorEnabled: true });
}

export async function disableTwoFactor(): Promise<void> {
  await delay(180);
  assertAdminWritable('tắt xác thực hai bước');
  const cur = profileModule.load();
  profileModule.save({ ...cur, twoFactorEnabled: false });
}

export async function revokeSession(id: string): Promise<void> {
  await delay(120);
  assertAdminWritable('thu hồi phiên');
  const cur = profileModule.load();
  const row = cur.sessions.find((s) => s.id === id);
  if (!row) throw new Error('Không tìm thấy phiên');
  if (row.isCurrent) throw new Error('Không thể đăng xuất phiên hiện tại tại đây');
  profileModule.save({
    ...cur,
    sessions: cur.sessions.filter((s) => s.id !== id),
  });
}

export async function requestAccountDeletion(): Promise<void> {
  await delay(250);
  assertAdminWritable('yêu cầu xóa tài khoản');
}

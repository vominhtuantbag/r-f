import { getMockStore, isSupabaseMockMode } from '@ridefood/supabase';
import type { User } from '@ridefood/types';
import { assertAdminWritable } from '../lib/adminWriteGate';
import { adminUsesSampleData } from '../lib/adminDataMode';
import { kvLoad, kvSave } from '../lib/localKvStore';
import {
  loadDrivers,
  setDriverVerification,
  setUserActive,
  type AdminDriverRow,
} from './adminApi';
import { requiredDriverDocNamesForRegion } from './documentsApi';
import { loadRegions } from './regionsApi';
import {
  COUNTRY_OPTIONS,
  fileToDataUrl,
  fullNameOf,
  maskPhone,
  type RiderGender,
} from './ridersApi';

export type DriverGender = RiderGender;
export type DocStatus = 'verified' | 'awaiting_review' | 'not_submitted';

export interface AdminDriver extends AdminDriverRow {
  avatarUrl: string | null;
  gender: DriverGender;
  countryCode: string;
  countryLabel: string;
  phonePrefix: string;
  marketId: string | null;
  marketName: string | null;
  regionId: string | null;
  regionName: string | null;
  docStatus: DocStatus;
  level: number | null;
  note: string;
}

export interface DriverInput {
  fullName: string;
  phone: string;
  phonePrefix: string;
  email: string;
  gender: DriverGender;
  countryCode: string;
  avatarDataUrl: string | null;
  marketId: string | null;
  regionId: string | null;
  note: string;
  isActive?: boolean;
  /** Required when creating a new driver (login for Driver app). */
  password?: string;
  confirmPassword?: string;
}

export const DOC_STATUS_LABELS: Record<DocStatus, string> = {
  verified: 'Đã duyệt',
  awaiting_review: 'Chờ duyệt',
  not_submitted: 'Chưa nộp',
};

export const DEFAULT_REQUIRED_DOCS = [
  'Căn cước công dân (CCCD)',
  'Giấy phép lái xe (GPLX)',
  'Giấy đăng ký xe (Cà vẹt)',
];

interface DriverExtra {
  gender: DriverGender;
  countryCode: string;
  avatarUrl: string | null;
  marketId: string | null;
  regionId: string | null;
  docStatus: DocStatus;
  level: number | null;
  note: string;
  ratingAvg: number;
}

const extras = new Map<string, DriverExtra>();
const customDrivers: AdminDriver[] = kvLoad<AdminDriver[]>('drivers-custom', []);
let demoSeeded = false;

function persistCustomDrivers(): void {
  if (adminUsesSampleData()) return;
  kvSave('drivers-custom', customDrivers);
}

function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: '', lastName: '' };
  if (parts.length === 1) return { firstName: parts[0]!, lastName: '' };
  return { lastName: parts[0]!, firstName: parts.slice(1).join(' ') };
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
  'Hùng',
  'Dũng',
  'Tuấn',
  'Nam',
  'Quang',
  'Đức',
  'Phúc',
  'Khoa',
  'Bảo',
  'Minh',
  'Long',
  'Hải',
  'Sơn',
  'Thành',
  'Việt',
  'Cường',
  'Tâm',
  'An',
  'Khôi',
  'Phong',
];

function verificationToDoc(
  status: AdminDriverRow['verificationStatus'],
): DocStatus {
  if (status === 'approved') return 'verified';
  if (status === 'pending') return 'awaiting_review';
  if (status === 'rejected') return 'not_submitted';
  return 'not_submitted';
}

function docToVerification(
  status: DocStatus,
): AdminDriverRow['verificationStatus'] {
  if (status === 'verified') return 'approved';
  if (status === 'awaiting_review') return 'pending';
  return 'unsubmitted';
}

function toAdminDriver(
  u: AdminDriverRow,
  regionMetaById: Map<string, { name: string; marketId: string; marketName: string }>,
  avatarFromUser?: string | null,
  userMarketId?: string | null,
): AdminDriver {
  let meta = extras.get(u.id);
  if (!meta) {
    meta = {
      gender: 'male',
      countryCode: 'VN',
      avatarUrl: avatarFromUser ?? null,
      marketId: userMarketId ?? null,
      regionId: null,
      docStatus: verificationToDoc(u.verificationStatus),
      level: u.verificationStatus === 'approved' ? 2 : null,
      note: '',
      ratingAvg: u.ratingAvg || 4.8,
    };
    extras.set(u.id, meta);
  } else {
    // Prefer live verification_status from Supabase over stale local extras
    meta.docStatus = verificationToDoc(u.verificationStatus);
    if (u.verificationStatus === 'approved' && !meta.level) meta.level = 2;
  }
  const regionMeta = meta.regionId ? regionMetaById.get(meta.regionId) : undefined;
  const marketId = meta.marketId ?? regionMeta?.marketId ?? userMarketId ?? null;
  const banned = !(u.isActive);
  return {
    ...u,
    isActive: !banned,
    ratingAvg: meta.ratingAvg || u.ratingAvg,
    avatarUrl: meta.avatarUrl,
    gender: meta.gender,
    countryCode: 'VN',
    countryLabel: 'Việt Nam',
    phonePrefix: '',
    marketId,
    marketName: regionMeta?.marketName ?? null,
    regionId: meta.regionId,
    regionName: regionMeta?.name ?? null,
    docStatus: meta.docStatus,
    level: meta.level,
    note: meta.note,
    verificationStatus: u.verificationStatus,
  };
}

async function regionMetaMap(): Promise<
  Map<string, { name: string; marketId: string; marketName: string }>
> {
  const regions = await loadRegions();
  return new Map(
    regions.map((r) => [
      r.id,
      { name: r.name, marketId: r.marketId, marketName: r.marketName },
    ]),
  );
}

function seedDemoDrivers(
  regionIds: string[],
  regionMeta: Map<string, { name: string; marketId: string; marketName: string }>,
): void {
  if (demoSeeded || !isSupabaseMockMode()) return;
  demoSeeded = true;
  const store = getMockStore();
  const existing = new Set(store.users.filter((u) => u.role === 'driver').map((u) => u.id));
  const now = Date.now();
  for (let i = 0; i < 37; i++) {
    const id = `usr-driver-demo-${String(i + 1).padStart(3, '0')}`;
    if (existing.has(id)) continue;
    const lastName = VI_LAST[i % VI_LAST.length]!;
    const firstName = VI_FIRST[i % VI_FIRST.length]!;
    const gender: DriverGender = i % 7 === 0 ? 'female' : 'male';
    const phone = `09${String(11000000 + i).slice(0, 8)}`;
    const daysAgo = (i % 90) + 7;
    let docStatus: DocStatus = 'verified';
    let isActive = true;
    let level: number | null = i % 4 === 0 ? 2 : i % 9 === 0 ? 3 : null;
    if (i % 11 === 0) {
      docStatus = 'awaiting_review';
      level = null;
    } else if (i % 13 === 0) {
      docStatus = 'not_submitted';
      level = null;
    }
    if (i === 5) isActive = false; // one banned

    const regionId = regionIds.length ? regionIds[i % regionIds.length]! : null;
    const marketId =
      (regionId ? regionMeta.get(regionId)?.marketId : null) ?? store.markets[0]?.id ?? null;

    const user: User = {
      id,
      role: 'driver',
      email: `tx.${firstName.replace(/\s+/g, '').toLowerCase()}${i}@mail.vn`,
      phone,
      phoneVerified: true,
      firstName,
      lastName,
      avatarUrl: null,
      locale: 'vi',
      marketId,
      walletBalanceMinor: 0,
      createdAt: new Date(now - daysAgo * 86400_000).toISOString(),
      updatedAt: new Date(now - daysAgo * 3600_000).toISOString(),
    };
    store.users.push(user);
    extras.set(id, {
      gender,
      countryCode: 'VN',
      avatarUrl: null,
      marketId: docStatus === 'not_submitted' ? null : marketId,
      regionId: docStatus === 'not_submitted' ? null : regionId,
      docStatus,
      level,
      note: '',
      ratingAvg: Number((4.2 + (i % 8) * 0.1).toFixed(1)),
    });
    void setUserActive(id, isActive);
    void setDriverVerification(id, docToVerification(docStatus));
  }
}

export async function loadAdminDrivers(): Promise<AdminDriver[]> {
  const meta = await regionMetaMap();
  const regionIds = [...meta.keys()];
  seedDemoDrivers(regionIds, meta);

  // Enrich seed drivers with regions
  if (isSupabaseMockMode()) {
    const store = getMockStore();
    for (const u of store.users.filter((x) => x.role === 'driver')) {
      if (!extras.has(u.id)) {
        const regionId = regionIds[0] ?? null;
        extras.set(u.id, {
          gender: 'male',
          countryCode: 'VN',
          avatarUrl: u.avatarUrl,
          marketId: (regionId ? meta.get(regionId)?.marketId : null) ?? u.marketId,
          regionId,
          docStatus: 'verified',
          level: 2,
          note: '',
          ratingAvg: 4.9,
        });
      }
    }
  }

  const base = await loadDrivers();
  const store = isSupabaseMockMode() ? getMockStore() : null;
  const customById = new Map(customDrivers.map((d) => [d.id, d]));
  const fromStore = base.map((u) => {
    const user = store?.users.find((x) => x.id === u.id);
    const mapped = toAdminDriver(u, meta, user?.avatarUrl ?? null, user?.marketId ?? null);
    const overlay = customById.get(u.id);
    if (!overlay) return mapped;
    // Local overlay for fields not yet on profiles (region, gender, note, avatar)
    return {
      ...mapped,
      // Prefer overlay phone so edit form matches what Admin vừa lưu
      phone: overlay.phone || mapped.phone,
      firstName: overlay.firstName || mapped.firstName,
      lastName: overlay.lastName || mapped.lastName,
      email: overlay.email !== undefined ? overlay.email : mapped.email,
      avatarUrl: overlay.avatarUrl ?? mapped.avatarUrl,
      gender: overlay.gender ?? mapped.gender,
      countryCode: overlay.countryCode ?? mapped.countryCode,
      countryLabel: overlay.countryLabel ?? mapped.countryLabel,
      phonePrefix: overlay.phonePrefix ?? mapped.phonePrefix,
      marketId: overlay.marketId ?? mapped.marketId,
      marketName: overlay.marketName ?? mapped.marketName,
      regionId: overlay.regionId ?? mapped.regionId,
      regionName: overlay.regionName ?? mapped.regionName,
      note: overlay.note || mapped.note,
      level: overlay.level ?? mapped.level,
      docStatus: mapped.docStatus,
      verificationStatus: mapped.verificationStatus,
      isActive: mapped.isActive,
    };
  });
  const ids = new Set(fromStore.map((d) => d.id));
  return [...fromStore, ...customDrivers.filter((d) => !ids.has(d.id))].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

export async function getAdminDriver(id: string): Promise<AdminDriver | null> {
  const all = await loadAdminDrivers();
  return all.find((d) => d.id === id) ?? null;
}

export async function requiredDocsForRegion(regionId: string | null): Promise<string[]> {
  const fromDocs = await requiredDriverDocNamesForRegion(regionId);
  return fromDocs.length ? fromDocs : regionId ? [...DEFAULT_REQUIRED_DOCS] : [];
}

export async function saveDriver(
  input: DriverInput,
  editId?: string | null,
): Promise<AdminDriver> {
  const { firstName, lastName } = splitFullName(input.fullName);
  if (!firstName && !lastName) throw new Error('Vui lòng nhập họ và tên.');
  const phone = input.phone.trim();
  const email = input.email.trim();
  if (!phone) throw new Error('Vui lòng nhập số điện thoại (dùng để đăng nhập app Driver).');
  if (!input.marketId) throw new Error('Vui lòng chọn thị trường.');
  if (!input.regionId) throw new Error('Vui lòng chọn vùng hoạt động.');

  const passwordTrimmed = input.password?.trim() ?? '';
  if (!editId) {
    if (!passwordTrimmed || passwordTrimmed.length < 6) {
      throw new Error('Vui lòng nhập mật khẩu đăng nhập (tối thiểu 6 ký tự).');
    }
    if (passwordTrimmed !== (input.confirmPassword ?? '').trim()) {
      throw new Error('Mật khẩu xác nhận không khớp.');
    }
  } else if (passwordTrimmed) {
    if (passwordTrimmed.length < 6) {
      throw new Error('Mật khẩu mới tối thiểu 6 ký tự.');
    }
    if (passwordTrimmed !== (input.confirmPassword ?? '').trim()) {
      throw new Error('Mật khẩu xác nhận không khớp.');
    }
  }

  assertAdminWritable('lưu tài xế');
  // Tạo mới / cập nhật tài xế đều cần people.drivers_manage
  const { assertCanManageDrivers } = await import('../auth/adminPermissionGate');
  assertCanManageDrivers();
  const now = new Date().toISOString();
  const { normalizeVnPhone } = await import('@ridefood/supabase');
  const normalizedPhone = normalizeVnPhone(phone);
  if (!/^0\d{9}$/.test(normalizedPhone)) {
    throw new Error('Số điện thoại phải gồm 10 số, ví dụ 0987123456.');
  }
  const meta = await regionMetaMap();
  const region = meta.get(input.regionId);
  if (!region) throw new Error('Vùng hoạt động không hợp lệ.');
  if (region.marketId !== input.marketId) {
    throw new Error('Vùng hoạt động không thuộc thị trường đã chọn.');
  }
  const regionName = region.name;
  const marketName = region.marketName;
  const marketId = input.marketId;
  const uuidRe =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!isSupabaseMockMode() && !uuidRe.test(marketId)) {
    throw new Error(
      'Thị trường chưa đồng bộ UUID trên Supabase. Tạo/chọn thị trường trong Cài đặt → Thị trường (live) trước.',
    );
  }

  if (!isSupabaseMockMode()) {
    if (editId) {
      const idx = customDrivers.findIndex((d) => d.id === editId);
      const prev =
        (idx >= 0 ? customDrivers[idx] : null) ??
        (await getAdminDriver(editId).catch(() => null));
      if (!prev) throw new Error('Không tìm thấy tài xế.');

      const { getSupabase } = await import('@ridefood/supabase');
      const { error: rpcErr } = await getSupabase().rpc('admin_update_driver', {
        p_driver_id: editId,
        p_first_name: firstName || prev.firstName,
        p_last_name: lastName || prev.lastName,
        p_phone: normalizedPhone,
        p_email: email || null,
        p_market_id: marketId,
        p_password: passwordTrimmed || null,
      });
      if (rpcErr) {
        throw new Error(rpcErr.message || 'Không cập nhật được tài xế trên Supabase.');
      }

      const next: AdminDriver = {
        ...prev,
        firstName: firstName || prev.firstName,
        lastName: lastName || prev.lastName,
        phone: normalizedPhone,
        email: email || null,
        avatarUrl: input.avatarDataUrl ?? prev.avatarUrl,
        gender: input.gender,
        countryCode: 'VN',
        countryLabel: 'Việt Nam',
        phonePrefix: '',
        marketId,
        marketName,
        regionId: input.regionId,
        regionName,
        docStatus: prev.docStatus ?? 'awaiting_review',
        note: input.note.trim(),
        verificationStatus: prev.verificationStatus ?? 'pending',
      };
      if (idx >= 0) customDrivers[idx] = next;
      else customDrivers.push(next);
      persistCustomDrivers();
      extras.set(editId, {
        gender: next.gender,
        countryCode: next.countryCode,
        avatarUrl: next.avatarUrl,
        marketId,
        regionId: input.regionId,
        docStatus: next.docStatus,
        level: next.level,
        note: next.note,
        ratingAvg: next.ratingAvg,
      });
      return { ...next };
    }

    const { provisionDriverAccount } = await import('@ridefood/supabase');
    const provisioned = await provisionDriverAccount({
      phone: normalizedPhone,
      password: input.password!,
      firstName: firstName || input.fullName.trim(),
      lastName,
      email: email || null,
      marketId,
    });

    const row: AdminDriver = {
      id: provisioned.userId,
      role: 'driver',
      firstName: firstName || input.fullName.trim(),
      lastName,
      phone: provisioned.phone || normalizedPhone,
      email: email || null,
      isActive: true,
      completedTrips: 0,
      orderCount: 0,
      createdAt: now,
      isOnline: false,
      vehicleLabel: '—',
      ratingAvg: 5,
      verificationStatus: 'pending',
      avatarUrl: input.avatarDataUrl,
      gender: input.gender,
      countryCode: 'VN',
      countryLabel: 'Việt Nam',
      phonePrefix: '',
      marketId,
      marketName,
      regionId: input.regionId,
      regionName,
      docStatus: 'awaiting_review',
      level: null,
      note: input.note.trim(),
    };
    const existingIdx = customDrivers.findIndex((d) => d.id === row.id);
    if (existingIdx >= 0) customDrivers[existingIdx] = row;
    else customDrivers.push(row);
    persistCustomDrivers();
    extras.set(row.id, {
      gender: row.gender,
      countryCode: row.countryCode,
      avatarUrl: row.avatarUrl,
      marketId,
      regionId: input.regionId,
      docStatus: 'awaiting_review',
      level: null,
      note: row.note,
      ratingAvg: 5,
    });
    return { ...row };
  }

  const store = getMockStore();

  if (editId) {
    const idx = store.users.findIndex((u) => u.id === editId);
    if (idx < 0) throw new Error('Không tìm thấy tài xế.');
    const prev = store.users[idx]!;
    store.users[idx] = {
      ...prev,
      firstName: firstName || prev.firstName,
      lastName: lastName || prev.lastName,
      phone: normalizedPhone,
      email: email || null,
      avatarUrl: input.avatarDataUrl ?? prev.avatarUrl,
      marketId,
      updatedAt: now,
    };
    const prevExtra = extras.get(editId);
    extras.set(editId, {
      gender: input.gender,
      countryCode: 'VN',
      avatarUrl: input.avatarDataUrl ?? prevExtra?.avatarUrl ?? null,
      marketId,
      regionId: input.regionId,
      docStatus: prevExtra?.docStatus ?? 'awaiting_review',
      level: prevExtra?.level ?? null,
      note: input.note.trim(),
      ratingAvg: prevExtra?.ratingAvg ?? 5,
    });
    return (await getAdminDriver(editId))!;
  }

  const { provisionDriverAccount } = await import('@ridefood/supabase');
  const provisioned = await provisionDriverAccount({
    phone: normalizedPhone,
    password: input.password!,
    firstName: firstName || input.fullName.trim(),
    lastName,
    email: email || null,
    marketId,
  });
  const id = provisioned.userId;
  const user = store.users.find((u) => u.id === id);
  if (user) {
    user.avatarUrl = input.avatarDataUrl ?? user.avatarUrl;
    user.marketId = marketId;
    user.updatedAt = now;
  }
  extras.set(id, {
    gender: input.gender,
    countryCode: 'VN',
    avatarUrl: input.avatarDataUrl,
    marketId,
    regionId: input.regionId,
    docStatus: 'awaiting_review',
    level: null,
    note: input.note.trim(),
    ratingAvg: 5,
  });
  await setDriverVerification(id, 'pending');
  return (await getAdminDriver(id))!;
}

export async function setDriverActive(id: string, isActive: boolean): Promise<void> {
  assertAdminWritable('cập nhật trạng thái tài xế');
  const { assertCanManageDrivers } = await import('../auth/adminPermissionGate');
  assertCanManageDrivers();
  const c = customDrivers.find((d) => d.id === id);
  if (c) {
    c.isActive = isActive;
    persistCustomDrivers();
  }

  if (isSupabaseMockMode()) {
    await setUserActive(id, isActive);
    return;
  }

  const { getSupabase } = await import('@ridefood/supabase');
  const { error } = await getSupabase().rpc('admin_set_driver_active', {
    p_driver_id: id,
    p_is_active: isActive,
  });
  if (error) {
    // Fallback direct update (RLS staff policy)
    try {
      await setUserActive(id, isActive);
    } catch {
      throw new Error(error.message || 'Không cập nhật được trạng thái tài xế.');
    }
  }
}

/** Approve driver documents → hồ sơ giấy tờ = Đã duyệt. */
export async function approveDriver(id: string): Promise<AdminDriver> {
  assertAdminWritable('duyệt tài xế');
  const { assertCanManageDrivers } = await import('../auth/adminPermissionGate');
  assertCanManageDrivers();

  const existing =
    customDrivers.find((d) => d.id === id) ?? (await getAdminDriver(id).catch(() => null));
  if (!existing) throw new Error('Không tìm thấy tài xế.');

  const approved: AdminDriver = {
    ...existing,
    docStatus: 'verified',
    verificationStatus: 'approved',
    isActive: true,
    level: existing.level ?? 2,
  };

  const cidx = customDrivers.findIndex((d) => d.id === id);
  if (cidx >= 0) customDrivers[cidx] = approved;
  else customDrivers.push(approved);
  persistCustomDrivers();

  const prevExtra = extras.get(id);
  extras.set(id, {
    gender: prevExtra?.gender ?? approved.gender ?? 'male',
    countryCode: prevExtra?.countryCode ?? approved.countryCode ?? 'VN',
    avatarUrl: prevExtra?.avatarUrl ?? approved.avatarUrl ?? null,
    marketId: prevExtra?.marketId ?? approved.marketId ?? null,
    regionId: prevExtra?.regionId ?? approved.regionId ?? null,
    docStatus: 'verified',
    level: approved.level,
    note: prevExtra?.note ?? approved.note ?? '',
    ratingAvg: prevExtra?.ratingAvg ?? approved.ratingAvg ?? 5,
  });

  // Best-effort remote sync — local approve already persisted
  try {
    await setDriverVerification(id, 'approved');
  } catch (e) {
    console.warn('[approveDriver] verification sync', e);
  }
  try {
    if (isSupabaseMockMode()) await setUserActive(id, true);
  } catch (e) {
    console.warn('[approveDriver] activate sync', e);
  }

  return approved;
}

export async function deleteDriver(id: string): Promise<void> {
  assertAdminWritable('xóa tài xế');
  const { assertCanManageDrivers } = await import('../auth/adminPermissionGate');
  assertCanManageDrivers();

  const removeLocal = () => {
    extras.delete(id);
    const i = customDrivers.findIndex((d) => d.id === id);
    if (i >= 0) customDrivers.splice(i, 1);
    persistCustomDrivers();
  };

  if (isSupabaseMockMode()) {
    const store = getMockStore();
    store.users = store.users.filter((u) => u.id !== id);
    removeLocal();
    return;
  }

  const { getSupabase } = await import('@ridefood/supabase');
  const { error } = await getSupabase().rpc('admin_delete_driver', {
    p_driver_id: id,
  });
  if (error) {
    throw new Error(error.message || 'Không xóa được tài xế trên Supabase.');
  }
  removeLocal();
}

/** Chuẩn hoá về 10 số VN để hiện trên form (0987123456). */
export function nationalPhoneDigits(fullPhone: string, _prefix?: string): string {
  const digits = fullPhone.replace(/\D/g, '');
  if (digits.startsWith('84') && digits.length >= 11) return `0${digits.slice(2)}`;
  if (digits.startsWith('0') && digits.length >= 10) return digits.slice(0, 10);
  if (digits.length === 9) return `0${digits}`;
  return digits;
}

export { fullNameOf, maskPhone, fileToDataUrl, COUNTRY_OPTIONS };

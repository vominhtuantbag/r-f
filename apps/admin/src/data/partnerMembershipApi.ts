import {
  getSupabase,
  isSupabaseMockMode,
  rpcAdminApproveMembership,
  rpcAdminRejectMembership,
  rpcAdminUpdatePartnerMembership,
} from '@ridefood/supabase';

export type MembershipTier = 'mac_dinh' | 'co_ban' | 'tieu_chuan' | 'cao_cap';
export type MembershipStatus =
  | 'mac_dinh'
  | 'pending_approval'
  | 'active'
  | 'expired'
  | 'rejected';

export interface PartnerMembershipRow {
  restaurantId: string;
  restaurantName: string;
  ownerId: string;
  ownerName: string;
  ownerPhone: string | null;
  ownerEmail: string | null;
  tier: MembershipTier;
  status: MembershipStatus;
  registeredAt: string | null;
  expiresAt: string | null;
  voucherMinor: number;
  /** Pending request id if status is pending_approval */
  pendingRequestId: string | null;
  pendingPriceMinor: number | null;
  pendingCreatedAt: string | null;
}

export const MEMBERSHIP_TIER_LABEL: Record<MembershipTier, string> = {
  mac_dinh: 'Mặc định',
  co_ban: 'Gói Cơ bản',
  tieu_chuan: 'Gói Tiêu chuẩn',
  cao_cap: 'Gói Cao cấp',
};

export const MEMBERSHIP_STATUS_LABEL: Record<MembershipStatus, string> = {
  mac_dinh: 'Mặc định',
  pending_approval: 'Chờ duyệt',
  active: 'Đang hoạt động',
  expired: 'Hết hạn',
  rejected: 'Đã từ chối',
};

function normalizeTier(raw: unknown): MembershipTier {
  const t = String(raw ?? 'mac_dinh');
  if (t === 'vip_pro') return 'cao_cap';
  if (t === 'co_ban' || t === 'tieu_chuan' || t === 'cao_cap') return t;
  return 'mac_dinh';
}

function normalizeStatus(raw: unknown): MembershipStatus {
  const s = String(raw ?? 'mac_dinh');
  if (
    s === 'pending_approval' ||
    s === 'active' ||
    s === 'expired' ||
    s === 'rejected'
  ) {
    return s;
  }
  return 'mac_dinh';
}

export async function loadPartnerMemberships(): Promise<PartnerMembershipRow[]> {
  if (isSupabaseMockMode()) return [];
  const sb = getSupabase() as any;

  const { data: restaurants, error } = await sb
    .from('restaurants')
    .select(
      'id, name, owner_id, partner_plan_tier, partner_plan_status, partner_plan_registered_at, partner_plan_expires_at, partner_plan_voucher_minor',
    )
    .order('updated_at', { ascending: false })
    .limit(300);

  if (error || !restaurants) {
    console.warn('[partner-membership]', error?.message);
    return [];
  }

  const ownerIds = [
    ...new Set(
      restaurants
        .map((r: { owner_id?: string }) => r.owner_id)
        .filter(Boolean)
        .map(String),
    ),
  ];

  const profilesById = new Map<
    string,
    { name: string; phone: string | null; email: string | null }
  >();
  if (ownerIds.length) {
    const { data: profiles } = await sb
      .from('profiles')
      .select('id, first_name, last_name, phone, email')
      .in('id', ownerIds);
    for (const p of profiles ?? []) {
      const name = [p.first_name, p.last_name].filter(Boolean).join(' ').trim();
      profilesById.set(String(p.id), {
        name: name || 'Đối tác',
        phone: (p.phone as string | null) ?? null,
        email: (p.email as string | null) ?? null,
      });
    }
  }

  const { data: pendingReqs } = await sb
    .from('partner_membership_requests')
    .select('id, restaurant_id, requested_tier, price_minor, created_at, status')
    .eq('status', 'pending_approval')
    .order('created_at', { ascending: false });

  const pendingByRestaurant = new Map<
    string,
    { id: string; priceMinor: number; createdAt: string; tier: MembershipTier }
  >();
  for (const req of pendingReqs ?? []) {
    const rid = String(req.restaurant_id);
    if (pendingByRestaurant.has(rid)) continue;
    pendingByRestaurant.set(rid, {
      id: String(req.id),
      priceMinor: Number(req.price_minor ?? 0),
      createdAt: String(req.created_at ?? ''),
      tier: normalizeTier(req.requested_tier),
    });
  }

  return restaurants.map((r: any) => {
    const owner = profilesById.get(String(r.owner_id)) ?? {
      name: 'Đối tác',
      phone: null,
      email: null,
    };
    const pending = pendingByRestaurant.get(String(r.id)) ?? null;
    let status = normalizeStatus(r.partner_plan_status);
    if (pending) status = 'pending_approval';
    return {
      restaurantId: String(r.id),
      restaurantName: String(r.name ?? 'Quán'),
      ownerId: String(r.owner_id),
      ownerName: owner.name,
      ownerPhone: owner.phone,
      ownerEmail: owner.email,
      tier: pending ? pending.tier : normalizeTier(r.partner_plan_tier),
      status,
      registeredAt: r.partner_plan_registered_at
        ? String(r.partner_plan_registered_at)
        : null,
      expiresAt: r.partner_plan_expires_at
        ? String(r.partner_plan_expires_at)
        : null,
      voucherMinor: Number(r.partner_plan_voucher_minor ?? 0),
      pendingRequestId: pending?.id ?? null,
      pendingPriceMinor: pending?.priceMinor ?? null,
      pendingCreatedAt: pending?.createdAt ?? null,
    } satisfies PartnerMembershipRow;
  });
}

export async function countPendingMemberships(): Promise<number> {
  if (isSupabaseMockMode()) return 0;
  try {
    const sb = getSupabase() as any;
    const { count, error } = await sb
      .from('partner_membership_requests')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'pending_approval');
    if (error) return 0;
    return Number(count ?? 0);
  } catch {
    return 0;
  }
}

export async function approveMembershipRequest(
  requestId: string,
  days = 30,
): Promise<void> {
  const res = await rpcAdminApproveMembership(requestId, days);
  if (!res.ok) throw new Error(res.message || 'Không duyệt được yêu cầu.');
}

export async function rejectMembershipRequest(requestId: string): Promise<void> {
  const res = await rpcAdminRejectMembership(requestId);
  if (!res.ok) throw new Error(res.message || 'Không từ chối được yêu cầu.');
}

export async function updatePartnerMembership(opts: {
  restaurantId: string;
  tier: MembershipTier;
  status: MembershipStatus;
  registeredAt?: string | null;
  expiresAt?: string | null;
  reissueVoucher?: boolean;
}): Promise<void> {
  const res = await rpcAdminUpdatePartnerMembership({
    restaurantId: opts.restaurantId,
    tier: opts.tier,
    status: opts.status,
    registeredAt: opts.registeredAt,
    expiresAt: opts.expiresAt,
    reissueVoucher: opts.reissueVoucher,
  });
  if (!res.ok) throw new Error(res.message || 'Không cập nhật được gói.');
}

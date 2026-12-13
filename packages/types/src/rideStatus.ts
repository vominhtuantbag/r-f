import type { Ride, RideStatus } from './domain';

/**
 * Chuẩn hóa alias trạng thái chuyến (Driver / Rider / Admin / legacy).
 * Ví dụ: `driver_assigned` → `accepted`, `arrived_pickup` → `driver_arrived`.
 */
export function normalizeRideStatus(raw: string | null | undefined): RideStatus {
  const value = String(raw ?? '')
    .trim()
    .toLowerCase();
  switch (value) {
    case 'draft':
      return 'draft';
    case 'searching':
    case 'looking':
    case 'pending_driver':
      return 'searching';
    case 'bidding':
    case 'auction':
      return 'bidding';
    case 'accepted':
    case 'driver_assigned':
    case 'assigned':
    case 'en_route_pickup':
    case 'enroute_pickup':
      return 'accepted';
    case 'driver_arrived':
    case 'arrived_pickup':
    case 'at_pickup':
    case 'arrived':
      return 'driver_arrived';
    case 'in_progress':
    case 'started':
    case 'ongoing':
    case 'on_trip':
      return 'in_progress';
    case 'completed':
    case 'done':
    case 'finished':
      return 'completed';
    case 'cancelled':
    case 'canceled':
      return 'cancelled';
    default:
      return (value as RideStatus) || 'searching';
  }
}

/** Đã có tài xế / đang chạy / xong → Rider vào tracking. */
export function isAssignedRideStatus(status: string | null | undefined): boolean {
  const s = normalizeRideStatus(status);
  return (
    s === 'accepted' ||
    s === 'driver_arrived' ||
    s === 'in_progress' ||
    s === 'completed'
  );
}

/** Chưa có tài xế — Rider ở màn tìm / bidding. */
export function isSearchingRideStatus(status: string | null | undefined): boolean {
  const s = normalizeRideStatus(status);
  return s === 'searching' || s === 'bidding';
}

/** Chuyến đang hoạt động (Realtime + poll fallback). */
export function isLiveRideStatus(status: string | null | undefined): boolean {
  const s = normalizeRideStatus(status);
  return (
    s === 'searching' ||
    s === 'bidding' ||
    s === 'accepted' ||
    s === 'driver_arrived' ||
    s === 'in_progress'
  );
}

/**
 * Rider chỉ mở màn đánh giá khi:
 * - status = completed, và
 * - tiền mặt: đã có cashConfirmedAt / paymentStatus=paid (Driver «Đã nhận tiền mặt»),
 * - không phải tiền mặt: đủ completed (RPC auto-paid khi complete).
 */
export function isRideReadyForRiderRating(
  ride: Pick<
    Ride,
    | 'status'
    | 'paymentMethod'
    | 'paymentStatus'
    | 'cashConfirmedAt'
    | 'rating'
    | 'riderRatedAt'
  > | null | undefined,
): boolean {
  if (!ride) return false;
  if (normalizeRideStatus(ride.status) !== 'completed') return false;
  // Đã gửi đánh giá → không mở lại màn hình
  if (ride.rating != null || ride.riderRatedAt) return false;
  if (ride.paymentMethod === 'cash') {
    return Boolean(ride.cashConfirmedAt) || ride.paymentStatus === 'paid';
  }
  return true;
}

/**
 * Chuyến còn cần Rider giữ session (recovery / chặn back).
 * - searching/bidding trong cửa sổ tìm xe
 * - accepted → in_progress
 * - completed chưa đủ điều kiện mở đánh giá (chờ Đã nhận tiền mặt)
 */
export function isRecoverableActiveRide(
  ride: Pick<
    Ride,
    | 'status'
    | 'paymentMethod'
    | 'paymentStatus'
    | 'cashConfirmedAt'
    | 'createdAt'
    | 'rating'
    | 'riderRatedAt'
  > | null | undefined,
  opts?: { searchTimeoutMs?: number; nowMs?: number },
): boolean {
  if (!ride) return false;
  const status = normalizeRideStatus(ride.status);
  const now = opts?.nowMs ?? Date.now();
  const searchTimeoutMs = opts?.searchTimeoutMs ?? 120_000;

  if (status === 'searching' || status === 'bidding') {
    const created = Date.parse(ride.createdAt);
    if (!Number.isFinite(created)) return true;
    return now - created < searchTimeoutMs;
  }
  if (
    status === 'accepted' ||
    status === 'driver_arrived' ||
    status === 'in_progress'
  ) {
    return true;
  }
  if (status === 'completed') {
    // Đã gửi đánh giá → không recovery nữa
    if (ride.rating != null || ride.riderRatedAt) return false;
    // Chờ Đã nhận tiền mặt hoặc đang mở / cần mở màn đánh giá
    return true;
  }
  return false;
}

/** Route Rider nên restore khi recovery. */
export function resolveRiderActiveRideHref(
  ride: Pick<
    Ride,
    | 'id'
    | 'status'
    | 'paymentMethod'
    | 'paymentStatus'
    | 'cashConfirmedAt'
    | 'createdAt'
    | 'rating'
    | 'riderRatedAt'
  >,
  opts?: { searchTimeoutMs?: number; nowMs?: number },
): { pathname: '/ride/[id]/searching' | '/ride/[id]/tracking'; params: { id: string } } | null {
  if (!isRecoverableActiveRide(ride, opts)) return null;
  const status = normalizeRideStatus(ride.status);
  if (status === 'searching' || status === 'bidding') {
    return { pathname: '/ride/[id]/searching', params: { id: ride.id } };
  }
  // accepted / driver_arrived / in_progress / completed (chờ cash / rating)
  return { pathname: '/ride/[id]/tracking', params: { id: ride.id } };
}

/**
 * Chuyến Driver còn cần giữ ownership / recovery / chặn Back:
 * - accepted → in_progress
 * - completed tiền mặt chưa «Đã nhận tiền mặt»
 */
export function isRecoverableDriverRide(
  ride: Pick<
    Ride,
    | 'status'
    | 'driverId'
    | 'paymentMethod'
    | 'paymentStatus'
    | 'cashConfirmedAt'
  > | null | undefined,
  driverId: string | null | undefined,
): boolean {
  if (!ride || !driverId || ride.driverId !== driverId) return false;
  const status = normalizeRideStatus(ride.status);
  if (
    status === 'accepted' ||
    status === 'driver_arrived' ||
    status === 'in_progress'
  ) {
    return true;
  }
  if (status === 'completed') {
    if (ride.paymentMethod === 'cash') {
      return !(Boolean(ride.cashConfirmedAt) || ride.paymentStatus === 'paid');
    }
    return false;
  }
  return false;
}

/** Route Driver restore khi F5 / mở lại app. */
export function resolveDriverActiveRideHref(
  ride: Pick<
    Ride,
    | 'id'
    | 'status'
    | 'driverId'
    | 'paymentMethod'
    | 'paymentStatus'
    | 'cashConfirmedAt'
  >,
  driverId: string | null | undefined,
): { pathname: '/ride/[id]'; params: { id: string } } | null {
  if (!isRecoverableDriverRide(ride, driverId)) return null;
  return { pathname: '/ride/[id]', params: { id: ride.id } };
}

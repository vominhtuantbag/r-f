import type { Ride } from '@ridefood/types';
import {
  isLiveRideStatus,
  isRideReadyForRiderRating,
  normalizeRideStatus,
} from '@ridefood/types';
import { GOXE } from '../../../theme/goxe';
import { remainingSearchMsFromCreatedAt } from './activeRideSession';

/** Pha UI thống nhất cho lifecycle Rider. */
export type RiderRidePhase =
  | 'idle'
  | 'confirm'
  | 'searching'
  | 'timed_out'
  | 'accepted'
  | 'driver_arrived'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'pickup_error';

/**
 * Pha UI theo status server. `timed_out` chỉ là hết cửa sổ tìm xe (120s) —
 * không dùng cho lỗi mạng / Realtime chậm, và không chặn sync.
 */
export function deriveRiderRidePhase(
  ride: Ride | null | undefined,
  opts?: { nowMs?: number; searchTimeoutMs?: number },
): RiderRidePhase {
  if (!ride) return 'idle';
  const status = normalizeRideStatus(ride.status);
  if (status === 'cancelled') return 'cancelled';
  if (status === 'completed') return 'completed';
  if (status === 'in_progress') return 'in_progress';
  if (status === 'driver_arrived') return 'driver_arrived';
  if (status === 'accepted') return 'accepted';
  if (status === 'searching' || status === 'bidding') {
    const remain = remainingSearchMsFromCreatedAt(
      ride.createdAt,
      opts?.nowMs,
      opts?.searchTimeoutMs ?? Number(GOXE.searchTimeoutMs),
    );
    return remain <= 0 ? 'timed_out' : 'searching';
  }
  return 'confirm';
}

export function ridePinCode(ride: Ride | null | undefined): string {
  const digits = String(ride?.otpCode ?? '')
    .replace(/\D/g, '')
    .slice(0, 4);
  return digits.length === 4 ? digits : '4829';
}

export function describeRiderRidePhase(phase: RiderRidePhase): string {
  switch (phase) {
    case 'searching':
      return 'Đang tìm tài xế';
    case 'timed_out':
      return 'Hết thời gian tìm tài xế';
    case 'accepted':
      return 'Tài xế đang đến đón';
    case 'driver_arrived':
      return 'Tài xế đã đến điểm đón';
    case 'in_progress':
      return 'Đang trên chuyến';
    case 'completed':
      return 'Chuyến đã kết thúc';
    case 'cancelled':
      return 'Chuyến đã hủy';
    default:
      return 'Chuyến đang hoạt động';
  }
}

/** Realtime + soft fetch khi chuyến còn cần cập nhật. */
export function shouldSyncRide(ride: Ride | null | undefined): boolean {
  if (!ride) return false;
  const status = normalizeRideStatus(ride.status);
  if (status === 'cancelled') return false;
  if (isLiveRideStatus(status)) return true;
  // completed: giữ sync đến khi đủ điều kiện đánh giá / đã gửi rating (tiền mặt).
  if (status === 'completed') {
    return ride.rating == null;
  }
  return false;
}

/** Poll 3s chỉ khi đang non-terminal live. */
export function shouldPollRide(ride: Ride | null | undefined): boolean {
  if (!ride) return false;
  return isLiveRideStatus(ride.status);
}

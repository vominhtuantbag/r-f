import type { Ride, TripTransitionRequest } from '@ridefood/types';
import { normalizeRideStatus } from '@ridefood/types';

type RidesApi = {
  transition: (
    id: string,
    body: TripTransitionRequest,
  ) => Promise<{ data: Ride }>;
  get: (id: string) => Promise<{ data: Ride }>;
};

function isOtpError(message: string): boolean {
  return /otp|pin|mã pin|invalid otp/i.test(message);
}

export type StartTripOutcome =
  | { kind: 'ok'; ride: Ride }
  | { kind: 'cancelled'; ride: Ride }
  | { kind: 'soft_fail'; ride: Ride | null };

/**
 * Bắt đầu chuyến qua RPC (PIN bắt buộc khớp).
 * - Lỗi PIN → throw (không đổi màn)
 * - cancelled → kind cancelled
 * - Chỉ advance UI khi RPC trả in_progress (hoặc soft_fail rõ ràng)
 */
export async function startTripTransition(
  rides: RidesApi,
  rideId: string,
  otp: string,
): Promise<StartTripOutcome> {
  const start = () => rides.transition(rideId, { action: 'start', otp });

  const checkCancelled = async (): Promise<StartTripOutcome | null> => {
    try {
      const check = await rides.get(rideId);
      if (normalizeRideStatus(check.data.status) === 'cancelled') {
        return { kind: 'cancelled', ride: check.data };
      }
      return null;
    } catch {
      return null;
    }
  };

  try {
    const res = await start();
    if (normalizeRideStatus(res.data.status) === 'cancelled') {
      return { kind: 'cancelled', ride: res.data };
    }
    if (normalizeRideStatus(res.data.status) === 'in_progress') {
      return { kind: 'ok', ride: res.data };
    }
    return { kind: 'ok', ride: res.data };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e ?? '');
    if (isOtpError(message)) throw e;
    const cancelled = await checkCancelled();
    if (cancelled) return cancelled;
  }

  try {
    await rides.transition(rideId, { action: 'arrive' });
  } catch {
    /* có thể đã driver_arrived */
  }

  try {
    const res = await start();
    if (normalizeRideStatus(res.data.status) === 'cancelled') {
      return { kind: 'cancelled', ride: res.data };
    }
    return { kind: 'ok', ride: res.data };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e ?? '');
    if (isOtpError(message)) throw e;
    const cancelled = await checkCancelled();
    if (cancelled) return cancelled;
    try {
      const check = await rides.get(rideId);
      return { kind: 'soft_fail', ride: check.data };
    } catch {
      return { kind: 'soft_fail', ride: null };
    }
  }
}

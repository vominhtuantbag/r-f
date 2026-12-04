import type { Ride, TripTransitionRequest } from '@ridefood/types';
import { normalizeRideStatus } from '@ridefood/types';

type RidesApi = {
  transition: (
    id: string,
    body: TripTransitionRequest,
  ) => Promise<{ data: Ride }>;
  get: (id: string) => Promise<{ data: Ride }>;
};

export type CompleteTripOutcome =
  | { kind: 'ok'; ride: Ride }
  | { kind: 'cancelled'; ride: Ride }
  | { kind: 'soft_fail'; ride: Ride | null };

/**
 * Kết thúc chuyến qua RPC.
 * Nếu chuyến đã cancelled → không soft-advance sang thu tiền.
 */
export async function completeTripTransition(
  rides: RidesApi,
  rideId: string,
  otpFallback = '4829',
): Promise<CompleteTripOutcome> {
  const complete = () => rides.transition(rideId, { action: 'complete' });

  const loadRide = async (): Promise<Ride | null> => {
    try {
      const check = await rides.get(rideId);
      return check.data;
    } catch {
      return null;
    }
  };

  const asOutcome = (ride: Ride | null): CompleteTripOutcome => {
    if (ride && normalizeRideStatus(ride.status) === 'cancelled') {
      return { kind: 'cancelled', ride };
    }
    if (ride && normalizeRideStatus(ride.status) === 'completed') {
      return { kind: 'ok', ride };
    }
    return { kind: 'soft_fail', ride };
  };

  try {
    const res = await complete();
    return asOutcome(res.data);
  } catch {
    /* thử kéo status về in_progress */
  }

  const mid = await loadRide();
  if (mid && normalizeRideStatus(mid.status) === 'cancelled') {
    return { kind: 'cancelled', ride: mid };
  }
  if (mid && normalizeRideStatus(mid.status) === 'completed') {
    return { kind: 'ok', ride: mid };
  }

  try {
    await rides.transition(rideId, { action: 'arrive' });
  } catch {
    /* đã arrive / bỏ qua */
  }

  try {
    await rides.transition(rideId, { action: 'start', otp: otpFallback });
  } catch {
    /* đã in_progress / OTP lệch — vẫn thử complete */
  }

  try {
    const res = await complete();
    return asOutcome(res.data);
  } catch {
    return asOutcome(await loadRide());
  }
}

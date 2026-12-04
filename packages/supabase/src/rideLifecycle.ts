import type { Ride, RideStatus } from '@ridefood/types';
import type { RideFoodSupabase } from './client';
import { subscribeRideStatus } from './realtime';

const ACTIVE: ReadonlySet<RideStatus> = new Set([
  'draft',
  'searching',
  'bidding',
  'accepted',
  'driver_arrived',
  'in_progress',
]);

export function isNonTerminalRideStatus(status: RideStatus | string | null | undefined): boolean {
  return Boolean(status && ACTIVE.has(status as RideStatus));
}

export function isTerminalRideStatus(status: RideStatus | string | null | undefined): boolean {
  return status === 'completed' || status === 'cancelled';
}

export interface RideLifecycleSyncOptions {
  rideId: string;
  /** Called with authoritative status/row (from Realtime or poll). */
  onUpdate: (payload: {
    rideId: string;
    status: RideStatus;
    row?: Record<string, unknown> | null;
  }) => void;
  /** Poll interval while non-terminal. Default 3000. */
  pollMs?: number;
  /** Fetch ride status by id (app supplies API). */
  fetchStatus: (rideId: string) => Promise<RideStatus | null>;
  client?: RideFoodSupabase;
}

/**
 * Realtime on `rides.id` + 3s fallback while status is non-terminal.
 * Stops poll on completed/cancelled. Caller owns RPC-first local updates.
 */
export function startRideLifecycleSync(opts: RideLifecycleSyncOptions): () => void {
  const pollMs = opts.pollMs ?? 3000;
  let stopped = false;
  let terminal = false;
  let timer: ReturnType<typeof setInterval> | null = null;

  const stopPoll = () => {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  };

  const markFromStatus = (status: RideStatus) => {
    if (isTerminalRideStatus(status)) {
      terminal = true;
      stopPoll();
    }
  };

  const sub = subscribeRideStatus(opts.rideId, (payload) => {
    if (stopped) return;
    opts.onUpdate({
      rideId: payload.rideId,
      status: payload.status,
      row: payload.row as unknown as Record<string, unknown>,
    });
    markFromStatus(payload.status);
  });

  const tick = () => {
    if (stopped || terminal) return;
    void opts.fetchStatus(opts.rideId).then((status) => {
      if (stopped || !status) return;
      opts.onUpdate({ rideId: opts.rideId, status, row: null });
      markFromStatus(status);
    });
  };

  timer = setInterval(tick, pollMs);

  return () => {
    stopped = true;
    stopPoll();
    void sub.unsubscribe();
  };
}

export type { Ride };

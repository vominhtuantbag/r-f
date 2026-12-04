import type { RealtimeChannel } from '@supabase/supabase-js';
import type {
  BidRealtimePayload,
  FareBid,
  FoodOrderStatus,
  OrderStatusChangedPayload,
  RideChatMessage,
  RideChatMessagePayload,
  RideLocationUpdatedPayload,
  RideStatus,
  SupportMessagePayload,
  SupportTicketMessage,
} from '@ridefood/types';
import { normalizeRideStatus } from '@ridefood/types';
import type { Database } from './database.types';
import type { RideFoodSupabase } from './client';
import { getSupabase, isSupabaseMockMode } from './client';

export type TableEvent = 'INSERT' | 'UPDATE' | 'DELETE' | '*';

export interface RowSubscription<_T = unknown> {
  channel: RealtimeChannel | null;
  unsubscribe: () => Promise<void>;
}

type RideRow = Database['public']['Tables']['rides']['Row'];
type BidRow = Database['public']['Tables']['fare_bids']['Row'];
type OrderRow = Database['public']['Tables']['food_orders']['Row'];
type BatchRow = Database['public']['Tables']['merged_order_batches']['Row'];
type DriverRow = Database['public']['Tables']['drivers']['Row'];
type SupportMsgRow = Database['public']['Tables']['support_messages']['Row'];
type RideMsgRow = Database['public']['Tables']['ride_messages']['Row'];

function noopSubscription(): RowSubscription {
  return {
    channel: null,
    unsubscribe: async () => undefined,
  };
}

/** Per-subscription topic so `.channel(name)` never returns an already-subscribed instance. */
let channelInstanceSeq = 0;

function uniqueRealtimeTopic(logicalName: string): string {
  channelInstanceSeq += 1;
  const suffix =
    typeof globalThis !== 'undefined' &&
    typeof (globalThis as { crypto?: { randomUUID?: () => string } }).crypto
      ?.randomUUID === 'function'
      ? (globalThis as { crypto: { randomUUID: () => string } }).crypto
          .randomUUID()
          .replace(/-/g, '')
          .slice(0, 10)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  // Keep logical name for debugging; unique suffix avoids reuse-after-subscribe.
  return `${logicalName}#${channelInstanceSeq}-${suffix}`;
}

/**
 * Subscribe to Postgres changes via Supabase Realtime.
 * In mock mode returns a no-op subscription (callers use polling / local state).
 *
 * Contract: all `.on('postgres_changes', …)` run **before** `.subscribe()`.
 * Each call gets a **unique** channel topic — never attach callbacks to an
 * already-subscribed channel (RealtimeChannel throws otherwise).
 */
export function subscribeTable<T extends Record<string, unknown>>(options: {
  client?: RideFoodSupabase;
  channelName: string;
  table: keyof Database['public']['Tables'] | string;
  event?: TableEvent;
  filter?: string;
  onPayload: (payload: {
    eventType: TableEvent;
    new: T;
    old: Partial<T>;
  }) => void;
}): RowSubscription<T> {
  if (isSupabaseMockMode()) return noopSubscription();

  const client = options.client ?? getSupabase();
  const topic = uniqueRealtimeTopic(options.channelName);
  let closed = false;

  // Fresh channel only — never reuse a subscribed instance for new .on()
  const channel = client.channel(topic);
  channel.on(
    'postgres_changes',
    {
      event: options.event ?? '*',
      schema: 'public',
      table: String(options.table),
      filter: options.filter,
    },
    (payload) => {
      if (closed) return;
      options.onPayload({
        eventType: payload.eventType as TableEvent,
        new: (payload.new ?? {}) as T,
        old: (payload.old ?? {}) as Partial<T>,
      });
    },
  );
  channel.subscribe();

  return {
    channel,
    unsubscribe: async () => {
      if (closed) return;
      closed = true;
      try {
        await client.removeChannel(channel);
      } catch {
        // Channel may already be torn down (StrictMode / race) — ignore.
      }
    },
  };
}

/** Ride status changes for a single trip. */
export function subscribeRideStatus(
  rideId: string,
  onChange: (payload: {
    rideId: string;
    status: RideStatus;
    row: RideRow;
  }) => void,
): RowSubscription {
  return subscribeTable<RideRow & Record<string, unknown>>({
    channelName: `ride:${rideId}`,
    table: 'rides',
    filter: `id=eq.${rideId}`,
    onPayload: ({ new: row }) => {
      if (!row?.id) return;
      onChange({
        rideId: row.id,
        status: normalizeRideStatus(String(row.status ?? 'searching')),
        row,
      });
    },
  });
}

/** @deprecated Prefer `subscribeRideStatus`. */
export function subscribeRide(
  rideId: string,
  onChange: (row: Record<string, unknown>) => void,
) {
  return subscribeRideStatus(rideId, ({ row }) => onChange(row as Record<string, unknown>));
}

/** Fare bid INSERT/UPDATE for a ride (bidding markets). */
export function subscribeRideBids(
  rideId: string,
  onBid: (payload: BidRealtimePayload & { eventType: TableEvent }) => void,
): RowSubscription {
  return subscribeTable<BidRow & Record<string, unknown>>({
    channelName: `ride-bids:${rideId}`,
    table: 'fare_bids',
    filter: `ride_id=eq.${rideId}`,
    onPayload: ({ eventType, new: row }) => {
      if (!row?.id) return;
      const bid = mapBidRow(row);
      onBid({
        eventType,
        rideId,
        bid,
      });
    },
  });
}

/** Food order status + merged-batch id updates. */
export function subscribeFoodOrder(
  orderId: string,
  onChange: (payload: OrderStatusChangedPayload & { row: OrderRow }) => void,
): RowSubscription {
  return subscribeTable<OrderRow & Record<string, unknown>>({
    channelName: `order:${orderId}`,
    table: 'food_orders',
    filter: `id=eq.${orderId}`,
    onPayload: ({ new: row }) => {
      if (!row?.id) return;
      onChange({
        orderId: row.id,
        status: row.status as FoodOrderStatus,
        mergedBatchId: row.merged_batch_id,
        order: {
          id: row.id,
          code: row.code,
          riderId: row.rider_id,
          restaurantId: row.restaurant_id,
          driverId: row.driver_id,
          marketId: '',
          zoneId: '',
          status: row.status as FoodOrderStatus,
          items: [],
          subtotalMinor: 0,
          deliveryFeeMinor: 0,
          discountMinor: 0,
          totalMinor: 0,
          currency: { code: 'VND', symbol: '₫', decimalPlaces: 0, name: 'Vietnamese Dong' },
          paymentMethod: 'cash',
          promoCodeId: null,
          subscriptionFreeDelivery: false,
          mergedBatchId: row.merged_batch_id,
          deliveryAddress: '',
          deliveryPoint: { lat: 0, lng: 0 },
          notes: null,
          trackingToken: row.tracking_token,
          estimatedDeliveryAt: null,
          createdAt: new Date().toISOString(),
          updatedAt: row.updated_at ?? new Date().toISOString(),
        },
        row,
      });
    },
  });
}

/** Merged batch status (partner / driver). */
export function subscribeMergedBatch(
  batchId: string,
  onChange: (row: BatchRow) => void,
): RowSubscription {
  return subscribeTable<BatchRow & Record<string, unknown>>({
    channelName: `batch:${batchId}`,
    table: 'merged_order_batches',
    filter: `id=eq.${batchId}`,
    onPayload: ({ new: row }) => {
      if (row?.id) onChange(row);
    },
  });
}

/** Live support chat messages (INSERT only). */
export function subscribeSupportChat(
  ticketId: string,
  onMessage: (payload: SupportMessagePayload) => void,
): RowSubscription {
  return subscribeTable<SupportMsgRow & Record<string, unknown>>({
    channelName: `support:${ticketId}`,
    table: 'support_messages',
    filter: `ticket_id=eq.${ticketId}`,
    event: 'INSERT',
    onPayload: ({ new: row }) => {
      if (!row?.id) return;
      const message: SupportTicketMessage = {
        id: row.id,
        ticketId: row.ticket_id,
        senderId: row.sender_id,
        senderRole: 'rider',
        body: row.body,
        attachments: [],
        createdAt: row.created_at,
      };
      onMessage({ ticketId, message });
    },
  });
}

/** In-trip Rider ↔ Driver chat (INSERT only, filtered by ride_id). */
export function subscribeRideChat(
  rideId: string,
  onMessage: (payload: RideChatMessagePayload) => void,
): RowSubscription {
  return subscribeTable<RideMsgRow & Record<string, unknown>>({
    channelName: `ride-chat:${rideId}`,
    table: 'ride_messages',
    filter: `ride_id=eq.${rideId}`,
    event: 'INSERT',
    onPayload: ({ new: row }) => {
      if (!row?.id) return;
      const message: RideChatMessage = {
        id: row.id,
        rideId: row.ride_id,
        senderId: row.sender_id,
        senderRole: row.sender_role,
        body: row.body,
        createdAt: row.created_at,
      };
      onMessage({ rideId, message });
    },
  });
}

/** @deprecated Prefer `subscribeSupportChat`. */
export function subscribeSupportTicket(
  ticketId: string,
  onMessage: (row: Record<string, unknown>) => void,
) {
  return subscribeSupportChat(ticketId, ({ message }) =>
    onMessage(message as unknown as Record<string, unknown>),
  );
}

/**
 * Driver GPS updates. Prefer filtering by `id=eq.{driverId}`.
 * Payload maps to `RideLocationUpdatedPayload` when `rideId` is provided.
 */
export function subscribeDriverLocation(
  driverId: string,
  onLocation: (payload: {
    driverId: string;
    point: { lat: number; lng: number } | null;
    heading: number | null;
    speedMps: number | null;
    at: string | null;
    row: DriverRow;
  }) => void,
  options?: { rideId?: string },
): RowSubscription {
  return subscribeTable<DriverRow & Record<string, unknown>>({
    channelName: `driver-gps:${driverId}`,
    table: 'drivers',
    filter: `id=eq.${driverId}`,
    event: 'UPDATE',
    onPayload: ({ new: row }) => {
      if (!row?.id) return;
      const point = parseGeoPoint(row.last_location);
      onLocation({
        driverId: row.id,
        point,
        heading: row.heading,
        speedMps: row.speed_mps,
        at: row.last_location_at,
        row,
      });
      void options;
    },
  });
}

/** Convenience: GPS stream shaped as ride location envelope. */
export function subscribeRideDriverLocation(
  rideId: string,
  driverId: string,
  onLocation: (payload: RideLocationUpdatedPayload) => void,
): RowSubscription {
  return subscribeDriverLocation(driverId, (loc) => {
    if (!loc.point) return;
    onLocation({
      rideId,
      driverId,
      point: loc.point,
      heading: loc.heading,
      speedMps: loc.speedMps,
    });
  });
}

/** Admin approve/reject → Driver app unlocks Online + toast. */
export function subscribeDriverVerification(
  driverId: string,
  onChange: (payload: {
    driverId: string;
    verificationStatus: string;
    row: DriverRow;
  }) => void,
): RowSubscription {
  return subscribeTable<DriverRow & Record<string, unknown>>({
    channelName: `driver-verification:${driverId}`,
    table: 'drivers',
    filter: `id=eq.${driverId}`,
    event: 'UPDATE',
    onPayload: ({ new: row }) => {
      if (!row?.id) return;
      onChange({
        driverId: row.id,
        verificationStatus: String(
          (row as { verification_status?: string }).verification_status ?? 'unsubmitted',
        ),
        row,
      });
    },
  });
}

type AppSettingsRow = Database['public']['Tables']['app_settings']['Row'];
type CmsPageDbRow = Database['public']['Tables']['cms_pages']['Row'];
type SupportTicketRow = Database['public']['Tables']['support_tickets']['Row'];
type LandingLeadRow = Database['public']['Tables']['landing_leads']['Row'];
type ProfileRow = Database['public']['Tables']['profiles']['Row'];
type RestaurantRow = Database['public']['Tables']['restaurants']['Row'];
type WithdrawalRow = Database['public']['Tables']['withdrawal_requests']['Row'];

/** Any `app_settings` key change (Admin → all apps). */
export function subscribeAppSettings(
  onChange: (payload: { key: string; value: unknown; row: AppSettingsRow }) => void,
  key?: string,
): RowSubscription {
  return subscribeTable<AppSettingsRow & Record<string, unknown>>({
    channelName: key ? `app-settings:${key}` : 'app-settings',
    table: 'app_settings',
    filter: key ? `key=eq.${key}` : undefined,
    onPayload: ({ new: row }) => {
      if (!row?.key) return;
      onChange({ key: row.key, value: row.value, row });
    },
  });
}

/** Published CMS pages (Landing / legal). */
export function subscribeCmsPages(
  onChange: (payload: { eventType: TableEvent; row: CmsPageDbRow }) => void,
): RowSubscription {
  return subscribeTable<CmsPageDbRow & Record<string, unknown>>({
    channelName: 'cms-pages',
    table: 'cms_pages',
    onPayload: ({ eventType, new: row }) => {
      if (!row?.id) return;
      onChange({ eventType, row });
    },
  });
}

/** Support ticket list updates for Admin / staff. */
export function subscribeSupportTickets(
  onChange: (payload: { eventType: TableEvent; row: SupportTicketRow }) => void,
): RowSubscription {
  return subscribeTable<SupportTicketRow & Record<string, unknown>>({
    channelName: 'support-tickets',
    table: 'support_tickets',
    onPayload: ({ eventType, new: row }) => {
      if (!row?.id) return;
      onChange({ eventType, row });
    },
  });
}

/** Landing contact leads → Admin support inbox. */
export function subscribeLandingLeads(
  onChange: (payload: { eventType: TableEvent; row: LandingLeadRow }) => void,
): RowSubscription {
  return subscribeTable<LandingLeadRow & Record<string, unknown>>({
    channelName: 'landing-leads',
    table: 'landing_leads',
    onPayload: ({ eventType, new: row }) => {
      if (!row?.id) return;
      onChange({ eventType, row });
    },
  });
}

/** Profile / wallet balance changes for a user. */
export function subscribeProfile(
  userId: string,
  onChange: (row: ProfileRow) => void,
): RowSubscription {
  return subscribeTable<ProfileRow & Record<string, unknown>>({
    channelName: `profile:${userId}`,
    table: 'profiles',
    filter: `id=eq.${userId}`,
    event: 'UPDATE',
    onPayload: ({ new: row }) => {
      if (row?.id) onChange(row);
    },
  });
}

/** Restaurant approval / open status (Partner + Rider catalog). */
export function subscribeRestaurant(
  restaurantId: string,
  onChange: (row: RestaurantRow) => void,
): RowSubscription {
  return subscribeTable<RestaurantRow & Record<string, unknown>>({
    channelName: `restaurant:${restaurantId}`,
    table: 'restaurants',
    filter: `id=eq.${restaurantId}`,
    onPayload: ({ new: row }) => {
      if (row?.id) onChange(row);
    },
  });
}

/** Withdrawal request status (Driver / Partner payouts). */
export function subscribeWithdrawals(
  userId: string,
  onChange: (payload: { eventType: TableEvent; row: WithdrawalRow }) => void,
): RowSubscription {
  return subscribeTable<WithdrawalRow & Record<string, unknown>>({
    channelName: `withdrawals:${userId}`,
    table: 'withdrawal_requests',
    filter: `user_id=eq.${userId}`,
    onPayload: ({ eventType, new: row }) => {
      if (!row?.id) return;
      onChange({ eventType, row });
    },
  });
}

type MarketingCampaignRow = Database['public']['Tables']['marketing_campaigns']['Row'];
type RestaurantWithdrawalRow =
  Database['public']['Tables']['restaurant_withdrawal_requests']['Row'];
type AuditLogRow = Database['public']['Tables']['audit_logs']['Row'];

/** Admin marketing campaigns feed. */
export function subscribeMarketingCampaigns(
  onChange: (payload: { eventType: TableEvent; row: MarketingCampaignRow }) => void,
): RowSubscription {
  return subscribeTable<MarketingCampaignRow & Record<string, unknown>>({
    channelName: 'marketing-campaigns',
    table: 'marketing_campaigns',
    onPayload: ({ eventType, new: row }) => {
      if (!row?.id) return;
      onChange({ eventType, row });
    },
  });
}

/** Restaurant withdrawal requests (Admin finance). */
export function subscribeRestaurantWithdrawals(
  onChange: (payload: { eventType: TableEvent; row: RestaurantWithdrawalRow }) => void,
  restaurantId?: string,
): RowSubscription {
  return subscribeTable<RestaurantWithdrawalRow & Record<string, unknown>>({
    channelName: restaurantId
      ? `restaurant-withdrawals:${restaurantId}`
      : 'restaurant-withdrawals',
    table: 'restaurant_withdrawal_requests',
    filter: restaurantId ? `restaurant_id=eq.${restaurantId}` : undefined,
    onPayload: ({ eventType, new: row }) => {
      if (!row?.id) return;
      onChange({ eventType, row });
    },
  });
}

/** Admin audit log stream. */
export function subscribeAuditLogs(
  onChange: (payload: { eventType: TableEvent; row: AuditLogRow }) => void,
): RowSubscription {
  return subscribeTable<AuditLogRow & Record<string, unknown>>({
    channelName: 'audit-logs',
    table: 'audit_logs',
    event: 'INSERT',
    onPayload: ({ eventType, new: row }) => {
      if (!row?.id) return;
      onChange({ eventType, row });
    },
  });
}

/** All rides for Admin dispatch / live map (broad channel). */
export function subscribeRidesFeed(
  onChange: (payload: { eventType: TableEvent; row: RideRow }) => void,
): RowSubscription {
  return subscribeTable<RideRow & Record<string, unknown>>({
    channelName: 'rides-feed',
    table: 'rides',
    onPayload: ({ eventType, new: row }) => {
      if (!row?.id) return;
      onChange({ eventType, row });
    },
  });
}

/** All food orders feed for Admin / Partner. */
export function subscribeFoodOrdersFeed(
  onChange: (payload: { eventType: TableEvent; row: OrderRow }) => void,
  filter?: string,
): RowSubscription {
  return subscribeTable<OrderRow & Record<string, unknown>>({
    channelName: filter ? `orders-feed:${filter}` : 'orders-feed',
    table: 'food_orders',
    filter,
    onPayload: ({ eventType, new: row }) => {
      if (!row?.id) return;
      onChange({ eventType, row });
    },
  });
}

function mapBidRow(row: BidRow): FareBid {
  const now = new Date().toISOString();
  return {
    id: row.id,
    rideId: row.ride_id,
    driverId: row.driver_id,
    amountMinor: row.amount_minor,
    currency: {
      code: row.currency_code || 'VND',
      symbol: '₫',
      decimalPlaces: 0,
      name: 'Vietnamese Dong',
    },
    status: row.status as FareBid['status'],
    counterAmountMinor: row.counter_amount_minor,
    message: row.message,
    expiresAt: row.expires_at,
    createdAt: row.created_at ?? now,
    updatedAt: row.updated_at ?? now,
  };
}

/** Best-effort PostGIS / GeoJSON / {lat,lng} parser. */
function parseGeoPoint(raw: unknown): { lat: number; lng: number } | null {
  if (!raw) return null;
  if (typeof raw === 'object' && raw !== null) {
    const obj = raw as Record<string, unknown>;
    if (typeof obj.lat === 'number' && typeof obj.lng === 'number') {
      return { lat: obj.lat, lng: obj.lng };
    }
    if (obj.type === 'Point' && Array.isArray(obj.coordinates)) {
      const [lng, lat] = obj.coordinates as number[];
      if (typeof lat === 'number' && typeof lng === 'number') return { lat, lng };
    }
    if (typeof obj.coordinates === 'object' && obj.coordinates !== null) {
      const c = obj.coordinates as { lat?: number; lng?: number };
      if (typeof c.lat === 'number' && typeof c.lng === 'number') return c as { lat: number; lng: number };
    }
  }
  if (typeof raw === 'string') {
    const m = raw.match(/(-?\d+\.?\d*)\s+[,\s]\s*(-?\d+\.?\d*)/);
    if (m) {
      const a = Number(m[1]);
      const b = Number(m[2]);
      // WKT POINT(lng lat)
      if (raw.toUpperCase().includes('POINT')) return { lng: a, lat: b };
      return { lat: a, lng: b };
    }
  }
  return null;
}

import type {
  ApplyCityTemplateRpcArgs,
  CreateRideRpcArgs,
  TransitionRideRpcArgs,
} from '@ridefood/types';
import type { RideFoodSupabase } from './client';
import { getSupabase } from './client';
import type { Json } from './database.types';

function clientOr(c?: RideFoodSupabase) {
  return c ?? getSupabase();
}

/** PostgrestError đôi khi là plain object (không instanceof Error) — luôn lấy message thật. */
function throwRpcError(error: unknown, fallback: string): never {
  const e = error as {
    message?: string;
    details?: string | null;
    hint?: string | null;
    code?: string;
  } | null;
  const parts = [e?.message, e?.details, e?.hint]
    .map((x) => (typeof x === 'string' ? x.trim() : ''))
    .filter(Boolean);
  const err = new Error(parts.join(' — ') || fallback);
  (err as Error & { code?: string }).code = e?.code;
  throw err;
}

export async function rpcEstimateFare(
  args: {
    marketId: string;
    vehicleTypeId: string;
    distanceMeters: number;
    durationSeconds: number;
  },
  client?: RideFoodSupabase,
) {
  const { data, error } = await clientOr(client).rpc('estimate_ride_fare', {
    p_market_id: args.marketId,
    p_vehicle_type_id: args.vehicleTypeId,
    p_distance_meters: args.distanceMeters,
    p_duration_seconds: args.durationSeconds,
  });
  if (error) throwRpcError(error, 'estimate_ride_fare failed');
  return Array.isArray(data) ? data[0] : data;
}

export async function rpcCreateRide(args: CreateRideRpcArgs, client?: RideFoodSupabase) {
  const p_stops = args.p_stops.map((s) => ({
    type: s.type,
    address: s.address,
    point: { lat: s.point.lat, lng: s.point.lng },
    contactName: s.contactName ?? null,
    contactPhone: s.contactPhone ?? null,
  })) as unknown as Json;

  const { data, error } = await clientOr(client).rpc('create_ride', {
    p_market_id: args.p_market_id,
    p_vehicle_type_id: args.p_vehicle_type_id,
    p_stops,
    p_payment_method: args.p_payment_method,
    p_is_parcel: args.p_is_parcel,
    p_is_intercity: args.p_is_intercity,
    p_scheduled_at: args.p_scheduled_at,
    p_offered_fare_minor: args.p_offered_fare_minor,
    p_notes: args.p_notes,
  });
  if (error) throwRpcError(error, 'create_ride failed');
  return data;
}

export async function rpcTransitionRide(args: TransitionRideRpcArgs, client?: RideFoodSupabase) {
  // Named args + p_meta luôn gửi → khớp đúng 1 signature 6 tham số (tránh overload PostgREST)
  const { data, error } = await clientOr(client).rpc('transition_ride', {
    p_ride_id: args.p_ride_id,
    p_action: args.p_action,
    p_otp: args.p_otp ?? null,
    p_lat: args.p_lat ?? null,
    p_lng: args.p_lng ?? null,
    p_meta: (args.p_meta ?? {}) as Json,
  });
  if (error) throwRpcError(error, 'transition_ride failed');
  // PostgREST có thể trả 1 row hoặc mảng 1 phần tử
  if (Array.isArray(data)) return data[0] ?? null;
  return data;
}

/** Named lifecycle wrappers — cùng kết quả với transition_ride, API rõ ràng hơn. */
export async function rpcAcceptRide(
  args: { rideId: string; lat?: number | null; lng?: number | null },
  client?: RideFoodSupabase,
) {
  const { data, error } = await clientOr(client).rpc('accept_ride', {
    p_ride_id: args.rideId,
    p_lat: args.lat ?? null,
    p_lng: args.lng ?? null,
  });
  if (error) throwRpcError(error, 'accept_ride failed');
  return Array.isArray(data) ? data[0] ?? null : data;
}

export async function rpcDriverArrived(
  args: { rideId: string; lat?: number | null; lng?: number | null },
  client?: RideFoodSupabase,
) {
  const { data, error } = await clientOr(client).rpc('driver_arrived', {
    p_ride_id: args.rideId,
    p_lat: args.lat ?? null,
    p_lng: args.lng ?? null,
  });
  if (error) throwRpcError(error, 'driver_arrived failed');
  return Array.isArray(data) ? data[0] ?? null : data;
}

export async function rpcStartRide(
  args: { rideId: string; pin: string; lat?: number | null; lng?: number | null },
  client?: RideFoodSupabase,
) {
  const { data, error } = await clientOr(client).rpc('start_ride', {
    p_ride_id: args.rideId,
    p_pin: args.pin,
    p_lat: args.lat ?? null,
    p_lng: args.lng ?? null,
  });
  if (error) throwRpcError(error, 'start_ride failed');
  return Array.isArray(data) ? data[0] ?? null : data;
}

export async function rpcCompleteRide(
  args: { rideId: string; lat?: number | null; lng?: number | null },
  client?: RideFoodSupabase,
) {
  const { data, error } = await clientOr(client).rpc('complete_ride', {
    p_ride_id: args.rideId,
    p_lat: args.lat ?? null,
    p_lng: args.lng ?? null,
  });
  if (error) throwRpcError(error, 'complete_ride failed');
  return Array.isArray(data) ? data[0] ?? null : data;
}

export async function rpcCancelRide(
  args: { rideId: string; cancelledBy?: string | null; reason?: string | null },
  client?: RideFoodSupabase,
) {
  const { data, error } = await clientOr(client).rpc('cancel_ride', {
    p_ride_id: args.rideId,
    p_cancelled_by: args.cancelledBy ?? null,
    p_reason: args.reason ?? null,
  });
  if (error) throwRpcError(error, 'cancel_ride failed');
  return Array.isArray(data) ? data[0] ?? null : data;
}

export async function rpcPlaceBid(
  args: { rideId: string; amountMinor: number; message?: string },
  client?: RideFoodSupabase,
) {
  const { data, error } = await clientOr(client).rpc('place_fare_bid', {
    p_ride_id: args.rideId,
    p_amount_minor: args.amountMinor,
    p_message: args.message ?? null,
  });
  if (error) throw error;
  return data;
}

export async function rpcAcceptBid(
  args: { rideId: string; bidId: string },
  client?: RideFoodSupabase,
) {
  const { data, error } = await clientOr(client).rpc('accept_fare_bid', {
    p_ride_id: args.rideId,
    p_bid_id: args.bidId,
  });
  if (error) throw error;
  return data;
}

export async function rpcValidatePromo(
  args: {
    code: string;
    context: 'ride' | 'food';
    marketId: string;
    zoneId?: string;
    subtotalMinor?: number;
  },
  client?: RideFoodSupabase,
) {
  const { data, error } = await clientOr(client).rpc('validate_promo', {
    p_code: args.code,
    p_context: args.context,
    p_market_id: args.marketId,
    p_zone_id: args.zoneId ?? null,
    p_subtotal_minor: args.subtotalMinor ?? 0,
  });
  if (error) throw error;
  return Array.isArray(data) ? data[0] : data;
}

export async function rpcMergeBatch(orderId: string, client?: RideFoodSupabase) {
  const { data, error } = await clientOr(client).rpc('create_or_attach_merge_batch', {
    p_order_id: orderId,
  });
  if (error) throw error;
  return data;
}

export async function rpcApplyCityTemplate(
  args: ApplyCityTemplateRpcArgs,
  client?: RideFoodSupabase,
) {
  const { data, error } = await clientOr(client).rpc('apply_city_pricing_template', args);
  if (error) throw error;
  return data as string;
}

export async function rpcTrackRide(token: string, client?: RideFoodSupabase) {
  const { data, error } = await clientOr(client).rpc('track_ride_by_token', { p_token: token });
  if (error) throw error;
  return data;
}

export async function rpcTrackOrder(token: string, client?: RideFoodSupabase) {
  const { data, error } = await clientOr(client).rpc('track_order_by_token', { p_token: token });
  if (error) throw error;
  return data;
}

/** Gửi đánh giá 2 chiều (rider_to_driver | driver_to_rider) — idempotent. */
export async function rpcSubmitRideRating(
  args: {
    rideId: string;
    direction: 'rider_to_driver' | 'driver_to_rider';
    rating: number;
    comment?: string | null;
    tags?: string[];
  },
  client?: RideFoodSupabase,
) {
  const { data, error } = await clientOr(client).rpc('submit_ride_rating', {
    p_ride_id: args.rideId,
    p_direction: args.direction,
    p_rating: Math.round(args.rating),
    p_comment: args.comment ?? null,
    p_tags: args.tags ?? [],
  });
  if (error) throwRpcError(error, 'submit_ride_rating failed');
  return Array.isArray(data) ? data[0] ?? null : data;
}

export async function fetchMarketKpis(marketId: string, client?: RideFoodSupabase) {
  const { data, error } = await clientOr(client)
    .from('v_market_kpis')
    .select('*')
    .eq('market_id', marketId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/* ─── Food-order lifecycle A–E ─── */

export async function rpcDriverFoodEligibility(client?: RideFoodSupabase) {
  const { data, error } = await clientOr(client).rpc('driver_food_eligibility');
  if (error) throwRpcError(error, 'driver_food_eligibility failed');
  return data as {
    eligible: boolean;
    open_rides: number;
    open_food_orders: number;
    max_food_orders: number;
    reason: string | null;
  };
}

export async function rpcListClaimableFoodOrders(
  limit = 20,
  client?: RideFoodSupabase,
) {
  const { data, error } = await clientOr(client).rpc('list_claimable_food_orders', {
    p_limit: limit,
  });
  if (error) throwRpcError(error, 'list_claimable_food_orders failed');
  return data as {
    eligible: boolean;
    orders: Array<Record<string, unknown>>;
    eligibility: Record<string, unknown>;
  };
}

export async function rpcDriverClaimFoodOrder(
  orderId: string,
  client?: RideFoodSupabase,
) {
  const { data, error } = await clientOr(client).rpc('driver_claim_food_order', {
    p_order_id: orderId,
  });
  if (error) throwRpcError(error, 'driver_claim_food_order failed');
  return data as {
    ok: boolean;
    code?: string;
    message?: string;
    already?: boolean;
    order?: Record<string, unknown>;
  };
}

export async function rpcPartnerClaimFoodOrder(
  orderId: string,
  client?: RideFoodSupabase,
) {
  const { data, error } = await clientOr(client).rpc('partner_claim_food_order', {
    p_order_id: orderId,
  });
  if (error) throwRpcError(error, 'partner_claim_food_order failed');
  return data as {
    ok: boolean;
    code?: string;
    message?: string;
    order?: Record<string, unknown>;
  };
}

export async function rpcPartnerMarkFoodReady(
  orderId: string,
  client?: RideFoodSupabase,
) {
  const { data, error } = await clientOr(client).rpc('partner_mark_food_ready', {
    p_order_id: orderId,
  });
  if (error) throwRpcError(error, 'partner_mark_food_ready failed');
  return data as {
    ok: boolean;
    code?: string;
    message?: string;
    order?: Record<string, unknown>;
  };
}

export async function rpcRiderCancelFoodOrder(
  orderId: string,
  client?: RideFoodSupabase,
) {
  const { data, error } = await clientOr(client).rpc('rider_cancel_food_order', {
    p_order_id: orderId,
  });
  if (error) throwRpcError(error, 'rider_cancel_food_order failed');
  return data as {
    ok: boolean;
    code?: string;
    message?: string;
    order?: Record<string, unknown>;
  };
}

export async function rpcDriverPickupFoodOrder(
  orderId: string,
  client?: RideFoodSupabase,
) {
  const { data, error } = await clientOr(client).rpc('driver_pickup_food_order', {
    p_order_id: orderId,
  });
  if (error) throwRpcError(error, 'driver_pickup_food_order failed');
  return data as {
    ok: boolean;
    code?: string;
    message?: string;
    order?: Record<string, unknown>;
  };
}

export async function rpcDriverCompleteFoodOrder(
  orderId: string,
  client?: RideFoodSupabase,
) {
  const { data, error } = await clientOr(client).rpc('driver_complete_food_order', {
    p_order_id: orderId,
  });
  if (error) throwRpcError(error, 'driver_complete_food_order failed');
  return data as {
    ok: boolean;
    code?: string;
    message?: string;
    order?: Record<string, unknown>;
  };
}

export async function rpcListMyActiveFoodOrders(
  limit = 10,
  client?: RideFoodSupabase,
) {
  const { data, error } = await clientOr(client).rpc('list_my_active_food_orders', {
    p_limit: limit,
  });
  if (error) throwRpcError(error, 'list_my_active_food_orders failed');
  return data as {
    orders: Array<Record<string, unknown>>;
  };
}

export async function rpcAutoCancelStaleFoodOrders(client?: RideFoodSupabase) {
  const { data, error } = await clientOr(client).rpc('job_auto_cancel_stale_food_orders');
  if (error) throwRpcError(error, 'job_auto_cancel_stale_food_orders failed');
  return Number(data ?? 0);
}

export async function rpcPartnerRequestMembership(
  tier: string,
  note?: string | null,
  client?: RideFoodSupabase,
) {
  const { data, error } = await clientOr(client).rpc('partner_request_membership', {
    p_tier: tier,
    p_note: note ?? null,
  });
  if (error) throwRpcError(error, 'partner_request_membership failed');
  return data as {
    ok: boolean;
    code?: string;
    message?: string;
    request?: Record<string, unknown>;
  };
}

export async function rpcAdminApproveMembership(
  requestId: string,
  days = 30,
  adminNote?: string | null,
  client?: RideFoodSupabase,
) {
  const { data, error } = await clientOr(client).rpc('admin_approve_membership', {
    p_request_id: requestId,
    p_days: days,
    p_admin_note: adminNote ?? null,
  });
  if (error) throwRpcError(error, 'admin_approve_membership failed');
  return data as {
    ok: boolean;
    code?: string;
    message?: string;
    request?: Record<string, unknown>;
    voucher_id?: string | null;
  };
}

export async function rpcAdminRejectMembership(
  requestId: string,
  adminNote?: string | null,
  client?: RideFoodSupabase,
) {
  const { data, error } = await clientOr(client).rpc('admin_reject_membership', {
    p_request_id: requestId,
    p_admin_note: adminNote ?? null,
  });
  if (error) throwRpcError(error, 'admin_reject_membership failed');
  return data as {
    ok: boolean;
    code?: string;
    message?: string;
    request?: Record<string, unknown>;
  };
}

export async function rpcPartnerCreateStorePromo(
  args: {
    title: string;
    discountType: 'percentage' | 'fixed';
    discountValue: number;
    minOrderMinor: number;
    validFrom: string;
    validTo: string;
    totalQuantity: number | null;
    maxUsesPerRider: number;
    terms: string;
  },
  client?: RideFoodSupabase,
) {
  const { data, error } = await clientOr(client).rpc('partner_create_store_promo', {
    p_title: args.title,
    p_discount_type: args.discountType,
    p_discount_value: args.discountValue,
    p_min_order_minor: args.minOrderMinor,
    p_valid_from: args.validFrom,
    p_valid_to: args.validTo,
    p_total_quantity: args.totalQuantity,
    p_max_uses_per_rider: args.maxUsesPerRider,
    p_terms: args.terms,
  });
  if (error) throwRpcError(error, 'partner_create_store_promo failed');
  return data as { ok: boolean; message?: string; id?: string; code?: string };
}

export async function rpcListStorePromosForRider(
  restaurantId: string,
  client?: RideFoodSupabase,
) {
  const { data, error } = await clientOr(client).rpc('list_store_promos_for_rider', {
    p_restaurant_id: restaurantId,
  });
  if (error) throwRpcError(error, 'list_store_promos_for_rider failed');
  return (data ?? []) as Array<Record<string, unknown>>;
}

export async function rpcClaimVoucher(code: string, client?: RideFoodSupabase) {
  const { data, error } = await clientOr(client).rpc('claim_voucher', { p_code: code });
  if (error) throwRpcError(error, 'claim_voucher failed');
  return data as { ok: boolean; message?: string; user_voucher_id?: string };
}

export async function rpcListMyVouchers(client?: RideFoodSupabase) {
  const { data, error } = await clientOr(client).rpc('list_my_vouchers');
  if (error) throwRpcError(error, 'list_my_vouchers failed');
  return (data ?? []) as Array<Record<string, unknown>>;
}

export async function rpcPreviewVouchersForCart(
  restaurantId: string,
  subtotalMinor: number,
  client?: RideFoodSupabase,
) {
  const { data, error } = await clientOr(client).rpc('preview_vouchers_for_cart', {
    p_restaurant_id: restaurantId,
    p_subtotal_minor: subtotalMinor,
  });
  if (error) throwRpcError(error, 'preview_vouchers_for_cart failed');
  return (data ?? []) as Array<Record<string, unknown>>;
}

export async function rpcReserveOrderVoucher(
  orderId: string,
  userVoucherId: string,
  client?: RideFoodSupabase,
) {
  const { data, error } = await clientOr(client).rpc('reserve_order_voucher', {
    p_order_id: orderId,
    p_user_voucher_id: userVoucherId,
  });
  if (error) throwRpcError(error, 'reserve_order_voucher failed');
  return data as {
    ok: boolean;
    message?: string;
    discount_minor?: number;
    wallet_credit_minor?: number;
    funding_source?: string;
  };
}

export async function rpcAdminUpdatePartnerMembership(
  opts: {
    restaurantId: string;
    tier: string;
    status: string;
    registeredAt?: string | null;
    expiresAt?: string | null;
    reissueVoucher?: boolean;
  },
  client?: RideFoodSupabase,
) {
  const { data, error } = await clientOr(client).rpc('admin_update_partner_membership', {
    p_restaurant_id: opts.restaurantId,
    p_tier: opts.tier,
    p_status: opts.status,
    p_registered_at: opts.registeredAt ?? null,
    p_expires_at: opts.expiresAt ?? null,
    p_reissue_voucher: Boolean(opts.reissueVoucher),
  });
  if (error) throwRpcError(error, 'admin_update_partner_membership failed');
  return data as {
    ok: boolean;
    code?: string;
    message?: string;
    restaurant?: Record<string, unknown>;
    voucher_id?: string | null;
  };
}

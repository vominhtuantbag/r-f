-- =============================================================================
-- Admin phone-dispatch: create ride (Đặt xe / Giao hàng / Đặt xe & Giao hàng),
-- optional direct assign, publish to drivers via realtime rides feed.
-- =============================================================================

create or replace function public.admin_dispatch_ride(
  p_market_id uuid,
  p_vehicle_type_id uuid,
  p_stops jsonb,
  p_payment_method public.payment_method,
  p_is_parcel boolean default false,
  p_scheduled_at timestamptz default null,
  p_notes text default null,
  p_assign_driver_id uuid default null,
  p_estimated_fare_minor bigint default null,
  p_distance_meters integer default null,
  p_duration_seconds integer default null
)
returns public.rides
language plpgsql
security definer
set search_path = public
as $$
declare
  v_est record;
  v_ride public.rides;
  v_stop jsonb;
  v_seq int := 0;
  v_distance int := coalesce(p_distance_meters, 3000);
  v_duration int := coalesce(p_duration_seconds, 600);
  v_status public.ride_status;
  v_rider_id uuid := auth.uid();
begin
  if auth.uid() is null then
    raise exception 'Unauthorized';
  end if;
  if not public.is_staff() then
    raise exception 'Forbidden';
  end if;

  select * into v_est
  from public.estimate_ride_fare(p_market_id, p_vehicle_type_id, v_distance, v_duration);

  if p_assign_driver_id is not null then
    v_status := 'accepted'::public.ride_status;
  elsif p_scheduled_at is not null then
    v_status := 'draft'::public.ride_status;
  elsif v_est.pricing_mode = 'bidding' then
    v_status := 'bidding'::public.ride_status;
  else
    v_status := 'searching'::public.ride_status;
  end if;

  insert into public.rides (
    code, rider_id, driver_id, market_id, vehicle_type_id, status, pricing_mode,
    is_parcel, is_intercity, scheduled_at, distance_meters, duration_seconds,
    estimated_fare_minor, currency_code, currency_symbol,
    currency_decimal_places, payment_method, otp_required, notes, accepted_at
  ) values (
    public.generate_entity_code('R'),
    v_rider_id,
    p_assign_driver_id,
    p_market_id,
    p_vehicle_type_id,
    v_status,
    v_est.pricing_mode,
    p_is_parcel,
    false,
    p_scheduled_at,
    v_distance,
    v_duration,
    coalesce(p_estimated_fare_minor, v_est.estimated_fare_minor),
    v_est.currency_code,
    v_est.currency_symbol,
    v_est.currency_decimal_places,
    p_payment_method,
    v_est.otp_required,
    p_notes,
    case when p_assign_driver_id is not null then timezone('utc', now()) else null end
  ) returning * into v_ride;

  for v_stop in select * from jsonb_array_elements(p_stops)
  loop
    insert into public.ride_stops (ride_id, stop_type, sequence, address, location, contact_name, contact_phone)
    values (
      v_ride.id,
      v_stop->>'type',
      v_seq,
      v_stop->>'address',
      st_setsrid(st_makepoint((v_stop->'point'->>'lng')::float, (v_stop->'point'->>'lat')::float), 4326)::geography,
      v_stop->>'contactName',
      v_stop->>'contactPhone'
    );
    v_seq := v_seq + 1;
  end loop;

  return v_ride;
end;
$$;

grant execute on function public.admin_dispatch_ride(
  uuid, uuid, jsonb, public.payment_method, boolean, timestamptz, text, uuid, bigint, integer, integer
) to authenticated;

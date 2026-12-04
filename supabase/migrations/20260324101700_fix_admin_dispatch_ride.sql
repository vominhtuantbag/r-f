-- =============================================================================
-- Fix admin_dispatch_ride: "structure of query does not match function result type"
-- - Return {id, code} instead of full rides rowtype (safer across schema drift)
-- - Cast estimate_ride_fare outputs to bigint
-- - Resolve market from vehicle_type when needed
-- =============================================================================

create or replace function public.estimate_ride_fare(
  p_market_id uuid,
  p_vehicle_type_id uuid,
  p_distance_meters int,
  p_duration_seconds int
)
returns table (
  estimated_fare_minor bigint,
  min_bid_minor bigint,
  max_bid_minor bigint,
  pricing_mode public.pricing_mode,
  otp_required boolean,
  currency_code char(3),
  currency_symbol text,
  currency_decimal_places int
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_market public.markets%rowtype;
  v_vehicle public.vehicle_types%rowtype;
  v_fare bigint;
  v_distance_km numeric;
  v_duration_min numeric;
begin
  select * into v_market from public.markets where id = p_market_id and is_active;
  if not found then raise exception 'Market not found'; end if;

  select * into v_vehicle from public.vehicle_types
    where id = p_vehicle_type_id and is_active;
  if not found then raise exception 'Vehicle type not found'; end if;

  v_distance_km := greatest(p_distance_meters, 0) / 1000.0;
  v_duration_min := greatest(p_duration_seconds, 0) / 60.0;
  v_fare := v_vehicle.base_fare_minor
    + round(v_vehicle.per_km_minor * v_distance_km)::bigint
    + round(v_vehicle.per_minute_minor * v_duration_min)::bigint;

  if v_market.surge_enabled and v_market.surge_multiplier > 1 then
    v_fare := round(v_fare * v_market.surge_multiplier)::bigint;
  end if;

  v_fare := greatest(v_fare, v_vehicle.min_fare_minor);

  return query select
    v_fare,
    case
      when v_market.pricing_mode = 'bidding' then greatest(1, round(v_fare * 0.7)::bigint)
      else null
    end,
    case
      when v_market.pricing_mode = 'bidding' then round(v_fare * 1.4)::bigint
      else null
    end,
    v_market.pricing_mode,
    v_market.otp_trip_start_enabled,
    v_market.currency_code,
    v_market.currency_symbol,
    v_market.currency_decimal_places;
end;
$$;

drop function if exists public.admin_dispatch_ride(
  uuid, uuid, jsonb, public.payment_method, boolean, timestamptz, text, uuid, bigint, integer, integer
);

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
returns table (id uuid, code text)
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
  v_market_id uuid := p_market_id;
  v_driver_id uuid := null;
  v_vehicle public.vehicle_types%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Unauthorized';
  end if;
  if not public.is_staff() then
    raise exception 'Forbidden';
  end if;

  select * into v_vehicle
  from public.vehicle_types
  where vehicle_types.id = p_vehicle_type_id and is_active;
  if not found then
    raise exception 'Vehicle type not found';
  end if;

  -- Prefer vehicle's market when caller market mismatches (admin multi-market)
  if v_vehicle.market_id is not null then
    v_market_id := v_vehicle.market_id;
  end if;

  if p_assign_driver_id is not null then
    if exists (select 1 from public.drivers d where d.id = p_assign_driver_id) then
      v_driver_id := p_assign_driver_id;
    else
      raise exception 'Driver not found';
    end if;
  end if;

  select * into v_est
  from public.estimate_ride_fare(v_market_id, p_vehicle_type_id, v_distance, v_duration);

  if v_driver_id is not null then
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
    v_driver_id,
    v_market_id,
    p_vehicle_type_id,
    v_status,
    v_est.pricing_mode,
    coalesce(p_is_parcel, false),
    false,
    p_scheduled_at,
    v_distance,
    v_duration,
    coalesce(p_estimated_fare_minor, v_est.estimated_fare_minor),
    v_est.currency_code,
    v_est.currency_symbol,
    v_est.currency_decimal_places,
    p_payment_method,
    coalesce(v_est.otp_required, false),
    p_notes,
    case when v_driver_id is not null then timezone('utc', now()) else null end
  ) returning * into v_ride;

  for v_stop in select * from jsonb_array_elements(coalesce(p_stops, '[]'::jsonb))
  loop
    insert into public.ride_stops (ride_id, stop_type, sequence, address, location, contact_name, contact_phone)
    values (
      v_ride.id,
      coalesce(v_stop->>'type', 'pickup'),
      v_seq,
      coalesce(v_stop->>'address', ''),
      st_setsrid(
        st_makepoint(
          coalesce((v_stop->'point'->>'lng')::float, 106.7),
          coalesce((v_stop->'point'->>'lat')::float, 10.78)
        ),
        4326
      )::geography,
      v_stop->>'contactName',
      v_stop->>'contactPhone'
    );
    v_seq := v_seq + 1;
  end loop;

  id := v_ride.id;
  code := v_ride.code;
  return next;
end;
$$;

grant execute on function public.admin_dispatch_ride(
  uuid, uuid, jsonb, public.payment_method, boolean, timestamptz, text, uuid, bigint, integer, integer
) to authenticated;

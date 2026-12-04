-- create_ride: tính distance/duration/fare từ điểm đón–trả (không hardcode 3km/10 phút)

create or replace function public.create_ride(
  p_market_id uuid,
  p_vehicle_type_id uuid,
  p_stops jsonb,
  p_payment_method public.payment_method,
  p_is_parcel boolean default false,
  p_is_intercity boolean default false,
  p_scheduled_at timestamptz default null,
  p_offered_fare_minor bigint default null,
  p_notes text default null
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
  v_distance int := 3000;
  v_duration int := 600;
  v_pickup_lng float;
  v_pickup_lat float;
  v_drop_lng float;
  v_drop_lat float;
  v_meters double precision;
begin
  if auth.uid() is null then raise exception 'Unauthorized'; end if;

  select
    (s->'point'->>'lng')::float,
    (s->'point'->>'lat')::float
  into v_pickup_lng, v_pickup_lat
  from jsonb_array_elements(p_stops) s
  where coalesce(s->>'type', '') = 'pickup'
  limit 1;

  select
    (s->'point'->>'lng')::float,
    (s->'point'->>'lat')::float
  into v_drop_lng, v_drop_lat
  from jsonb_array_elements(p_stops) s
  where coalesce(s->>'type', '') = 'dropoff'
  limit 1;

  if v_pickup_lat is not null
     and v_pickup_lng is not null
     and v_drop_lat is not null
     and v_drop_lng is not null then
    v_meters := st_distance(
      st_setsrid(st_makepoint(v_pickup_lng, v_pickup_lat), 4326)::geography,
      st_setsrid(st_makepoint(v_drop_lng, v_drop_lat), 4326)::geography
    );
    -- Tối thiểu 800m; ETA ~22 km/h xe máy (khớp liveSupabase estimate)
    v_distance := greatest(800, round(v_meters)::int);
    v_duration := greatest(300, round((v_distance / 1000.0 / 22.0) * 3600)::int);
  end if;

  select * into v_est
  from public.estimate_ride_fare(p_market_id, p_vehicle_type_id, v_distance, v_duration);

  insert into public.rides (
    code, rider_id, market_id, vehicle_type_id, status, pricing_mode,
    is_parcel, is_intercity, scheduled_at, distance_meters, duration_seconds,
    estimated_fare_minor, offered_fare_minor, currency_code, currency_symbol,
    currency_decimal_places, payment_method, otp_required, notes
  ) values (
    public.generate_entity_code('R'),
    auth.uid(),
    p_market_id,
    p_vehicle_type_id,
    case when v_est.pricing_mode = 'bidding' then 'bidding'::public.ride_status else 'searching'::public.ride_status end,
    v_est.pricing_mode,
    p_is_parcel,
    p_is_intercity,
    p_scheduled_at,
    v_distance,
    v_duration,
    v_est.estimated_fare_minor,
    p_offered_fare_minor,
    v_est.currency_code,
    v_est.currency_symbol,
    v_est.currency_decimal_places,
    p_payment_method,
    v_est.otp_required,
    p_notes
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

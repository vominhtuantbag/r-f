-- =============================================================================
-- 1) gen_random_bytes missing when search_path = public (Supabase: pgcrypto in
--    extensions schema). Breaks generate_entity_code + rides.tracking_token default.
-- 2) Helper RPC so admin live map / dispatch can list drivers with lat/lng.
-- =============================================================================

do $$ begin
  create extension if not exists pgcrypto with schema extensions;
exception when duplicate_object then null; when others then
  begin
    create extension if not exists pgcrypto;
  exception when others then null;
  end;
end $$;

do $$ begin
  create extension if not exists postgis with schema extensions;
exception when duplicate_object then null; when others then
  begin
    create extension if not exists postgis;
  exception when others then null;
  end;
end $$;

create or replace function public.random_hex_bytes(n integer)
returns text
language sql
volatile
set search_path = public, extensions
as $$
  select encode(gen_random_bytes(n), 'hex');
$$;

create or replace function public.generate_entity_code(prefix text)
returns text
language sql
volatile
set search_path = public, extensions
as $$
  select prefix || upper(substr(public.random_hex_bytes(4), 1, 8));
$$;

-- Column defaults must not rely on search_path seeing extensions.gen_random_bytes
alter table public.rides
  alter column tracking_token set default public.random_hex_bytes(16);

alter table public.food_orders
  alter column tracking_token set default public.random_hex_bytes(16);

-- Keep admin_dispatch_ride able to resolve gen_random_bytes / postgis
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
set search_path = public, extensions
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

-- Staff-facing live drivers list (lat/lng extracted server-side)
create or replace function public.admin_list_live_drivers()
returns table (
  id uuid,
  is_online boolean,
  vehicle_label text,
  last_location_at timestamptz,
  lat double precision,
  lng double precision,
  first_name text,
  last_name text,
  phone text
)
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
begin
  if auth.uid() is null then
    raise exception 'Unauthorized';
  end if;
  if not public.is_staff() then
    raise exception 'Forbidden';
  end if;

  return query
  select
    d.id,
    d.is_online,
    d.vehicle_label,
    d.last_location_at,
    case when d.last_location is null then null else st_y(d.last_location::geometry) end,
    case when d.last_location is null then null else st_x(d.last_location::geometry) end,
    p.first_name,
    p.last_name,
    p.phone
  from public.drivers d
  left join public.profiles p on p.id = d.id
  order by d.is_online desc, d.last_location_at desc nulls last
  limit 200;
end;
$$;

grant execute on function public.admin_list_live_drivers() to authenticated;

-- Drivers may update their own presence; staff/admin too
drop policy if exists drivers_update_self on public.drivers;
create policy drivers_update_self on public.drivers for update
  using (id = auth.uid() or public.is_staff())
  with check (id = auth.uid() or public.is_staff());

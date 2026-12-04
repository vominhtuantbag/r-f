-- =============================================================================
-- Ride Lifecycle State Machine — atomic, idempotent RPCs + cancel metadata.
-- Status enum (unchanged): draft | searching | bidding | accepted | driver_arrived
--   | in_progress | completed | cancelled
-- PIN pickup = rides.otp_code (4 digit). Always generated on accept.
-- =============================================================================

alter table public.rides
  add column if not exists cancelled_by text
    check (cancelled_by is null or cancelled_by in ('rider', 'driver', 'staff', 'system'));

alter table public.rides
  add column if not exists cancel_reason text;

comment on column public.rides.cancelled_by is 'Ai hủy: rider | driver | staff | system';
comment on column public.rides.cancel_reason is 'Lý do hủy (tiếng Việt / mã ngắn)';

-- Active (non-terminal) statuses for single-active-ride guard
create or replace function public.ride_is_active_status(p_status public.ride_status)
returns boolean
language sql
immutable
as $$
  select p_status in (
    'draft'::public.ride_status,
    'searching'::public.ride_status,
    'bidding'::public.ride_status,
    'accepted'::public.ride_status,
    'driver_arrived'::public.ride_status,
    'in_progress'::public.ride_status
  );
$$;

-- -----------------------------------------------------------------------------
-- create_ride: reject/return existing active ride; then create searching/bidding
-- -----------------------------------------------------------------------------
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
  v_existing public.rides;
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
  if auth.uid() is null then
    raise exception 'Chưa đăng nhập';
  end if;

  -- Một chuyến đang chạy / tìm xe tại một thời điểm
  select * into v_existing
  from public.rides
  where rider_id = auth.uid()
    and public.ride_is_active_status(status)
  order by created_at desc
  limit 1
  for update;

  if found then
    -- Trả về chuyến đang mở (idempotent) thay vì tạo trùng
    return v_existing;
  end if;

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
    true, -- luôn yêu cầu PIN 4 số khi nhận chuyến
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
      st_setsrid(
        st_makepoint(
          (v_stop->'point'->>'lng')::float,
          (v_stop->'point'->>'lat')::float
        ),
        4326
      )::geography,
      nullif(v_stop->>'contactName', ''),
      nullif(v_stop->>'contactPhone', '')
    );
    v_seq := v_seq + 1;
  end loop;

  return v_ride;
end;
$$;

grant execute on function public.create_ride(
  uuid, uuid, jsonb, public.payment_method, boolean, boolean, timestamptz, bigint, text
) to authenticated;

-- -----------------------------------------------------------------------------
-- transition_ride: hardened cancel + always mint OTP on accept
-- -----------------------------------------------------------------------------
drop function if exists public.transition_ride(uuid, text, text, double precision, double precision);
drop function if exists public.transition_ride(uuid, text, text, double precision, double precision, jsonb);

create function public.transition_ride(
  p_ride_id uuid,
  p_action text,
  p_otp text default null,
  p_lat double precision default null,
  p_lng double precision default null,
  p_meta jsonb default '{}'::jsonb
)
returns public.rides
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ride public.rides;
  v_driver_id uuid := auth.uid();
  v_cancelled_by text;
  v_reason text;
  v_pin text;
begin
  select * into v_ride from public.rides where id = p_ride_id for update;
  if not found then
    raise exception 'Không tìm thấy chuyến';
  end if;

  -- Đã hủy / hoàn tất: idempotent return hoặc từ chối hành động mới
  if v_ride.status = 'cancelled' then
    if p_action = 'cancel' then
      return v_ride;
    end if;
    raise exception 'Chuyến đã bị hủy';
  end if;
  if v_ride.status = 'completed' and p_action not in ('confirm_cash', 'complete') then
    if p_action = 'complete' then
      return v_ride; -- idempotent
    end if;
    raise exception 'Chuyến đã hoàn tất';
  end if;

  if p_action = 'accept' then
    if v_driver_id is null then
      raise exception 'Chưa đăng nhập tài xế';
    end if;
    if not exists (select 1 from public.drivers d where d.id = v_driver_id) then
      raise exception 'Tài khoản chưa có hồ sơ tài xế';
    end if;
    if v_ride.status not in ('searching', 'bidding') then
      if v_ride.status in ('accepted', 'driver_arrived', 'in_progress')
         and v_ride.driver_id = v_driver_id then
        return v_ride; -- idempotent re-accept
      end if;
      if v_ride.driver_id is not null and v_ride.driver_id is distinct from v_driver_id then
        raise exception 'Chuyến đã có tài xế khác nhận';
      end if;
      raise exception 'Không thể nhận chuyến ở trạng thái hiện tại';
    end if;
    v_pin := public.generate_otp_code();
    update public.rides set
      status = 'accepted',
      driver_id = v_driver_id,
      accepted_at = timezone('utc', now()),
      otp_required = true,
      otp_code = v_pin
    where id = p_ride_id
    returning * into v_ride;

  elsif p_action = 'arrive' then
    if v_driver_id is null then raise exception 'Chưa đăng nhập tài xế'; end if;
    if v_ride.driver_id is distinct from v_driver_id then
      raise exception 'Không phải chuyến của bạn';
    end if;
    if v_ride.status = 'driver_arrived' then
      return v_ride;
    end if;
    if v_ride.status <> 'accepted' then
      raise exception 'Chỉ báo đã đến khi đang đón khách';
    end if;
    update public.rides set status = 'driver_arrived', arrived_at = timezone('utc', now())
    where id = p_ride_id returning * into v_ride;

  elsif p_action = 'start' then
    if v_driver_id is null then raise exception 'Chưa đăng nhập tài xế'; end if;
    if v_ride.driver_id is distinct from v_driver_id then
      raise exception 'Không phải chuyến của bạn';
    end if;
    if v_ride.status = 'in_progress' then
      return v_ride;
    end if;
    if v_ride.status <> 'driver_arrived' then
      raise exception 'Chỉ bắt đầu chuyến khi đã đến điểm đón';
    end if;
    if coalesce(v_ride.otp_required, true) then
      if p_otp is null or trim(p_otp) = '' or trim(p_otp) <> coalesce(v_ride.otp_code, '') then
        raise exception 'Mã PIN không đúng';
      end if;
    end if;
    update public.rides set status = 'in_progress', started_at = timezone('utc', now())
    where id = p_ride_id returning * into v_ride;

  elsif p_action = 'complete' then
    if v_driver_id is null then raise exception 'Chưa đăng nhập tài xế'; end if;
    if v_ride.driver_id is distinct from v_driver_id then
      raise exception 'Không phải chuyến của bạn';
    end if;
    if v_ride.status = 'completed' then
      return v_ride;
    end if;
    if v_ride.status <> 'in_progress' then
      raise exception 'Chỉ kết thúc khi đang trong chuyến';
    end if;
    update public.rides set
      status = 'completed',
      completed_at = timezone('utc', now()),
      final_fare_minor = coalesce(final_fare_minor, offered_fare_minor, estimated_fare_minor),
      payment_status = case
        when payment_method is distinct from 'cash' then 'paid'
        else payment_status
      end,
      cash_confirmed_at = case
        when payment_method is distinct from 'cash' then timezone('utc', now())
        else cash_confirmed_at
      end
    where id = p_ride_id returning * into v_ride;

  elsif p_action = 'confirm_cash' then
    if v_driver_id is null then raise exception 'Chưa đăng nhập tài xế'; end if;
    if v_ride.driver_id is distinct from v_driver_id then
      raise exception 'Không phải chuyến của bạn';
    end if;
    if v_ride.status <> 'completed' then
      raise exception 'Chỉ xác nhận tiền mặt sau khi kết thúc chuyến';
    end if;
    if v_ride.payment_status = 'paid' and v_ride.cash_confirmed_at is not null then
      return v_ride;
    end if;
    update public.rides set
      payment_status = 'paid',
      cash_confirmed_at = timezone('utc', now())
    where id = p_ride_id
    returning * into v_ride;

  elsif p_action = 'cancel' then
    if v_ride.status in ('in_progress', 'completed') then
      raise exception 'Không thể hủy chuyến đang chạy hoặc đã hoàn tất';
    end if;
    if v_ride.status not in ('draft', 'searching', 'bidding', 'accepted', 'driver_arrived') then
      raise exception 'Không thể hủy chuyến ở trạng thái hiện tại';
    end if;

    if v_ride.rider_id = auth.uid() then
      v_cancelled_by := 'rider';
    elsif v_ride.driver_id is not distinct from auth.uid() then
      v_cancelled_by := 'driver';
    elsif public.is_staff() then
      v_cancelled_by := 'staff';
    else
      raise exception 'Không có quyền hủy chuyến';
    end if;

    v_reason := nullif(trim(coalesce(p_meta->>'reason', p_meta->>'cancel_reason', '')), '');

    update public.rides set
      status = 'cancelled',
      cancelled_at = timezone('utc', now()),
      cancelled_by = v_cancelled_by,
      cancel_reason = v_reason
    where id = p_ride_id
    returning * into v_ride;

  else
    raise exception 'Hành động không hỗ trợ';
  end if;

  if p_lat is not null and p_lng is not null and v_driver_id is not null then
    update public.drivers set
      last_location = st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography,
      last_location_at = timezone('utc', now())
    where id = v_driver_id;
  end if;

  return v_ride;
end;
$$;

grant execute on function public.transition_ride(uuid, text, text, double precision, double precision, jsonb)
  to authenticated;

-- -----------------------------------------------------------------------------
-- Named wrappers (deterministic client API)
-- -----------------------------------------------------------------------------
create or replace function public.accept_ride(p_ride_id uuid, p_lat float8 default null, p_lng float8 default null)
returns public.rides
language plpgsql
security definer
set search_path = public
as $$
begin
  return public.transition_ride(p_ride_id, 'accept', null, p_lat, p_lng, '{}'::jsonb);
end;
$$;

create or replace function public.driver_arrived(p_ride_id uuid, p_lat float8 default null, p_lng float8 default null)
returns public.rides
language plpgsql
security definer
set search_path = public
as $$
begin
  return public.transition_ride(p_ride_id, 'arrive', null, p_lat, p_lng, '{}'::jsonb);
end;
$$;

create or replace function public.start_ride(p_ride_id uuid, p_pin text, p_lat float8 default null, p_lng float8 default null)
returns public.rides
language plpgsql
security definer
set search_path = public
as $$
begin
  return public.transition_ride(p_ride_id, 'start', p_pin, p_lat, p_lng, '{}'::jsonb);
end;
$$;

create or replace function public.complete_ride(p_ride_id uuid, p_lat float8 default null, p_lng float8 default null)
returns public.rides
language plpgsql
security definer
set search_path = public
as $$
begin
  return public.transition_ride(p_ride_id, 'complete', null, p_lat, p_lng, '{}'::jsonb);
end;
$$;

create or replace function public.cancel_ride(
  p_ride_id uuid,
  p_cancelled_by text default null,
  p_reason text default null
)
returns public.rides
language plpgsql
security definer
set search_path = public
as $$
declare
  v_meta jsonb := jsonb_build_object(
    'reason', coalesce(p_reason, ''),
    'cancel_reason', coalesce(p_reason, ''),
    'cancelled_by_hint', coalesce(p_cancelled_by, '')
  );
begin
  return public.transition_ride(p_ride_id, 'cancel', null, null, null, v_meta);
end;
$$;

grant execute on function public.accept_ride(uuid, float8, float8) to authenticated;
grant execute on function public.driver_arrived(uuid, float8, float8) to authenticated;
grant execute on function public.start_ride(uuid, text, float8, float8) to authenticated;
grant execute on function public.complete_ride(uuid, float8, float8) to authenticated;
grant execute on function public.cancel_ride(uuid, text, text) to authenticated;

notify pgrst, 'reload schema';

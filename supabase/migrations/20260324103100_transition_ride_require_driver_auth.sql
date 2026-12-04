-- Accept must assign a real authenticated driver — never null driver_id.
-- Prevents: RPC "succeeds" with driver_id=null → fetch RLS 404 → Driver UI rolls back to Nhận chuyến.

create or replace function public.transition_ride(
  p_ride_id uuid,
  p_action text,
  p_otp text default null,
  p_lat double precision default null,
  p_lng double precision default null
)
returns public.rides
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ride public.rides;
  v_driver_id uuid := auth.uid();
begin
  select * into v_ride from public.rides where id = p_ride_id for update;
  if not found then raise exception 'Ride not found'; end if;

  if p_action = 'accept' then
    if v_driver_id is null then
      raise exception 'Chưa đăng nhập tài xế';
    end if;
    if v_ride.status not in ('searching', 'bidding') then
      -- Idempotent: already mine → return current row (tránh flash rollback)
      if v_ride.status in ('accepted', 'driver_arrived', 'in_progress')
         and v_ride.driver_id = v_driver_id then
        return v_ride;
      end if;
      raise exception 'Invalid status';
    end if;
    update public.rides set
      status = 'accepted',
      driver_id = v_driver_id,
      accepted_at = timezone('utc', now()),
      otp_code = case when otp_required then public.generate_otp_code() else null end
    where id = p_ride_id
    returning * into v_ride;

  elsif p_action = 'arrive' then
    if v_driver_id is null then raise exception 'Chưa đăng nhập tài xế'; end if;
    if v_ride.driver_id <> v_driver_id then raise exception 'Not your ride'; end if;
    if v_ride.status <> 'accepted' then raise exception 'Invalid status'; end if;
    update public.rides set status = 'driver_arrived', arrived_at = timezone('utc', now())
    where id = p_ride_id returning * into v_ride;

  elsif p_action = 'start' then
    if v_driver_id is null then raise exception 'Chưa đăng nhập tài xế'; end if;
    if v_ride.driver_id <> v_driver_id then raise exception 'Not your ride'; end if;
    if v_ride.status <> 'driver_arrived' then raise exception 'Invalid status'; end if;
    if v_ride.otp_required then
      if p_otp is null or p_otp <> v_ride.otp_code then
        raise exception 'Invalid OTP';
      end if;
    end if;
    update public.rides set status = 'in_progress', started_at = timezone('utc', now())
    where id = p_ride_id returning * into v_ride;

  elsif p_action = 'complete' then
    if v_driver_id is null then raise exception 'Chưa đăng nhập tài xế'; end if;
    if v_ride.driver_id <> v_driver_id then raise exception 'Not your ride'; end if;
    if v_ride.status <> 'in_progress' then raise exception 'Invalid status'; end if;
    update public.rides set
      status = 'completed',
      completed_at = timezone('utc', now()),
      final_fare_minor = coalesce(final_fare_minor, offered_fare_minor, estimated_fare_minor)
    where id = p_ride_id returning * into v_ride;

  elsif p_action = 'cancel' then
    if v_ride.rider_id <> auth.uid() and v_ride.driver_id <> auth.uid() and not public.is_staff() then
      raise exception 'Forbidden';
    end if;
    update public.rides set status = 'cancelled', cancelled_at = timezone('utc', now())
    where id = p_ride_id returning * into v_ride;
  else
    raise exception 'Unknown action';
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

grant execute on function public.transition_ride(uuid, text, text, double precision, double precision) to authenticated;

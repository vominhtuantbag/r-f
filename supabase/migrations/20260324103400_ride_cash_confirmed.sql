-- Persist Driver «Đã nhận tiền mặt» so Rider opens rating only after cash confirm.

alter table public.rides
  add column if not exists payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid', 'paid', 'failed', 'refunded'));

alter table public.rides
  add column if not exists cash_confirmed_at timestamptz;

comment on column public.rides.payment_status is 'unpaid until Driver confirms cash (or non-cash auto-paid on complete)';
comment on column public.rides.cash_confirmed_at is 'When Driver taps Đã nhận tiền mặt (or non-cash auto-confirm)';

-- Backfill: completed non-cash → paid; completed cash without confirm stays unpaid
update public.rides
set
  payment_status = 'paid',
  cash_confirmed_at = coalesce(cash_confirmed_at, completed_at, timezone('utc', now()))
where status = 'completed'
  and payment_method is distinct from 'cash'
  and payment_status = 'unpaid';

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
begin
  select * into v_ride from public.rides where id = p_ride_id for update;
  if not found then
    raise exception 'Không tìm thấy chuyến';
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
        return v_ride;
      end if;
      raise exception 'Trạng thái chuyến không nhận được';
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
    if v_ride.driver_id is distinct from v_driver_id then
      raise exception 'Không phải chuyến của bạn';
    end if;
    if v_ride.status <> 'accepted' then
      raise exception 'Trạng thái chuyến không hợp lệ';
    end if;
    update public.rides set status = 'driver_arrived', arrived_at = timezone('utc', now())
    where id = p_ride_id returning * into v_ride;

  elsif p_action = 'start' then
    if v_driver_id is null then raise exception 'Chưa đăng nhập tài xế'; end if;
    if v_ride.driver_id is distinct from v_driver_id then
      raise exception 'Không phải chuyến của bạn';
    end if;
    if v_ride.status <> 'driver_arrived' then
      raise exception 'Trạng thái chuyến không hợp lệ';
    end if;
    if v_ride.otp_required then
      if p_otp is null or p_otp <> v_ride.otp_code then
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
    if v_ride.status <> 'in_progress' then
      raise exception 'Trạng thái chuyến không hợp lệ';
    end if;
    update public.rides set
      status = 'completed',
      completed_at = timezone('utc', now()),
      final_fare_minor = coalesce(final_fare_minor, offered_fare_minor, estimated_fare_minor),
      -- Non-cash: auto mark paid so Rider can rate immediately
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
    -- Idempotent
    if v_ride.payment_status = 'paid' and v_ride.cash_confirmed_at is not null then
      return v_ride;
    end if;
    update public.rides set
      payment_status = 'paid',
      cash_confirmed_at = timezone('utc', now())
    where id = p_ride_id
    returning * into v_ride;

  elsif p_action = 'cancel' then
    if v_ride.rider_id <> auth.uid()
       and v_ride.driver_id is distinct from auth.uid()
       and not public.is_staff() then
      raise exception 'Không có quyền hủy chuyến';
    end if;
    update public.rides set status = 'cancelled', cancelled_at = timezone('utc', now())
    where id = p_ride_id returning * into v_ride;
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

notify pgrst, 'reload schema';

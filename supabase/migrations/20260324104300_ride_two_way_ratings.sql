-- =============================================================================
-- Two-way ride ratings (rider_to_driver / driver_to_rider)
-- Idempotent per (ride_id, direction). SECURITY DEFINER RPC updates live stats
-- on drivers / profiles without RLS blocking. Marks rider_rated_at /
-- driver_rated_at on rides so reload does not re-open rating screens.
-- =============================================================================

-- Rider profile rating aggregates (driver → rider)
alter table public.profiles
  add column if not exists rating_avg numeric(3,2) not null default 5.00;

alter table public.profiles
  add column if not exists rating_count int not null default 0;

comment on column public.profiles.rating_avg is 'Điểm TB nhận từ tài xế (driver_to_rider)';
comment on column public.profiles.rating_count is 'Số đánh giá nhận từ tài xế';

-- Ride completion flags + mirrored driver→rider stars
alter table public.rides
  add column if not exists rider_rated_at timestamptz;

alter table public.rides
  add column if not exists driver_rated_at timestamptz;

alter table public.rides
  add column if not exists driver_rating smallint
    check (driver_rating is null or driver_rating between 1 and 5);

comment on column public.rides.rating is 'Sao rider→driver (mirror ride_ratings)';
comment on column public.rides.rider_rated_at is 'Thời điểm rider gửi đánh giá tài xế';
comment on column public.rides.driver_rated_at is 'Thời điểm driver gửi đánh giá khách';
comment on column public.rides.driver_rating is 'Sao driver→rider (mirror ride_ratings)';

-- -----------------------------------------------------------------------------
-- ride_ratings
-- -----------------------------------------------------------------------------
create table if not exists public.ride_ratings (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid not null references public.rides (id) on delete cascade,
  direction text not null
    check (direction in ('rider_to_driver', 'driver_to_rider')),
  reviewer_id uuid not null references public.profiles (id) on delete cascade,
  reviewee_id uuid not null references public.profiles (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text,
  tags text[] not null default '{}',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint ride_ratings_ride_direction_uidx unique (ride_id, direction)
);

create index if not exists idx_ride_ratings_reviewee
  on public.ride_ratings (reviewee_id, created_at desc);

create index if not exists idx_ride_ratings_reviewer
  on public.ride_ratings (reviewer_id, created_at desc);

drop trigger if exists trg_ride_ratings_updated on public.ride_ratings;
create trigger trg_ride_ratings_updated
  before update on public.ride_ratings
  for each row execute function public.set_updated_at();

alter table public.ride_ratings enable row level security;

-- Participants + staff can read ratings for their rides
drop policy if exists ride_ratings_select_participants on public.ride_ratings;
create policy ride_ratings_select_participants on public.ride_ratings
  for select using (
    public.is_staff()
    or reviewer_id = auth.uid()
    or reviewee_id = auth.uid()
    or exists (
      select 1 from public.rides r
      where r.id = ride_id
        and (r.rider_id = auth.uid() or r.driver_id = auth.uid())
    )
  );

-- No direct insert/update/delete for clients — only via submit_ride_rating RPC
drop policy if exists ride_ratings_staff_write on public.ride_ratings;
create policy ride_ratings_staff_write on public.ride_ratings
  for all using (public.is_staff()) with check (public.is_staff());

-- Realtime
do $$
begin
  begin
    alter publication supabase_realtime add table public.ride_ratings;
  exception
    when duplicate_object then null;
    when undefined_object then null;
  end;
end $$;

-- -----------------------------------------------------------------------------
-- submit_ride_rating — atomic, idempotent, SECURITY DEFINER
-- -----------------------------------------------------------------------------
create or replace function public.submit_ride_rating(
  p_ride_id uuid,
  p_direction text,
  p_rating smallint,
  p_comment text default null,
  p_tags text[] default '{}'
)
returns public.rides
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_ride public.rides;
  v_existing public.ride_ratings;
  v_reviewer uuid;
  v_reviewee uuid;
  v_comment text;
  v_tags text[];
  v_prev_avg numeric;
  v_prev_count int;
  v_next_avg numeric;
  v_next_count int;
  v_paid boolean;
begin
  if v_uid is null then
    raise exception 'Chưa đăng nhập';
  end if;

  if p_direction is null
     or p_direction not in ('rider_to_driver', 'driver_to_rider') then
    raise exception 'Hướng đánh giá không hợp lệ';
  end if;

  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'Điểm đánh giá phải từ 1 đến 5 sao';
  end if;

  v_comment := nullif(trim(coalesce(p_comment, '')), '');
  if v_comment is not null then
    v_comment := left(v_comment, 500);
  end if;
  v_tags := coalesce(p_tags, '{}');

  select * into v_ride
  from public.rides
  where id = p_ride_id
  for update;

  if not found then
    raise exception 'Không tìm thấy chuyến';
  end if;

  if v_ride.status is distinct from 'completed'::public.ride_status then
    raise exception 'Chỉ đánh giá sau khi chuyến hoàn thành';
  end if;

  if p_direction = 'rider_to_driver' then
    if v_ride.rider_id is distinct from v_uid then
      raise exception 'Không có quyền đánh giá chuyến này';
    end if;
    if v_ride.driver_id is null then
      raise exception 'Chuyến chưa có tài xế để đánh giá';
    end if;
    v_paid := coalesce(v_ride.payment_status::text, '') = 'paid'
      or v_ride.cash_confirmed_at is not null;
    if coalesce(v_ride.payment_method::text, 'cash') = 'cash' and not v_paid then
      raise exception 'Chờ tài xế xác nhận đã nhận tiền mặt trước khi đánh giá'
        using errcode = 'P0001';
    end if;
    v_reviewer := v_ride.rider_id;
    v_reviewee := v_ride.driver_id;

    -- Idempotent: already rated
    if v_ride.rider_rated_at is not null or v_ride.rating is not null then
      select * into v_existing
      from public.ride_ratings
      where ride_id = p_ride_id and direction = 'rider_to_driver';
      return v_ride;
    end if;
  else
    if v_ride.driver_id is distinct from v_uid then
      raise exception 'Không có quyền đánh giá khách của chuyến này';
    end if;
    v_reviewer := v_ride.driver_id;
    v_reviewee := v_ride.rider_id;

    if v_ride.driver_rated_at is not null then
      return v_ride;
    end if;
  end if;

  insert into public.ride_ratings (
    ride_id, direction, reviewer_id, reviewee_id, rating, comment, tags
  ) values (
    p_ride_id, p_direction, v_reviewer, v_reviewee, p_rating, v_comment, v_tags
  )
  on conflict (ride_id, direction) do nothing
  returning * into v_existing;

  -- Race: another request inserted first
  if v_existing is null then
    select * into v_ride from public.rides where id = p_ride_id;
    return v_ride;
  end if;

  if p_direction = 'rider_to_driver' then
    update public.rides
    set
      rating = p_rating,
      rider_rated_at = timezone('utc', now()),
      notes = coalesce(v_comment, notes),
      updated_at = timezone('utc', now())
    where id = p_ride_id
    returning * into v_ride;

    select rating_avg, rating_count
      into v_prev_avg, v_prev_count
    from public.drivers
    where id = v_reviewee;

    if found then
      v_prev_avg := coalesce(v_prev_avg, 5);
      v_prev_count := coalesce(v_prev_count, 0);
      v_next_count := v_prev_count + 1;
      v_next_avg := round(((v_prev_avg * v_prev_count) + p_rating) / v_next_count, 2);
      update public.drivers
      set
        rating_avg = v_next_avg,
        rating_count = v_next_count,
        updated_at = timezone('utc', now())
      where id = v_reviewee;
    end if;
  else
    update public.rides
    set
      driver_rating = p_rating,
      driver_rated_at = timezone('utc', now()),
      updated_at = timezone('utc', now())
    where id = p_ride_id
    returning * into v_ride;

    select rating_avg, rating_count
      into v_prev_avg, v_prev_count
    from public.profiles
    where id = v_reviewee;

    if found then
      v_prev_avg := coalesce(v_prev_avg, 5);
      v_prev_count := coalesce(v_prev_count, 0);
      v_next_count := v_prev_count + 1;
      v_next_avg := round(((v_prev_avg * v_prev_count) + p_rating) / v_next_count, 2);
      update public.profiles
      set
        rating_avg = v_next_avg,
        rating_count = v_next_count,
        updated_at = timezone('utc', now())
      where id = v_reviewee;
    end if;
  end if;

  -- Optional mirror into admin reviews (moderation feed) — non-blocking
  begin
    insert into public.reviews (
      kind, stars, comment, subject_name, from_name, ref_label, ref_code,
      ride_id, subject_user_id, from_user_id, rated_at
    )
    select
      case when p_direction = 'rider_to_driver' then 'driver' else 'rider' end,
      p_rating,
      coalesce(
        v_comment,
        case when cardinality(v_tags) > 0 then array_to_string(v_tags, ', ') else null end
      ),
      trim(coalesce(subj.first_name, '') || ' ' || coalesce(subj.last_name, '')),
      trim(coalesce(rev.first_name, '') || ' ' || coalesce(rev.last_name, '')),
      'Chuyến ' || coalesce(v_ride.code, ''),
      coalesce(v_ride.code, ''),
      v_ride.id,
      v_reviewee,
      v_reviewer,
      timezone('utc', now())
    from public.profiles subj
    cross join public.profiles rev
    where subj.id = v_reviewee and rev.id = v_reviewer;
  exception
    when undefined_table then null;
    when others then null;
  end;

  return v_ride;
end;
$$;

comment on function public.submit_ride_rating(uuid, text, smallint, text, text[]) is
  'Gửi đánh giá 2 chiều (rider_to_driver | driver_to_rider); idempotent; cập nhật rating_avg';

grant execute on function public.submit_ride_rating(uuid, text, smallint, text, text[])
  to authenticated;

-- Backfill rider_to_driver from legacy rides.rating
insert into public.ride_ratings (
  ride_id, direction, reviewer_id, reviewee_id, rating, comment, created_at
)
select
  r.id,
  'rider_to_driver',
  r.rider_id,
  r.driver_id,
  r.rating,
  r.notes,
  coalesce(r.completed_at, r.updated_at, timezone('utc', now()))
from public.rides r
where r.rating is not null
  and r.driver_id is not null
  and r.status = 'completed'::public.ride_status
on conflict (ride_id, direction) do nothing;

update public.rides
set rider_rated_at = coalesce(rider_rated_at, completed_at, updated_at, timezone('utc', now()))
where rating is not null
  and rider_rated_at is null;

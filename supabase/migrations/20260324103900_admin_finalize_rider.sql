-- Staff tạo / cập nhật khách hàng (rider) sau Auth signUp ephemeral.
-- Song song với admin_finalize_driver — không tạo bảng mới.

create or replace function public.admin_finalize_rider(
  p_user_id uuid,
  p_first_name text,
  p_last_name text,
  p_phone text,
  p_email text default null,
  p_market_id uuid default null,
  p_is_active boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := nullif(trim(coalesce(p_email, '')), '');
  v_phone text := nullif(trim(coalesce(p_phone, '')), '');
begin
  if auth.uid() is null then
    raise exception 'Unauthorized';
  end if;
  if not public.is_staff() then
    raise exception 'Forbidden';
  end if;

  if not exists (select 1 from auth.users u where u.id = p_user_id) then
    raise exception 'Auth user not found';
  end if;

  if v_phone is null and v_email is null then
    raise exception 'Cần số điện thoại hoặc email cho khách hàng';
  end if;

  if v_phone is not null and exists (
    select 1 from public.profiles
    where phone = v_phone and id <> p_user_id
  ) then
    raise exception 'Số điện thoại đã được sử dụng bởi tài khoản khác';
  end if;

  if v_email is not null and exists (
    select 1 from public.profiles
    where lower(coalesce(email, '')) = lower(v_email) and id <> p_user_id
  ) then
    raise exception 'Email đã được sử dụng bởi tài khoản khác';
  end if;

  insert into public.profiles (
    id, role, email, phone, phone_verified, first_name, last_name, locale, market_id, is_active
  ) values (
    p_user_id,
    'rider',
    v_email,
    v_phone,
    v_phone is not null,
    coalesce(p_first_name, ''),
    coalesce(p_last_name, ''),
    'vi',
    p_market_id,
    coalesce(p_is_active, true)
  )
  on conflict (id) do update set
    role = 'rider',
    email = coalesce(excluded.email, profiles.email),
    phone = coalesce(excluded.phone, profiles.phone),
    phone_verified = coalesce(excluded.phone_verified, profiles.phone_verified),
    first_name = coalesce(nullif(excluded.first_name, ''), profiles.first_name),
    last_name = coalesce(nullif(excluded.last_name, ''), profiles.last_name),
    market_id = coalesce(excluded.market_id, profiles.market_id),
    is_active = excluded.is_active,
    updated_at = timezone('utc', now());

  return p_user_id;
end;
$$;

grant execute on function public.admin_finalize_rider(uuid, text, text, text, text, uuid, boolean)
  to authenticated;

create or replace function public.admin_update_rider(
  p_rider_id uuid,
  p_first_name text,
  p_last_name text,
  p_phone text,
  p_email text default null,
  p_is_active boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := nullif(trim(coalesce(p_email, '')), '');
  v_phone text := nullif(trim(coalesce(p_phone, '')), '');
begin
  if auth.uid() is null then
    raise exception 'Unauthorized';
  end if;
  if not public.is_staff() then
    raise exception 'Forbidden';
  end if;

  if not exists (
    select 1 from public.profiles where id = p_rider_id and role = 'rider'
  ) then
    raise exception 'Không tìm thấy khách hàng';
  end if;

  if v_phone is not null and exists (
    select 1 from public.profiles
    where phone = v_phone and id <> p_rider_id
  ) then
    raise exception 'Số điện thoại đã được sử dụng bởi tài khoản khác';
  end if;

  if v_email is not null and exists (
    select 1 from public.profiles
    where lower(coalesce(email, '')) = lower(v_email) and id <> p_rider_id
  ) then
    raise exception 'Email đã được sử dụng bởi tài khoản khác';
  end if;

  update public.profiles
  set
    first_name = coalesce(p_first_name, first_name),
    last_name = coalesce(p_last_name, last_name),
    phone = coalesce(v_phone, phone),
    phone_verified = case when v_phone is not null then true else phone_verified end,
    email = coalesce(v_email, email),
    is_active = coalesce(p_is_active, is_active),
    updated_at = timezone('utc', now())
  where id = p_rider_id;

  return p_rider_id;
end;
$$;

grant execute on function public.admin_update_rider(uuid, text, text, text, text, boolean)
  to authenticated;

-- Intercity routes: staff CRUD (đọc đã có; thiếu write khiến Admin không lưu được)
drop policy if exists intercity_routes_admin_write on public.intercity_routes;
create policy intercity_routes_admin_write on public.intercity_routes
  for all
  using (public.is_staff())
  with check (public.is_staff());

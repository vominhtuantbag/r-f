-- Staff (Admin portal) provision: superadmin / admin / support_agent
-- Auth user created via ephemeral client signUp, then admin_finalize_staff.

alter table public.profiles
  add column if not exists staff_role_key text;

create index if not exists idx_profiles_staff_role_key
  on public.profiles (staff_role_key)
  where staff_role_key is not null;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select role in ('superadmin', 'admin', 'support_agent')
      from public.profiles
      where id = auth.uid()
    ),
    false
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select role in ('superadmin', 'admin')
      from public.profiles
      where id = auth.uid()
    ),
    false
  );
$$;

create or replace function public.admin_finalize_staff(
  p_user_id uuid,
  p_role text,
  p_first_name text,
  p_last_name text,
  p_email text,
  p_is_active boolean default true,
  p_staff_role_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_email text := lower(nullif(trim(coalesce(p_email, '')), ''));
  v_key text := nullif(trim(coalesce(p_staff_role_key, '')), '');
begin
  if auth.uid() is null then
    raise exception 'Unauthorized';
  end if;
  if not public.is_staff() then
    raise exception 'Forbidden';
  end if;

  if p_role not in ('superadmin', 'admin', 'support_agent') then
    raise exception 'Vai trò staff không hợp lệ: %', p_role;
  end if;
  v_role := p_role::public.user_role;

  if not exists (select 1 from auth.users u where u.id = p_user_id) then
    raise exception 'Auth user not found';
  end if;

  if v_email is null then
    raise exception 'Email nhân sự bắt buộc';
  end if;

  if exists (
    select 1 from public.profiles
    where lower(coalesce(email, '')) = v_email
      and id <> p_user_id
  ) then
    raise exception 'Email đã được sử dụng bởi tài khoản khác';
  end if;

  insert into public.profiles (
    id, role, email, phone, first_name, last_name, locale, is_active, staff_role_key
  ) values (
    p_user_id,
    v_role,
    v_email,
    null,
    coalesce(p_first_name, ''),
    coalesce(p_last_name, ''),
    'vi',
    coalesce(p_is_active, true),
    v_key
  )
  on conflict (id) do update set
    role = excluded.role,
    email = excluded.email,
    first_name = coalesce(nullif(excluded.first_name, ''), profiles.first_name),
    last_name = coalesce(nullif(excluded.last_name, ''), profiles.last_name),
    is_active = excluded.is_active,
    staff_role_key = coalesce(excluded.staff_role_key, profiles.staff_role_key),
    updated_at = timezone('utc', now());

  return p_user_id;
end;
$$;

grant execute on function public.admin_finalize_staff(uuid, text, text, text, text, boolean, text)
  to authenticated;

create or replace function public.admin_update_staff(
  p_user_id uuid,
  p_role text,
  p_first_name text,
  p_last_name text,
  p_email text,
  p_is_active boolean default true,
  p_staff_role_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_email text := lower(nullif(trim(coalesce(p_email, '')), ''));
  v_key text := nullif(trim(coalesce(p_staff_role_key, '')), '');
begin
  if auth.uid() is null then
    raise exception 'Unauthorized';
  end if;
  if not public.is_staff() then
    raise exception 'Forbidden';
  end if;

  if p_role not in ('superadmin', 'admin', 'support_agent') then
    raise exception 'Vai trò staff không hợp lệ: %', p_role;
  end if;
  v_role := p_role::public.user_role;

  if not exists (
    select 1 from public.profiles
    where id = p_user_id
      and role in ('superadmin', 'admin', 'support_agent')
  ) then
    raise exception 'Không tìm thấy nhân sự';
  end if;

  if v_email is null then
    raise exception 'Email nhân sự bắt buộc';
  end if;

  if exists (
    select 1 from public.profiles
    where lower(coalesce(email, '')) = v_email
      and id <> p_user_id
  ) then
    raise exception 'Email đã được sử dụng bởi tài khoản khác';
  end if;

  if p_user_id = auth.uid() and coalesce(p_is_active, true) = false then
    raise exception 'Không thể khóa tài khoản đang đăng nhập';
  end if;

  update public.profiles
  set
    role = v_role,
    email = v_email,
    first_name = coalesce(p_first_name, first_name),
    last_name = coalesce(p_last_name, last_name),
    is_active = coalesce(p_is_active, true),
    staff_role_key = coalesce(v_key, staff_role_key),
    updated_at = timezone('utc', now())
  where id = p_user_id;

  return p_user_id;
end;
$$;

grant execute on function public.admin_update_staff(uuid, text, text, text, text, boolean, text)
  to authenticated;

create or replace function public.admin_deactivate_staff(p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Unauthorized';
  end if;
  if not public.is_staff() then
    raise exception 'Forbidden';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'Không thể xóa tài khoản đang đăng nhập';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = p_user_id
      and role in ('superadmin', 'admin', 'support_agent')
  ) then
    raise exception 'Không tìm thấy nhân sự';
  end if;

  update public.profiles
  set
    is_active = false,
    updated_at = timezone('utc', now())
  where id = p_user_id;

  return p_user_id;
end;
$$;

grant execute on function public.admin_deactivate_staff(uuid) to authenticated;

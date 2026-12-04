-- Fix: RETURNS TABLE (id, phone, ...) collides with profiles columns →
-- "column reference \"id\" is ambiguous"

drop function if exists public.admin_finalize_driver(uuid, uuid, text, text, text, text);

create or replace function public.admin_finalize_driver(
  p_user_id uuid,
  p_market_id uuid,
  p_first_name text,
  p_last_name text,
  p_phone text,
  p_email text default null
)
returns table (
  driver_id uuid,
  driver_phone text,
  driver_first_name text,
  driver_last_name text,
  driver_email text,
  driver_market_id uuid,
  driver_role public.user_role
)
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

  insert into public.profiles as pr (
    id, role, email, phone, first_name, last_name, locale, market_id, is_active
  ) values (
    p_user_id,
    'driver',
    v_email,
    v_phone,
    coalesce(p_first_name, ''),
    coalesce(p_last_name, ''),
    'vi',
    p_market_id,
    true
  )
  on conflict (id) do update set
    role = 'driver',
    email = coalesce(excluded.email, pr.email),
    phone = coalesce(excluded.phone, pr.phone),
    first_name = coalesce(nullif(excluded.first_name, ''), pr.first_name),
    last_name = coalesce(nullif(excluded.last_name, ''), pr.last_name),
    market_id = coalesce(excluded.market_id, pr.market_id),
    is_active = true,
    updated_at = timezone('utc', now());

  insert into public.drivers as dr (id, market_id)
  values (p_user_id, p_market_id)
  on conflict (id) do update set
    market_id = coalesce(excluded.market_id, dr.market_id),
    updated_at = timezone('utc', now());

  insert into public.driver_gamification (driver_id)
  values (p_user_id)
  on conflict (driver_id) do nothing;

  return query
  select
    pr.id,
    pr.phone,
    pr.first_name,
    pr.last_name,
    pr.email,
    pr.market_id,
    pr.role
  from public.profiles as pr
  where pr.id = p_user_id;
end;
$$;

grant execute on function public.admin_finalize_driver(uuid, uuid, text, text, text, text)
  to authenticated;

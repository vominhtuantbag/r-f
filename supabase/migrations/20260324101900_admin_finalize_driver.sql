-- =============================================================================
-- Staff finalizes a newly signed-up driver (market, names, ensure drivers row).
-- Auth user itself is created via Supabase Auth signUp from an ephemeral client.
-- Returns the driver user id (uuid) — avoid RETURNS TABLE OUT names that collide
-- with table columns (ambiguous id / phone / driver_id).
-- =============================================================================

create or replace function public.admin_finalize_driver(
  p_user_id uuid,
  p_market_id uuid,
  p_first_name text,
  p_last_name text,
  p_phone text,
  p_email text default null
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

  insert into public.profiles (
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
    email = coalesce(excluded.email, profiles.email),
    phone = coalesce(excluded.phone, profiles.phone),
    first_name = coalesce(nullif(excluded.first_name, ''), profiles.first_name),
    last_name = coalesce(nullif(excluded.last_name, ''), profiles.last_name),
    market_id = coalesce(excluded.market_id, profiles.market_id),
    is_active = true,
    updated_at = timezone('utc', now());

  insert into public.drivers (id, market_id)
  values (p_user_id, p_market_id)
  on conflict (id) do update set
    market_id = coalesce(excluded.market_id, drivers.market_id),
    updated_at = timezone('utc', now());

  insert into public.driver_gamification (driver_id)
  values (p_user_id)
  on conflict (driver_id) do nothing;

  return p_user_id;
end;
$$;

grant execute on function public.admin_finalize_driver(uuid, uuid, text, text, text, text)
  to authenticated;

-- Allow staff to update driver presence / market from admin
drop policy if exists drivers_update_self on public.drivers;
create policy drivers_update_self on public.drivers for update
  using (id = auth.uid() or public.is_staff())
  with check (id = auth.uid() or public.is_staff());

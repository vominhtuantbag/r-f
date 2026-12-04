-- Admin can edit / lock / delete drivers (profiles + drivers) from the portal.

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update
  using (id = auth.uid() or public.is_staff())
  with check (id = auth.uid() or public.is_staff());

drop policy if exists profiles_staff_delete on public.profiles;
create policy profiles_staff_delete on public.profiles for delete
  using (public.is_staff());

drop policy if exists drivers_staff_delete on public.drivers;
create policy drivers_staff_delete on public.drivers for delete
  using (public.is_staff());

-- Security-definer RPCs so Admin mutations succeed even if RLS edge-cases differ.
create or replace function public.admin_update_driver(
  p_driver_id uuid,
  p_first_name text,
  p_last_name text,
  p_phone text,
  p_email text default null,
  p_market_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_staff() then
    raise exception 'Chỉ nhân viên quản trị mới được chỉnh sửa tài xế'
      using errcode = '42501';
  end if;

  if not exists (select 1 from public.profiles where id = p_driver_id and role = 'driver') then
    raise exception 'Không tìm thấy tài xế'
      using errcode = 'P0002';
  end if;

  update public.profiles
  set
    first_name = coalesce(nullif(trim(p_first_name), ''), first_name),
    last_name = coalesce(nullif(trim(p_last_name), ''), last_name),
    phone = coalesce(nullif(trim(p_phone), ''), phone),
    email = case when p_email is null then email else nullif(trim(p_email), '') end,
    market_id = coalesce(p_market_id, market_id),
    updated_at = timezone('utc', now())
  where id = p_driver_id;

  if p_market_id is not null then
    update public.drivers
    set market_id = p_market_id, updated_at = timezone('utc', now())
    where id = p_driver_id;
  end if;

  return p_driver_id;
end;
$$;

create or replace function public.admin_set_driver_active(
  p_driver_id uuid,
  p_is_active boolean
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_staff() then
    raise exception 'Chỉ nhân viên quản trị mới được khóa/mở khóa tài xế'
      using errcode = '42501';
  end if;

  if not exists (select 1 from public.profiles where id = p_driver_id and role = 'driver') then
    raise exception 'Không tìm thấy tài xế'
      using errcode = 'P0002';
  end if;

  update public.profiles
  set is_active = p_is_active, updated_at = timezone('utc', now())
  where id = p_driver_id;

  if not p_is_active then
    update public.drivers
    set is_online = false, updated_at = timezone('utc', now())
    where id = p_driver_id;
  end if;

  return p_driver_id;
end;
$$;

create or replace function public.admin_delete_driver(p_driver_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_staff() then
    raise exception 'Chỉ nhân viên quản trị mới được xóa tài xế'
      using errcode = '42501';
  end if;

  if not exists (select 1 from public.profiles where id = p_driver_id and role = 'driver') then
    raise exception 'Không tìm thấy tài xế'
      using errcode = 'P0002';
  end if;

  -- Cascades to drivers / driver_documents via FK
  delete from public.profiles where id = p_driver_id;
  return p_driver_id;
end;
$$;

grant execute on function public.admin_update_driver(uuid, text, text, text, text, uuid) to authenticated;
grant execute on function public.admin_set_driver_active(uuid, boolean) to authenticated;
grant execute on function public.admin_delete_driver(uuid) to authenticated;

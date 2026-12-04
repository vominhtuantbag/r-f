-- Sync driver phone + optional password to auth.users when Admin edits a driver.
-- Fixes login still using old phone after profiles.phone change.

create extension if not exists pgcrypto;

create or replace function public.admin_update_driver(
  p_driver_id uuid,
  p_first_name text,
  p_last_name text,
  p_phone text,
  p_email text default null,
  p_market_id uuid default null,
  p_password text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions, auth
as $$
declare
  v_phone text;
  v_phone_e164 text;
  v_phone_digits text;
begin
  if not public.is_staff() then
    raise exception 'Chỉ nhân viên quản trị mới được chỉnh sửa tài xế'
      using errcode = '42501';
  end if;

  if not exists (select 1 from public.profiles where id = p_driver_id and role = 'driver') then
    raise exception 'Không tìm thấy tài xế'
      using errcode = 'P0002';
  end if;

  v_phone := nullif(trim(coalesce(p_phone, '')), '');
  if v_phone is null then
    raise exception 'Số điện thoại không được để trống'
      using errcode = '22023';
  end if;

  -- Normalize to E.164 (+84…)
  v_phone_digits := regexp_replace(v_phone, '\D', '', 'g');
  if v_phone_digits like '0%' and length(v_phone_digits) >= 9 then
    v_phone_e164 := '+84' || substr(v_phone_digits, 2);
  elsif v_phone_digits like '84%' and length(v_phone_digits) >= 11 then
    v_phone_e164 := '+' || v_phone_digits;
  elsif left(v_phone, 1) = '+' then
    v_phone_e164 := '+' || v_phone_digits;
  else
    v_phone_e164 := '+84' || v_phone_digits;
  end if;
  v_phone_digits := regexp_replace(v_phone_e164, '\D', '', 'g');

  if p_password is not null and length(trim(p_password)) > 0 and length(trim(p_password)) < 6 then
    raise exception 'Mật khẩu tối thiểu 6 ký tự'
      using errcode = '22023';
  end if;

  -- Unique phone check (other profiles)
  if exists (
    select 1 from public.profiles
    where phone = v_phone_e164 and id <> p_driver_id
  ) then
    raise exception 'Số điện thoại này đã được dùng bởi tài khoản khác'
      using errcode = '23505';
  end if;

  update public.profiles
  set
    first_name = coalesce(nullif(trim(p_first_name), ''), first_name),
    last_name = coalesce(nullif(trim(p_last_name), ''), last_name),
    phone = v_phone_e164,
    email = case when p_email is null then email else nullif(trim(p_email), '') end,
    market_id = coalesce(p_market_id, market_id),
    updated_at = timezone('utc', now())
  where id = p_driver_id;

  if p_market_id is not null then
    update public.drivers
    set market_id = p_market_id, updated_at = timezone('utc', now())
    where id = p_driver_id;
  end if;

  -- Keep Auth phone in sync so Driver login uses the new number
  update auth.users
  set
    phone = v_phone_digits,
    phone_confirmed_at = coalesce(phone_confirmed_at, timezone('utc', now())),
    updated_at = timezone('utc', now())
  where id = p_driver_id;

  update auth.identities
  set
    provider_id = v_phone_digits,
    identity_data =
      coalesce(identity_data, '{}'::jsonb)
      || jsonb_build_object(
        'phone', v_phone_digits,
        'phone_verified', true,
        'sub', p_driver_id::text
      ),
    updated_at = timezone('utc', now())
  where user_id = p_driver_id
    and provider = 'phone';

  if p_password is not null and length(trim(p_password)) >= 6 then
    update auth.users
    set
      encrypted_password = crypt(trim(p_password), gen_salt('bf')),
      updated_at = timezone('utc', now())
    where id = p_driver_id;
  end if;

  return p_driver_id;
end;
$$;

-- Drop old 6-arg overload if present, keep new signature
drop function if exists public.admin_update_driver(uuid, text, text, text, text, uuid);

grant execute on function public.admin_update_driver(uuid, text, text, text, text, uuid, text)
  to authenticated;

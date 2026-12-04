-- Store / sync driver phones as VN 10-digit local (0987123456), not +84 E.164.
-- Auth.users still receives digits without leading 0 for GoTrue (84987123456).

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
  v_raw text;
  v_digits text;
  v_local text;
  v_auth_digits text;
begin
  if not public.is_staff() then
    raise exception 'Chỉ nhân viên quản trị mới được chỉnh sửa tài xế'
      using errcode = '42501';
  end if;

  if not exists (select 1 from public.profiles where id = p_driver_id and role = 'driver') then
    raise exception 'Không tìm thấy tài xế'
      using errcode = 'P0002';
  end if;

  v_raw := nullif(trim(coalesce(p_phone, '')), '');
  if v_raw is null then
    raise exception 'Số điện thoại không được để trống'
      using errcode = '22023';
  end if;

  v_digits := regexp_replace(v_raw, '\D', '', 'g');
  if v_digits like '84%' and length(v_digits) >= 11 then
    v_local := '0' || substr(v_digits, 3);
  elsif v_digits like '0%' and length(v_digits) >= 10 then
    v_local := substr(v_digits, 1, 10);
  elsif length(v_digits) = 9 then
    v_local := '0' || v_digits;
  else
    v_local := v_digits;
  end if;

  if v_local !~ '^0[0-9]{9}$' then
    raise exception 'Số điện thoại phải gồm 10 số, ví dụ 0987123456'
      using errcode = '22023';
  end if;

  v_auth_digits := substr(v_local, 2); -- 987123456 without leading 0 → store as 84987123456
  v_auth_digits := '84' || v_auth_digits;

  if p_password is not null and length(trim(p_password)) > 0 and length(trim(p_password)) < 6 then
    raise exception 'Mật khẩu tối thiểu 6 ký tự'
      using errcode = '22023';
  end if;

  if exists (
    select 1 from public.profiles
    where phone = v_local and id <> p_driver_id
  ) then
    raise exception 'Số điện thoại này đã được dùng bởi tài khoản khác'
      using errcode = '23505';
  end if;

  update public.profiles
  set
    first_name = coalesce(nullif(trim(p_first_name), ''), first_name),
    last_name = coalesce(nullif(trim(p_last_name), ''), last_name),
    phone = v_local,
    email = case when p_email is null then email else nullif(trim(p_email), '') end,
    market_id = coalesce(p_market_id, market_id),
    updated_at = timezone('utc', now())
  where id = p_driver_id;

  if p_market_id is not null then
    update public.drivers
    set market_id = p_market_id, updated_at = timezone('utc', now())
    where id = p_driver_id;
  end if;

  update auth.users
  set
    phone = v_auth_digits,
    phone_confirmed_at = coalesce(phone_confirmed_at, timezone('utc', now())),
    updated_at = timezone('utc', now())
  where id = p_driver_id;

  update auth.identities
  set
    provider_id = v_auth_digits,
    identity_data =
      coalesce(identity_data, '{}'::jsonb)
      || jsonb_build_object(
        'phone', v_auth_digits,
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

-- Best-effort: convert existing +84 / 84… profile phones to 0xxxxxxxxx
update public.profiles
set phone = case
  when phone ~ '^\+?84' then '0' || regexp_replace(regexp_replace(phone, '\D', '', 'g'), '^84', '')
  when phone ~ '^0[0-9]{9}$' then phone
  when length(regexp_replace(phone, '\D', '', 'g')) = 9
    then '0' || regexp_replace(phone, '\D', '', 'g')
  else phone
end
where phone is not null
  and phone <> ''
  and (
    phone like '+84%'
    or phone like '84%'
    or (phone !~ '^0' and length(regexp_replace(phone, '\D', '', 'g')) between 9 and 12)
  );

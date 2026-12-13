-- =============================================================================
-- 1) Đảm bảo mọi tài khoản SĐT đang hoạt động (không bị xóa/khóa) đều đã xác minh
--    phone_confirmed_at và có bản ghi auth.identities hợp lệ cho provider = 'phone'
--    để đăng nhập lại bằng SĐT + mật khẩu sau khi đăng ký lại luôn thành công.
-- 2) Đồng bộ is_open = false, is_approved = false cho quán thuộc tài khoản đã xóa.
-- =============================================================================

DO $$
BEGIN
  -- Xác minh phone_confirmed_at cho các tài khoản SĐT đang hoạt động bị thiếu
  UPDATE auth.users
  SET phone_confirmed_at = COALESCE(phone_confirmed_at, created_at, now()),
      updated_at = now()
  WHERE phone IS NOT NULL
    AND phone <> ''
    AND deleted_at IS NULL
    AND (banned_until IS NULL OR banned_until < now())
    AND phone_confirmed_at IS NULL;

  -- Đảm bảo mọi user SĐT đang hoạt động có bản ghi auth.identities (provider = 'phone')
  INSERT INTO auth.identities (
    id,
    user_id,
    identity_data,
    provider,
    provider_id,
    last_sign_in_at,
    created_at,
    updated_at
  )
  SELECT
    gen_random_uuid(),
    u.id,
    jsonb_build_object(
      'sub', u.id::text,
      'phone', u.phone,
      'phone_verified', true
    ),
    'phone',
    u.id::text,
    now(),
    COALESCE(u.created_at, now()),
    now()
  FROM auth.users u
  WHERE u.phone IS NOT NULL
    AND u.phone <> ''
    AND u.deleted_at IS NULL
    AND (u.banned_until IS NULL OR u.banned_until < now())
    AND NOT EXISTS (
      SELECT 1
      FROM auth.identities i
      WHERE i.user_id = u.id
        AND i.provider = 'phone'
    );

  -- Đảm bảo quán thuộc tài khoản đối tác đã xóa / vô hiệu hóa đều đóng cửa & gỡ duyệt
  UPDATE public.restaurants r
  SET is_open = false,
      is_approved = false
  FROM public.profiles p
  WHERE r.owner_id = p.id
    AND p.is_active = false
    AND (r.is_open = true OR r.is_approved = true);
END;
$$;

NOTIFY pgrst, 'reload schema';

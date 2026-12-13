-- =============================================================================
-- Khắc phục lỗi "Database error querying schema" khi đăng nhập (signInWithPassword)
-- sau khi xóa tài khoản và đăng ký lại bằng cùng số điện thoại.
--
-- Nguyên nhân gốc phổ biến trong Supabase Auth (GoTrue):
-- 1) Một hoặc nhiều cột chuỗi không cho phép NULL trong Go struct `models.User`
--    của GoTrue (`confirmation_token`, `recovery_token`, `email_change`,
--    `email_change_token_new`, `email_change_token_current`, `phone_change`,
--    `phone_change_token`, `reauthentication_token`) đang mang giá trị NULL,
--    hoặc `banned_until = 'infinity'::timestamptz` khiến bước scan hàng `auth.users`
--    trong `ResourceOwnerPasswordGrant` (POST /auth/v1/token?grant_type=password)
--    trả về lỗi "Database error querying schema".
-- 2) Bản ghi `auth.identities` cũ của tài khoản đã xóa vẫn còn tồn tại hoặc thiếu
--    `identity_data` hợp lệ.
-- 3) PostgREST / Auth cache schema cần được reload sau các thay đổi RPC/schema.
-- =============================================================================

-- 1. Chuẩn hóa toàn bộ cột dễ gây lỗi scan NULL / infinity trên auth.users (an toàn mọi phiên bản GoTrue)
DO $$
DECLARE
  v_col text;
  v_text_cols text[] := ARRAY[
    'confirmation_token',
    'recovery_token',
    'email_change',
    'email_change_token_new',
    'email_change_token_current',
    'phone_change',
    'phone_change_token',
    'reauthentication_token'
  ];
BEGIN
  FOREACH v_col IN ARRAY v_text_cols LOOP
    IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'auth'
        AND table_name = 'users'
        AND column_name = v_col
    ) THEN
      EXECUTE format(
        'UPDATE auth.users SET %I = '''' WHERE %I IS NULL',
        v_col, v_col
      );
    END IF;
  END LOOP;

  -- Sửa mọi mốc banned_until = infinity (Go time.Time không scan được infinity)
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'auth'
      AND table_name = 'users'
      AND column_name = 'banned_until'
  ) THEN
    UPDATE auth.users
    SET banned_until = '2999-12-31 00:00:00+00'::timestamptz
    WHERE banned_until = 'infinity'::timestamptz;
  END IF;

  -- Chuẩn hóa metadata & cờ boolean/smallint để tránh lỗi scan NULL
  UPDATE auth.users
  SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb),
      raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb)
  WHERE raw_app_meta_data IS NULL
     OR raw_user_meta_data IS NULL;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'auth' AND table_name = 'users' AND column_name = 'email_change_confirm_status'
  ) THEN
    UPDATE auth.users SET email_change_confirm_status = 0 WHERE email_change_confirm_status IS NULL;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'auth' AND table_name = 'users' AND column_name = 'is_sso_user'
  ) THEN
    UPDATE auth.users SET is_sso_user = false WHERE is_sso_user IS NULL;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'auth' AND table_name = 'users' AND column_name = 'is_anonymous'
  ) THEN
    UPDATE auth.users SET is_anonymous = false WHERE is_anonymous IS NULL;
  END IF;
END;
$$;

-- 2. Dọn sạch bản ghi auth.identities / auth.sessions / auth.refresh_tokens mồ côi
--    hoặc thuộc tài khoản đã bị soft-delete, đồng thời giải phóng SĐT cũ
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT id
    FROM auth.users
    WHERE deleted_at IS NOT NULL
       OR (banned_until IS NOT NULL AND banned_until >= '2999-01-01 00:00:00+00'::timestamptz)
  LOOP
    DELETE FROM auth.sessions WHERE user_id = r.id;
    DELETE FROM auth.refresh_tokens WHERE user_id = r.id::text;
    DELETE FROM auth.identities WHERE user_id = r.id;

    UPDATE public.profiles
    SET is_active = false,
        phone = NULL,
        email = NULL,
        updated_at = now()
    WHERE id = r.id;

    UPDATE auth.users
    SET phone = NULL,
        phone_change = '',
        phone_confirmed_at = NULL,
        email = 'deleted_' || r.id::text || '@deleted.local',
        email_change = '',
        confirmation_token = COALESCE(confirmation_token, ''),
        recovery_token = COALESCE(recovery_token, ''),
        email_change_token_new = COALESCE(email_change_token_new, ''),
        banned_until = '2999-12-31 00:00:00+00'::timestamptz,
        deleted_at = COALESCE(deleted_at, now()),
        updated_at = now()
    WHERE id = r.id;
  END LOOP;

  -- Đảm bảo mọi bản ghi auth.identities còn lại đều có identity_data khác NULL
  UPDATE auth.identities
  SET identity_data = COALESCE(identity_data, '{}'::jsonb)
  WHERE identity_data IS NULL;
END;
$$;

-- 3. Đảm bảo quyền schema cơ bản cho supabase_auth_admin (bỏ qua an toàn nếu không đủ quyền superuser)
DO $$
BEGIN
  EXECUTE 'GRANT USAGE ON SCHEMA public TO supabase_auth_admin';
  EXECUTE 'GRANT USAGE ON SCHEMA extensions TO supabase_auth_admin';
EXCEPTION
  WHEN insufficient_privilege OR undefined_object THEN
    NULL;
END;
$$;

-- 4. Củng cố RPC delete_my_partner_account() đảm bảo không bao giờ để lại cột NULL / infinity
CREATE OR REPLACE FUNCTION public.delete_my_partner_account()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_deleted boolean := false;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.';
  END IF;

  IF to_regclass('public.restaurant_discounts') IS NOT NULL THEN
    UPDATE public.restaurant_discounts
    SET is_active = false, updated_at = now()
    WHERE restaurant_id IN (
      SELECT id FROM public.restaurants WHERE owner_id = v_uid
    );
  END IF;

  UPDATE public.restaurants
  SET is_open = false,
      is_approved = false
  WHERE owner_id = v_uid;

  UPDATE public.profiles
  SET is_active = false,
      phone = NULL,
      email = NULL,
      updated_at = now()
  WHERE id = v_uid;

  DELETE FROM auth.sessions WHERE user_id = v_uid;
  DELETE FROM auth.refresh_tokens WHERE user_id = v_uid::text;
  DELETE FROM auth.identities WHERE user_id = v_uid;

  BEGIN
    DELETE FROM auth.users WHERE id = v_uid;
    v_deleted := true;
  EXCEPTION
    WHEN foreign_key_violation THEN
      UPDATE auth.users
      SET phone = NULL,
          phone_change = '',
          phone_confirmed_at = NULL,
          email = 'deleted_' || v_uid::text || '@deleted.local',
          email_change = '',
          confirmation_token = COALESCE(confirmation_token, ''),
          recovery_token = COALESCE(recovery_token, ''),
          email_change_token_new = COALESCE(email_change_token_new, ''),
          banned_until = '2999-12-31 00:00:00+00'::timestamptz,
          deleted_at = now(),
          raw_user_meta_data = '{}'::jsonb,
          updated_at = now()
      WHERE id = v_uid;
      v_deleted := false;
  END;

  RETURN jsonb_build_object(
    'ok', true,
    'hard_deleted', v_deleted
  );
END;
$$;

REVOKE ALL ON FUNCTION public.delete_my_partner_account() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_my_partner_account() TO authenticated;

-- 5. Làm mới schema cache cho PostgREST
NOTIFY pgrst, 'reload schema';

-- =============================================================================
-- Khắc phục lỗi "Database error finding user" khi đăng ký lại bằng SĐT đã xóa
--
-- Nguyên nhân gốc:
-- 1) Trong RPC delete_my_partner_account() cũ, nhánh fallback khi vướng FK đã
--    gán `banned_until = 'infinity'::timestamptz`. GoTrue (viết bằng Go) không
--    thể scan giá trị PostgreSQL 'infinity' vào `time.Time`, dẫn tới lỗi
--    "Database error finding user" ngay khi GoTrue tìm user theo SĐT.
-- 2) Khi soft-delete mà không giải phóng `phone` / `email` và xóa `auth.identities`,
--    SĐT cũ vẫn bị giữ lại trên bản ghi `auth.users` đã xóa nên không thể đăng ký lại.
-- =============================================================================

-- 1. Sửa chữa ngay các bản ghi auth.users đã bị soft-delete hoặc dính banned_until = infinity
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT id
    FROM auth.users
    WHERE deleted_at IS NOT NULL
       OR banned_until = 'infinity'::timestamptz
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
        banned_until = '2999-12-31 00:00:00+00'::timestamptz,
        deleted_at = COALESCE(deleted_at, now()),
        updated_at = now()
    WHERE id = r.id;
  END LOOP;
END;
$$;

-- 2. Cập nhật lại RPC delete_my_partner_account() an toàn tuyệt đối cho đăng ký lại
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

  -- 1. Tắt các ưu đãi riêng của quán thuộc tài khoản này
  IF to_regclass('public.restaurant_discounts') IS NOT NULL THEN
    UPDATE public.restaurant_discounts
    SET is_active = false, updated_at = now()
    WHERE restaurant_id IN (
      SELECT id FROM public.restaurants WHERE owner_id = v_uid
    );
  END IF;

  -- 2. Đóng cửa & hủy phê duyệt các quán thuộc tài khoản này
  UPDATE public.restaurants
  SET is_open = false,
      is_approved = false
  WHERE owner_id = v_uid;

  -- 3. Vô hiệu hóa hồ sơ & giải phóng SĐT / email trên public.profiles
  UPDATE public.profiles
  SET is_active = false,
      phone = NULL,
      email = NULL,
      updated_at = now()
  WHERE id = v_uid;

  -- 4. Thu hồi toàn bộ phiên đăng nhập, refresh token & identity liên kết
  DELETE FROM auth.sessions WHERE user_id = v_uid;
  DELETE FROM auth.refresh_tokens WHERE user_id = v_uid::text;
  DELETE FROM auth.identities WHERE user_id = v_uid;

  -- 5. Thử xóa hẳn auth.users; nếu còn lịch sử đơn hàng ràng buộc khóa ngoại thì
  --    giải phóng hoàn toàn phone/email và dùng mốc banned_until hữu hạn (GoTrue scan an toàn)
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

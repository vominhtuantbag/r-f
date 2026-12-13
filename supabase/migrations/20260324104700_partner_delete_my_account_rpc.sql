-- =============================================================================
-- RPC cho Đối tác (Partner) tự xóa / vô hiệu hóa tài khoản an toàn
-- - Tắt toàn bộ quán và ưu đãi của quán thuộc sở hữu của tài khoản
-- - Vô hiệu hóa hồ sơ (profiles.is_active = false)
-- - Thu hồi toàn bộ phiên đăng nhập (auth.sessions / auth.refresh_tokens)
-- - Xóa tài khoản auth.users nếu không bị ràng buộc khóa ngoại lịch sử đơn;
--   nếu còn lịch sử đơn hàng (FK RESTRICT), đánh dấu banned_until = infinity
--   và deleted_at = now() để tài khoản không thể đăng nhập lại.
-- =============================================================================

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

  -- 3. Vô hiệu hóa hồ sơ đối tác
  UPDATE public.profiles
  SET is_active = false,
      updated_at = now()
  WHERE id = v_uid;

  -- 4. Thu hồi toàn bộ phiên đăng nhập & refresh token
  DELETE FROM auth.sessions WHERE user_id = v_uid;
  DELETE FROM auth.refresh_tokens WHERE user_id = v_uid::text;

  -- 5. Thử xóa hẳn auth.users; nếu có lịch sử đơn hàng ràng buộc khóa ngoại thì vô hiệu hóa vĩnh viễn
  BEGIN
    DELETE FROM auth.users WHERE id = v_uid;
    v_deleted := true;
  EXCEPTION
    WHEN foreign_key_violation THEN
      UPDATE auth.users
      SET banned_until = 'infinity'::timestamptz,
          deleted_at = now(),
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

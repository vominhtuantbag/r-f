-- Áp dụng mã giảm giá must list live store promos even before the Rider claims them,
-- and keep ineligible wallet vouchers visible with a Vietnamese reason.

CREATE OR REPLACE FUNCTION public.preview_vouchers_for_cart(
  p_restaurant_id uuid,
  p_subtotal_minor bigint
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_now timestamptz := timezone('utc', now());
  v_rows jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Phiên đăng nhập không hợp lệ.';
  END IF;

  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_rows
  FROM (
    SELECT
      uv.id AS user_voucher_id,
      d.code,
      d.title,
      d.funding_source,
      d.restaurant_id,
      r.name AS restaurant_name,
      d.settlement_type,
      d.discount_type,
      d.discount_value,
      d.min_order_minor,
      d.valid_to,
      uv.status,
      (b.discount_minor) AS discount_minor,
      (b.wallet_credit_minor) AS wallet_credit_minor,
      CASE
        WHEN uv.status = 'reserved' THEN false
        WHEN uv.status <> 'available' THEN false
        WHEN NOT public.store_voucher_still_live(d.id) THEN false
        WHEN d.restaurant_id IS NOT NULL AND d.restaurant_id <> p_restaurant_id THEN false
        WHEN p_subtotal_minor < d.min_order_minor THEN false
        WHEN d.applies_to NOT IN ('food', 'both') THEN false
        ELSE true
      END AS eligible,
      CASE
        WHEN uv.status = 'reserved' THEN 'Đang giữ chỗ cho đơn khác'
        WHEN uv.status = 'used' THEN 'Đã dùng'
        WHEN NOT d.is_active THEN 'Ưu đãi đã ngừng'
        WHEN d.funding_source = 'partner' AND NOT EXISTS (
          SELECT 1 FROM public.restaurant_discounts rd
          WHERE rd.voucher_definition_id = d.id AND rd.is_active
        ) THEN 'Quán đã gỡ ưu đãi này'
        WHEN d.valid_to < v_now OR d.valid_from > v_now THEN 'Hết hạn'
        WHEN d.restaurant_id IS NOT NULL AND d.restaurant_id <> p_restaurant_id
          THEN 'Chỉ áp dụng cho quán ' || COALESCE(r.name, 'khác')
        WHEN p_subtotal_minor < d.min_order_minor
          THEN 'Mua thêm ' || trim(to_char(GREATEST(d.min_order_minor - p_subtotal_minor, 0), 'FM999G999G999')) || ' đ để áp dụng'
        ELSE NULL
      END AS reason
    FROM public.user_vouchers uv
    JOIN public.voucher_definitions d ON d.id = uv.definition_id
    LEFT JOIN public.restaurants r ON r.id = d.restaurant_id
    CROSS JOIN LATERAL public.voucher_compute_benefit(d, GREATEST(p_subtotal_minor, 0)) b
    WHERE uv.user_id = v_uid
      AND uv.status IN ('available', 'reserved')
      AND (
        d.funding_source <> 'partner'
        OR public.store_voucher_still_live(d.id)
        OR uv.status = 'reserved'
      )

    UNION ALL

    SELECT
      NULL::uuid AS user_voucher_id,
      d.code,
      d.title,
      d.funding_source,
      d.restaurant_id,
      r.name AS restaurant_name,
      d.settlement_type,
      d.discount_type,
      d.discount_value,
      d.min_order_minor,
      d.valid_to,
      'available'::text AS status,
      (b.discount_minor) AS discount_minor,
      (b.wallet_credit_minor) AS wallet_credit_minor,
      CASE
        WHEN d.max_uses IS NOT NULL AND (
          SELECT count(*)
          FROM public.voucher_redemptions vr
          JOIN public.user_vouchers held ON held.id = vr.user_voucher_id
          WHERE held.definition_id = d.id
            AND vr.state IN ('reserved', 'used')
        ) >= d.max_uses THEN false
        WHEN (
          SELECT count(*)
          FROM public.user_vouchers used
          WHERE used.user_id = v_uid
            AND used.definition_id = d.id
            AND used.status = 'used'
        ) >= d.max_uses_per_user THEN false
        WHEN p_subtotal_minor < d.min_order_minor THEN false
        ELSE true
      END AS eligible,
      CASE
        WHEN d.max_uses IS NOT NULL AND (
          SELECT count(*)
          FROM public.voucher_redemptions vr
          JOIN public.user_vouchers held ON held.id = vr.user_voucher_id
          WHERE held.definition_id = d.id
            AND vr.state IN ('reserved', 'used')
        ) >= d.max_uses THEN 'Ưu đãi đã hết số lượng.'
        WHEN (
          SELECT count(*)
          FROM public.user_vouchers used
          WHERE used.user_id = v_uid
            AND used.definition_id = d.id
            AND used.status = 'used'
        ) >= d.max_uses_per_user THEN 'Bạn đã dùng hết số lần của ưu đãi này.'
        WHEN p_subtotal_minor < d.min_order_minor
          THEN 'Mua thêm ' || trim(to_char(GREATEST(d.min_order_minor - p_subtotal_minor, 0), 'FM999G999G999')) || ' đ để áp dụng'
        ELSE NULL
      END AS reason
    FROM public.voucher_definitions d
    JOIN public.restaurant_discounts rd ON rd.voucher_definition_id = d.id
    LEFT JOIN public.restaurants r ON r.id = d.restaurant_id
    CROSS JOIN LATERAL public.voucher_compute_benefit(d, GREATEST(p_subtotal_minor, 0)) b
    WHERE d.funding_source = 'partner'
      AND d.restaurant_id = p_restaurant_id
      AND d.is_active
      AND rd.is_active
      AND rd.starts_at <= v_now
      AND rd.expires_at > v_now
      AND d.valid_from <= v_now
      AND d.valid_to > v_now
      AND NOT EXISTS (
        SELECT 1
        FROM public.user_vouchers uv
        WHERE uv.user_id = v_uid
          AND uv.definition_id = d.id
          AND uv.status IN ('available', 'reserved')
      )
  ) t;

  RETURN COALESCE(v_rows, '[]'::jsonb);
END;
$$;

-- Saved store vouchers must follow the live promo.
-- A deleted or inactive restaurant_discounts row, or an inactive definition,
-- drops available copies out of Khả dụng. Reserved copies stay with the order.

CREATE OR REPLACE FUNCTION public.store_voucher_still_live(p_definition_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.voucher_definitions d
    WHERE d.id = p_definition_id
      AND d.is_active
      AND d.valid_from <= timezone('utc', now())
      AND d.valid_to > timezone('utc', now())
      AND (
        d.funding_source <> 'partner'
        OR EXISTS (
          SELECT 1
          FROM public.restaurant_discounts rd
          WHERE rd.voucher_definition_id = d.id
            AND rd.is_active
            AND rd.starts_at <= timezone('utc', now())
            AND rd.expires_at > timezone('utc', now())
        )
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.list_my_vouchers()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_rows jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Phiên đăng nhập không hợp lệ.';
  END IF;

  SELECT COALESCE(jsonb_agg(row_to_json(t) ORDER BY t.sort_rank, t.claimed_at DESC), '[]'::jsonb)
  INTO v_rows
  FROM (
    SELECT
      uv.id,
      uv.status,
      uv.claimed_at,
      d.code,
      d.title,
      d.funding_source,
      d.restaurant_id,
      r.name AS restaurant_name,
      d.settlement_type,
      d.discount_type,
      d.discount_value,
      d.max_discount_minor,
      d.min_order_minor,
      d.valid_to,
      d.is_active AS definition_active,
      public.store_voucher_still_live(d.id) AS still_live,
      CASE
        WHEN uv.status = 'reserved' THEN 'reserved'
        WHEN uv.status = 'used' THEN 'used'
        WHEN NOT public.store_voucher_still_live(d.id) THEN 'expired'
        WHEN uv.status = 'available' THEN 'available'
        ELSE uv.status
      END AS display_status,
      CASE
        WHEN uv.status IN ('used', 'reserved') OR public.store_voucher_still_live(d.id) THEN NULL
        WHEN NOT d.is_active OR (
          d.funding_source = 'partner' AND NOT EXISTS (
            SELECT 1 FROM public.restaurant_discounts rd
            WHERE rd.voucher_definition_id = d.id AND rd.is_active
          )
        ) THEN 'Quán đã gỡ ưu đãi'
        ELSE 'Hết hạn'
      END AS inactive_reason,
      CASE uv.status
        WHEN 'available' THEN 0
        WHEN 'reserved' THEN 1
        WHEN 'used' THEN 2
        ELSE 3
      END AS sort_rank
    FROM public.user_vouchers uv
    JOIN public.voucher_definitions d ON d.id = uv.definition_id
    LEFT JOIN public.restaurants r ON r.id = d.restaurant_id
    WHERE uv.user_id = v_uid
  ) t;

  RETURN COALESCE(v_rows, '[]'::jsonb);
END;
$$;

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
          THEN 'Mua thêm ' || trim(to_char(d.min_order_minor - p_subtotal_minor, 'FM999G999G999')) || 'đ để áp dụng'
        ELSE NULL
      END AS reason
    FROM public.user_vouchers uv
    JOIN public.voucher_definitions d ON d.id = uv.definition_id
    LEFT JOIN public.restaurants r ON r.id = d.restaurant_id
    CROSS JOIN LATERAL public.voucher_compute_benefit(d, GREATEST(p_subtotal_minor, 0)) b
    WHERE uv.user_id = v_uid
      AND uv.status IN ('available', 'reserved')
      AND public.store_voucher_still_live(d.id)
  ) t;

  RETURN COALESCE(v_rows, '[]'::jsonb);
END;
$$;

DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.voucher_definitions;
  EXCEPTION
    WHEN duplicate_object THEN NULL;
    WHEN undefined_object THEN NULL;
  END;
END $$;

-- Drop copies that are no longer backed by a live promo. Leave reserved rows on open orders.
UPDATE public.user_vouchers uv
SET status = 'expired', updated_at = timezone('utc', now())
WHERE uv.status = 'available'
  AND NOT public.store_voucher_still_live(uv.definition_id);

CREATE OR REPLACE FUNCTION public.trg_store_promo_deactivate_voucher()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.voucher_definition_id IS NOT NULL THEN
    UPDATE public.voucher_definitions
    SET is_active = false
    WHERE id = OLD.voucher_definition_id;

    UPDATE public.user_vouchers
    SET status = 'expired', updated_at = timezone('utc', now())
    WHERE definition_id = OLD.voucher_definition_id
      AND status = 'available';
  END IF;
  RETURN OLD;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_store_promo_sync_active()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.voucher_definition_id IS NULL
     OR NEW.is_active IS NOT DISTINCT FROM OLD.is_active THEN
    RETURN NEW;
  END IF;

  UPDATE public.voucher_definitions
  SET is_active = NEW.is_active
  WHERE id = NEW.voucher_definition_id;

  IF NEW.is_active THEN
    UPDATE public.user_vouchers uv
    SET status = 'available', updated_at = timezone('utc', now())
    WHERE uv.definition_id = NEW.voucher_definition_id
      AND uv.status = 'expired'
      AND public.store_voucher_still_live(uv.definition_id);
  ELSE
    UPDATE public.user_vouchers
    SET status = 'expired', updated_at = timezone('utc', now())
    WHERE definition_id = NEW.voucher_definition_id
      AND status = 'available';
  END IF;

  RETURN NEW;
END;
$$;

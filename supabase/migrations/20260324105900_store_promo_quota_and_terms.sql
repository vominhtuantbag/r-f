-- Store promos: dates already live on starts_at / expires_at.
-- Add quota, per-rider cap, terms, and link into voucher_definitions
-- so Cart reserve uses available -> reserved -> used / released.

ALTER TABLE public.restaurant_discounts
  ADD COLUMN IF NOT EXISTS total_quantity int CHECK (total_quantity IS NULL OR total_quantity > 0);

ALTER TABLE public.restaurant_discounts
  ADD COLUMN IF NOT EXISTS redeemed_count int NOT NULL DEFAULT 0 CHECK (redeemed_count >= 0);

ALTER TABLE public.restaurant_discounts
  ADD COLUMN IF NOT EXISTS reserved_count int NOT NULL DEFAULT 0 CHECK (reserved_count >= 0);

ALTER TABLE public.restaurant_discounts
  ADD COLUMN IF NOT EXISTS max_uses_per_rider int NOT NULL DEFAULT 1 CHECK (max_uses_per_rider > 0);

ALTER TABLE public.restaurant_discounts
  ADD COLUMN IF NOT EXISTS terms_description text;

ALTER TABLE public.restaurant_discounts
  ADD COLUMN IF NOT EXISTS voucher_code text;

ALTER TABLE public.restaurant_discounts
  ADD COLUMN IF NOT EXISTS voucher_definition_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'restaurant_discounts_voucher_definition_id_fkey'
  ) THEN
    ALTER TABLE public.restaurant_discounts
      ADD CONSTRAINT restaurant_discounts_voucher_definition_id_fkey
      FOREIGN KEY (voucher_definition_id) REFERENCES public.voucher_definitions (id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.partner_create_store_promo(
  p_title text,
  p_discount_type text,
  p_discount_value numeric,
  p_min_order_minor bigint,
  p_valid_from timestamptz,
  p_valid_to timestamptz,
  p_total_quantity int,
  p_max_uses_per_rider int,
  p_terms text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_rest uuid;
  v_code text;
  v_def uuid;
  v_row public.restaurant_discounts%rowtype;
  v_dtype text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Phiên đăng nhập không hợp lệ.';
  END IF;

  SELECT id INTO v_rest FROM public.restaurants WHERE owner_id = v_uid ORDER BY created_at DESC LIMIT 1;
  IF v_rest IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Bạn chưa có quán để tạo ưu đãi.');
  END IF;

  IF p_title IS NULL OR length(trim(p_title)) = 0 THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Vui lòng nhập tên ưu đãi.');
  END IF;
  IF p_terms IS NULL OR length(trim(p_terms)) < 8 THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Vui lòng nhập mô tả điều kiện áp dụng (ít nhất 8 ký tự).');
  END IF;
  IF p_valid_to <= p_valid_from THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Ngày hết hạn phải sau ngày áp dụng.');
  END IF;
  IF p_discount_value IS NULL OR p_discount_value <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Mức giảm phải lớn hơn 0.');
  END IF;
  IF COALESCE(p_max_uses_per_rider, 1) < 1 THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Số lần mỗi khách dùng phải từ 1 trở lên.');
  END IF;
  IF p_total_quantity IS NOT NULL AND p_total_quantity < 1 THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Tổng số lượng mã phải lớn hơn 0.');
  END IF;

  v_dtype := CASE WHEN p_discount_type = 'fixed' THEN 'fixed' ELSE 'percent' END;
  IF v_dtype = 'percent' AND p_discount_value > 80 THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Mức giảm theo phần trăm tối đa 80%.');
  END IF;

  v_code := 'QS' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  INSERT INTO public.voucher_definitions (
    code, title, funding_source, restaurant_id, settlement_type,
    discount_type, discount_value, min_order_minor, applies_to,
    valid_from, valid_to, max_uses, max_uses_per_user, is_active
  ) VALUES (
    v_code,
    trim(p_title),
    'partner',
    v_rest,
    'direct_discount',
    v_dtype,
    p_discount_value,
    GREATEST(0, COALESCE(p_min_order_minor, 0)),
    'food',
    p_valid_from,
    p_valid_to,
    p_total_quantity,
    GREATEST(1, COALESCE(p_max_uses_per_rider, 1)),
    true
  )
  RETURNING id INTO v_def;

  INSERT INTO public.restaurant_discounts (
    restaurant_id, title, discount_type, discount_value, min_order_minor,
    starts_at, expires_at, is_active,
    total_quantity, max_uses_per_rider, terms_description,
    voucher_code, voucher_definition_id
  ) VALUES (
    v_rest,
    trim(p_title),
    CASE WHEN p_discount_type = 'fixed' THEN 'fixed'::public.promo_discount_type ELSE 'percentage'::public.promo_discount_type END,
    p_discount_value,
    GREATEST(0, COALESCE(p_min_order_minor, 0)),
    p_valid_from,
    p_valid_to,
    true,
    p_total_quantity,
    GREATEST(1, COALESCE(p_max_uses_per_rider, 1)),
    trim(p_terms),
    v_code,
    v_def
  )
  RETURNING * INTO v_row;

  RETURN jsonb_build_object('ok', true, 'id', v_row.id, 'code', v_code);
END;
$$;

REVOKE ALL ON FUNCTION public.partner_create_store_promo(text, text, numeric, bigint, timestamptz, timestamptz, int, int, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.partner_create_store_promo(text, text, numeric, bigint, timestamptz, timestamptz, int, int, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.list_store_promos_for_rider(p_restaurant_id uuid)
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
  SELECT COALESCE(jsonb_agg(row_to_json(t) ORDER BY t.starts_at DESC), '[]'::jsonb)
  INTO v_rows
  FROM (
    SELECT
      d.id,
      d.title,
      d.discount_type,
      d.discount_value,
      d.min_order_minor,
      d.starts_at,
      d.expires_at,
      d.total_quantity,
      d.redeemed_count,
      d.reserved_count,
      CASE
        WHEN d.total_quantity IS NULL THEN NULL
        ELSE GREATEST(0, d.total_quantity - d.redeemed_count - d.reserved_count)
      END AS remaining_quantity,
      d.max_uses_per_rider,
      d.terms_description,
      d.voucher_code,
      d.voucher_definition_id,
      GREATEST(
        0,
        d.max_uses_per_rider - COALESCE((
          SELECT count(*)::int
          FROM public.user_vouchers uv
          WHERE uv.user_id = v_uid
            AND uv.definition_id = d.voucher_definition_id
            AND uv.status IN ('used', 'reserved')
        ), 0)
      ) AS remaining_for_rider
    FROM public.restaurant_discounts d
    WHERE d.restaurant_id = p_restaurant_id
      AND d.is_active
      AND d.starts_at <= timezone('utc', now())
      AND d.expires_at > timezone('utc', now())
  ) t;

  RETURN COALESCE(v_rows, '[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.list_store_promos_for_rider(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_store_promos_for_rider(uuid) TO authenticated, anon;

-- Enforce global quota + per-rider used cap at reserve time
CREATE OR REPLACE FUNCTION public.reserve_order_voucher(
  p_order_id uuid,
  p_user_voucher_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_order public.food_orders%rowtype;
  v_uv public.user_vouchers%rowtype;
  v_def public.voucher_definitions%rowtype;
  v_now timestamptz := timezone('utc', now());
  v_disc bigint;
  v_credit bigint;
  v_held int;
  v_used_by_rider int;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Phiên đăng nhập không hợp lệ.';
  END IF;

  SELECT * INTO v_order FROM public.food_orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND OR v_order.rider_id <> v_uid THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Không tìm thấy đơn để áp dụng voucher.');
  END IF;

  SELECT * INTO v_uv FROM public.user_vouchers WHERE id = p_user_voucher_id FOR UPDATE;
  IF NOT FOUND OR v_uv.user_id <> v_uid THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Voucher không thuộc về bạn.');
  END IF;

  IF v_uv.status = 'reserved' THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Voucher đang giữ chỗ cho đơn khác.');
  END IF;
  IF v_uv.status <> 'available' THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Voucher không còn khả dụng.');
  END IF;

  SELECT * INTO v_def FROM public.voucher_definitions WHERE id = v_uv.definition_id FOR UPDATE;
  IF NOT FOUND OR NOT v_def.is_active OR v_now > v_def.valid_to OR v_now < v_def.valid_from THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Voucher đã hết hạn.');
  END IF;
  IF v_def.restaurant_id IS NOT NULL AND v_def.restaurant_id <> v_order.restaurant_id THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Voucher chỉ áp dụng cho quán khác.');
  END IF;
  IF v_order.subtotal_minor < v_def.min_order_minor THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Đơn chưa đạt giá trị tối thiểu của voucher.');
  END IF;

  SELECT count(*)::int INTO v_used_by_rider
  FROM public.user_vouchers uv
  WHERE uv.user_id = v_uid
    AND uv.definition_id = v_def.id
    AND uv.status = 'used';
  IF v_used_by_rider >= v_def.max_uses_per_user THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Bạn đã dùng hết số lần của ưu đãi này.');
  END IF;

  IF v_def.max_uses IS NOT NULL THEN
    SELECT count(*)::int INTO v_held
    FROM public.voucher_redemptions vr
    JOIN public.user_vouchers uv ON uv.id = vr.user_voucher_id
    WHERE uv.definition_id = v_def.id
      AND vr.state IN ('reserved', 'used');
    IF v_held >= v_def.max_uses THEN
      RETURN jsonb_build_object('ok', false, 'message', 'Ưu đãi đã hết số lượng.');
    END IF;
  END IF;

  SELECT discount_minor, wallet_credit_minor INTO v_disc, v_credit
  FROM public.voucher_compute_benefit(v_def, v_order.subtotal_minor);

  UPDATE public.user_vouchers
  SET status = 'reserved', reserved_order_id = p_order_id, updated_at = v_now
  WHERE id = v_uv.id;

  UPDATE public.food_orders
  SET
    user_voucher_id = v_uv.id,
    voucher_discount_minor = COALESCE(v_disc, 0),
    voucher_wallet_credit_minor = COALESCE(v_credit, 0),
    voucher_funding_source = v_def.funding_source,
    discount_minor = GREATEST(discount_minor, COALESCE(v_disc, 0)),
    total_minor = GREATEST(0, subtotal_minor - GREATEST(discount_minor, COALESCE(v_disc, 0)) + delivery_fee_minor),
    updated_at = v_now
  WHERE id = p_order_id;

  INSERT INTO public.voucher_redemptions (
    user_voucher_id, order_id, state, discount_minor, wallet_credit_minor, funding_source
  ) VALUES (
    v_uv.id, p_order_id, 'reserved', COALESCE(v_disc, 0), COALESCE(v_credit, 0), v_def.funding_source
  );

  UPDATE public.restaurant_discounts
  SET reserved_count = reserved_count + 1, updated_at = v_now
  WHERE voucher_definition_id = v_def.id;

  RETURN jsonb_build_object(
    'ok', true,
    'discount_minor', COALESCE(v_disc, 0),
    'wallet_credit_minor', COALESCE(v_credit, 0),
    'funding_source', v_def.funding_source
  );
END;
$$;

-- Count a redemption against the store promo only when the order is Hoàn thành
CREATE OR REPLACE FUNCTION public.trg_food_order_voucher_lifecycle()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uv public.user_vouchers%rowtype;
  v_def public.voucher_definitions%rowtype;
  v_now timestamptz := timezone('utc', now());
BEGIN
  IF NEW.user_voucher_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF NEW.status = 'delivered' THEN
    UPDATE public.user_vouchers
    SET status = 'used', used_order_id = NEW.id, reserved_order_id = NULL, updated_at = v_now
    WHERE id = NEW.user_voucher_id AND status = 'reserved'
    RETURNING * INTO v_uv;

    UPDATE public.voucher_redemptions
    SET state = 'used', updated_at = v_now
    WHERE order_id = NEW.id AND state = 'reserved';

    IF v_uv.id IS NOT NULL THEN
      UPDATE public.restaurant_discounts
      SET
        redeemed_count = redeemed_count + 1,
        reserved_count = GREATEST(0, reserved_count - 1),
        updated_at = v_now
      WHERE voucher_definition_id = v_uv.definition_id;
    END IF;

    IF COALESCE(NEW.voucher_wallet_credit_minor, 0) > 0 THEN
      INSERT INTO public.wallet_transactions (
        user_id, tx_type, amount_minor, currency_code, reason, reference_type, reference_id
      ) VALUES (
        NEW.rider_id, 'credit', NEW.voucher_wallet_credit_minor, 'VND',
        'Hoàn tiền voucher vào Ví Hỏa Tiễn', 'food_order', NEW.id
      );
    END IF;
  ELSIF NEW.status IN ('cancelled', 'refunded') THEN
    SELECT * INTO v_uv FROM public.user_vouchers WHERE id = NEW.user_voucher_id;
    IF FOUND AND v_uv.status = 'reserved' AND v_uv.reserved_order_id = NEW.id THEN
      SELECT * INTO v_def FROM public.voucher_definitions WHERE id = v_uv.definition_id;
      UPDATE public.user_vouchers
      SET
        status = CASE
          WHEN v_def.valid_to IS NOT NULL AND v_def.valid_to < v_now THEN 'expired'
          ELSE 'available'
        END,
        reserved_order_id = NULL,
        updated_at = v_now
      WHERE id = v_uv.id;

      UPDATE public.voucher_redemptions
      SET state = 'released', updated_at = v_now
      WHERE order_id = NEW.id AND state = 'reserved';

      UPDATE public.restaurant_discounts
      SET reserved_count = GREATEST(0, reserved_count - 1), updated_at = v_now
      WHERE voucher_definition_id = v_uv.definition_id;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- Saving a code must not burn the store quota. Quota is reserved + used redemptions.
-- If the rider already holds an available copy, return that row so the store page can apply it.
CREATE OR REPLACE FUNCTION public.claim_voucher(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_def public.voucher_definitions%rowtype;
  v_uv public.user_vouchers%rowtype;
  v_existing uuid;
  v_now timestamptz := timezone('utc', now());
  v_held int;
  v_used_by_rider int;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Phiên đăng nhập không hợp lệ.';
  END IF;

  SELECT * INTO v_def
  FROM public.voucher_definitions
  WHERE lower(code) = lower(trim(p_code))
    AND is_active
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Mã ưu đãi không tồn tại hoặc đã ngừng.');
  END IF;

  IF v_now < v_def.valid_from OR v_now > v_def.valid_to THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Mã ưu đãi đã hết hạn hoặc chưa đến ngày áp dụng.');
  END IF;

  IF v_def.max_uses IS NOT NULL THEN
    SELECT count(*)::int INTO v_held
    FROM public.voucher_redemptions vr
    JOIN public.user_vouchers uv ON uv.id = vr.user_voucher_id
    WHERE uv.definition_id = v_def.id
      AND vr.state IN ('reserved', 'used');
    IF v_held >= v_def.max_uses THEN
      RETURN jsonb_build_object('ok', false, 'message', 'Ưu đãi đã hết số lượng.');
    END IF;
  END IF;

  SELECT count(*)::int INTO v_used_by_rider
  FROM public.user_vouchers
  WHERE user_id = v_uid AND definition_id = v_def.id AND status = 'used';
  IF v_used_by_rider >= v_def.max_uses_per_user THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Bạn đã dùng hết số lần của ưu đãi này.');
  END IF;

  SELECT id INTO v_existing
  FROM public.user_vouchers
  WHERE user_id = v_uid
    AND definition_id = v_def.id
    AND status = 'available'
  LIMIT 1;
  IF v_existing IS NOT NULL THEN
    RETURN jsonb_build_object(
      'ok', true,
      'message', 'Mã đã có trong ví. Bạn có thể áp dụng cho đơn này.',
      'user_voucher_id', v_existing
    );
  END IF;

  IF (
    SELECT count(*) FROM public.user_vouchers
    WHERE user_id = v_uid AND definition_id = v_def.id AND status IN ('available', 'reserved', 'used')
  ) >= v_def.max_uses_per_user THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Bạn đã giữ chỗ hoặc dùng hết số lần của ưu đãi này.');
  END IF;

  INSERT INTO public.user_vouchers (user_id, definition_id, status)
  VALUES (v_uid, v_def.id, 'available')
  RETURNING * INTO v_uv;

  UPDATE public.voucher_definitions
  SET claimed_count = claimed_count + 1
  WHERE id = v_def.id;

  RETURN jsonb_build_object(
    'ok', true,
    'message', 'Đã lưu mã vào Ví Voucher.',
    'user_voucher_id', v_uv.id
  );
END;
$$;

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
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_store_promo_deactivate_voucher ON public.restaurant_discounts;
CREATE TRIGGER trg_store_promo_deactivate_voucher
  BEFORE DELETE ON public.restaurant_discounts
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_store_promo_deactivate_voucher();

CREATE OR REPLACE FUNCTION public.trg_store_promo_sync_active()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.voucher_definition_id IS NOT NULL
     AND NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    UPDATE public.voucher_definitions
    SET is_active = NEW.is_active
    WHERE id = NEW.voucher_definition_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_store_promo_sync_active ON public.restaurant_discounts;
CREATE TRIGGER trg_store_promo_sync_active
  AFTER UPDATE OF is_active ON public.restaurant_discounts
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_store_promo_sync_active();

-- =============================================================================
-- Voucher wallet: definitions, per-user state machine
-- available -> reserved (Đặt đơn) -> used (Hoàn thành) / released (hủy)
-- funding_source: admin (sàn chịu) | partner (quán chịu khi Hoàn thành)
-- settlement_type: direct_discount | wallet_credit
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.voucher_definitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL,
  title text NOT NULL,
  funding_source text NOT NULL CHECK (funding_source IN ('admin', 'partner')),
  restaurant_id uuid REFERENCES public.restaurants (id) ON DELETE CASCADE,
  settlement_type text NOT NULL CHECK (settlement_type IN ('direct_discount', 'wallet_credit')),
  discount_type text NOT NULL DEFAULT 'fixed' CHECK (discount_type IN ('fixed', 'percent')),
  discount_value numeric(12, 2) NOT NULL CHECK (discount_value > 0),
  max_discount_minor bigint CHECK (max_discount_minor IS NULL OR max_discount_minor >= 0),
  min_order_minor bigint NOT NULL DEFAULT 0 CHECK (min_order_minor >= 0),
  applies_to text NOT NULL DEFAULT 'food' CHECK (applies_to IN ('food', 'ride', 'both')),
  valid_from timestamptz NOT NULL DEFAULT timezone('utc', now()),
  valid_to timestamptz NOT NULL,
  max_uses int CHECK (max_uses IS NULL OR max_uses > 0),
  max_uses_per_user int NOT NULL DEFAULT 1 CHECK (max_uses_per_user > 0),
  claimed_count int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CHECK (valid_to > valid_from),
  CHECK (
    (funding_source = 'partner' AND restaurant_id IS NOT NULL)
    OR (funding_source = 'admin')
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_voucher_definitions_code
  ON public.voucher_definitions (lower(code));

CREATE TABLE IF NOT EXISTS public.user_vouchers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  definition_id uuid NOT NULL REFERENCES public.voucher_definitions (id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'available'
    CHECK (status IN ('available', 'reserved', 'used', 'released', 'expired')),
  reserved_order_id uuid REFERENCES public.food_orders (id) ON DELETE SET NULL,
  used_order_id uuid REFERENCES public.food_orders (id) ON DELETE SET NULL,
  claimed_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_user_vouchers_user
  ON public.user_vouchers (user_id, status, claimed_at DESC);

CREATE TABLE IF NOT EXISTS public.voucher_redemptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_voucher_id uuid NOT NULL REFERENCES public.user_vouchers (id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.food_orders (id) ON DELETE CASCADE,
  state text NOT NULL CHECK (state IN ('reserved', 'used', 'released')),
  discount_minor bigint NOT NULL DEFAULT 0,
  wallet_credit_minor bigint NOT NULL DEFAULT 0,
  funding_source text NOT NULL CHECK (funding_source IN ('admin', 'partner')),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_voucher_redemptions_order
  ON public.voucher_redemptions (order_id, state);

ALTER TABLE public.food_orders
  ADD COLUMN IF NOT EXISTS user_voucher_id uuid REFERENCES public.user_vouchers (id) ON DELETE SET NULL;
ALTER TABLE public.food_orders
  ADD COLUMN IF NOT EXISTS voucher_discount_minor bigint NOT NULL DEFAULT 0;
ALTER TABLE public.food_orders
  ADD COLUMN IF NOT EXISTS voucher_wallet_credit_minor bigint NOT NULL DEFAULT 0;
ALTER TABLE public.food_orders
  ADD COLUMN IF NOT EXISTS voucher_funding_source text;

DROP TRIGGER IF EXISTS trg_voucher_definitions_updated ON public.voucher_definitions;
CREATE TRIGGER trg_voucher_definitions_updated
  BEFORE UPDATE ON public.voucher_definitions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_user_vouchers_updated ON public.user_vouchers;
CREATE TRIGGER trg_user_vouchers_updated
  BEFORE UPDATE ON public.user_vouchers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.voucher_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_vouchers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voucher_redemptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS voucher_definitions_read ON public.voucher_definitions;
CREATE POLICY voucher_definitions_read ON public.voucher_definitions
  FOR SELECT USING (is_active OR public.is_staff());

DROP POLICY IF EXISTS user_vouchers_own ON public.user_vouchers;
CREATE POLICY user_vouchers_own ON public.user_vouchers
  FOR SELECT USING (user_id = auth.uid() OR public.is_staff());

DROP POLICY IF EXISTS voucher_redemptions_own ON public.voucher_redemptions;
CREATE POLICY voucher_redemptions_own ON public.voucher_redemptions
  FOR SELECT USING (
    public.is_staff()
    OR EXISTS (
      SELECT 1 FROM public.user_vouchers uv
      WHERE uv.id = user_voucher_id AND uv.user_id = auth.uid()
    )
  );

DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.user_vouchers;
  EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL;
  END;
END $$;

-- Compute discount for a definition against a subtotal
CREATE OR REPLACE FUNCTION public.voucher_compute_benefit(
  p_def public.voucher_definitions,
  p_subtotal bigint
)
RETURNS TABLE (discount_minor bigint, wallet_credit_minor bigint)
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_amount bigint := 0;
BEGIN
  IF p_def.discount_type = 'percent' THEN
    v_amount := GREATEST(0, ROUND(p_subtotal * p_def.discount_value / 100.0)::bigint);
    IF p_def.max_discount_minor IS NOT NULL AND p_def.max_discount_minor > 0 THEN
      v_amount := LEAST(v_amount, p_def.max_discount_minor);
    END IF;
  ELSE
    v_amount := LEAST(p_subtotal, GREATEST(0, ROUND(p_def.discount_value)::bigint));
  END IF;

  IF p_def.settlement_type = 'wallet_credit' THEN
    discount_minor := 0;
    wallet_credit_minor := v_amount;
  ELSE
    discount_minor := v_amount;
    wallet_credit_minor := 0;
  END IF;
  RETURN NEXT;
END;
$$;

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
  v_now timestamptz := timezone('utc', now());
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

  IF v_def.max_uses IS NOT NULL AND v_def.claimed_count >= v_def.max_uses THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Mã ưu đãi đã hết lượt.');
  END IF;

  IF (
    SELECT count(*) FROM public.user_vouchers
    WHERE user_id = v_uid AND definition_id = v_def.id
  ) >= v_def.max_uses_per_user THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Bạn đã lưu mã này rồi.');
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

REVOKE ALL ON FUNCTION public.claim_voucher(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_voucher(text) TO authenticated;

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
      CASE
        WHEN uv.status = 'available' AND d.valid_to < timezone('utc', now()) THEN 'expired'
        WHEN uv.status = 'available' THEN 'available'
        ELSE uv.status
      END AS display_status,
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

REVOKE ALL ON FUNCTION public.list_my_vouchers() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_my_vouchers() TO authenticated;

-- Preview against a cart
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
        WHEN d.valid_to < v_now OR d.valid_from > v_now OR NOT d.is_active THEN false
        WHEN d.restaurant_id IS NOT NULL AND d.restaurant_id <> p_restaurant_id THEN false
        WHEN p_subtotal_minor < d.min_order_minor THEN false
        WHEN d.applies_to NOT IN ('food', 'both') THEN false
        ELSE true
      END AS eligible,
      CASE
        WHEN uv.status = 'reserved' THEN 'Đang giữ chỗ cho đơn khác'
        WHEN uv.status = 'used' THEN 'Đã dùng'
        WHEN d.valid_to < v_now THEN 'Hết hạn'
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
  ) t;

  RETURN COALESCE(v_rows, '[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.preview_vouchers_for_cart(uuid, bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.preview_vouchers_for_cart(uuid, bigint) TO authenticated;

-- Atomic reserve when Đặt đơn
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

  RETURN jsonb_build_object(
    'ok', true,
    'discount_minor', COALESCE(v_disc, 0),
    'wallet_credit_minor', COALESCE(v_credit, 0),
    'funding_source', v_def.funding_source
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_order_voucher(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reserve_order_voucher(uuid, uuid) TO authenticated;

-- Lifecycle on order status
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

    IF COALESCE(NEW.voucher_wallet_credit_minor, 0) > 0 THEN
      INSERT INTO public.wallet_transactions (
        user_id, tx_type, amount_minor, currency_code, reason, reference_type, reference_id
      ) VALUES (
        NEW.rider_id,
        'credit',
        NEW.voucher_wallet_credit_minor,
        'VND',
        'Hoàn tiền voucher vào Ví Hỏa Tiễn',
        'food_order',
        NEW.id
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
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_food_orders_voucher_lifecycle ON public.food_orders;
CREATE TRIGGER trg_food_orders_voucher_lifecycle
  AFTER UPDATE OF status ON public.food_orders
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_food_order_voucher_lifecycle();

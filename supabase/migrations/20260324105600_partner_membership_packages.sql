-- =============================================================================
-- Partner Gói hội viên: Cơ bản 50k / Tiêu chuẩn 100k / Cao cấp 150k
-- Registration → Chờ duyệt → Admin Duyệt → active + vouchers + Rider Gợi ý rank
-- =============================================================================

-- 1) Normalize tier: vip_pro → cao_cap
ALTER TABLE public.restaurants
  DROP CONSTRAINT IF EXISTS restaurants_partner_plan_tier_check;

UPDATE public.restaurants
SET partner_plan_tier = 'cao_cap'
WHERE partner_plan_tier = 'vip_pro';

ALTER TABLE public.restaurants
  ALTER COLUMN partner_plan_tier SET DEFAULT 'mac_dinh';

ALTER TABLE public.restaurants
  ADD CONSTRAINT restaurants_partner_plan_tier_check
  CHECK (partner_plan_tier IN ('mac_dinh', 'co_ban', 'tieu_chuan', 'cao_cap'));

ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS partner_plan_status text NOT NULL DEFAULT 'mac_dinh';

ALTER TABLE public.restaurants
  DROP CONSTRAINT IF EXISTS restaurants_partner_plan_status_check;

ALTER TABLE public.restaurants
  ADD CONSTRAINT restaurants_partner_plan_status_check
  CHECK (partner_plan_status IN (
    'mac_dinh', 'pending_approval', 'active', 'expired', 'rejected'
  ));

ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS partner_plan_registered_at timestamptz;

ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS partner_plan_expires_at timestamptz;

ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS partner_plan_voucher_minor bigint NOT NULL DEFAULT 0;

-- Sync status from existing tiers
UPDATE public.restaurants
SET partner_plan_status = CASE
  WHEN partner_plan_tier IN ('co_ban', 'tieu_chuan', 'cao_cap') THEN 'active'
  ELSE 'mac_dinh'
END
WHERE partner_plan_status = 'mac_dinh'
  AND partner_plan_tier IN ('co_ban', 'tieu_chuan', 'cao_cap');

-- 2) Membership registration requests
CREATE TABLE IF NOT EXISTS public.partner_membership_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants (id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  requested_tier text NOT NULL CHECK (requested_tier IN ('co_ban', 'tieu_chuan', 'cao_cap')),
  price_minor bigint NOT NULL CHECK (price_minor > 0),
  voucher_minor bigint NOT NULL DEFAULT 0 CHECK (voucher_minor >= 0),
  status text NOT NULL DEFAULT 'pending_approval'
    CHECK (status IN ('pending_approval', 'approved', 'rejected', 'cancelled')),
  partner_note text,
  admin_note text,
  reviewed_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  starts_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_partner_membership_requests_status
  ON public.partner_membership_requests (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_partner_membership_requests_restaurant
  ON public.partner_membership_requests (restaurant_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_partner_membership_requests_updated
  ON public.partner_membership_requests;
CREATE TRIGGER trg_partner_membership_requests_updated
  BEFORE UPDATE ON public.partner_membership_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.partner_membership_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS partner_membership_requests_select ON public.partner_membership_requests;
CREATE POLICY partner_membership_requests_select ON public.partner_membership_requests
  FOR SELECT USING (
    owner_id = auth.uid()
    OR public.is_staff()
  );

DROP POLICY IF EXISTS partner_membership_requests_insert ON public.partner_membership_requests;
CREATE POLICY partner_membership_requests_insert ON public.partner_membership_requests
  FOR INSERT WITH CHECK (
    owner_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = restaurant_id AND r.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS partner_membership_requests_staff_update ON public.partner_membership_requests;
CREATE POLICY partner_membership_requests_staff_update ON public.partner_membership_requests
  FOR UPDATE USING (public.is_staff()) WITH CHECK (public.is_staff());

DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.partner_membership_requests;
  EXCEPTION
    WHEN duplicate_object THEN NULL;
    WHEN undefined_object THEN NULL;
  END;
END $$;

-- 3) Package catalog helper
CREATE OR REPLACE FUNCTION public.partner_membership_package(p_tier text)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE p_tier
    WHEN 'co_ban' THEN jsonb_build_object(
      'tier', 'co_ban',
      'name', 'Gói Cơ bản',
      'price_minor', 50000,
      'voucher_minor', 50000,
      'rank', 3
    )
    WHEN 'tieu_chuan' THEN jsonb_build_object(
      'tier', 'tieu_chuan',
      'name', 'Gói Tiêu chuẩn',
      'price_minor', 100000,
      'voucher_minor', 100000,
      'rank', 2
    )
    WHEN 'cao_cap' THEN jsonb_build_object(
      'tier', 'cao_cap',
      'name', 'Gói Cao cấp',
      'price_minor', 150000,
      'voucher_minor', 150000,
      'rank', 1
    )
    ELSE jsonb_build_object(
      'tier', 'mac_dinh',
      'name', 'Mặc định',
      'price_minor', 0,
      'voucher_minor', 0,
      'rank', 99
    )
  END;
$$;

-- 4) Active paid plan check (Nhận đơn)
CREATE OR REPLACE FUNCTION public.restaurant_has_active_paid_plan(p_restaurant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.restaurants r
    WHERE r.id = p_restaurant_id
      AND r.partner_plan_tier IN ('co_ban', 'tieu_chuan', 'cao_cap')
      AND r.partner_plan_status = 'active'
      AND (r.partner_plan_expires_at IS NULL OR r.partner_plan_expires_at > timezone('utc', now()))
  );
$$;

REVOKE ALL ON FUNCTION public.restaurant_has_active_paid_plan(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.restaurant_has_active_paid_plan(uuid) TO authenticated;

-- 5) Partner requests membership
CREATE OR REPLACE FUNCTION public.partner_request_membership(p_tier text, p_note text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_rest public.restaurants%rowtype;
  v_pkg jsonb;
  v_req public.partner_membership_requests%rowtype;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Phiên đăng nhập không hợp lệ.';
  END IF;

  IF p_tier NOT IN ('co_ban', 'tieu_chuan', 'cao_cap') THEN
    RETURN jsonb_build_object('ok', false, 'code', 'bad_tier', 'message', 'Gói không hợp lệ.');
  END IF;

  SELECT * INTO v_rest
  FROM public.restaurants
  WHERE owner_id = v_uid
  ORDER BY created_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'no_restaurant', 'message', 'Bạn chưa có quán để đăng ký gói.');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.partner_membership_requests m
    WHERE m.restaurant_id = v_rest.id AND m.status = 'pending_approval'
  ) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'already_pending',
      'message', 'Bạn đã có yêu cầu đang chờ duyệt. Vui lòng đợi quản trị viên xử lý.'
    );
  END IF;

  v_pkg := public.partner_membership_package(p_tier);

  INSERT INTO public.partner_membership_requests (
    restaurant_id, owner_id, requested_tier, price_minor, voucher_minor, status, partner_note
  ) VALUES (
    v_rest.id,
    v_uid,
    p_tier,
    (v_pkg->>'price_minor')::bigint,
    (v_pkg->>'voucher_minor')::bigint,
    'pending_approval',
    NULLIF(trim(COALESCE(p_note, '')), '')
  )
  RETURNING * INTO v_req;

  UPDATE public.restaurants
  SET
    partner_plan_status = 'pending_approval',
    updated_at = timezone('utc', now())
  WHERE id = v_rest.id;

  RETURN jsonb_build_object(
    'ok', true,
    'message', 'Đã gửi yêu cầu đăng ký gói. Quản trị viên sẽ liên hệ và duyệt trong thời gian sớm nhất.',
    'request', row_to_json(v_req)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.partner_request_membership(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.partner_request_membership(text, text) TO authenticated;

-- 6) Issue membership voucher bundle (fixed discount = voucher total)
CREATE OR REPLACE FUNCTION public.issue_membership_voucher(
  p_restaurant_id uuid,
  p_voucher_minor bigint,
  p_tier text,
  p_expires_at timestamptz
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
  v_name text := COALESCE((public.partner_membership_package(p_tier)->>'name'), 'Gói hội viên');
BEGIN
  IF p_voucher_minor IS NULL OR p_voucher_minor <= 0 THEN
    RETURN NULL;
  END IF;

  -- Deactivate older membership vouchers for this restaurant
  UPDATE public.restaurant_discounts
  SET is_active = false, updated_at = timezone('utc', now())
  WHERE restaurant_id = p_restaurant_id
    AND title LIKE 'Ưu đãi gói hội viên%';

  INSERT INTO public.restaurant_discounts (
    restaurant_id,
    title,
    discount_type,
    discount_value,
    min_order_minor,
    max_discount_minor,
    starts_at,
    expires_at,
    is_active
  ) VALUES (
    p_restaurant_id,
    'Ưu đãi gói hội viên · ' || v_name || ' · ' || trim(to_char(p_voucher_minor, '999G999G999')) || 'đ',
    'fixed'::public.promo_discount_type,
    p_voucher_minor,
    0,
    p_voucher_minor,
    timezone('utc', now()),
    COALESCE(p_expires_at, timezone('utc', now()) + interval '30 days'),
    true
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

-- 7) Admin approve membership request
CREATE OR REPLACE FUNCTION public.admin_approve_membership(
  p_request_id uuid,
  p_days int DEFAULT 30,
  p_admin_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_req public.partner_membership_requests%rowtype;
  v_now timestamptz := timezone('utc', now());
  v_exp timestamptz;
  v_voucher uuid;
  v_days int := GREATEST(1, LEAST(COALESCE(p_days, 30), 366));
BEGIN
  IF v_uid IS NULL OR NOT public.is_staff() THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  SELECT * INTO v_req
  FROM public.partner_membership_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_found', 'message', 'Không tìm thấy yêu cầu.');
  END IF;

  IF v_req.status <> 'pending_approval' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'bad_status', 'message', 'Yêu cầu không còn chờ duyệt.');
  END IF;

  v_exp := v_now + make_interval(days => v_days);

  UPDATE public.partner_membership_requests
  SET
    status = 'approved',
    reviewed_by = v_uid,
    reviewed_at = v_now,
    admin_note = NULLIF(trim(COALESCE(p_admin_note, '')), ''),
    starts_at = v_now,
    expires_at = v_exp,
    updated_at = v_now
  WHERE id = p_request_id
  RETURNING * INTO v_req;

  UPDATE public.restaurants
  SET
    partner_plan_tier = v_req.requested_tier,
    partner_plan_status = 'active',
    partner_plan_registered_at = v_now,
    partner_plan_expires_at = v_exp,
    partner_plan_voucher_minor = v_req.voucher_minor,
    updated_at = v_now
  WHERE id = v_req.restaurant_id;

  v_voucher := public.issue_membership_voucher(
    v_req.restaurant_id,
    v_req.voucher_minor,
    v_req.requested_tier,
    v_exp
  );

  RETURN jsonb_build_object(
    'ok', true,
    'message', 'Đã duyệt gói hội viên.',
    'request', row_to_json(v_req),
    'voucher_id', v_voucher
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_approve_membership(uuid, int, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_approve_membership(uuid, int, text) TO authenticated;

-- 8) Admin reject
CREATE OR REPLACE FUNCTION public.admin_reject_membership(
  p_request_id uuid,
  p_admin_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_req public.partner_membership_requests%rowtype;
  v_now timestamptz := timezone('utc', now());
BEGIN
  IF v_uid IS NULL OR NOT public.is_staff() THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  SELECT * INTO v_req
  FROM public.partner_membership_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_found', 'message', 'Không tìm thấy yêu cầu.');
  END IF;

  UPDATE public.partner_membership_requests
  SET
    status = 'rejected',
    reviewed_by = v_uid,
    reviewed_at = v_now,
    admin_note = NULLIF(trim(COALESCE(p_admin_note, '')), ''),
    updated_at = v_now
  WHERE id = p_request_id
  RETURNING * INTO v_req;

  -- Revert restaurant pending → previous active or mac_dinh
  UPDATE public.restaurants r
  SET
    partner_plan_status = CASE
      WHEN r.partner_plan_tier IN ('co_ban', 'tieu_chuan', 'cao_cap')
           AND r.partner_plan_expires_at IS NOT NULL
           AND r.partner_plan_expires_at > v_now
        THEN 'active'
      WHEN r.partner_plan_tier IN ('co_ban', 'tieu_chuan', 'cao_cap')
        THEN 'expired'
      ELSE 'mac_dinh'
    END,
    updated_at = v_now
  WHERE r.id = v_req.restaurant_id
    AND r.partner_plan_status = 'pending_approval';

  RETURN jsonb_build_object('ok', true, 'request', row_to_json(v_req));
END;
$$;

REVOKE ALL ON FUNCTION public.admin_reject_membership(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_reject_membership(uuid, text) TO authenticated;

-- 9) Admin edit membership on restaurant
CREATE OR REPLACE FUNCTION public.admin_update_partner_membership(
  p_restaurant_id uuid,
  p_tier text,
  p_status text,
  p_registered_at timestamptz DEFAULT NULL,
  p_expires_at timestamptz DEFAULT NULL,
  p_reissue_voucher boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_now timestamptz := timezone('utc', now());
  v_rest public.restaurants%rowtype;
  v_pkg jsonb;
  v_voucher uuid;
BEGIN
  IF v_uid IS NULL OR NOT public.is_staff() THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  IF p_tier NOT IN ('mac_dinh', 'co_ban', 'tieu_chuan', 'cao_cap') THEN
    RETURN jsonb_build_object('ok', false, 'code', 'bad_tier', 'message', 'Gói không hợp lệ.');
  END IF;

  IF p_status NOT IN ('mac_dinh', 'pending_approval', 'active', 'expired', 'rejected') THEN
    RETURN jsonb_build_object('ok', false, 'code', 'bad_status', 'message', 'Trạng thái không hợp lệ.');
  END IF;

  v_pkg := public.partner_membership_package(p_tier);

  UPDATE public.restaurants
  SET
    partner_plan_tier = p_tier,
    partner_plan_status = p_status,
    partner_plan_registered_at = COALESCE(p_registered_at, partner_plan_registered_at, v_now),
    partner_plan_expires_at = p_expires_at,
    partner_plan_voucher_minor = CASE
      WHEN p_tier = 'mac_dinh' THEN 0
      ELSE COALESCE((v_pkg->>'voucher_minor')::bigint, partner_plan_voucher_minor)
    END,
    updated_at = v_now
  WHERE id = p_restaurant_id
  RETURNING * INTO v_rest;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_found', 'message', 'Không tìm thấy quán.');
  END IF;

  IF p_reissue_voucher AND p_tier IN ('co_ban', 'tieu_chuan', 'cao_cap') AND p_status = 'active' THEN
    v_voucher := public.issue_membership_voucher(
      p_restaurant_id,
      (v_pkg->>'voucher_minor')::bigint,
      p_tier,
      COALESCE(p_expires_at, v_now + interval '30 days')
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'restaurant', row_to_json(v_rest),
    'voucher_id', v_voucher
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_partner_membership(uuid, text, text, timestamptz, timestamptz, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_update_partner_membership(uuid, text, text, timestamptz, timestamptz, boolean) TO authenticated;

-- 10) Expire memberships job
CREATE OR REPLACE FUNCTION public.job_expire_partner_memberships()
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count int := 0;
BEGIN
  UPDATE public.restaurants
  SET
    partner_plan_status = 'expired',
    partner_plan_tier = 'mac_dinh',
    updated_at = timezone('utc', now())
  WHERE partner_plan_status = 'active'
    AND partner_plan_expires_at IS NOT NULL
    AND partner_plan_expires_at <= timezone('utc', now());
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.job_expire_partner_memberships() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.job_expire_partner_memberships() TO authenticated;

-- 11) Enforce claim only for active paid plan
CREATE OR REPLACE FUNCTION public.partner_claim_food_order(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_order public.food_orders%rowtype;
  v_tier text;
  v_status text;
  v_expires timestamptz;
  v_now timestamptz := timezone('utc', now());
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Phiên đăng nhập không hợp lệ.';
  END IF;

  PERFORM public.job_auto_cancel_stale_food_orders();
  PERFORM public.job_expire_partner_memberships();

  SELECT * INTO v_order
  FROM public.food_orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_found', 'message', 'Không tìm thấy đơn hàng.');
  END IF;

  SELECT partner_plan_tier, partner_plan_status, partner_plan_expires_at
  INTO v_tier, v_status, v_expires
  FROM public.restaurants
  WHERE id = v_order.restaurant_id
    AND owner_id = v_uid;

  IF v_tier IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'forbidden', 'message', 'Bạn không phải chủ quán của đơn này.');
  END IF;

  IF v_tier = 'mac_dinh'
     OR v_status IS DISTINCT FROM 'active'
     OR (v_expires IS NOT NULL AND v_expires <= v_now)
  THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'tier_readonly',
      'message', 'Gói Mặc định / hết hạn chỉ xem đơn — đăng ký gói hội viên để nhận đơn.'
    );
  END IF;

  IF v_order.status <> 'pending'::public.food_order_status OR v_order.accepted_by IS NOT NULL OR v_order.driver_id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'already_taken',
      'message', 'Đơn đã được tài xế khác nhận'
    );
  END IF;

  IF v_now < (v_order.created_at + interval '2 minutes') THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'too_early',
      'message', 'Chưa đến 2 phút — vui lòng chờ tài xế nhận đơn trước.'
    );
  END IF;

  UPDATE public.food_orders
  SET
    accepted_by = 'partner',
    partner_accepted_at = v_now,
    status = 'preparing'::public.food_order_status,
    updated_at = v_now
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  RETURN jsonb_build_object('ok', true, 'order', row_to_json(v_order));
END;
$$;

REVOKE ALL ON FUNCTION public.partner_claim_food_order(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.partner_claim_food_order(uuid) TO authenticated;

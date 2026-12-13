-- =============================================================================
-- Food-order lifecycle A–E (Hỏa Tiễn)
-- - Driver eligibility: 0 open non-food rides, < 3 open food orders
-- - Atomic claim locks (driver / partner)
-- - Partner plan tiers (mac_dinh | co_ban | tieu_chuan | vip_pro)
-- - Timers: 2 phút (Partner Nhận đơn), 5 phút (Rider Hủy), 10 phút (tự hủy)
-- - Terminal: delivered (Hoàn thành) / cancelled (Đơn đã hủy)
-- =============================================================================

-- 1) Columns on restaurants / food_orders
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS partner_plan_tier text NOT NULL DEFAULT 'mac_dinh'
    CHECK (partner_plan_tier IN ('mac_dinh', 'co_ban', 'tieu_chuan', 'vip_pro'));

ALTER TABLE public.food_orders
  ADD COLUMN IF NOT EXISTS accepted_by text
    CHECK (accepted_by IS NULL OR accepted_by IN ('driver', 'partner')),
  ADD COLUMN IF NOT EXISTS partner_accepted_at timestamptz,
  ADD COLUMN IF NOT EXISTS driver_accepted_at timestamptz,
  ADD COLUMN IF NOT EXISTS ready_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancel_available_at timestamptz,
  ADD COLUMN IF NOT EXISTS auto_cancel_at timestamptz;

UPDATE public.food_orders
SET
  cancel_available_at = COALESCE(cancel_available_at, created_at + interval '5 minutes'),
  auto_cancel_at = COALESCE(auto_cancel_at, created_at + interval '10 minutes')
WHERE cancel_available_at IS NULL OR auto_cancel_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_food_orders_open_driver
  ON public.food_orders (driver_id, status)
  WHERE driver_id IS NOT NULL
    AND status NOT IN ('delivered', 'cancelled', 'refunded');

CREATE INDEX IF NOT EXISTS idx_food_orders_pending_claim
  ON public.food_orders (status, created_at)
  WHERE status IN ('pending', 'ready');

-- 2) Helper: open food statuses
CREATE OR REPLACE FUNCTION public.food_order_is_open(p_status public.food_order_status)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT p_status NOT IN (
    'delivered'::public.food_order_status,
    'cancelled'::public.food_order_status,
    'refunded'::public.food_order_status
  );
$$;

-- 3) Driver eligibility (0 open rides, < 3 open food)
CREATE OR REPLACE FUNCTION public.driver_food_eligibility(p_driver_id uuid DEFAULT auth.uid())
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_open_rides int := 0;
  v_open_food int := 0;
BEGIN
  IF p_driver_id IS NULL THEN
    RETURN jsonb_build_object('eligible', false, 'reason', 'not_authenticated');
  END IF;

  SELECT count(*)::int INTO v_open_rides
  FROM public.rides r
  WHERE r.driver_id = p_driver_id
    AND r.status IN (
      'searching'::public.ride_status,
      'bidding'::public.ride_status,
      'accepted'::public.ride_status,
      'driver_arrived'::public.ride_status,
      'in_progress'::public.ride_status
    );

  SELECT count(*)::int INTO v_open_food
  FROM public.food_orders o
  WHERE o.driver_id = p_driver_id
    AND public.food_order_is_open(o.status);

  RETURN jsonb_build_object(
    'eligible', (v_open_rides = 0 AND v_open_food < 3),
    'open_rides', v_open_rides,
    'open_food_orders', v_open_food,
    'max_food_orders', 3,
    'reason', CASE
      WHEN v_open_rides > 0 THEN 'Có chuyến xe đang mở — không nhận thêm đơn đồ ăn'
      WHEN v_open_food >= 3 THEN 'Đã đủ 3 đơn đồ ăn đang mở'
      ELSE null
    END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.driver_food_eligibility(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.driver_food_eligibility(uuid) TO authenticated;

-- 4) List claimable food orders for eligible drivers
CREATE OR REPLACE FUNCTION public.list_claimable_food_orders(p_limit int DEFAULT 20)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_elig jsonb;
  v_rows jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Phiên đăng nhập không hợp lệ.';
  END IF;

  -- Auto-cancel stale pending before listing
  PERFORM public.job_auto_cancel_stale_food_orders();

  v_elig := public.driver_food_eligibility(v_uid);
  IF NOT COALESCE((v_elig->>'eligible')::boolean, false) THEN
    RETURN jsonb_build_object('eligible', false, 'orders', '[]'::jsonb, 'eligibility', v_elig);
  END IF;

  SELECT COALESCE(jsonb_agg(row_to_json(t)::jsonb ORDER BY t.sort_ts), '[]'::jsonb)
  INTO v_rows
  FROM (
    SELECT
      o.id,
      o.code,
      o.status,
      o.restaurant_id,
      o.total_minor,
      o.delivery_fee_minor,
      o.delivery_address,
      o.created_at,
      o.accepted_by,
      o.ready_at,
      r.name AS restaurant_name,
      r.address AS restaurant_address,
      r.rating_avg AS restaurant_rating,
      r.eta_minutes AS restaurant_eta,
      (
        SELECT COALESCE(sum(i.quantity), 0)::int
        FROM public.food_order_items i
        WHERE i.order_id = o.id
      ) AS item_count,
      CASE
        WHEN o.status = 'ready' THEN 0
        ELSE 1
      END AS priority_bucket,
      o.created_at AS sort_ts
    FROM public.food_orders o
    JOIN public.restaurants r ON r.id = o.restaurant_id
    WHERE o.driver_id IS NULL
      AND (
        o.status = 'pending'::public.food_order_status
        OR o.status = 'ready'::public.food_order_status
      )
    ORDER BY priority_bucket ASC, o.created_at ASC
    LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 20), 50))
  ) t;

  RETURN jsonb_build_object(
    'eligible', true,
    'orders', COALESCE(v_rows, '[]'::jsonb),
    'eligibility', v_elig
  );
END;
$$;

REVOKE ALL ON FUNCTION public.list_claimable_food_orders(int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_claimable_food_orders(int) TO authenticated;

-- 5) Driver atomic claim
CREATE OR REPLACE FUNCTION public.driver_claim_food_order(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_elig jsonb;
  v_order public.food_orders%rowtype;
  v_now timestamptz := timezone('utc', now());
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Phiên đăng nhập không hợp lệ.';
  END IF;

  PERFORM public.job_auto_cancel_stale_food_orders();

  v_elig := public.driver_food_eligibility(v_uid);
  IF NOT COALESCE((v_elig->>'eligible')::boolean, false) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'not_eligible',
      'message', COALESCE(v_elig->>'reason', 'Bạn chưa đủ điều kiện nhận đơn đồ ăn.')
    );
  END IF;

  SELECT * INTO v_order
  FROM public.food_orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_found', 'message', 'Không tìm thấy đơn hàng.');
  END IF;

  IF v_order.status IN ('cancelled', 'refunded', 'delivered') THEN
    RETURN jsonb_build_object('ok', false, 'code', 'terminal', 'message', 'Đơn đã hủy hoặc đã hoàn thành.');
  END IF;

  IF v_order.driver_id IS NOT NULL AND v_order.driver_id <> v_uid THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'already_taken',
      'message', 'Đơn đã được tài xế khác nhận'
    );
  END IF;

  IF v_order.driver_id = v_uid THEN
    RETURN jsonb_build_object('ok', true, 'already', true, 'order', row_to_json(v_order));
  END IF;

  -- Claimable: pending (no acceptor) OR ready (partner finished, needs driver) OR accepted by partner without driver
  IF v_order.status = 'pending'::public.food_order_status THEN
    UPDATE public.food_orders
    SET
      driver_id = v_uid,
      accepted_by = 'driver',
      driver_accepted_at = v_now,
      status = 'accepted'::public.food_order_status,
      updated_at = v_now
    WHERE id = p_order_id
    RETURNING * INTO v_order;
  ELSIF v_order.status = 'ready'::public.food_order_status
     OR (v_order.status IN ('accepted', 'preparing') AND v_order.accepted_by = 'partner' AND v_order.driver_id IS NULL)
  THEN
    UPDATE public.food_orders
    SET
      driver_id = v_uid,
      driver_accepted_at = COALESCE(driver_accepted_at, v_now),
      status = CASE
        WHEN status = 'ready'::public.food_order_status THEN 'picked_up'::public.food_order_status
        ELSE status
      END,
      updated_at = v_now
    WHERE id = p_order_id
    RETURNING * INTO v_order;
  ELSE
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'not_claimable',
      'message', 'Đơn không còn ở trạng thái có thể nhận.'
    );
  END IF;

  RETURN jsonb_build_object('ok', true, 'order', row_to_json(v_order));
END;
$$;

REVOKE ALL ON FUNCTION public.driver_claim_food_order(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.driver_claim_food_order(uuid) TO authenticated;

-- 6) Partner claim (after 2 minutes, paid tiers only)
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
  v_now timestamptz := timezone('utc', now());
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Phiên đăng nhập không hợp lệ.';
  END IF;

  PERFORM public.job_auto_cancel_stale_food_orders();

  SELECT * INTO v_order
  FROM public.food_orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_found', 'message', 'Không tìm thấy đơn hàng.');
  END IF;

  SELECT partner_plan_tier INTO v_tier
  FROM public.restaurants
  WHERE id = v_order.restaurant_id
    AND owner_id = v_uid;

  IF v_tier IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'forbidden', 'message', 'Bạn không phải chủ quán của đơn này.');
  END IF;

  IF v_tier = 'mac_dinh' THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'tier_readonly',
      'message', 'Gói Mặc định chỉ xem đơn — nâng cấp gói để nhận đơn.'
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

-- 7) Partner marks ready (Đã xong)
CREATE OR REPLACE FUNCTION public.partner_mark_food_ready(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_order public.food_orders%rowtype;
  v_now timestamptz := timezone('utc', now());
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Phiên đăng nhập không hợp lệ.';
  END IF;

  SELECT * INTO v_order
  FROM public.food_orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_found', 'message', 'Không tìm thấy đơn hàng.');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.restaurants r
    WHERE r.id = v_order.restaurant_id AND r.owner_id = v_uid
  ) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'forbidden', 'message', 'Bạn không phải chủ quán của đơn này.');
  END IF;

  IF v_order.status NOT IN ('accepted', 'preparing') THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'bad_status',
      'message', 'Chỉ đánh dấu Đã xong khi đơn đang ở trạng thái Đã nhận / Đang chuẩn bị.'
    );
  END IF;

  UPDATE public.food_orders
  SET
    status = 'ready'::public.food_order_status,
    ready_at = v_now,
    updated_at = v_now
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  RETURN jsonb_build_object('ok', true, 'order', row_to_json(v_order));
END;
$$;

REVOKE ALL ON FUNCTION public.partner_mark_food_ready(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.partner_mark_food_ready(uuid) TO authenticated;

-- 8) Rider cancel (only if unassigned AND after 5 minutes)
CREATE OR REPLACE FUNCTION public.rider_cancel_food_order(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_order public.food_orders%rowtype;
  v_now timestamptz := timezone('utc', now());
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Phiên đăng nhập không hợp lệ.';
  END IF;

  SELECT * INTO v_order
  FROM public.food_orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND OR v_order.rider_id <> v_uid THEN
    RETURN jsonb_build_object('ok', false, 'code', 'forbidden', 'message', 'Không thể hủy đơn này.');
  END IF;

  IF v_order.status IN ('cancelled', 'refunded', 'delivered') THEN
    RETURN jsonb_build_object('ok', false, 'code', 'terminal', 'message', 'Đơn đã kết thúc.');
  END IF;

  -- Once any party accepted → Rider cannot cancel directly
  IF v_order.accepted_by IS NOT NULL OR v_order.driver_id IS NOT NULL
     OR v_order.status NOT IN ('pending') THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'locked',
      'message', 'Đơn đã được nhận — vui lòng liên hệ Quản lý nếu cần hủy.'
    );
  END IF;

  IF v_now < COALESCE(v_order.cancel_available_at, v_order.created_at + interval '5 minutes') THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'too_early',
      'message', 'Bạn chỉ có thể hủy đơn sau 5 phút nếu chưa có ai nhận.'
    );
  END IF;

  UPDATE public.food_orders
  SET status = 'cancelled'::public.food_order_status, updated_at = v_now
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  RETURN jsonb_build_object('ok', true, 'order', row_to_json(v_order));
END;
$$;

REVOKE ALL ON FUNCTION public.rider_cancel_food_order(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rider_cancel_food_order(uuid) TO authenticated;

-- 9) Driver complete delivery (Hoàn thành)
CREATE OR REPLACE FUNCTION public.driver_complete_food_order(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_order public.food_orders%rowtype;
  v_now timestamptz := timezone('utc', now());
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Phiên đăng nhập không hợp lệ.';
  END IF;

  SELECT * INTO v_order
  FROM public.food_orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND OR v_order.driver_id <> v_uid THEN
    RETURN jsonb_build_object('ok', false, 'code', 'forbidden', 'message', 'Bạn không phải tài xế của đơn này.');
  END IF;

  IF v_order.status IN ('cancelled', 'refunded', 'delivered') THEN
    RETURN jsonb_build_object('ok', false, 'code', 'terminal', 'message', 'Đơn đã kết thúc.');
  END IF;

  UPDATE public.food_orders
  SET status = 'delivered'::public.food_order_status, updated_at = v_now
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  RETURN jsonb_build_object('ok', true, 'order', row_to_json(v_order));
END;
$$;

REVOKE ALL ON FUNCTION public.driver_complete_food_order(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.driver_complete_food_order(uuid) TO authenticated;

-- 10) Auto-cancel unassigned after 10 minutes
CREATE OR REPLACE FUNCTION public.job_auto_cancel_stale_food_orders()
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count int := 0;
BEGIN
  WITH cancelled AS (
    UPDATE public.food_orders
    SET
      status = 'cancelled'::public.food_order_status,
      updated_at = timezone('utc', now())
    WHERE status = 'pending'::public.food_order_status
      AND accepted_by IS NULL
      AND driver_id IS NULL
      AND timezone('utc', now()) >= COALESCE(auto_cancel_at, created_at + interval '10 minutes')
    RETURNING id
  )
  SELECT count(*)::int INTO v_count FROM cancelled;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.job_auto_cancel_stale_food_orders() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.job_auto_cancel_stale_food_orders() TO authenticated;

-- 11) Trigger: stamp cancel windows on insert
CREATE OR REPLACE FUNCTION public.trg_food_order_stamp_timers()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.cancel_available_at := COALESCE(NEW.cancel_available_at, NEW.created_at + interval '5 minutes');
  NEW.auto_cancel_at := COALESCE(NEW.auto_cancel_at, NEW.created_at + interval '10 minutes');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_food_orders_stamp_timers ON public.food_orders;
CREATE TRIGGER trg_food_orders_stamp_timers
  BEFORE INSERT ON public.food_orders
  FOR EACH ROW EXECUTE FUNCTION public.trg_food_order_stamp_timers();

-- 12) Optional cron (ignore if pg_cron unavailable)
DO $$
BEGIN
  PERFORM cron.schedule(
    'auto_cancel_stale_food_orders',
    '* * * * *',
    'select public.job_auto_cancel_stale_food_orders()'
  );
EXCEPTION
  WHEN undefined_function OR undefined_table OR OTHERS THEN
    NULL;
END;
$$;

NOTIFY pgrst, 'reload schema';

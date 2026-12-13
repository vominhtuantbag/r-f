-- =============================================================================
-- Food delivery handoff after Partner «Đã xong»:
-- 1) Claim ready → assign driver, KEEP status ready (Đã lấy món riêng)
-- 2) Pickup RPC: ready → picked_up
-- 3) Complete RPC: only picked_up → delivered (Hoàn thành)
-- =============================================================================

-- Claim: do not auto-jump ready → picked_up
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
    -- Gán tài xế; giữ nguyên status (ready vẫn ready → nút Đã lấy món)
    UPDATE public.food_orders
    SET
      driver_id = v_uid,
      driver_accepted_at = COALESCE(driver_accepted_at, v_now),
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

-- Đã lấy món: ready → picked_up
CREATE OR REPLACE FUNCTION public.driver_pickup_food_order(p_order_id uuid)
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

  IF v_order.status <> 'ready'::public.food_order_status THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'bad_status',
      'message', CASE
        WHEN v_order.status IN ('accepted', 'preparing') THEN 'Quán chưa đánh dấu Đã xong món.'
        WHEN v_order.status = 'picked_up' THEN 'Bạn đã lấy món — hãy giao và bấm Hoàn thành.'
        ELSE 'Không thể đánh dấu Đã lấy món ở trạng thái hiện tại.'
      END
    );
  END IF;

  UPDATE public.food_orders
  SET status = 'picked_up'::public.food_order_status, updated_at = v_now
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  RETURN jsonb_build_object('ok', true, 'order', row_to_json(v_order));
END;
$$;

REVOKE ALL ON FUNCTION public.driver_pickup_food_order(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.driver_pickup_food_order(uuid) TO authenticated;

-- Hoàn thành: chỉ từ picked_up → delivered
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

  IF v_order.status <> 'picked_up'::public.food_order_status THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'bad_status',
      'message', CASE
        WHEN v_order.status = 'ready' THEN 'Hãy bấm Đã lấy món trước khi Hoàn thành.'
        ELSE 'Chỉ hoàn thành khi đang giao hàng (đã lấy món).'
      END
    );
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

-- List assigned open food orders for the signed-in driver (active delivery)
CREATE OR REPLACE FUNCTION public.list_my_active_food_orders(p_limit int DEFAULT 10)
RETURNS jsonb
LANGUAGE plpgsql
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
      o.ready_at,
      o.driver_accepted_at,
      r.name AS restaurant_name,
      r.address AS restaurant_address,
      (
        SELECT COALESCE(sum(i.quantity), 0)::int
        FROM public.food_order_items i
        WHERE i.order_id = o.id
      ) AS item_count,
      o.updated_at AS sort_ts
    FROM public.food_orders o
    JOIN public.restaurants r ON r.id = o.restaurant_id
    WHERE o.driver_id = v_uid
      AND o.status IN (
        'accepted'::public.food_order_status,
        'preparing'::public.food_order_status,
        'ready'::public.food_order_status,
        'picked_up'::public.food_order_status
      )
    ORDER BY o.updated_at DESC
    LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 10), 30))
  ) t;

  RETURN jsonb_build_object('orders', COALESCE(v_rows, '[]'::jsonb));
END;
$$;

REVOKE ALL ON FUNCTION public.list_my_active_food_orders(int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_my_active_food_orders(int) TO authenticated;

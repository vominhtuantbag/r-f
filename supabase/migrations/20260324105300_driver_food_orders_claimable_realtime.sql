-- =============================================================================
-- Drivers must SELECT unassigned claimable food_orders for Realtime postgres_changes
-- (mirrors rides_select allowing searching/bidding). Partner already sees via owner_id.
--
-- IMPORTANT: Do NOT subquery public.drivers inside this policy under RLS — that
-- cycles with drivers_read when it EXISTS-checks food_orders. Use SECURITY DEFINER
-- helper instead (see also 20260324105400 for DBs that already applied an older
-- recursive version of this policy).
-- =============================================================================

CREATE OR REPLACE FUNCTION public.is_approved_driver(p_uid uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.drivers d
    WHERE d.id = p_uid
      AND d.verification_status = 'approved'
  );
$$;

REVOKE ALL ON FUNCTION public.is_approved_driver(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_approved_driver(uuid) TO authenticated, anon;

DROP POLICY IF EXISTS food_orders_select ON public.food_orders;
CREATE POLICY food_orders_select ON public.food_orders FOR SELECT USING (
  rider_id = auth.uid()
  OR driver_id = auth.uid()
  OR public.is_staff()
  OR EXISTS (
    SELECT 1 FROM public.restaurants r
    WHERE r.id = restaurant_id AND r.owner_id = auth.uid()
  )
  -- Marketplace: approved drivers see pending/ready unassigned orders (Nhận đơn)
  OR (
    driver_id IS NULL
    AND status IN (
      'pending'::public.food_order_status,
      'ready'::public.food_order_status
    )
    AND public.is_approved_driver(auth.uid())
  )
);

-- Ensure food_orders stays in Realtime publication (idempotent)
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.food_orders;
  EXCEPTION
    WHEN duplicate_object THEN NULL;
    WHEN undefined_object THEN NULL;
  END;
END $$;

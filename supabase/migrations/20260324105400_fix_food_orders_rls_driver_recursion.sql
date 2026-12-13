-- =============================================================================
-- Fix: food_orders_select must NOT subquery public.drivers under RLS.
-- That forms a cycle with drivers_read (which can EXISTS-check food_orders in
-- CONSOLIDATED / expanded policies) → Postgres "infinite recursion detected
-- in policy". Driver onboarding then gets a null drivers row and the app
-- falsely routes to «Cập nhật hồ sơ» / «Yêu cầu phương tiện».
--
-- Use SECURITY DEFINER helper (bypasses RLS) — same pattern as is_staff().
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

COMMENT ON FUNCTION public.is_approved_driver(uuid) IS
  'RLS-safe check: auth user is an approved driver (bypasses drivers RLS).';

REVOKE ALL ON FUNCTION public.is_approved_driver(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_approved_driver(uuid) TO authenticated, anon;

-- Rider may see assigned driver during an active trip/order without RLS cycle
CREATE OR REPLACE FUNCTION public.driver_visible_to_rider(p_driver_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p_driver_id IS NOT NULL
    AND auth.uid() IS NOT NULL
    AND (
      EXISTS (
        SELECT 1 FROM public.rides r
        WHERE r.driver_id = p_driver_id
          AND r.rider_id = auth.uid()
          AND r.status IN (
            'accepted'::public.ride_status,
            'driver_arrived'::public.ride_status,
            'in_progress'::public.ride_status
          )
      )
      OR EXISTS (
        SELECT 1 FROM public.food_orders o
        WHERE o.driver_id = p_driver_id
          AND o.rider_id = auth.uid()
          AND o.status IN (
            'accepted'::public.food_order_status,
            'preparing'::public.food_order_status,
            'ready'::public.food_order_status,
            'picked_up'::public.food_order_status
          )
      )
    );
$$;

REVOKE ALL ON FUNCTION public.driver_visible_to_rider(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.driver_visible_to_rider(uuid) TO authenticated, anon;

-- food_orders: claimable marketplace via helper (no drivers table touch under RLS)
DROP POLICY IF EXISTS food_orders_select ON public.food_orders;
CREATE POLICY food_orders_select ON public.food_orders FOR SELECT USING (
  rider_id = auth.uid()
  OR driver_id = auth.uid()
  OR public.is_staff()
  OR EXISTS (
    SELECT 1 FROM public.restaurants r
    WHERE r.id = restaurant_id AND r.owner_id = auth.uid()
  )
  OR (
    driver_id IS NULL
    AND status IN (
      'pending'::public.food_order_status,
      'ready'::public.food_order_status
    )
    AND public.is_approved_driver(auth.uid())
  )
);

-- drivers_read: break any residual cycle with food_orders / rides
DROP POLICY IF EXISTS drivers_read ON public.drivers;
CREATE POLICY drivers_read ON public.drivers FOR SELECT USING (
  id = auth.uid()
  OR public.is_staff()
  OR public.driver_visible_to_rider(id)
);

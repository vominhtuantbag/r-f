-- =============================================================================
-- Ensure public.restaurant_discounts exists before membership voucher issuance.
-- Admin Duyệt gói hội viên calls issue_membership_voucher → INSERT into this table.
-- Idempotent: safe if 20260324104600 already applied; fixes DBs that only ran 056.
-- =============================================================================

-- promo_discount_type may already exist from earlier migrations
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'promo_discount_type' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.promo_discount_type AS ENUM ('percentage', 'fixed');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.restaurant_discounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants (id) ON DELETE CASCADE,
  menu_item_id uuid REFERENCES public.menu_items (id) ON DELETE CASCADE,
  title text NOT NULL,
  discount_type public.promo_discount_type NOT NULL DEFAULT 'percentage',
  discount_value numeric(12, 2) NOT NULL CHECK (discount_value > 0),
  min_order_minor bigint NOT NULL DEFAULT 0 CHECK (min_order_minor >= 0),
  max_discount_minor bigint CHECK (max_discount_minor IS NULL OR max_discount_minor >= 0),
  starts_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  expires_at timestamptz NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CHECK (expires_at > starts_at)
);

CREATE INDEX IF NOT EXISTS idx_restaurant_discounts_active
  ON public.restaurant_discounts (restaurant_id, is_active, expires_at DESC);

DROP TRIGGER IF EXISTS trg_restaurant_discounts_updated ON public.restaurant_discounts;
CREATE TRIGGER trg_restaurant_discounts_updated
  BEFORE UPDATE ON public.restaurant_discounts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.restaurant_discounts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS restaurant_discounts_public_select ON public.restaurant_discounts;
CREATE POLICY restaurant_discounts_public_select ON public.restaurant_discounts
  FOR SELECT USING (true);

DROP POLICY IF EXISTS restaurant_discounts_owner_write ON public.restaurant_discounts;
CREATE POLICY restaurant_discounts_owner_write ON public.restaurant_discounts
  FOR ALL
  USING (
    public.is_staff()
    OR EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = restaurant_id AND r.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    public.is_staff()
    OR EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = restaurant_id AND r.owner_id = auth.uid()
    )
  );

DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.restaurant_discounts;
  EXCEPTION
    WHEN duplicate_object THEN NULL;
    WHEN undefined_object THEN NULL;
  END;
END $$;

-- Harden voucher issuer (Vietnamese title, requires table)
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
  v_title text;
  v_exp timestamptz;
BEGIN
  IF p_voucher_minor IS NULL OR p_voucher_minor <= 0 THEN
    RETURN NULL;
  END IF;

  IF to_regclass('public.restaurant_discounts') IS NULL THEN
    RAISE EXCEPTION 'Bảng ưu đãi quán (restaurant_discounts) chưa được tạo. Vui lòng chạy migration.'
      USING ERRCODE = 'P0001';
  END IF;

  v_exp := COALESCE(p_expires_at, timezone('utc', now()) + interval '30 days');
  IF v_exp <= timezone('utc', now()) THEN
    v_exp := timezone('utc', now()) + interval '30 days';
  END IF;

  v_title :=
    'Ưu đãi gói hội viên · ' || v_name || ' · ' ||
    trim(to_char(p_voucher_minor, 'FM999G999G999')) || 'đ';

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
    v_title,
    'fixed'::public.promo_discount_type,
    p_voucher_minor,
    0,
    p_voucher_minor,
    timezone('utc', now()),
    v_exp,
    true
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.issue_membership_voucher(uuid, bigint, text, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.issue_membership_voucher(uuid, bigint, text, timestamptz) TO authenticated;

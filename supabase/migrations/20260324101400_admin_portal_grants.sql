-- Admin Management Portal (apps/admin) — staff grants & document review
-- Existing RLS already allows is_staff()/is_admin() to read/update rides, food_orders,
-- profiles, restaurants, promo_codes, vehicle_types. This migration adds the missing
-- pieces for KPI view access and driver document review from the portal.

-- KPI view: ensure authenticated staff can SELECT (underlying tables still RLS-gated
-- when the view runs with invoker rights).
grant select on public.v_market_kpis to authenticated, anon, service_role;

-- Prefer invoker so staff only see markets they can already read via RLS.
do $$
begin
  execute 'alter view public.v_market_kpis set (security_invoker = true)';
exception
  when others then
    -- Older Postgres / Supabase images may not support security_invoker
    raise notice 'v_market_kpis security_invoker skipped: %', sqlerrm;
end $$;

-- Driver document review (approve / reject from Admin → Tài xế)
alter table public.driver_documents enable row level security;

drop policy if exists driver_docs_select_own_or_staff on public.driver_documents;
create policy driver_docs_select_own_or_staff on public.driver_documents
  for select using (driver_id = auth.uid() or public.is_staff());

drop policy if exists driver_docs_insert_own on public.driver_documents;
create policy driver_docs_insert_own on public.driver_documents
  for insert with check (driver_id = auth.uid() or public.is_staff());

drop policy if exists driver_docs_update_staff on public.driver_documents;
create policy driver_docs_update_staff on public.driver_documents
  for update using (public.is_staff())
  with check (public.is_staff());

-- Helpful index for admin rider/driver search
create index if not exists idx_profiles_phone on public.profiles (phone);
create index if not exists idx_profiles_is_active on public.profiles (is_active);

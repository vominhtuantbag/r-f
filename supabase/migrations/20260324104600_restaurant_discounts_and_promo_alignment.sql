-- =============================================================================
-- Separate Partner Restaurant Discounts (`public.restaurant_discounts`)
-- from Admin Global Platform Promo Codes (`public.promo_codes`).
-- =============================================================================

create table if not exists public.restaurant_discounts (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  menu_item_id uuid references public.menu_items (id) on delete cascade,
  title text not null,
  discount_type public.promo_discount_type not null default 'percentage',
  discount_value numeric(12,2) not null check (discount_value > 0),
  min_order_minor bigint not null default 0 check (min_order_minor >= 0),
  max_discount_minor bigint check (max_discount_minor is null or max_discount_minor >= 0),
  starts_at timestamptz not null default timezone('utc', now()),
  expires_at timestamptz not null,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  check (expires_at > starts_at)
);

create index if not exists idx_restaurant_discounts_active
  on public.restaurant_discounts (restaurant_id, is_active, expires_at desc);

drop trigger if exists trg_restaurant_discounts_updated on public.restaurant_discounts;
create trigger trg_restaurant_discounts_updated
  before update on public.restaurant_discounts
  for each row execute function public.set_updated_at();

alter table public.restaurant_discounts enable row level security;

drop policy if exists restaurant_discounts_public_select on public.restaurant_discounts;
create policy restaurant_discounts_public_select on public.restaurant_discounts
  for select using (true);

drop policy if exists restaurant_discounts_owner_write on public.restaurant_discounts;
create policy restaurant_discounts_owner_write on public.restaurant_discounts
  for all
  using (
    public.is_staff()
    or exists (
      select 1 from public.restaurants r
      where r.id = restaurant_id and r.owner_id = auth.uid()
    )
  )
  with check (
    public.is_staff()
    or exists (
      select 1 from public.restaurants r
      where r.id = restaurant_id and r.owner_id = auth.uid()
    )
  );

-- Publish restaurant_discounts to Realtime for live Rider sync
do $$
begin
  begin
    alter publication supabase_realtime add table public.restaurant_discounts;
  exception
    when duplicate_object then null;
    when undefined_object then null;
  end;
end $$;

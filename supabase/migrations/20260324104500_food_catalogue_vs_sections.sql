-- =============================================================================
-- Strict separation between:
--   1) public.food_categories  — Admin-owned global Catalogue (Danh mục món)
--   2) public.menu_categories  — Restaurant-owned Menu Sections (Nhóm thực đơn)
--   3) public.menu_items       — Links to BOTH section (category_id) and
--                                global catalogue (catalogue_id)
-- =============================================================================

create table if not exists public.food_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text not null default '',
  image_url text,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_food_categories_active_sort
  on public.food_categories (is_active, sort_order, name);

drop trigger if exists trg_food_categories_updated on public.food_categories;
create trigger trg_food_categories_updated
  before update on public.food_categories
  for each row execute function public.set_updated_at();

alter table public.food_categories enable row level security;

drop policy if exists food_categories_public_select on public.food_categories;
create policy food_categories_public_select on public.food_categories
  for select using (true);

drop policy if exists food_categories_staff_write on public.food_categories;
create policy food_categories_staff_write on public.food_categories
  for all using (public.is_staff()) with check (public.is_staff());

-- Link dishes to global Admin Catalogue (separate from restaurant section category_id)
alter table public.menu_items
  add column if not exists catalogue_id uuid
    references public.food_categories (id) on delete set null;

create index if not exists idx_menu_items_catalogue
  on public.menu_items (catalogue_id)
  where catalogue_id is not null;

comment on column public.menu_items.category_id is
  'Nhóm thực đơn thuộc quán (public.menu_categories)';
comment on column public.menu_items.catalogue_id is
  'Danh mục món toàn hệ thống do Admin quản lý (public.food_categories)';

-- Ensure restaurant owners & staff can manage their own sections & menu items
drop policy if exists menu_cat_owner_write on public.menu_categories;
create policy menu_cat_owner_write on public.menu_categories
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

drop policy if exists menu_items_owner_write on public.menu_items;
create policy menu_items_owner_write on public.menu_items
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

-- Backfill any legacy global rows (restaurant_id IS NULL) from menu_categories -> food_categories
insert into public.food_categories (id, name, slug, sort_order, is_active)
select
  mc.id,
  mc.name,
  lower(regexp_replace(trim(mc.name), '[^a-zA-Z0-9]+', '-', 'g'))
    || '-' || left(mc.id::text, 6),
  mc.sort_order,
  true
from public.menu_categories mc
where mc.restaurant_id is null
on conflict (id) do nothing;

-- Publish food_categories + menu_categories + menu_items to Realtime
do $$
declare
  t text;
begin
  foreach t in array array['food_categories', 'menu_categories', 'menu_items']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception
      when duplicate_object then null;
      when undefined_object then null;
    end;
  end loop;
end $$;

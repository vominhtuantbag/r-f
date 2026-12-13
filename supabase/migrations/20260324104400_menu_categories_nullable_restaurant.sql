-- =============================================================================
-- Allow global/platform food categories in public.menu_categories
-- (restaurant_id nullable so admins can create categories with 0 restaurants)
-- =============================================================================

alter table public.menu_categories
  alter column restaurant_id drop not null;

comment on column public.menu_categories.restaurant_id is
  'NULL cho danh mục món toàn nền tảng (tạo từ Admin), hoặc UUID quán cụ thể';

-- Staff/admin write policy for menu_categories (create/edit/delete global categories)
drop policy if exists menu_cat_staff_write on public.menu_categories;
create policy menu_cat_staff_write on public.menu_categories
  for all using (public.is_staff()) with check (public.is_staff());

-- Publish menu_categories to Realtime for live sync with Thêm quán ăn
do $$
begin
  begin
    alter publication supabase_realtime add table public.menu_categories;
  exception
    when duplicate_object then null;
    when undefined_object then null;
  end;
end $$;

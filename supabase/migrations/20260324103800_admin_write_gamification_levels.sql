-- Admin CRUD for gamification_levels (badges already have admin_write_badges)

drop policy if exists admin_write_levels on public.gamification_levels;
create policy admin_write_levels on public.gamification_levels
  for all using (public.is_admin()) with check (public.is_admin());

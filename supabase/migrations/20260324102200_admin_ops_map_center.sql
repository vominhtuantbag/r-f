-- Map center from active market (not hardcoded HCMC).

create or replace function public.admin_ops_map_center()
returns table (
  lat double precision,
  lng double precision,
  market_id uuid,
  market_name text
)
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
begin
  if auth.uid() is null then
    raise exception 'Unauthorized';
  end if;
  if not public.is_staff() then
    raise exception 'Forbidden';
  end if;

  return query
  select
    st_y(m.center::geometry),
    st_x(m.center::geometry),
    m.id,
    m.name
  from public.markets m
  where m.is_active
  order by m.created_at asc
  limit 1;
end;
$$;

grant execute on function public.admin_ops_map_center() to authenticated;

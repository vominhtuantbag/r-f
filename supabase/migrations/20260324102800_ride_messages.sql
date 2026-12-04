-- In-trip Rider ↔ Driver chat (no AI)

create table if not exists public.ride_messages (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid not null references public.rides (id) on delete cascade,
  sender_id uuid not null references public.profiles (id),
  sender_role text not null check (sender_role in ('rider', 'driver', 'system')),
  body text not null check (char_length(trim(body)) > 0 and char_length(body) <= 2000),
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_ride_messages_ride_created
  on public.ride_messages (ride_id, created_at asc);

alter table public.ride_messages enable row level security;

-- Rider / Driver of the ride can read messages
drop policy if exists ride_messages_select on public.ride_messages;
create policy ride_messages_select on public.ride_messages
  for select using (
    exists (
      select 1 from public.rides r
      where r.id = ride_id
        and (r.rider_id = auth.uid() or r.driver_id = auth.uid())
    )
  );

-- Rider / Driver of the ride can insert as themselves
drop policy if exists ride_messages_insert on public.ride_messages;
create policy ride_messages_insert on public.ride_messages
  for insert with check (
    sender_id = auth.uid()
    and exists (
      select 1 from public.rides r
      where r.id = ride_id
        and (r.rider_id = auth.uid() or r.driver_id = auth.uid())
        and r.status in ('accepted', 'driver_arrived', 'in_progress')
    )
  );

-- Realtime publication
do $$
begin
  begin
    alter publication supabase_realtime add table public.ride_messages;
  exception
    when duplicate_object then null;
  end;
end $$;

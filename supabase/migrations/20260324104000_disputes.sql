-- Disputes / khiếu nại tranh chấp (Admin ops) — no AI
-- Columns mirror apps/admin Dispute interface + optional related ids.

create table if not exists public.disputes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  source text not null check (source in ('ride', 'food', 'ticket')),
  ref_code text not null,
  related_ride_id uuid references public.rides (id) on delete set null,
  related_food_order_id uuid references public.food_orders (id) on delete set null,
  related_ticket_id uuid references public.support_tickets (id) on delete set null,
  rider_id uuid references public.profiles (id) on delete set null,
  counterpart_id uuid references public.profiles (id) on delete set null,
  rider_name text not null default '',
  counterpart_name text not null default '',
  status text not null default 'open'
    check (status in ('open', 'in_progress', 'resolved')),
  reason text not null default '',
  note text not null default '',
  opened_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists disputes_status_idx
  on public.disputes (status, opened_at desc);

create index if not exists disputes_source_idx
  on public.disputes (source);

drop trigger if exists trg_disputes_updated on public.disputes;
create trigger trg_disputes_updated
  before update on public.disputes
  for each row execute function public.set_updated_at();

alter table public.disputes enable row level security;

drop policy if exists disputes_staff_select on public.disputes;
create policy disputes_staff_select on public.disputes
  for select using (public.is_staff());

drop policy if exists disputes_staff_insert on public.disputes;
create policy disputes_staff_insert on public.disputes
  for insert with check (public.is_staff());

drop policy if exists disputes_staff_update on public.disputes;
create policy disputes_staff_update on public.disputes
  for update using (public.is_staff()) with check (public.is_staff());

do $$
begin
  begin
    alter publication supabase_realtime add table public.disputes;
  exception
    when duplicate_object then null;
    when undefined_object then null;
  end;
end $$;

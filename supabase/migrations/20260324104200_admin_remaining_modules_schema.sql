-- =============================================================================
-- Admin remaining modules: reviews, campaigns, referrals, hourly slots,
-- restaurant withdrawals, food delivery types, audit logs, system health.
-- Idempotent. Does not alter existing ride/driver/wallet core tables beyond
-- adding new related tables + refreshing is_staff() for superadmin.
-- =============================================================================

-- Staff check must include superadmin (enum added in 20260324103500)
create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select role in ('superadmin', 'admin', 'support_agent')
      from public.profiles
      where id = auth.uid()
    ),
    false
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select role in ('superadmin', 'admin')
      from public.profiles
      where id = auth.uid()
    ),
    false
  );
$$;

-- -----------------------------------------------------------------------------
-- 1) Reviews / ratings
-- -----------------------------------------------------------------------------
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('driver', 'rider', 'restaurant')),
  stars int not null check (stars between 1 and 5),
  comment text,
  subject_name text not null default '',
  from_name text not null default '',
  ref_label text not null default '',
  ref_code text not null default '',
  ride_id uuid references public.rides (id) on delete set null,
  food_order_id uuid references public.food_orders (id) on delete set null,
  restaurant_id uuid references public.restaurants (id) on delete set null,
  subject_user_id uuid references public.profiles (id) on delete set null,
  from_user_id uuid references public.profiles (id) on delete set null,
  is_hidden boolean not null default false,
  rated_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_reviews_kind_rated on public.reviews (kind, rated_at desc);
create index if not exists idx_reviews_hidden on public.reviews (is_hidden) where is_hidden = false;
create index if not exists idx_reviews_ride on public.reviews (ride_id) where ride_id is not null;
create index if not exists idx_reviews_order on public.reviews (food_order_id) where food_order_id is not null;

drop trigger if exists trg_reviews_updated on public.reviews;
create trigger trg_reviews_updated
  before update on public.reviews
  for each row execute function public.set_updated_at();

alter table public.reviews enable row level security;

drop policy if exists reviews_staff_select on public.reviews;
create policy reviews_staff_select on public.reviews
  for select using (public.is_staff() or not is_hidden);

drop policy if exists reviews_staff_write on public.reviews;
create policy reviews_staff_write on public.reviews
  for all using (public.is_staff()) with check (public.is_staff());

-- -----------------------------------------------------------------------------
-- 2) Marketing campaigns
-- -----------------------------------------------------------------------------
create table if not exists public.marketing_campaigns (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  message text not null default '',
  audience text not null check (audience in ('all', 'riders', 'drivers', 'restaurants')),
  market_id uuid references public.markets (id) on delete set null,
  timing text not null check (timing in ('now', 'schedule')),
  frequency text,
  send_at timestamptz,
  custom_weekdays text[] not null default '{}',
  custom_dates date[] not null default '{}',
  estimated_recipients int not null default 0,
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'sent')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_marketing_campaigns_status on public.marketing_campaigns (status, send_at);

drop trigger if exists trg_marketing_campaigns_updated on public.marketing_campaigns;
create trigger trg_marketing_campaigns_updated
  before update on public.marketing_campaigns
  for each row execute function public.set_updated_at();

alter table public.marketing_campaigns enable row level security;

drop policy if exists marketing_campaigns_staff on public.marketing_campaigns;
create policy marketing_campaigns_staff on public.marketing_campaigns
  for all using (public.is_staff()) with check (public.is_staff());

-- -----------------------------------------------------------------------------
-- 3) Referral program
-- -----------------------------------------------------------------------------
create table if not exists public.referral_program_settings (
  id uuid primary key default gen_random_uuid(),
  enabled boolean not null default false,
  days_to_enter_code int not null default 30 check (days_to_enter_code >= 1),
  rewards jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default timezone('utc', now())
);

-- Ensure at least one settings row for Admin upserts
insert into public.referral_program_settings (enabled, days_to_enter_code, rewards)
select false, 30, '[]'::jsonb
where not exists (select 1 from public.referral_program_settings);

drop trigger if exists trg_referral_program_settings_updated on public.referral_program_settings;
create trigger trg_referral_program_settings_updated
  before update on public.referral_program_settings
  for each row execute function public.set_updated_at();

alter table public.referral_program_settings enable row level security;

drop policy if exists referral_settings_staff on public.referral_program_settings;
create policy referral_settings_staff on public.referral_program_settings
  for all using (public.is_staff()) with check (public.is_staff());

create table if not exists public.referral_records (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  inviter_user_id uuid references public.profiles (id) on delete set null,
  invitee_user_id uuid references public.profiles (id) on delete set null,
  inviter_name text,
  inviter_phone text,
  invitee_name text,
  invitee_phone text,
  reward_minor bigint not null default 0 check (reward_minor >= 0),
  currency_code char(3) not null default 'VND',
  status text not null default 'pending_first'
    check (status in ('rewarded', 'pending_first', 'expired')),
  market_id uuid references public.markets (id) on delete set null,
  market_name text,
  joined_at timestamptz default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_referral_records_status on public.referral_records (status, joined_at desc);
create index if not exists idx_referral_records_code on public.referral_records (code);

alter table public.referral_records enable row level security;

drop policy if exists referral_records_staff on public.referral_records;
create policy referral_records_staff on public.referral_records
  for all using (public.is_staff()) with check (public.is_staff());

drop policy if exists referral_records_own_read on public.referral_records;
create policy referral_records_own_read on public.referral_records
  for select using (
    inviter_user_id = auth.uid() or invitee_user_id = auth.uid() or public.is_staff()
  );

-- -----------------------------------------------------------------------------
-- 4) Hourly ride time slots
-- -----------------------------------------------------------------------------
create table if not exists public.hourly_ride_slots (
  id uuid primary key default gen_random_uuid(),
  market_id uuid not null references public.markets (id) on delete cascade,
  name text not null,
  start_time time not null,
  end_time time not null,
  days_of_week int[] not null default '{1,2,3,4,5,6,7}',
  base_fare_minor bigint not null default 0 check (base_fare_minor >= 0),
  capacity int check (capacity is null or capacity > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  check (end_time > start_time)
);

create index if not exists idx_hourly_ride_slots_market on public.hourly_ride_slots (market_id, is_active);

drop trigger if exists trg_hourly_ride_slots_updated on public.hourly_ride_slots;
create trigger trg_hourly_ride_slots_updated
  before update on public.hourly_ride_slots
  for each row execute function public.set_updated_at();

alter table public.hourly_ride_slots enable row level security;

drop policy if exists hourly_ride_slots_read on public.hourly_ride_slots;
create policy hourly_ride_slots_read on public.hourly_ride_slots
  for select using (is_active or public.is_staff());

drop policy if exists hourly_ride_slots_staff_write on public.hourly_ride_slots;
create policy hourly_ride_slots_staff_write on public.hourly_ride_slots
  for all using (public.is_staff()) with check (public.is_staff());

-- -----------------------------------------------------------------------------
-- 5) Restaurant withdrawals (parallel to driver withdrawal_requests)
-- -----------------------------------------------------------------------------
create table if not exists public.restaurant_withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  amount_minor bigint not null check (amount_minor > 0),
  currency_code char(3) not null default 'VND',
  status public.withdrawal_status not null default 'pending',
  payout_method text not null default 'bank',
  payout_details jsonb not null default '{}'::jsonb,
  review_note text,
  processed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_restaurant_withdrawals_status
  on public.restaurant_withdrawal_requests (status, created_at desc);
create index if not exists idx_restaurant_withdrawals_restaurant
  on public.restaurant_withdrawal_requests (restaurant_id);

alter table public.restaurant_withdrawal_requests enable row level security;

drop policy if exists restaurant_withdrawals_staff on public.restaurant_withdrawal_requests;
create policy restaurant_withdrawals_staff on public.restaurant_withdrawal_requests
  for all using (public.is_staff()) with check (public.is_staff());

drop policy if exists restaurant_withdrawals_owner_read on public.restaurant_withdrawal_requests;
create policy restaurant_withdrawals_owner_read on public.restaurant_withdrawal_requests
  for select using (
    public.is_staff()
    or exists (
      select 1 from public.restaurants r
      where r.id = restaurant_id and r.owner_id = auth.uid()
    )
  );

drop policy if exists restaurant_withdrawals_owner_insert on public.restaurant_withdrawal_requests;
create policy restaurant_withdrawals_owner_insert on public.restaurant_withdrawal_requests
  for insert with check (
    exists (
      select 1 from public.restaurants r
      where r.id = restaurant_id and r.owner_id = auth.uid()
    )
  );

-- -----------------------------------------------------------------------------
-- 6) Global food delivery types (+ config jsonb for pricing bands / regions)
-- -----------------------------------------------------------------------------
create table if not exists public.food_delivery_types (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text not null default '',
  is_active boolean not null default true,
  sort_order int not null default 0,
  image_url text,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_food_delivery_types_active
  on public.food_delivery_types (is_active, sort_order);

drop trigger if exists trg_food_delivery_types_updated on public.food_delivery_types;
create trigger trg_food_delivery_types_updated
  before update on public.food_delivery_types
  for each row execute function public.set_updated_at();

alter table public.food_delivery_types enable row level security;

drop policy if exists food_delivery_types_read on public.food_delivery_types;
create policy food_delivery_types_read on public.food_delivery_types
  for select using (is_active or public.is_staff());

drop policy if exists food_delivery_types_staff_write on public.food_delivery_types;
create policy food_delivery_types_staff_write on public.food_delivery_types
  for all using (public.is_staff()) with check (public.is_staff());

-- -----------------------------------------------------------------------------
-- 7) Audit logs + system health
-- -----------------------------------------------------------------------------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default timezone('utc', now()),
  actor_id uuid references public.profiles (id) on delete set null,
  admin_name text,
  summary text not null,
  event_key text not null default '',
  record_type text not null default '',
  record_id text not null default '',
  record_label text not null default '',
  record_path text,
  changes jsonb not null default '[]'::jsonb,
  request_meta text
);

create index if not exists idx_audit_logs_at on public.audit_logs (at desc);
create index if not exists idx_audit_logs_record on public.audit_logs (record_type, record_id);

alter table public.audit_logs enable row level security;

drop policy if exists audit_logs_staff_select on public.audit_logs;
create policy audit_logs_staff_select on public.audit_logs
  for select using (public.is_staff());

drop policy if exists audit_logs_staff_insert on public.audit_logs;
create policy audit_logs_staff_insert on public.audit_logs
  for insert with check (public.is_staff());

create table if not exists public.system_health_checks (
  id uuid primary key default gen_random_uuid(),
  component text not null,
  status text not null check (status in ('ok', 'degraded', 'down')),
  latency_ms int,
  details jsonb not null default '{}'::jsonb,
  checked_at timestamptz not null default timezone('utc', now()),
  notes text
);

create index if not exists idx_system_health_checked
  on public.system_health_checks (checked_at desc);
create index if not exists idx_system_health_component
  on public.system_health_checks (component, checked_at desc);

alter table public.system_health_checks enable row level security;

drop policy if exists system_health_staff on public.system_health_checks;
create policy system_health_staff on public.system_health_checks
  for all using (public.is_staff()) with check (public.is_staff());

-- Seed a few health rows so Admin System Health is not empty after migrate
insert into public.system_health_checks (component, status, latency_ms, notes)
select v.component, v.status, v.latency_ms, v.notes
from (
  values
    ('Supabase API', 'ok', 42, 'REST / Auth phản hồi bình thường'),
    ('Realtime', 'ok', 18, 'Kênh postgres_changes hoạt động'),
    ('Storage', 'ok', 55, 'Upload giấy tờ tài xế'),
    ('Cron jobs', 'ok', null, 'job_cancel_stale_rides / expire bids')
) as v(component, status, latency_ms, notes)
where not exists (select 1 from public.system_health_checks limit 1);

-- -----------------------------------------------------------------------------
-- Realtime publication (ignore if already added)
-- -----------------------------------------------------------------------------
do $$
begin
  begin
    alter publication supabase_realtime add table public.reviews;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.marketing_campaigns;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.referral_records;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.hourly_ride_slots;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.restaurant_withdrawal_requests;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.food_delivery_types;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.audit_logs;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.system_health_checks;
  exception when duplicate_object then null;
  end;
end
$$;

notify pgrst, 'reload schema';

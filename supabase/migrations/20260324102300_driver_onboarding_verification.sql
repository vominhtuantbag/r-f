-- Driver first-login onboarding + verification gate for Online mode.
-- Adds verification_status / vehicle fields, driver self-update for docs,
-- and server-side enforcement that only approved drivers can go online.

do $$
begin
  if not exists (
    select 1 from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where t.typname = 'driver_verification_status' and n.nspname = 'public'
  ) then
    create type public.driver_verification_status as enum (
      'unsubmitted',
      'pending',
      'approved',
      'rejected'
    );
  end if;
end $$;

alter table public.drivers
  add column if not exists verification_status public.driver_verification_status
    not null default 'unsubmitted';

alter table public.drivers
  add column if not exists documents_submitted_at timestamptz;

alter table public.drivers
  add column if not exists vehicle_submitted_at timestamptz;

alter table public.drivers
  add column if not exists service_kind text;

alter table public.drivers
  add column if not exists vehicle_make_model text;

alter table public.drivers
  add column if not exists vehicle_plate text;

alter table public.drivers
  add column if not exists vehicle_color text;

alter table public.drivers
  add column if not exists vehicle_photo_path text;

create unique index if not exists idx_driver_documents_driver_type
  on public.driver_documents (driver_id, doc_type);

-- Drivers may replace their own uploads before / after rejection.
drop policy if exists driver_docs_update_own on public.driver_documents;
create policy driver_docs_update_own on public.driver_documents
  for update
  using (driver_id = auth.uid())
  with check (driver_id = auth.uid());

drop policy if exists driver_docs_delete_own on public.driver_documents;
create policy driver_docs_delete_own on public.driver_documents
  for delete
  using (driver_id = auth.uid() or public.is_staff());

-- Realtime: Admin approve → Driver app toast
do $$
begin
  alter publication supabase_realtime add table public.drivers;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;

-- Hard gate: non-approved drivers cannot set is_online = true
create or replace function public.drivers_guard_online()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.is_online is true
     and coalesce(new.verification_status, 'unsubmitted') <> 'approved' then
    raise exception 'Hồ sơ chưa được duyệt. Không thể bật Trực tuyến.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_drivers_guard_online on public.drivers;
create trigger trg_drivers_guard_online
  before insert or update of is_online, verification_status
  on public.drivers
  for each row
  execute function public.drivers_guard_online();

comment on column public.drivers.verification_status is
  'Driver onboarding: unsubmitted → pending (submitted) → approved/rejected by Admin';

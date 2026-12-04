-- Add superadmin to user_role (must commit before use in later migration).
do $$
begin
  if not exists (
    select 1
    from pg_enum e
    join pg_type t on t.oid = e.enumtypid
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public'
      and t.typname = 'user_role'
      and e.enumlabel = 'superadmin'
  ) then
    alter type public.user_role add value 'superadmin';
  end if;
end
$$;

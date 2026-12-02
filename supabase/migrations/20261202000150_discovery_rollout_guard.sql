-- Pin the original Discovery migration without opening its old RPCs during hosted rollout.
-- A developer who already applied Discovery needs only the forward hardening migration.
do $guard$
begin
  if to_regprocedure('public.discovery_complete_run(uuid,jsonb)') is null then
    create or replace function leadforge_private.is_active_member()
    returns boolean language sql stable security definer set search_path = '' as $$
      select false /* Discovery rollout guard */;
    $$;
  end if;
end
$guard$;

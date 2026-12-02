-- Lead Discovery sequence 2a: campaign industry filter and enforced campaign lifecycle.
-- Discovery runs, candidates and source identities follow in a separate reviewed migration.

alter table public.campaigns
  add column industry_key text check (industry_key ~ '^[a-z0-9][a-z0-9_-]{0,63}$');

create index campaigns_industry_key on public.campaigns (industry_key) where industry_key is not null;
-- Supports the documented `created_at DESC, id DESC` cursor order.
create index campaigns_created_order on public.campaigns (created_at desc, id desc);

grant insert (industry_key), update (industry_key) on public.campaigns to authenticated;
-- New campaigns always start as drafts; status changes go through the lifecycle trigger.
revoke insert (status) on public.campaigns from authenticated;

create function leadforge_private.discovery_check_campaign_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status in ('completed', 'archived')
    and (new.name, new.niche, new.industry_key, new.target_locations, new.discovery_source, new.maximum_leads)
      is distinct from
      (old.name, old.niche, old.industry_key, old.target_locations, old.discovery_source, old.maximum_leads)
  then
    raise exception using errcode = 'P0001', message = 'Closed campaign configuration is read-only';
  end if;

  if new.status is distinct from old.status and not (case old.status
    when 'draft' then new.status in ('active', 'archived')
    when 'active' then new.status in ('paused', 'completed')
    when 'paused' then new.status in ('active', 'archived')
    when 'completed' then new.status = 'archived'
    else false
  end) then
    raise exception using errcode = 'P0001', message = 'Invalid campaign transition';
  end if;
  return new;
end;
$$;
revoke all on function leadforge_private.discovery_check_campaign_update()
  from public, anon, authenticated, service_role;

create trigger discovery_check_campaign_update before update on public.campaigns
  for each row execute function leadforge_private.discovery_check_campaign_update();

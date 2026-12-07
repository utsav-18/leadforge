-- Keep automated analysis private while the team uses maintainer-reviewed evidence.
revoke execute on function public.intelligence_submit(uuid,timestamptz,text,uuid) from authenticated;

-- The shared queue must not provide an alternate client enqueue path. Keep its
-- established authorization, idempotency, and other job kinds in the original function.
alter function public.phase2_enqueue_job(text,uuid,text,uuid,timestamptz)
  set schema leadforge_private;
revoke all on function leadforge_private.phase2_enqueue_job(text,uuid,text,uuid,timestamptz)
  from public, anon, authenticated, service_role, leadforge_worker, leadforge_intelligence_worker;

create function public.phase2_enqueue_job(
  p_kind text, p_resource_id uuid, p_idempotency_key text, p_request_id uuid,
  p_not_before timestamptz default null
) returns table (id uuid, kind text, status text, resource_id uuid)
language plpgsql security definer set search_path = '' as $$
begin
  if p_kind = 'intelligence.analyze' then
    raise exception using errcode = '42501', message = 'Automated analysis unavailable';
  end if;
  return query select * from leadforge_private.phase2_enqueue_job(
    p_kind, p_resource_id, p_idempotency_key, p_request_id, p_not_before);
end;
$$;
revoke all on function public.phase2_enqueue_job(text,uuid,text,uuid,timestamptz)
  from public, anon, authenticated, service_role, leadforge_worker, leadforge_intelligence_worker;
grant execute on function public.phase2_enqueue_job(text,uuid,text,uuid,timestamptz) to authenticated;

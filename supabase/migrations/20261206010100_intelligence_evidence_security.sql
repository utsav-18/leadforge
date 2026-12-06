-- The lead and analysis screens already project these safe columns explicitly.
revoke select on public.lead_signals from public, anon, authenticated;
revoke select (evidence) on public.lead_signals from public, anon, authenticated;
grant select (id, lead_id, analysis_id, signal_type, description, source, detected_at, created_at)
  on public.lead_signals to authenticated;

-- Security hardening (Supabase security advisor, 15 Nov 2026).
--
-- 1. check_rate_limit: only the website's server may call it. The public contact
--    form now calls it with the server-side secret key, so visitors can no longer
--    call it directly from the browser to use up someone else's limit.
revoke all on function public.check_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, int, int) to service_role;

-- 2. rls_auto_enable: event-trigger helper (turns on row-level security for every
--    new table). The database runs it by itself; nobody needs to call it.
do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'rls_auto_enable') then
    execute 'revoke all on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end $$;

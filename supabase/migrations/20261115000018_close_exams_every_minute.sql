-- Close abandoned exam attempts automatically, every minute.
-- Before this, an attempt whose time ran out was only closed when a teacher opened
-- the results (or the student came back). pg_cron runs it on the database itself.
-- Skipped on plain PostgreSQL without pg_cron (local test database).
do $$
begin
  if not exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    raise notice 'pg_cron not available - skipping exam auto-close job';
    return;
  end if;
  create extension if not exists pg_cron with schema pg_catalog;
  grant usage on schema cron to postgres;
  if exists (select 1 from cron.job where jobname = 'close-exams') then
    perform cron.unschedule('close-exams');
  end if;
  perform cron.schedule('close-exams', '* * * * *', 'select public.close_expired_attempts();');
end $$;

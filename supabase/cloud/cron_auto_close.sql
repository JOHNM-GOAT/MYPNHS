-- Guide §15 background job. Run once on the CLOUD project (SQL Editor or MCP execute_sql).
-- Not a migration: a local `supabase db reset` should not start scheduled jobs.
-- The SMS dispatch job (Guide §15, Sprint 4) is added later together with the Vault secrets.
create extension if not exists pg_cron;

-- Re-running replaces the schedule (cron.schedule upserts by job name).
select cron.schedule('mypnhs-auto-close', '*/5 * * * *', $$ select public.auto_close_stale_sessions(); $$);

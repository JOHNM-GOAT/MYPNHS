-- Guide §8.4: only service_role may execute functions in the exposed `public` schema.
create or replace function private.lock_down_public_functions() returns void
language plpgsql security definer set search_path = '' as $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

revoke execute on function private.lock_down_public_functions() from public, anon, authenticated;
-- Removes Supabase's per-schema default grants to anon/authenticated for FUTURE functions.
-- (PUBLIC's built-in EXECUTE cannot be revoked per schema, which is why every migration that
--  adds a public function must still end with the lockdown call below; pgTAP 002 enforces it.)
alter default privileges in schema public revoke execute on functions from anon, authenticated;

select private.lock_down_public_functions();

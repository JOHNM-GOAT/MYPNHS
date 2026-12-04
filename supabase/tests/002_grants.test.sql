begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

select is_empty(
  $$ select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and has_function_privilege('authenticated', p.oid, 'EXECUTE') $$,
  'TC-SEC-05 authenticated cannot execute any public function');
select is_empty(
  $$ select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'EXECUTE') $$,
  'anon cannot execute any public function');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-000000000099","role":"authenticated"}';
select throws_ok(
  $$ select public.bootstrap_school_head('00000000-0000-0000-0000-000000000099', 'x', 'X') $$,
  '42501', null, 'TC-SEC-01 a signed-in user cannot call a privileged RPC');
reset role;

select * from finish();
rollback;

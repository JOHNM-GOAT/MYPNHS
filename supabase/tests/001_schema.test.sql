begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select has_table('public', 'profiles', 'profiles table exists');
select has_table('public', 'attendance_records', 'attendance_records table exists');
select has_table('public', 'notifications', 'notifications table exists');
select is((select count(*) from public.school_settings), 1::bigint, 'exactly one school_settings row');
select throws_ok(
  $$ insert into public.learners (user_id, lrn, first_name, last_name) values (gen_random_uuid(), '123', 'A', 'B') $$,
  '23514', null, 'LRN must be exactly 12 digits');
select throws_ok(
  $$ insert into public.guardians (full_name, mobile_e164) values ('X', '09171234567') $$,
  '23514', null, 'mobile must be stored as +639XXXXXXXXX');

select * from finish();
rollback;

begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000000' || n)::uuid, 'acct' || n || '@test.invalid'
from generate_series(91, 96) as n;
insert into public.profiles (id, username, full_name) values
  ('00000000-0000-0000-0000-000000000091', 'fx91', 'Head 91'),
  ('00000000-0000-0000-0000-000000000092', 'fx92', 'Registrar 92');
-- make 91 the only School Head inside this transaction
delete from public.user_roles where role = 'school_head';
insert into public.user_roles (user_id, role) values
  ('00000000-0000-0000-0000-000000000091', 'school_head'),
  ('00000000-0000-0000-0000-000000000092', 'registrar');

select is(public.provision_profile('00000000-0000-0000-0000-000000000092', '00000000-0000-0000-0000-000000000094',
            'fx94', 'X', array['school_head']::public.app_role[]) ->> 'result',
          'NOT_ALLOWED', 'TC-RBAC-08 registrar cannot grant school_head');
select is(public.provision_profile('00000000-0000-0000-0000-000000000092', '00000000-0000-0000-0000-000000000093',
            'fx-t93', 'Teacher 93', array['teacher']::public.app_role[], p_employee_id => 'FX-T93') ->> 'result',
          'OK', 'registrar can create a teacher');
select is((select count(*) from public.teachers where user_id = '00000000-0000-0000-0000-000000000093'), 1::bigint,
          'teacher row created with the profile');
select is(public.provision_profile('00000000-0000-0000-0000-000000000091', '00000000-0000-0000-0000-000000000095',
            'fx95', 'Learner 95', array['learner']::public.app_role[], p_lrn => '12') ->> 'result',
          'INVALID_LEARNER', 'learner LRN is validated');
select is(public.provision_profile('00000000-0000-0000-0000-000000000091', '00000000-0000-0000-0000-000000000096',
            'fx-t93', 'Dup', array['teacher']::public.app_role[], p_employee_id => 'FX-T96') ->> 'result',
          'USERNAME_TAKEN', 'usernames are unique');
select is(public.set_user_roles('00000000-0000-0000-0000-000000000091', '00000000-0000-0000-0000-000000000091',
            '{}'::public.app_role[]) ->> 'result',
          'LAST_SCHOOL_HEAD', 'the last School Head cannot be removed');
select is(public.bootstrap_school_head('00000000-0000-0000-0000-000000000094', 'fx94b', 'Y') ->> 'result',
          'ALREADY_BOOTSTRAPPED', 'bootstrap only works when no School Head exists');

select * from finish();
rollback;

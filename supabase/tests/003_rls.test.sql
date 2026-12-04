begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

-- ---------- fixtures (run as postgres; RLS bypassed) ----------
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0'))::uuid, 'fixture' || n || '@test.invalid'
from generate_series(1, 9) as n;

insert into public.profiles (id, username, full_name)
select ('00000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0'))::uuid, 'fx' || n, 'Fixture ' || n
from generate_series(1, 9) as n;

-- 01 head, 02 registrar, 03 teacher A (adviser secA), 04 teacher B, 05 teacher C (adviser secB only),
-- 06 program head (ABM), 07 learner in secA, 08 learner in secB, 09 guardian of 07
insert into public.user_roles (user_id, role) values
  ('00000000-0000-0000-0000-000000000001', 'school_head'),
  ('00000000-0000-0000-0000-000000000002', 'registrar'),
  ('00000000-0000-0000-0000-000000000003', 'teacher'),
  ('00000000-0000-0000-0000-000000000004', 'teacher'),
  ('00000000-0000-0000-0000-000000000005', 'teacher'),
  ('00000000-0000-0000-0000-000000000006', 'program_head'),
  ('00000000-0000-0000-0000-000000000007', 'learner'),
  ('00000000-0000-0000-0000-000000000008', 'learner'),
  ('00000000-0000-0000-0000-000000000009', 'guardian');

insert into public.programs (id, code, name) values
  ('a0000000-0000-0000-0000-000000000001', 'T-STEM', 'Test STEM'),
  ('a0000000-0000-0000-0000-000000000002', 'T-ABM', 'Test ABM');
insert into public.program_heads (user_id, program_id) values
  ('00000000-0000-0000-0000-000000000006', 'a0000000-0000-0000-0000-000000000002');
insert into public.terms (id, school_year, semester, start_date, end_date, is_current) values
  ('b0000000-0000-0000-0000-000000000001', '2099-2100', 1, '2099-06-01', '2099-10-31', false);
insert into public.rooms (id, name) values
  ('c0000000-0000-0000-0000-000000000001', 'FX Room 1'),
  ('c0000000-0000-0000-0000-000000000002', 'FX Room 2');
insert into public.teachers (user_id, employee_id, position) values
  ('00000000-0000-0000-0000-000000000003', 'FX-T3', 'Teacher I'),
  ('00000000-0000-0000-0000-000000000004', 'FX-T4', 'Teacher I'),
  ('00000000-0000-0000-0000-000000000005', 'FX-T5', 'Teacher I');
insert into public.sections (id, school_year, grade_level, program_id, name, adviser_id, home_room_id) values
  ('d0000000-0000-0000-0000-000000000001', '2099-2100', 11, 'a0000000-0000-0000-0000-000000000001', 'FX 11-STEM A',
   '00000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001'),
  ('d0000000-0000-0000-0000-000000000002', '2099-2100', 11, 'a0000000-0000-0000-0000-000000000002', 'FX 11-ABM A',
   '00000000-0000-0000-0000-000000000005', 'c0000000-0000-0000-0000-000000000002');
insert into public.learners (user_id, lrn, first_name, last_name) values
  ('00000000-0000-0000-0000-000000000007', '999900000007', 'Lea', 'A'),
  ('00000000-0000-0000-0000-000000000008', '999900000008', 'Leo', 'B');
insert into public.enrollments (term_id, learner_id, section_id) values
  ('b0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000007', 'd0000000-0000-0000-0000-000000000001'),
  ('b0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000008', 'd0000000-0000-0000-0000-000000000002');
insert into public.guardians (id, user_id, full_name, mobile_e164) values
  ('50000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000009', 'Gina A', '+639170000009');
insert into public.learner_guardians (learner_id, guardian_id, relationship) values
  ('00000000-0000-0000-0000-000000000007', '50000000-0000-0000-0000-000000000001', 'Mother');
insert into public.subjects (id, code, name, grade_level) values
  ('e0000000-0000-0000-0000-000000000001', 'FX-SUB', 'Fixture Subject', 11);
insert into public.teaching_loads (id, term_id, section_id, subject_id, teacher_id, meetings_per_week) values
  ('f0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001',
   'e0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', 4),
  ('f0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002',
   'e0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000004', 4);
insert into public.time_slots (id, term_id, day_of_week, period_no, start_time, end_time, kind) values
  ('10000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 1, 1, '07:30', '08:30', 'class');
insert into public.schedules (id, term_id, version, status, created_by) values
  ('20000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 1, 'draft', '00000000-0000-0000-0000-000000000002'),
  ('20000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001', 2, 'published', '00000000-0000-0000-0000-000000000002');
insert into public.schedule_entries (id, schedule_id, teaching_load_id, time_slot_id, room_id) values
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001'),
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', 'f0000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001'),
  ('30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000002', 'f0000000-0000-0000-0000-000000000002',
   '10000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002');
insert into public.class_sessions (id, schedule_entry_id, term_id, session_date, starts_at, ends_at, teacher_id, section_id, subject_id, room_id) values
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001',
   '2099-06-01', '2099-06-01 07:30+08', '2099-06-01 08:30+08', '00000000-0000-0000-0000-000000000003',
   'd0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001'),
  ('40000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000001',
   '2099-06-01', '2099-06-01 07:30+08', '2099-06-01 08:30+08', '00000000-0000-0000-0000-000000000004',
   'd0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002');
insert into public.attendance_records (id, session_id, learner_id, status, time_in, entry_method, engagement) values
  ('60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000007',
   'present', '2099-06-01 07:31+08', 'qr', null),
  ('60000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000008',
   'absent', null, 'system', 0);

-- ---------- assertions (as authenticated users) ----------
set local role authenticated;

-- School Head
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*) from public.attendance_records where id in ('60000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000002')),
  2::bigint, 'School Head sees all attendance');

-- Teacher A
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select count(*) from public.attendance_records where id = '60000000-0000-0000-0000-000000000001'), 1::bigint, 'teacher sees own class record');
select is((select count(*) from public.attendance_records where id = '60000000-0000-0000-0000-000000000002'), 0::bigint, 'TC-RBAC-01 teacher cannot see another teacher''s class');
select is((select count(*) from public.guardians), 0::bigint, 'TC-RBAC-06 teacher cannot read guardian contacts');
select is((select count(*) from public.class_sessions where id = '40000000-0000-0000-0000-000000000002'), 0::bigint, 'teacher cannot see another teacher''s session');
select throws_ok(
  $$ insert into public.attendance_records (session_id, learner_id, status, time_in, entry_method)
     values ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000008', 'present', now(), 'qr') $$,
  '42501', null, 'teacher cannot write attendance directly (RPC only)');

-- Teacher C: adviser of secB, teaches nothing
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-000000000005","role":"authenticated"}';
select is((select count(*) from public.attendance_records where id = '60000000-0000-0000-0000-000000000002'), 1::bigint, 'TC-RBAC-02 adviser sees own section record');
select is((select count(*) from public.attendance_records where id = '60000000-0000-0000-0000-000000000001'), 0::bigint, 'adviser cannot see other section');

-- Program head (ABM)
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-000000000006","role":"authenticated"}';
select is((select count(*) from public.attendance_records where id = '60000000-0000-0000-0000-000000000002'), 1::bigint, 'program head sees own program');
select is((select count(*) from public.attendance_records where id = '60000000-0000-0000-0000-000000000001'), 0::bigint, 'TC-RBAC-03 program head cannot see other program');

-- Guardian of learner 07
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-000000000009","role":"authenticated"}';
select is((select count(*) from public.attendance_records where id = '60000000-0000-0000-0000-000000000001'), 1::bigint, 'guardian sees own child record');
select is((select count(*) from public.attendance_records where id = '60000000-0000-0000-0000-000000000002'), 0::bigint, 'TC-RBAC-04 guardian cannot see other learners');
select is((select count(*) from public.learners where user_id = '00000000-0000-0000-0000-000000000008'), 0::bigint, 'guardian cannot read other learner profile');
select is((select count(*) from public.class_sessions where id = '40000000-0000-0000-0000-000000000001'), 1::bigint, 'guardian can read child''s session (Fig 40)');

-- Registrar
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}';
select is((select count(*) from public.attendance_records where id in ('60000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000002')),
  0::bigint, 'TC-RBAC-05 registrar cannot read attendance');
select is((select count(*) from public.guardians where id = '50000000-0000-0000-0000-000000000001'), 1::bigint, 'registrar manages guardian contacts');
select throws_ok(
  $$ insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-000000000002', 'school_head') $$,
  '42501', null, 'registrar cannot write user_roles directly');

-- Learner 07
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-000000000007","role":"authenticated"}';
select is((select count(*) from public.schedule_entries where id = '30000000-0000-0000-0000-000000000001'), 0::bigint, 'TC-RBAC-07 learner cannot see draft schedule');
select is((select count(*) from public.schedule_entries where id = '30000000-0000-0000-0000-000000000002'), 1::bigint, 'learner sees published entry of own section');
select is((select count(*) from public.attendance_records where id = '60000000-0000-0000-0000-000000000001'), 1::bigint, 'learner sees own record');
select is((select count(*) from public.attendance_records where id = '60000000-0000-0000-0000-000000000002'), 0::bigint, 'learner cannot see other learner');

reset role;
select * from finish();
rollback;

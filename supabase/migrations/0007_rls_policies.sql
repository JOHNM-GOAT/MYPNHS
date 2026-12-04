-- Enable RLS everywhere (deny by default)
do $$ declare t text; begin
  foreach t in array array['profiles','user_roles','school_settings','terms','calendar_exceptions','programs',
    'program_heads','teachers','rooms','subjects','teacher_qualifications','sections','learners','enrollments',
    'guardians','learner_guardians','time_slots','teacher_unavailability','teaching_loads','schedule_runs',
    'schedules','schedule_entries','class_sessions','attendance_records','attendance_conversions',
    'notifications','audit_log']
  loop execute format('alter table public.%I enable row level security', t); end loop;
end $$;

-- Reference data: readable by any signed-in user; writable by staff
do $$ declare t text; begin
  foreach t in array array['terms','calendar_exceptions','programs','rooms','subjects','time_slots','sections','teachers']
  loop
    execute format('create policy %I on public.%I for select to authenticated using (true)', t||'_read', t);
    execute format('create policy %I on public.%I for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()))', t||'_staff_write', t);
  end loop;
end $$;

create policy settings_read  on public.school_settings for select to authenticated using (true);
create policy settings_write on public.school_settings for update to authenticated
  using ((select private.has_role('school_head'))) with check ((select private.has_role('school_head')));

-- Profiles
create policy profiles_read on public.profiles for select to authenticated using (
  id = (select auth.uid())
  or (select private.is_staff())
  or exists (select 1 from public.teachers t where t.user_id = profiles.id)     -- teacher names are public in-school
  or private.can_view_learner(id));
create policy profiles_staff_update on public.profiles for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));

-- Roles: read own or staff; NO write policies (server action + admin client only, Section 9.4)
create policy user_roles_read on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_staff()));

create policy program_heads_read on public.program_heads for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_staff()));
create policy program_heads_write on public.program_heads for all to authenticated
  using ((select private.has_role('school_head'))) with check ((select private.has_role('school_head')));

create policy tq_read on public.teacher_qualifications for select to authenticated
  using (teacher_id = (select auth.uid()) or (select private.is_staff()));
create policy tq_write on public.teacher_qualifications for all to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));

create policy tu_read on public.teacher_unavailability for select to authenticated
  using (teacher_id = (select auth.uid()) or (select private.is_staff()));
create policy tu_write on public.teacher_unavailability for all to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));

create policy tl_read on public.teaching_loads for select to authenticated using (
  (select private.is_staff()) or teacher_id = (select auth.uid())
  or private.is_adviser_of_section(section_id) or private.is_program_head_of_section(section_id));
create policy tl_write on public.teaching_loads for all to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));

-- Learners / enrollments
create policy learners_read on public.learners for select to authenticated using (private.can_view_learner(user_id));
create policy learners_write on public.learners for all to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy enroll_read on public.enrollments for select to authenticated
  using ((select private.is_staff()) or private.can_view_learner(learner_id));
create policy enroll_write on public.enrollments for all to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));

-- Guardians: staff manage; a guardian sees self. Teachers/advisers never see numbers (Fig 29).
create policy guardians_read on public.guardians for select to authenticated
  using ((select private.is_staff()) or user_id = (select auth.uid()));
create policy guardians_write on public.guardians for all to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy lg_read on public.learner_guardians for select to authenticated using (
  (select private.is_staff())
  or exists (select 1 from public.guardians g where g.id = guardian_id and g.user_id = (select auth.uid())));
create policy lg_write on public.learner_guardians for all to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));

-- Scheduling (writes only through RPC)
create policy runs_read on public.schedule_runs for select to authenticated using ((select private.is_staff()));
create policy schedules_read on public.schedules for select to authenticated
  using ((select private.is_staff()) or status = 'published');
create policy entries_read on public.schedule_entries for select to authenticated using (
  (select private.is_staff())
  or (exists (select 1 from public.schedules s where s.id = schedule_id and s.status = 'published')
      and (teacher_id = (select auth.uid())
           or private.is_adviser_of_section(section_id)
           or private.is_program_head_of_section(section_id)
           or private.is_enrolled_in_section(section_id))));

-- Sessions and attendance (writes only through RPC)
create policy sessions_read on public.class_sessions for select to authenticated using (
  (select private.is_staff()) or teacher_id = (select auth.uid())
  or private.is_adviser_of_section(section_id) or private.is_program_head_of_section(section_id)
  or private.is_enrolled_in_section(section_id)
  or exists (select 1 from public.enrollments e            -- guardian needs subject/time for Fig 40
             where e.section_id = class_sessions.section_id and e.term_id = class_sessions.term_id
               and private.is_guardian_of(e.learner_id)));
create policy attendance_read on public.attendance_records for select to authenticated
  using (private.can_view_attendance(session_id, learner_id));
create policy conversions_read on public.attendance_conversions for select to authenticated using (
  (select private.has_role('school_head')) or learner_id = (select auth.uid())
  or private.is_guardian_of(learner_id) or private.learner_in_my_scope(learner_id));

-- Notifications: no phone numbers live in this table
create policy notif_read on public.notifications for select to authenticated using (
  (select private.has_role('school_head'))
  or exists (select 1 from public.guardians g where g.id = guardian_id and g.user_id = (select auth.uid()))
  or private.learner_in_my_scope(learner_id)
  or exists (select 1 from public.attendance_records ar join public.class_sessions cs on cs.id = ar.session_id
             where ar.id = attendance_record_id and cs.teacher_id = (select auth.uid())));

create policy audit_read on public.audit_log for select to authenticated
  using ((select private.has_role('school_head')));

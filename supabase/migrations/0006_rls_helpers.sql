create or replace function private.has_role(r public.app_role) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles ur
                 where ur.user_id = (select auth.uid()) and ur.role = r);
$$;

create or replace function private.is_staff() returns boolean            -- school head or registrar
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles ur
                 where ur.user_id = (select auth.uid()) and ur.role in ('school_head','registrar'));
$$;

create or replace function private.is_adviser_of_section(sec uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sections s where s.id = sec and s.adviser_id = (select auth.uid()));
$$;

create or replace function private.is_program_head_of_section(sec uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sections s
                 join public.program_heads ph on ph.program_id = s.program_id
                 where s.id = sec and ph.user_id = (select auth.uid()));
$$;

create or replace function private.is_enrolled_in_section(sec uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.enrollments e
                 where e.section_id = sec and e.learner_id = (select auth.uid()));
$$;

create or replace function private.is_guardian_of(learner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.learner_guardians lg
                 join public.guardians g on g.id = lg.guardian_id
                 where lg.learner_id = learner and g.user_id = (select auth.uid()));
$$;

create or replace function private.teaches_section(sec uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.teaching_loads tl
                 where tl.section_id = sec and tl.teacher_id = (select auth.uid()));
$$;

create or replace function private.can_view_learner(learner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select learner = (select auth.uid())
      or private.is_staff()
      or private.has_role('school_head')
      or private.is_guardian_of(learner)
      or exists (select 1 from public.enrollments e
                 where e.learner_id = learner
                   and (private.is_adviser_of_section(e.section_id)
                     or private.is_program_head_of_section(e.section_id)
                     or private.teaches_section(e.section_id)));
$$;

create or replace function private.can_view_attendance(p_session uuid, p_learner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_role('school_head')
      or p_learner = (select auth.uid())
      or private.is_guardian_of(p_learner)
      or exists (select 1 from public.class_sessions cs
                 where cs.id = p_session
                   and (cs.teacher_id = (select auth.uid())
                     or private.is_adviser_of_section(cs.section_id)
                     or private.is_program_head_of_section(cs.section_id)));
$$;

create or replace function private.learner_in_my_scope(p_learner uuid) returns boolean   -- adviser / program head
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.enrollments e
                 join public.terms t on t.id = e.term_id and t.is_current
                 where e.learner_id = p_learner
                   and (private.is_adviser_of_section(e.section_id)
                     or private.is_program_head_of_section(e.section_id)));
$$;

grant usage on schema private to authenticated;
grant execute on all functions in schema private to authenticated;

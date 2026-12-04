-- Sprint 3: attendance rules and records (Guide §10.5 close/possible cuts, §10.7 corrections, §11 weekly
-- conversion, §15 auto-close). Callable only by service_role (lockdown at the end).

-- SMS is Sprint 4. These no-op stubs keep the Guide's call sites unchanged; Sprint 4 replaces them
-- (create or replace) with the real enqueue functions from Guide §12.2.
create or replace function public.enqueue_record_notifications(p_record uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  null;  -- Sprint 4: queue absent/late/cut/early-dismissal SMS for this record
end $$;

create or replace function public.enqueue_conversion_notifications(p_conversion uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  null;  -- Sprint 4: queue the weekly-conversion SMS
end $$;

-- §11.2 Weekly 3-strike conversion (D-09). Idempotent: recompute after every change.
create or replace function public.recompute_weekly_conversions(p_learner uuid, p_week_start date)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_k smallint; v_strikes uuid[]; v_groups int; i int; v_src uuid[]; c record; v_new uuid;
begin
  select conversion_threshold into v_k from public.school_settings where id = 1;
  select coalesce(array_agg(ar.id order by cs.starts_at, ar.id), '{}'::uuid[]) into v_strikes
  from public.attendance_records ar
  join public.class_sessions cs on cs.id = ar.session_id
  where ar.learner_id = p_learner
    and cs.session_date >= p_week_start and cs.session_date < p_week_start + 7
    and ((ar.status = 'late' and not ar.is_excused) or ar.status = 'cut_class');
  v_groups := coalesce(array_length(v_strikes, 1), 0) / v_k;          -- integer division

  for c in select * from public.attendance_conversions
           where learner_id = p_learner and week_start = p_week_start and status = 'active' loop
    if c.seq > v_groups
       or c.source_record_ids is distinct from v_strikes[(c.seq-1)*v_k+1 : c.seq*v_k] then
      update public.attendance_conversions set status = 'revoked', revoked_at = now() where id = c.id;
    end if;
  end loop;

  for i in 1 .. v_groups loop
    v_src := v_strikes[(i-1)*v_k+1 : i*v_k];
    if not exists (select 1 from public.attendance_conversions
                   where learner_id = p_learner and week_start = p_week_start and seq = i and status = 'active') then
      insert into public.attendance_conversions (learner_id, week_start, seq, source_record_ids)
      values (p_learner, p_week_start, i, v_src) returning id into v_new;
      perform public.enqueue_conversion_notifications(v_new);
    end if;
  end loop;
end $$;

-- §10.5 Learners flagged as possible cuts (D-07), shown on the close dialog
create or replace function public.possible_cuts(p_session uuid)
returns table (learner_id uuid, earlier_subject text, earlier_time_in timestamptz)
language sql stable security definer set search_path = '' as $$
  with s as (select * from public.class_sessions where id = p_session)
  select distinct on (e.learner_id) e.learner_id, sub.name, ar.time_in
  from s
  join public.enrollments e on e.section_id = s.section_id and e.term_id = s.term_id
  join public.class_sessions cs2 on cs2.section_id = s.section_id and cs2.session_date = s.session_date
                                 and cs2.starts_at < s.starts_at
  join public.attendance_records ar on ar.session_id = cs2.id and ar.learner_id = e.learner_id
                                    and ar.status in ('present','late')
  join public.subjects sub on sub.id = cs2.subject_id
  where not exists (select 1 from public.attendance_records x where x.session_id = s.id and x.learner_id = e.learner_id)
  order by e.learner_id, cs2.starts_at desc;
$$;

-- §10.5 Close (teacher) or auto-close (job). Replaces the Sprint 2 version: adds steps 5–6.
create or replace function public.close_session(p_actor uuid, p_session uuid, p_cut_learners uuid[], p_auto boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.class_sessions; v_now timestamptz := now(); v_week date; l uuid; rec uuid;
begin
  perform set_config('app.actor_id', coalesce(p_actor::text, ''), true);
  select * into v from public.class_sessions where id = p_session for update;
  if not found then return jsonb_build_object('result','SESSION_NOT_FOUND'); end if;
  if not p_auto and v.teacher_id <> p_actor then return jsonb_build_object('result','NOT_YOUR_CLASS'); end if;
  if v.status <> 'open' then return jsonb_build_object('result','SESSION_NOT_OPEN'); end if;

  -- 1) time-out for those still present (D-05)
  update public.attendance_records
     set time_out = least(v_now, v.ends_at), updated_at = v_now
   where session_id = p_session and status in ('present','late') and time_out is null;
  -- 2) default engagement 1 for rated statuses (D-14)
  update public.attendance_records set engagement = 1, updated_at = v_now
   where session_id = p_session and status in ('present','late','early_dismissal') and engagement is null;
  -- 3) teacher-confirmed cuts (only enrolled learners without a record)
  if not p_auto then
    insert into public.attendance_records (session_id, learner_id, status, entry_method, recorded_by, reason, engagement)
    select p_session, e.learner_id, 'cut_class', 'manual', p_actor,
           'Confirmed at close: present earlier today, missing this class', 0
    from public.enrollments e
    where e.section_id = v.section_id and e.term_id = v.term_id
      and e.learner_id = any(coalesce(p_cut_learners, '{}'::uuid[]))
    on conflict (session_id, learner_id) do nothing;
  end if;
  -- 4) everyone else without a record → absent
  insert into public.attendance_records (session_id, learner_id, status, entry_method, recorded_by, engagement)
  select p_session, e.learner_id, 'absent', 'system', p_actor, 0
  from public.enrollments e
  where e.section_id = v.section_id and e.term_id = v.term_id
  on conflict (session_id, learner_id) do nothing;

  update public.class_sessions
     set status = 'closed', closed_at = v_now, closed_by = p_actor,
         auto_closed = p_auto, notices_confirmed = not p_auto
   where id = p_session;

  -- 5) weekly conversion for every learner of the section (D-09)
  v_week := v.session_date - (extract(isodow from v.session_date)::int - 1);
  for l in select e.learner_id from public.enrollments e where e.section_id = v.section_id and e.term_id = v.term_id loop
    perform public.recompute_weekly_conversions(l, v_week);
  end loop;
  -- 6) notifications only when not auto-closed (D-17)
  if not p_auto then
    for rec in select id from public.attendance_records where session_id = p_session loop
      perform public.enqueue_record_notifications(rec);
    end loop;
  end if;
  return jsonb_build_object('result','OK');
end $$;

create or replace function public.confirm_auto_closed(p_actor uuid, p_session uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.class_sessions; rec uuid;
begin
  select * into v from public.class_sessions where id = p_session for update;
  if not found or v.teacher_id <> p_actor then return jsonb_build_object('result','NOT_YOUR_CLASS'); end if;
  if v.status <> 'closed' or v.notices_confirmed then return jsonb_build_object('result','NOTHING_TO_CONFIRM'); end if;
  update public.class_sessions set notices_confirmed = true where id = p_session;
  for rec in select id from public.attendance_records where session_id = p_session loop
    perform public.enqueue_record_notifications(rec);
  end loop;
  return jsonb_build_object('result','OK');
end $$;

-- §10.7 Corrections and excuses. Original values stay in audit_log.old_data (Fig 35).
-- One deviation from the Guide: a record that gains an attended status after the class has no scan time,
-- so time_in falls back to the session start (not now(), which could be after the class or after time_out).
create or replace function public.correct_attendance(
  p_actor uuid, p_record uuid, p_status public.attendance_status, p_is_excused boolean,
  p_time_out timestamptz, p_engagement smallint, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; v_is_teacher boolean; v_is_adviser boolean; v_week date;
begin
  if coalesce(length(trim(p_reason)),0) = 0 then return jsonb_build_object('result','REASON_REQUIRED'); end if;
  if p_engagement is not null and p_status in ('present','late','early_dismissal') and p_engagement not between 1 and 3 then
    return jsonb_build_object('result','INVALID_ENGAGEMENT');
  end if;
  perform set_config('app.actor_id', p_actor::text, true);
  perform set_config('app.reason', p_reason, true);
  select ar.*, cs.teacher_id, cs.section_id, cs.session_date, cs.starts_at as s_starts_at,
         cs.status as s_status, cs.notices_confirmed
    into r from public.attendance_records ar join public.class_sessions cs on cs.id = ar.session_id
   where ar.id = p_record for update of ar;
  if not found then return jsonb_build_object('result','RECORD_NOT_FOUND'); end if;
  v_is_teacher := r.teacher_id = p_actor;
  v_is_adviser := exists (select 1 from public.sections s where s.id = r.section_id and s.adviser_id = p_actor);
  if not v_is_teacher and not v_is_adviser then return jsonb_build_object('result','NOT_ALLOWED'); end if;
  -- Advisers may only excuse (D-12): absent→excused, late→late+excused, early_dismissal→authorized
  if not v_is_teacher and not (
       (r.status = 'absent' and p_status = 'excused')
    or (r.status = 'late' and p_status = 'late' and p_is_excused)
    or (r.status = 'early_dismissal' and p_status = 'early_dismissal' and p_is_excused)) then
    return jsonb_build_object('result','ADVISER_CAN_ONLY_EXCUSE');
  end if;
  update public.attendance_records set
    status     = p_status,
    is_excused = case when p_status in ('late','early_dismissal') then coalesce(p_is_excused,false) else false end,
    time_in    = case when p_status in ('present','late','early_dismissal') then coalesce(time_in, r.s_starts_at) else time_in end,
    time_out   = case when p_status = 'early_dismissal' then coalesce(p_time_out, time_out, now()) else time_out end,
    engagement = case when p_status in ('absent','excused','cut_class') then 0
                      else coalesce(p_engagement, nullif(engagement,0), 1) end,
    reason     = trim(p_reason),
    recorded_by = p_actor,
    entry_method = case when entry_method = 'system' then 'manual' else entry_method end,
    updated_at = now()
  where id = p_record;
  v_week := r.session_date - (extract(isodow from r.session_date)::int - 1);
  perform public.recompute_weekly_conversions(r.learner_id, v_week);
  if r.s_status = 'closed' and r.notices_confirmed then
    perform public.enqueue_record_notifications(p_record);   -- new event types only (dedupe key)
  end if;
  return jsonb_build_object('result','OK');
end $$;

-- §15 Auto-close open sessions and mark never-opened ones as not held (run by pg_cron every 5 minutes)
create or replace function public.auto_close_stale_sessions()
returns void language plpgsql security definer set search_path = '' as $$
declare v_after smallint; s record;
begin
  select auto_close_after_minutes into v_after from public.school_settings where id = 1;
  for s in select id from public.class_sessions
           where status = 'open' and ends_at + make_interval(mins => v_after) < now() loop
    perform public.close_session(null, s.id, null, true);
  end loop;
  update public.class_sessions set status = 'not_held'
   where status = 'scheduled' and ends_at + make_interval(mins => v_after) < now();
end $$;

select private.lock_down_public_functions();

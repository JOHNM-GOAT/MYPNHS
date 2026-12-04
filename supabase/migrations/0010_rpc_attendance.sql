-- Sprint 2: QR attendance RPCs (Guide §10.5). Callable only by service_role (lockdown at the end).
-- close_session is the Sprint 2 version: it does steps 1–4 of the Guide. Sprint 3 replaces it
-- (create or replace) to add weekly conversion (step 5) and Sprint 4 adds notifications (step 6).

create or replace function public.open_session(p_actor uuid, p_session uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.class_sessions; v_early smallint;
begin
  select * into v from public.class_sessions where id = p_session for update;
  if not found then return jsonb_build_object('result','SESSION_NOT_FOUND'); end if;
  if v.teacher_id <> p_actor then return jsonb_build_object('result','NOT_YOUR_CLASS'); end if;
  if v.status = 'open' then return jsonb_build_object('result','OK'); end if;           -- idempotent
  if v.status <> 'scheduled' then return jsonb_build_object('result','SESSION_NOT_OPENABLE','status',v.status); end if;
  select session_open_early_minutes into v_early from public.school_settings where id = 1;
  if now() < v.starts_at - make_interval(mins => v_early) or now() > v.ends_at then
    return jsonb_build_object('result','OUTSIDE_SESSION_WINDOW');
  end if;
  update public.class_sessions set status = 'open', opened_at = now(), opened_by = p_actor where id = p_session;
  return jsonb_build_object('result','OK');
end $$;

create or replace function public.record_scan(
  p_learner uuid, p_session uuid, p_lat double precision, p_lng double precision,
  p_accuracy numeric, p_distance numeric, p_device_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.class_sessions; v_grace smallint; v_status public.attendance_status; v_id uuid; v_now timestamptz := now();
begin
  perform set_config('app.actor_id', p_learner::text, true);
  select * into v from public.class_sessions where id = p_session for share;
  if not found or v.status <> 'open' then return jsonb_build_object('result','SESSION_NOT_OPEN'); end if;
  if not exists (select 1 from public.enrollments e
                 where e.learner_id = p_learner and e.section_id = v.section_id and e.term_id = v.term_id) then
    return jsonb_build_object('result','NOT_ON_CLASS_LIST');
  end if;
  select late_grace_minutes into v_grace from public.school_settings where id = 1;
  v_status := case when v_now > v.starts_at + make_interval(mins => v_grace) then 'late' else 'present' end;
  insert into public.attendance_records
    (session_id, learner_id, status, time_in, entry_method, recorded_by,
     scan_lat, scan_lng, scan_accuracy_m, scan_distance_m, device_hash)
  values (p_session, p_learner, v_status, v_now, 'qr', p_learner,
          p_lat, p_lng, p_accuracy, p_distance, p_device_hash)
  on conflict (session_id, learner_id) do nothing
  returning id into v_id;
  if v_id is null then return jsonb_build_object('result','ALREADY_RECORDED'); end if;
  return jsonb_build_object('result','OK','record_id',v_id,'status',v_status,'time_in',v_now);
end $$;

-- Manual entry while the session is OPEN (Fig 33). After close, corrections use correct_attendance (Sprint 3).
create or replace function public.record_manual(
  p_actor uuid, p_session uuid, p_learner uuid, p_status public.attendance_status,
  p_time_in timestamptz, p_time_out timestamptz, p_is_excused boolean, p_engagement smallint, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.class_sessions; v_id uuid;
begin
  if coalesce(length(trim(p_reason)), 0) = 0 then return jsonb_build_object('result','REASON_REQUIRED'); end if;
  if p_status = 'cut_class' then return jsonb_build_object('result','INVALID_STATUS'); end if;  -- cuts are confirmed at close
  if p_is_excused and p_status not in ('late','early_dismissal') then
    return jsonb_build_object('result','INVALID_STATUS');
  end if;
  if p_engagement is not null and p_status in ('present','late','early_dismissal') and p_engagement not between 1 and 3 then
    return jsonb_build_object('result','INVALID_ENGAGEMENT');
  end if;
  perform set_config('app.actor_id', p_actor::text, true);
  perform set_config('app.reason', p_reason, true);
  select * into v from public.class_sessions where id = p_session for share;
  if not found or v.teacher_id <> p_actor then return jsonb_build_object('result','NOT_YOUR_CLASS'); end if;
  if v.status <> 'open' then return jsonb_build_object('result','SESSION_NOT_OPEN'); end if;
  if not exists (select 1 from public.enrollments e
                 where e.learner_id = p_learner and e.section_id = v.section_id and e.term_id = v.term_id) then
    return jsonb_build_object('result','NOT_ON_CLASS_LIST');
  end if;
  insert into public.attendance_records
    (session_id, learner_id, status, is_excused, time_in, time_out, entry_method, recorded_by, reason, engagement)
  values (p_session, p_learner, p_status, coalesce(p_is_excused,false),
          case when p_status in ('present','late','early_dismissal') then coalesce(p_time_in, now()) end,
          case when p_status = 'early_dismissal' then coalesce(p_time_out, now()) end,
          'manual', p_actor, trim(p_reason),
          case when p_status in ('absent','excused','cut_class') then 0 else p_engagement end)
  on conflict (session_id, learner_id) do nothing
  returning id into v_id;
  if v_id is null then return jsonb_build_object('result','ALREADY_RECORDED'); end if;
  return jsonb_build_object('result','OK','record_id',v_id);
end $$;

create or replace function public.set_engagement(p_actor uuid, p_record uuid, p_value smallint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  perform set_config('app.actor_id', p_actor::text, true);
  select ar.status, cs.teacher_id into r from public.attendance_records ar
    join public.class_sessions cs on cs.id = ar.session_id where ar.id = p_record;
  if not found or r.teacher_id <> p_actor then return jsonb_build_object('result','NOT_YOUR_CLASS'); end if;
  if r.status not in ('present','late','early_dismissal') or p_value not between 1 and 3 then
    return jsonb_build_object('result','INVALID_ENGAGEMENT');
  end if;
  update public.attendance_records set engagement = p_value, updated_at = now() where id = p_record;
  return jsonb_build_object('result','OK');
end $$;

-- Sprint 2 close: steps 1–4 of Guide §10.5 (time-out, default engagement, confirmed cuts, absent).
create or replace function public.close_session(p_actor uuid, p_session uuid, p_cut_learners uuid[], p_auto boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.class_sessions; v_now timestamptz := now();
begin
  perform set_config('app.actor_id', coalesce(p_actor::text, ''), true);
  select * into v from public.class_sessions where id = p_session for update;
  if not found then return jsonb_build_object('result','SESSION_NOT_FOUND'); end if;
  if not p_auto and v.teacher_id <> p_actor then return jsonb_build_object('result','NOT_YOUR_CLASS'); end if;
  if v.status <> 'open' then return jsonb_build_object('result','SESSION_NOT_OPEN'); end if;

  update public.attendance_records
     set time_out = least(v_now, v.ends_at), updated_at = v_now
   where session_id = p_session and status in ('present','late') and time_out is null;
  update public.attendance_records set engagement = 1, updated_at = v_now
   where session_id = p_session and status in ('present','late','early_dismissal') and engagement is null;
  if not p_auto then
    insert into public.attendance_records (session_id, learner_id, status, entry_method, recorded_by, reason, engagement)
    select p_session, e.learner_id, 'cut_class', 'manual', p_actor,
           'Confirmed at close: present earlier today, missing this class', 0
    from public.enrollments e
    where e.section_id = v.section_id and e.term_id = v.term_id
      and e.learner_id = any(coalesce(p_cut_learners, '{}'::uuid[]))
    on conflict (session_id, learner_id) do nothing;
  end if;
  insert into public.attendance_records (session_id, learner_id, status, entry_method, recorded_by, engagement)
  select p_session, e.learner_id, 'absent', 'system', p_actor, 0
  from public.enrollments e
  where e.section_id = v.section_id and e.term_id = v.term_id
  on conflict (session_id, learner_id) do nothing;

  update public.class_sessions
     set status = 'closed', closed_at = v_now, closed_by = p_actor,
         auto_closed = p_auto, notices_confirmed = not p_auto
   where id = p_session;
  return jsonb_build_object('result','OK');
end $$;

select private.lock_down_public_functions();

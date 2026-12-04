create table public.notifications (
  id                   uuid primary key default gen_random_uuid(),
  learner_id           uuid not null references public.learners(user_id),
  guardian_id          uuid references public.guardians(id),       -- null when skipped: no contact on file
  event_type           public.notif_event not null,
  attendance_record_id uuid references public.attendance_records(id) on delete set null,
  conversion_id        uuid references public.attendance_conversions(id),
  dedupe_key           text not null unique,                        -- duplicate prevention
  status               public.notif_status not null default 'queued',
  skip_reason          text,       -- no_contact_on_file | contact_not_verified | no_consent | sms_disabled
  message              text check (message is null or char_length(message) <= 160),   -- set when sent
  provider_message_id  text,
  attempts             smallint not null default 0,
  next_attempt_at      timestamptz not null default now(),
  claimed_at           timestamptz,                                 -- set when a dispatcher claims the row
  last_error           text,
  submitted_at         timestamptz,
  status_checked_at    timestamptz,
  final_status_at      timestamptz,
  created_at           timestamptz not null default now(),
  check (status <> 'skipped' or skip_reason is not null)
);
create index notifications_queue   on public.notifications (status, next_attempt_at);
create index notifications_learner on public.notifications (learner_id);

create table public.audit_log (
  id         bigint generated always as identity primary key,
  actor_id   uuid,
  action     text not null,          -- INSERT | UPDATE | DELETE | or a named action
  table_name text not null,
  record_id  text,
  old_data   jsonb,
  new_data   jsonb,
  reason     text,
  created_at timestamptz not null default now()
);

-- Generic audit trigger. RPCs set app.actor_id / app.reason with set_config(..., true).
create or replace function private.audit_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := coalesce(nullif(current_setting('app.actor_id', true), '')::uuid, auth.uid());
  v_reason text := nullif(current_setting('app.reason', true), '');
begin
  insert into public.audit_log (actor_id, action, table_name, record_id, old_data, new_data, reason)
  values (v_actor, tg_op, tg_table_name,
          coalesce((case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'id', ''),
          case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end,
          v_reason);
  return coalesce(new, old);
end $$;

create trigger audit_attendance after insert or update or delete on public.attendance_records
  for each row execute function private.audit_row();
create trigger audit_schedules  after insert or update or delete on public.schedules
  for each row execute function private.audit_row();
create trigger audit_entries    after update or delete on public.schedule_entries
  for each row execute function private.audit_row();
create trigger audit_guardians  after insert or update or delete on public.guardians
  for each row execute function private.audit_row();
create trigger audit_lg         after insert or update or delete on public.learner_guardians
  for each row execute function private.audit_row();
create trigger audit_roles      after insert or update or delete on public.user_roles
  for each row execute function private.audit_row();
create trigger audit_settings   after update on public.school_settings
  for each row execute function private.audit_row();

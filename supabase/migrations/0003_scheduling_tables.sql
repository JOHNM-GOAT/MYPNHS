create table public.time_slots (
  id          uuid primary key default gen_random_uuid(),
  term_id     uuid not null references public.terms(id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 1 and 5),   -- ISO: 1 = Monday
  period_no   smallint not null check (period_no between 1 and 20),
  start_time  time not null,
  end_time    time not null,
  kind        public.slot_kind not null,
  check (end_time > start_time),
  unique (term_id, day_of_week, period_no)
);

create table public.teacher_unavailability (       -- JHS classes of cross-level teachers, ARAL, auxiliary duties
  id          uuid primary key default gen_random_uuid(),
  term_id     uuid not null references public.terms(id) on delete cascade,
  teacher_id  uuid not null references public.teachers(user_id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 1 and 5),
  start_time  time not null,
  end_time    time not null,
  reason      public.unavail_reason not null,
  note        text,
  check (end_time > start_time)
);
create index teacher_unavail_lookup on public.teacher_unavailability (term_id, teacher_id);

create table public.teaching_loads (               -- D-13: loading is INPUT
  id                 uuid primary key default gen_random_uuid(),
  term_id            uuid not null references public.terms(id) on delete cascade,
  section_id         uuid not null references public.sections(id),
  subject_id         uuid not null references public.subjects(id),
  teacher_id         uuid not null references public.teachers(user_id),
  meetings_per_week  smallint not null check (meetings_per_week between 1 and 10),
  room_type_override public.room_type,
  unique (term_id, section_id, subject_id)
);
create index teaching_loads_teacher on public.teaching_loads (term_id, teacher_id);

create table public.schedule_runs (
  id           uuid primary key default gen_random_uuid(),
  term_id      uuid not null references public.terms(id),
  status       public.run_status not null default 'queued',
  options      jsonb not null default '{}'::jsonb,
  requested_by uuid not null references public.profiles(id),
  schedule_id  uuid,                                   -- FK added below
  report       jsonb,                                  -- Layer-1 findings + solver summary
  error        text,
  created_at   timestamptz not null default now(),
  started_at   timestamptz,
  finished_at  timestamptz
);

create table public.schedules (
  id             uuid primary key default gen_random_uuid(),
  term_id        uuid not null references public.terms(id),
  version        int  not null,
  status         public.schedule_status not null default 'draft',
  run_id         uuid references public.schedule_runs(id),
  created_by     uuid not null references public.profiles(id),
  submitted_by   uuid references public.profiles(id),
  submitted_at   timestamptz,
  reviewed_by    uuid references public.profiles(id),   -- last return
  reviewed_at    timestamptz,
  review_comment text,
  approved_by    uuid references public.profiles(id),
  approved_at    timestamptz,
  created_at     timestamptz not null default now(),
  unique (term_id, version)
);
create unique index schedules_one_published on public.schedules (term_id) where status = 'published';
alter table public.schedule_runs
  add constraint schedule_runs_schedule_fk foreign key (schedule_id) references public.schedules(id);

create table public.schedule_entries (
  id               uuid primary key default gen_random_uuid(),
  schedule_id      uuid not null references public.schedules(id) on delete cascade,
  teaching_load_id uuid not null references public.teaching_loads(id),
  time_slot_id     uuid not null references public.time_slots(id),
  room_id          uuid not null references public.rooms(id),
  teacher_id       uuid not null,        -- copied from teaching_loads by trigger
  section_id       uuid not null,        -- copied from teaching_loads by trigger
  is_manual_edit   boolean not null default false,
  -- Hard rule "no double booking", enforced by the DB even for manual edits.
  -- DEFERRABLE so a swap of two entries can happen inside one transaction.
  constraint se_no_teacher_double unique (schedule_id, time_slot_id, teacher_id) deferrable initially deferred,
  constraint se_no_section_double unique (schedule_id, time_slot_id, section_id) deferrable initially deferred,
  constraint se_no_room_double    unique (schedule_id, time_slot_id, room_id)    deferrable initially deferred
);

create or replace function private.schedule_entry_fill() returns trigger
language plpgsql set search_path = '' as $$
begin
  select tl.teacher_id, tl.section_id into new.teacher_id, new.section_id
  from public.teaching_loads tl where tl.id = new.teaching_load_id;
  if new.teacher_id is null then raise exception 'teaching load % not found', new.teaching_load_id; end if;
  return new;
end $$;
create trigger schedule_entries_fill before insert or update of teaching_load_id
  on public.schedule_entries for each row execute function private.schedule_entry_fill();

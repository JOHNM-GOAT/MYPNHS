create table public.class_sessions (
  id               uuid primary key default gen_random_uuid(),
  schedule_entry_id uuid not null references public.schedule_entries(id) on delete restrict,
  term_id          uuid not null references public.terms(id),
  session_date     date not null,                       -- Manila calendar date
  starts_at        timestamptz not null,
  ends_at          timestamptz not null,
  teacher_id       uuid not null references public.teachers(user_id),
  section_id       uuid not null references public.sections(id),
  subject_id       uuid not null references public.subjects(id),
  room_id          uuid not null references public.rooms(id),
  status           public.session_status not null default 'scheduled',
  opened_at        timestamptz,
  opened_by        uuid references public.profiles(id),
  closed_at        timestamptz,
  closed_by        uuid references public.profiles(id),
  auto_closed      boolean not null default false,
  notices_confirmed boolean not null default true,     -- false after auto-close until teacher confirms (D-17)
  check (ends_at > starts_at),
  unique (schedule_entry_id, session_date)
);
create index class_sessions_teacher_date on public.class_sessions (teacher_id, session_date);
create index class_sessions_section_date on public.class_sessions (section_id, session_date);
create index class_sessions_status_end   on public.class_sessions (status, ends_at);

create table public.attendance_records (
  id              uuid primary key default gen_random_uuid(),
  session_id      uuid not null references public.class_sessions(id) on delete cascade,
  learner_id      uuid not null references public.learners(user_id),
  status          public.attendance_status not null,
  is_excused      boolean not null default false,    -- excused LATE or AUTHORIZED early dismissal
  time_in         timestamptz,
  time_out        timestamptz,
  entry_method    public.entry_method not null,
  recorded_by     uuid references public.profiles(id),
  reason          text,
  engagement      smallint check (engagement between 0 and 3),
  scan_lat        double precision,
  scan_lng        double precision,
  scan_accuracy_m numeric(7,1),
  scan_distance_m numeric(7,1),
  device_hash     text,                               -- flags one device used for several learners
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (session_id, learner_id),                    -- duplicate prevention
  check (not is_excused or status in ('late','early_dismissal')),
  check (entry_method <> 'manual' or coalesce(length(trim(reason)), 0) > 0),
  check (status <> 'excused' or coalesce(length(trim(reason)), 0) > 0),
  check (status not in ('present','late','early_dismissal') or time_in is not null),
  check (status <> 'early_dismissal' or time_out is not null),
  check (status not in ('absent','excused','cut_class') or coalesce(engagement, 0) = 0),
  check (status not in ('present','late','early_dismissal') or engagement is null or engagement between 1 and 3),
  check (time_out is null or time_in is null or time_out >= time_in)
);
create index attendance_learner on public.attendance_records (learner_id);

create table public.attendance_conversions (        -- D-09
  id                uuid primary key default gen_random_uuid(),
  learner_id        uuid not null references public.learners(user_id),
  week_start        date not null check (extract(isodow from week_start) = 1),
  seq               smallint not null check (seq >= 1),
  source_record_ids uuid[] not null,
  status            text not null default 'active' check (status in ('active','revoked')),
  created_at        timestamptz not null default now(),
  revoked_at        timestamptz
);
create unique index conversions_active_unique
  on public.attendance_conversions (learner_id, week_start, seq) where status = 'active';

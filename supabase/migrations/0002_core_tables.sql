create table public.profiles (
  id                   uuid primary key references auth.users(id) on delete cascade,
  username             text not null unique,            -- employee id / LRN / 09XXXXXXXXX / email
  full_name            text not null,
  is_active            boolean not null default true,
  created_at           timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid not null references public.profiles(id) on delete cascade,
  role    public.app_role not null,
  primary key (user_id, role)
);

create table public.school_settings (
  id                          smallint primary key default 1 check (id = 1),
  school_name                 text    not null default 'Paoay National High School',
  late_grace_minutes          smallint not null default 10 check (late_grace_minutes between 0 and 60),
  qr_window_seconds           smallint not null default 15 check (qr_window_seconds between 5 and 120),
  session_open_early_minutes  smallint not null default 15 check (session_open_early_minutes between 0 and 60),
  auto_close_after_minutes    smallint not null default 30 check (auto_close_after_minutes between 5 and 240),
  geofence_enabled            boolean  not null default true,
  geofence_radius_m           numeric(6,1) not null default 10  check (geofence_radius_m between 3 and 500),
  geofence_max_accuracy_m     numeric(6,1) not null default 30  check (geofence_max_accuracy_m between 5 and 1000),
  conversion_threshold        smallint not null default 3 check (conversion_threshold between 2 and 10),
  sms_enabled                 boolean  not null default false,       -- turn on only after consent + approval
  updated_at                  timestamptz not null default now()
);
insert into public.school_settings default values;

create table public.terms (
  id          uuid primary key default gen_random_uuid(),
  school_year text not null check (school_year ~ '^\d{4}-\d{4}$'),
  semester    smallint not null check (semester in (1,2)),
  start_date  date not null,
  end_date    date not null,
  is_current  boolean not null default false,
  check (end_date > start_date),
  unique (school_year, semester)
);
create unique index terms_one_current on public.terms (is_current) where is_current;

create table public.calendar_exceptions (           -- holidays, suspensions: no classes
  term_id uuid not null references public.terms(id) on delete cascade,
  day     date not null,
  reason  text not null,
  primary key (term_id, day)
);

create table public.programs (                       -- strands/tracks: STEM, ABM, HUMSS, TVL-ICT …
  id   uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null
);

create table public.program_heads (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  program_id uuid not null references public.programs(id) on delete cascade,
  primary key (user_id, program_id)
);

create table public.teachers (
  user_id                    uuid primary key references public.profiles(id) on delete cascade,
  employee_id                text not null unique,
  position                   text not null,                 -- e.g. 'Teacher III', 'Master Teacher I', 'Head Teacher III'
  specialization             text,
  max_daily_teaching_minutes smallint not null default 360 check (max_daily_teaching_minutes between 60 and 480),
  can_overload               boolean  not null default false,  -- true only for master/head teachers (Fig 26)
  overload_daily_minutes     smallint not null default 0 check (overload_daily_minutes between 0 and 180),
  is_cross_level             boolean  not null default false,
  check (can_overload or overload_daily_minutes = 0)
);

create table public.rooms (
  id                uuid primary key default gen_random_uuid(),
  name              text not null unique,
  room_type         public.room_type not null default 'classroom',
  latitude          double precision check (latitude  between -90  and 90),
  longitude         double precision check (longitude between -180 and 180),
  geofence_radius_m numeric(6,1) check (geofence_radius_m between 3 and 500),   -- null → school default
  check ((latitude is null) = (longitude is null))
);

create table public.subjects (
  id                 uuid primary key default gen_random_uuid(),
  code               text not null unique,
  name               text not null,
  grade_level        smallint not null check (grade_level in (11,12)),
  program_id         uuid references public.programs(id),   -- null = core subject
  required_room_type public.room_type                          -- null = section's home room
);

create table public.teacher_qualifications (
  teacher_id uuid not null references public.teachers(user_id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  primary key (teacher_id, subject_id)
);

create table public.sections (
  id           uuid primary key default gen_random_uuid(),
  school_year  text not null check (school_year ~ '^\d{4}-\d{4}$'),
  grade_level  smallint not null check (grade_level in (11,12)),
  program_id   uuid not null references public.programs(id),
  name         text not null,                               -- '11 – STEM A'
  adviser_id   uuid references public.teachers(user_id) on delete set null,
  home_room_id uuid references public.rooms(id) on delete set null,
  unique (school_year, name)
);

create table public.learners (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  lrn        text not null unique check (lrn ~ '^\d{12}$'),
  first_name text not null,
  last_name  text not null
);

create table public.enrollments (
  term_id    uuid not null references public.terms(id) on delete cascade,
  learner_id uuid not null references public.learners(user_id) on delete cascade,
  section_id uuid not null references public.sections(id) on delete restrict,
  primary key (term_id, learner_id)
);
create index enrollments_section_term on public.enrollments (section_id, term_id);

create table public.guardians (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid unique references public.profiles(id) on delete set null,  -- null if no login
  full_name           text not null,
  mobile_e164         text check (mobile_e164 ~ '^\+639\d{9}$'),
  is_verified         boolean not null default false,
  verified_at         timestamptz,
  verified_by         uuid references public.profiles(id),
  sms_consent         boolean not null default false,
  consent_recorded_at timestamptz,
  last_sms_failed_at  timestamptz,
  check (not is_verified or mobile_e164 is not null),
  check (not sms_consent or consent_recorded_at is not null)
);
create index guardians_user on public.guardians (user_id);

create table public.learner_guardians (
  learner_id   uuid not null references public.learners(user_id) on delete cascade,
  guardian_id  uuid not null references public.guardians(id) on delete cascade,
  relationship text not null,
  receives_sms boolean not null default true,
  primary key (learner_id, guardian_id)
);
create index learner_guardians_guardian on public.learner_guardians (guardian_id);

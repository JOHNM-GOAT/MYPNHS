# MyPNHS Build Guide

**System:** MyPNHS: QR Code Attendance Monitoring with Parent Notification and CP-SAT Class Scheduling
**For:** Paoay National High School (PNHS), Senior High School, S.Y. 2026–2027
**Source of requirements:** Capstone paper *MyPNHS* (Arciaga, Barao, Cac, Ugot, MMSU-CCIS, Oct 2026), Chapters 1–4
**Guide date:** 2026-11-26

This guide is the single reference for building MyPNHS. The paper contradicts itself in a few places, and this guide settles each one. Every resolution is recorded in Section 1 (Decisions Log). When the paper and this guide disagree, **follow this guide**, then update the paper with the edits in Section 19.

---

## Table of Contents

0. [How to Use This Guide](#0-how-to-use-this-guide)
1. [Decisions Log](#1-decisions-log)
2. [Scope](#2-scope)
3. [Architecture](#3-architecture)
4. [Tech Stack](#4-tech-stack)
5. [Repository Layout](#5-repository-layout)
6. [Environment Setup and Sprint 0 Spikes](#6-environment-setup-and-sprint-0-spikes)
7. [Database Schema](#7-database-schema)
8. [Security: RLS, Function Grants, Role Matrix](#8-security-rls-function-grants-role-matrix)
9. [Authentication and Accounts](#9-authentication-and-accounts)
10. [Module A: QR Attendance and Class Sessions](#10-module-a-qr-attendance-and-class-sessions)
11. [Module B: Attendance Rules (Weekly Conversion)](#11-module-b-attendance-rules-weekly-conversion)
12. [Module C: Parent Notification (SMS)](#12-module-c-parent-notification-sms)
13. [Module D: CP-SAT Class Scheduling](#13-module-d-cp-sat-class-scheduling)
14. [Screens and Routes](#14-screens-and-routes)
15. [Background Jobs](#15-background-jobs)
16. [Testing Strategy and Test-Case Catalogue](#16-testing-strategy-and-test-case-catalogue)
17. [Sprint Plan](#17-sprint-plan)
18. [Deployment and Pilot Checklist](#18-deployment-and-pilot-checklist)
19. [Paper Edits Needed](#19-paper-edits-needed)
20. [Items to Confirm with PNHS](#20-items-to-confirm-with-pnhs)
- [Appendix A: Error and Result Codes](#appendix-a-error-and-result-codes)
- [Appendix B: SMS Templates](#appendix-b-sms-templates)

---

## 0. How to Use This Guide

- Build in the sprint order of Section 17. Each sprint lists its deliverables, acceptance criteria and test IDs from Section 16.
- The SQL in Section 7, Section 8 and the module sections **is the schema**. Put it into Supabase migrations in the order given.
- The two **Sprint 0 spikes** (Section 6.4) must pass before Sprint 1. They prove the riskiest platform assumptions: OR-Tools fitting on Vercel, and synthetic login emails.
- Times are **Asia/Manila (UTC+8, no DST)** everywhere. Servers run in UTC. Every "today", "this week" and late cutoff must be computed in Manila time. Section 10.9 lists the exact rules.

---

## 1. Decisions Log

These decisions settle ambiguities and contradictions in the paper. The IDs are referenced throughout.

| ID | Topic | Paper says | Decision |
|---|---|---|---|
| D-01 | SMS triggers | Ch.1/1.6/2.4: SMS every session (present/absent/early dismissal). Table 4, Fig 16, Fig 21: exceptions only. | **Exceptions only.** SMS for: absent, late (unexcused), cut class, early dismissal (authorized or not), weekly conversion. No SMS for "present" or "excused". |
| D-02 | Solver hosting | 2.4: Vercel Python. 4.3: "hosting not yet selected". | **Vercel Python function** in its own Vercel project (`solver/`). Pure compute: no database access. |
| D-03 | SMS gateway | "Provider to be chosen" | **Semaphore** (semaphore.co, PH). A **mock provider** is used in development and tests. |
| D-04 | Parent login | Not specified (Fig 40 shows a parent view) | **School-issued account.** The username is the guardian's mobile number (`09XXXXXXXXX`), with a temporary password that must be changed on first login. |
| D-05 | Per-subject time-out | Required but no mechanism given | **Set at session close.** Present/late learners get `time_out = least(close time, scheduled end)`. Early leavers get their time-out from the teacher's "Early dismissal" entry. One scan per learner per session. |
| D-06 | Late cutoff | Not specified (Fig 34 hints 10 min) | Scan after **scheduled start + `late_grace_minutes`** (school setting, default **10**) is **Late**. Server time only. |
| D-07 | Cutting class | No detection rule | **The system suggests, the teacher confirms.** At close, the system lists "possible cuts": learners with Present/Late in an earlier session of the same section on the same day and no record now. The teacher ticks the ones to mark **Cut class**. All others with no record become **Absent**. Nothing is marked as a cut automatically. |
| D-08 | Geofence failure | Methodology says ≤10 m. The sequence diagrams omit it. | **Reject the scan** with a reason (location off / imprecise / too far / room location not set). The teacher can use manual entry. Radius and maximum GPS accuracy are settings (defaults 10 m and 30 m), per room override allowed. |
| D-09 | Weekly conversion | "3 unexcused lates or cuts in a week = 1 absence" | **Combined counter** (lates + cuts, all subjects), **Mon–Fri week in Manila time**, every 3rd strike adds 1 converted absence (3→1, 6→2). Resets each Monday, no carry-over. Excused items do not count. Original records are never altered. Conversions are separate, flagged rows that are **recomputed idempotently** and revoked if the source records change. |
| D-10 | "AI" wording | Figures say "AI creates a draft". Sec 1.6 says CP-SAT, no machine learning. | UI says **"Generate draft (CP-SAT)"** / "auto-generated draft". The word "AI" never appears in the UI. |
| D-11 | Time grid | Only in mockups (Fig 26/28) | The mockup grid is seeded as **editable defaults** per term (Section 13.2). |
| D-12 | Excuse / authorization | Not specified | **Subject teacher** (for own sessions) **and class adviser** (for own section) may mark Excused / authorized early dismissal / excused late. **A reason is required.** Audit-logged. |
| D-13 | Teacher assignment | Sec 1.2: "will not assign teachers". Fig 26/27 imply the solver assigns. | **Teacher loading is input.** Registrar/head teachers encode *Teacher × Subject × Section × meetings/week*. Layer 1 checks specialization and load limits. **CP-SAT assigns only day/period and room.** |
| D-14 | Engagement 0–3 | 1.6: 0–3 teacher-recorded. Fig 34: buttons 1–3, 0 automatic. | **0 is automatic** for Absent/Excused/Cut. The teacher records **1–3** for Present/Late/Early dismissal. Any value still unset at close defaults to **1**. It never affects grades. |
| D-15 | Multiple roles | Class diagram: one `role` field. Sec 4.2: users may hold several roles. | `user_roles` table (many roles per user). **Class Adviser is not a role**: it is derived from `sections.adviser_id`. |
| D-16 | QR token storage | Class diagram stores `qrToken`/`tokenExpiry` on ClassSession | **Tokens are not stored.** Token = HMAC-SHA256(server secret, session id + time window). Nothing secret is kept in the database, so nothing secret can leak through RLS. |
| D-17 | Auto-close | Not specified | Sessions left open more than `auto_close_after_minutes` (default 30) after their end are **auto-closed** with the same rules, **but no SMS is queued** until the teacher presses "Confirm & send notices". Sessions never opened become **Not held** (no records, no SMS, flagged). |
| D-18 | Deployment shape | One Vercel project implied | **Two Vercel projects** from one repository: `web/` (Next.js) and `solver/` (FastAPI + OR-Tools). This avoids `/api` route collisions and keeps the Python bundle separate. |
| D-19 | Recurring jobs | Not specified | **Supabase `pg_cron` (+ `pg_net`)**, because Vercel Hobby crons run only once a day. |
| D-20 | Delivery status | "Log delivery status" | Semaphore's **"Sent" means accepted by the carrier**, not proven received. Reports call it **"Sent (carrier-accepted)"**, consistent with Sec 1.5 and 3.7.6. |
| D-21 | Early-dismissal SMS | Ch.1 includes it | Sent for both authorized and unauthorized early dismissal, with different wording. |
| D-22 | Login identifiers | Fig 23: "Employee ID or email" (staff), LRN (learners) | Login accepts **Employee ID, LRN, guardian mobile number, or a real email** (for staff created with a DepEd email). Section 9.2. |

---

## 2. Scope

### 2.1 In scope (from the paper, Sec 1.5 and Table 4)

- SHS of PNHS only, Grade 11 and 12.
- Four modules: CP-SAT scheduling, QR per-subject attendance with manual fallback, SMS parent notification, RBAC.
- Weekly 3-strike conversion, engagement score (0–3), audit trail.
- Guardian contact management with verification and consent.
- Role dashboards and views (Figs 23–40).
- CSV import of learners/teachers (Fig 25 "Import from LIS (CSV)"). This is file import only, **not** a direct LIS connection.
- An "SF2 summary" CSV export as an aid (Fig 30). It **does not replace** SF2.

### 2.2 Out of scope (paper Sec 1.5)

Grades, missed-requirement or activity notices, enrollment, clearance, faculty evaluation, announcements, JHS attendance, direct LIS integration, contacting external authorities, substitute-teacher handling, offline QR scanning (scans need a connection; manual entry is the fallback).

---

## 3. Architecture

### 3.1 Component diagram

```
 School Head / Registrar /      Subject Teachers /        Learners             Parents / Guardians
 Program Heads (desktop)        Advisers (phone)          (phone)              (phone; basic phone → SMS only)
            \                        |                       |                       /
             \______________________ | ______________________|______________________/
                                     | HTTPS (PWA in browser: camera + Geolocation API)
                        ┌────────────▼─────────────────────────────┐
                        │ web/  Next.js (App Router) on Vercel     │
                        │  • pages (RSC) read via user session     │
                        │  • server actions / route handlers:      │
                        │    authz, QR token, scan validation,     │
                        │    geofence, Layer-1 checks, SMS sender  │
                        └──┬───────────────┬──────────────────┬────┘
              supabase-js  │               │ HTTPS + Bearer   │ HTTPS form POST
     (user JWT → RLS;      │               │ secret           │
      secret key → RPC)    │               │                  │
        ┌──────────────────▼──┐   ┌────────▼───────────┐   ┌──▼──────────────┐
        │ Supabase            │   │ solver/ FastAPI +  │   │ Semaphore SMS   │──SMS──▶ guardian phone
        │ Postgres + Auth +   │   │ OR-Tools CP-SAT    │   │ API             │
        │ RLS + pg_cron/pg_net│   │ (Vercel Python fn) │   └─────────────────┘
        └──────────┬──────────┘   └────────────────────┘
                   │ pg_cron every minute: POST /api/cron/notifications (web)
                   └──────────────────────────────────────────────────────▶
```

### 3.2 Rules of the architecture

1. **Reads** from pages use the **user's** Supabase session, so RLS applies to every read.
2. **Writes that change attendance, schedules or notifications** go through **Postgres functions (RPC)** that are executable **only by `service_role`**. Next.js server code:
   1. authenticates the user,
   2. checks the role and scope,
   3. calls the RPC with the secret key and passes `p_actor` (the verified user id).

   Each RPC **re-checks** permission using `p_actor`. This is defense in depth (OWASP A01).
3. **Simple reference-data CRUD** (rooms, subjects, sections, loads, time slots, guardians) may use the user's session directly. RLS write policies restrict it to staff.
4. The **solver is stateless.** Next.js builds the problem JSON, the solver returns assignments, and Next.js saves them via RPC.
5. **Secrets never reach the browser:** `SUPABASE_SECRET_KEY`, `QR_SIGNING_SECRET`, `SOLVER_SHARED_SECRET`, `CRON_SECRET`, `SEMAPHORE_API_KEY`. Files using them start with `import 'server-only'`.

### 3.3 Key flows

**QR attendance:**
1. The teacher opens the session (RPC `open_session`).
2. The teacher's screen polls `GET /api/sessions/{id}/qr` every window (15 s) and draws the QR.
3. The learner scans. The browser gets the location and `POST /api/attendance/scan`.
4. Next.js verifies the HMAC and window, checks the session and enrollment, runs the geofence check, then calls RPC `record_scan`.
5. The teacher closes the session (RPC `close_session`). This sets time-outs, absents and cuts, recomputes conversions and queues notifications.
6. Next.js `after()` triggers the SMS dispatch.

**Scheduling:**
1. Staff encode the inputs.
2. `POST /api/schedule/runs` runs **Layer 1** (TypeScript validation). If there are errors, it returns 422 with the list.
3. A run row is created. `after()` POSTs the problem to the solver (**Layer 2**, ≤240 s).
4. RPC `save_generated_schedule` stores the draft.
5. Staff review and move entries (RPC `move_schedule_entry`), then submit.
6. The School Head approves (RPC `approve_and_publish_schedule`, which generates class sessions) or returns it with a comment.

**SMS:**
- `pg_cron` calls `/api/cron/notifications` every minute.
- The handler claims queued rows, composes ≤160-character GSM-7 messages, sends via Semaphore, and stores the message id.
- Later runs poll the status until it is final. Failures are retried up to 3 times, then flagged.

---

## 4. Tech Stack

| Layer | Choice | Notes |
|---|---|---|
| Frontend + server | **Next.js (App Router), TypeScript, React** | Use the current stable major (15.x or 16.x). In **Next 16 the middleware file is `proxy.ts`**. In 15 it is `middleware.ts`. |
| Styling | **Tailwind CSS v4** (installed by `create-next-app`), optional shadcn/ui | Colors from the mockups: deep purple `#2B1D5C`-ish primary, yellow accent. |
| PWA | `app/manifest.ts` + icons | Installable. No offline writes. |
| Validation | **zod** | All server action and route inputs. |
| QR generate | **qrcode** (npm) | Renders to canvas on the teacher screen. |
| QR scan | **qr-scanner** (nimiq) | Uses BarcodeDetector where available, with a worker fallback. |
| Dates | built-in `Intl.DateTimeFormat` with `timeZone: 'Asia/Manila'` (+ optional **date-fns** for formatting) | Manila time helpers (Section 10.9). |
| CSV | **papaparse** | Imports and exports. |
| DB / Auth | **Supabase** (Postgres 15+/17, Auth, RLS, pg_cron, pg_net, Vault) | Region **Southeast Asia (Singapore)**. |
| Supabase client | **@supabase/supabase-js** + **@supabase/ssr** | Cookie-based SSR auth. |
| Scheduler | **Python 3.12, FastAPI, pydantic v2, ortools ≥ 9.10 < 10** | CP-SAT snake_case API. |
| SMS | **Semaphore API v4** | Form-encoded POST. |
| Hosting | **Vercel** (2 projects), **Supabase Cloud** | Vercel Hobby is for non-commercial use. It is fine for the capstone pilot. A real school deployment should move to Pro. |
| Tests | **Vitest**, **Playwright**, **pgTAP** (`supabase test db`), **pytest** | Section 16. |
| Tooling | Node 20 LTS or 22 LTS, pnpm or npm, **Supabase CLI** (needs Docker Desktop on Windows), Git + GitHub | |

Pin exact versions in `package.json` / `requirements.txt` when you scaffold, and commit the lockfiles.

---

## 5. Repository Layout

```
mypnhs/
├── README.md
├── docs/
│   └── MyPNHS-Build-Guide.md          ← this file
├── supabase/                          ← Supabase CLI project (run `supabase init` at repo root)
│   ├── config.toml
│   ├── migrations/
│   │   ├── 0001_extensions_enums.sql
│   │   ├── 0002_core_tables.sql
│   │   ├── 0003_scheduling_tables.sql
│   │   ├── 0004_attendance_tables.sql
│   │   ├── 0005_notifications_audit.sql
│   │   ├── 0006_rls_helpers.sql
│   │   ├── 0007_rls_policies.sql
│   │   ├── 0008_rpc_accounts.sql
│   │   ├── 0009_rpc_attendance.sql
│   │   ├── 0010_rpc_rules_notifications.sql
│   │   ├── 0011_rpc_scheduling.sql
│   │   ├── 0012_views.sql
│   │   ├── 0013_grants.sql              ← MUST be last; re-run its body after adding functions
│   │   └── 0014_cron.sql                (applied to remote only; see 15)
│   ├── seed.sql                        ← reference data only (programs, settings, rooms)
│   └── tests/                          ← pgTAP: *.test.sql
├── web/                                ← Vercel project #1 (Root Directory = web)
│   ├── app/
│   │   ├── (auth)/login/page.tsx
│   │   ├── (auth)/change-password/page.tsx
│   │   ├── page.tsx                    ← redirects by role
│   │   ├── staff/…                     ← desktop, sidebar layout (Figs 24–30)
│   │   ├── teacher/…                   ← phone layout, bottom nav (Figs 31–35)
│   │   ├── learner/…                   ← phone layout (Figs 36–39)
│   │   ├── scan/page.tsx               ← entry from phone camera (?t=token)
│   │   ├── guardian/page.tsx           ← Fig 40
│   │   ├── api/attendance/scan/route.ts
│   │   ├── api/sessions/[id]/qr/route.ts
│   │   ├── api/schedule/runs/route.ts
│   │   ├── api/cron/notifications/route.ts
│   │   └── manifest.ts
│   ├── lib/
│   │   ├── supabase/{server.ts, browser.ts, admin.ts}
│   │   ├── auth/{require-user.ts, username.ts}
│   │   ├── qr/token.ts
│   │   ├── geo/distance.ts
│   │   ├── time/manila.ts
│   │   ├── sms/{compose.ts, gsm.ts, phone.ts, provider.ts, semaphore.ts, mock.ts, dispatch.ts}
│   │   ├── scheduling/{validate-inputs.ts, build-problem.ts}
│   │   └── database.types.ts           ← generated
│   ├── proxy.ts  (or middleware.ts on Next 15)
│   ├── tests/  (vitest unit)   e2e/ (playwright)
│   └── scripts/seed-demo.ts            ← creates demo auth users + data via admin API
└── solver/                             ← Vercel project #2 (Root Directory = solver)
    ├── api/
    │   ├── solve.py                    ← FastAPI app; route /api/solve
    │   └── _mypnhs_solver/             ← underscore: Vercel does NOT turn it into a function
    │       ├── __init__.py
    │       ├── schema.py               ← pydantic models
    │       └── model.py                ← CP-SAT model
    ├── tests/test_model.py
    ├── requirements.txt
    ├── .python-version                 ← 3.12
    └── vercel.json
```

---

## 6. Environment Setup and Sprint 0 Spikes

### 6.1 Accounts to create (Sprint 0, day 1)

1. **GitHub** organization or repository (private).
2. **Supabase**: one project for **dev/pilot**, region Singapore. Optionally a second project for production later.
3. **Vercel**: import the repository **twice**:
   - project `mypnhs-web`, Root Directory `web`, framework Next.js
   - project `mypnhs-solver`, Root Directory `solver`, framework "Other"
4. **Semaphore**: create the account, buy a small credit load, and **apply for a Sender Name** (e.g., `PNHS` or `MyPNHS`) **immediately**. Approval takes days. Until then, the default sender is used.

### 6.2 Supabase project settings

- **Authentication → Sign In / Providers:**
  - Email provider **on**.
  - **"Allow new users to sign up": OFF.** Only staff create accounts, through the admin API.
  - Confirm email: irrelevant, because users are created with `email_confirm: true`.
  - Minimum password length: **8**.
- **API keys:** use the new **publishable key** (`sb_publishable_…`) in the browser and the **secret key** (`sb_secret_…`) on the server only. The legacy `anon`/`service_role` keys also work if needed.
- **Database → Extensions:** enable `pg_cron` and `pg_net`. `pgcrypto` is on by default.
- **Free-tier caveat:** free projects **pause after ~7 days without activity**. Restore before demos and the pilot, or use Pro during the pilot.

### 6.3 Environment variables

**web/** (Vercel project `mypnhs-web` + `web/.env.local`):

| Name | Example | Exposed to browser |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://xxxx.supabase.co` | yes |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…` | yes |
| `SUPABASE_SECRET_KEY` | `sb_secret_…` | **no** |
| `APP_URL` | `https://mypnhs-web.vercel.app` | no |
| `AUTH_EMAIL_DOMAIN` | `accounts.<a-domain-the-team-controls>` | no |
| `QR_SIGNING_SECRET` | 32+ random bytes, base64 (`openssl rand -base64 32`) | **no** |
| `SOLVER_URL` | `https://mypnhs-solver.vercel.app/api/solve` | no |
| `SOLVER_SHARED_SECRET` | random 32 bytes | **no** |
| `CRON_SECRET` | random 32 bytes | **no** |
| `SMS_PROVIDER` | `mock` (dev/test) or `semaphore` | no |
| `SEMAPHORE_API_KEY` | from Semaphore dashboard | **no** |
| `SEMAPHORE_SENDER_NAME` | `PNHS` (after approval) | no |

**solver/**: `SOLVER_SHARED_SECRET` (same value as web).

Never commit `.env*` files. Add them to `.gitignore`.

### 6.4 Sprint 0 spikes (must pass before Sprint 1)

**Spike S0-1: OR-Tools on Vercel.**
1. Deploy `solver/` with the minimal `api/solve.py` from Section 13.6, which includes a `GET /api/solve` health route that returns the `ortools` version.
2. Confirm:
   - (a) the build succeeds and the function bundle is within Vercel's size limit;
   - (b) `GET` returns the version;
   - (c) a `POST` with the 2-section sample problem in `solver/tests` returns `OPTIMAL` in under 10 s.
3. **If (a) fails**, host the same FastAPI app on Render/Railway/Fly.io (Docker) and change only `SOLVER_URL`. Nothing else in this guide changes.

**Spike S0-2: Synthetic login emails.**
1. With the admin API, create a test user `test01@${AUTH_EMAIL_DOMAIN}` with `email_confirm: true`.
2. Sign in with the password through the login form logic (Section 9.2).
3. Confirm no email is sent and that sign-in works.
4. **If Supabase rejects the domain**, use a real subdomain the team controls.

**Spike S0-3: Camera + geolocation over HTTPS on a real phone.**
- Both APIs require a **secure context**.
- Test on a Vercel **preview deployment**, which uses HTTPS. Plain `http://192.168.x.x:3000` does not work on phones.
- Verify on Android Chrome and iOS Safari:
  - the camera opens
  - a QR decodes
  - `getCurrentPosition` returns an accuracy value
- Record the indoor accuracy values seen inside an actual PNHS room. They inform the `geofence_max_accuracy_m` default.

### 6.5 Local development

```bash
# repo root
supabase init                      # once
supabase start                     # needs Docker Desktop running
supabase db reset                  # applies migrations + seed.sql locally
supabase gen types typescript --local > web/lib/database.types.ts

# web
cd web && npm install && npm run dev          # http://localhost:3000
npx tsx scripts/seed-demo.ts                  # demo users + data (local only)

# solver
cd solver && python -m venv .venv && .venv\Scripts\activate   # Windows
pip install -r requirements.txt pytest uvicorn
uvicorn api.solve:app --port 8001 --reload    # SOLVER_URL=http://localhost:8001/api/solve
pytest -q

# push schema to the cloud project
supabase link --project-ref <ref>
supabase db push
```

---

## 7. Database Schema

All tables live in `public` unless noted. Every table has RLS enabled (Section 8). Use `uuid` primary keys from `gen_random_uuid()`.

### 7.1 `0001_extensions_enums.sql`

```sql
create extension if not exists pgcrypto;

create type public.app_role          as enum ('school_head','registrar','program_head','teacher','learner','guardian');
create type public.slot_kind         as enum ('class','break','lunch','special_program','lac');
create type public.room_type         as enum ('classroom','science_lab','ict_lab','speech_lab','gym','other');
create type public.schedule_status   as enum ('draft','submitted','returned','published','superseded','discarded');
create type public.run_status        as enum ('queued','running','succeeded','infeasible','timeout','failed','invalid_input');
create type public.session_status    as enum ('scheduled','open','closed','not_held','cancelled');
create type public.attendance_status as enum ('present','late','absent','excused','cut_class','early_dismissal');
create type public.entry_method      as enum ('qr','manual','system');
create type public.notif_event       as enum ('absent','late','cut_class','early_dismissal','weekly_conversion');
create type public.notif_status      as enum ('queued','sending','submitted','pending','sent','failed','refunded','skipped');
create type public.unavail_reason    as enum ('jhs_class','aral','auxiliary','other');

create schema if not exists private;   -- RLS helper functions; NOT exposed through the API
```

### 7.2 `0002_core_tables.sql` (people, terms, school structure)

```sql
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
```

### 7.3 `0003_scheduling_tables.sql`

```sql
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
```

> Do not use PostgREST "upsert" (`on_conflict`) on `schedule_entries`. Deferrable constraints cannot be conflict arbiters. All writes go through RPCs.

### 7.4 `0004_attendance_tables.sql`

```sql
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
```

### 7.5 `0005_notifications_audit.sql`

```sql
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
```

(Composite-key tables such as `user_roles` have no `id` column, so their `record_id` is stored as `''`. The full row is still in `new_data`/`old_data`.)

---

## 8. Security: RLS, Function Grants, Role Matrix

### 8.1 Role matrix (paper Table 5 → enforcement)

| Function | School Head | Registrar/Staff | Program Head | Class Adviser | Subject Teacher | Learner | Parent |
|---|---|---|---|---|---|---|---|
| Encode scheduling data, generate drafts | ✔ | ✔ | – | – | – | – | – |
| Review/revise drafts | ✔ | ✔ | – | – | – | – | – |
| Approve & publish | ✔ | – | – | – | – | – | – |
| View published schedule | all | all | program | section | own classes | own section | – |
| Open/close sessions | – | – | – | – | own classes | – | – |
| Scan QR | – | – | – | – | – | own | – |
| Record/correct attendance | – | – | – | excuse only (D-12) | own classes | – | – |
| Record/correct engagement | – | – | – | – | own classes | – | – |
| View attendance & engagement | all | – | program | section | own classes | own | own child |
| Review flags & summaries | all | – | program | section | – | – | – |
| Manage guardian contacts | ✔ | ✔ | – | – | – | – | – |
| Review notification status | all | – | program | section | own classes | – | own child (Fig 40) |
| Receive SMS | – | – | – | – | – | – | own child |
| Manage accounts & roles | ✔ (all roles) | ✔ (teacher/learner/guardian only) | – | – | – | – | – |
| School settings | ✔ | – | – | – | – | – | – |

"Class Adviser" means a teacher where `sections.adviser_id = auth.uid()` (D-15).

### 8.2 `0006_rls_helpers.sql`

All helpers are `security definer`, `stable`, have an empty `search_path`, and live in the non-exposed `private` schema.

```sql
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
```

### 8.3 `0007_rls_policies.sql`

```sql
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
```

### 8.4 `0013_grants.sql`: lock down RPCs (critical)

Supabase grants `EXECUTE` on new `public` functions to `anon` and `authenticated` **by default**. Every privileged RPC must therefore be callable **only** by `service_role`. Otherwise a learner could call `record_scan` directly and skip the QR and geofence checks.

```sql
revoke execute on all functions in schema public from public, anon, authenticated;
grant  execute on all functions in schema public to service_role;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
```

Re-run this migration body (or add a new one) **every time you add a function to `public`**. pgTAP test `TC-SEC-05` (Section 16) asserts that `authenticated` cannot execute any `public` function.

### 8.5 Other security requirements

- Use `supabase.auth.getUser()` or `getClaims()` on the server for identity. **Never trust `getSession()` on the server.**
- `lib/supabase/admin.ts` starts with `import 'server-only'` and is used **only** after `requireUser()` and the role checks have passed.
- Input validation with zod on every server action and route.
- Mask mobile numbers in every list (`0917 ••• 4521`). Show the full number only on the guardian edit form, which is staff-only.
- Security headers in `next.config` (`X-Frame-Options: DENY`, `Referrer-Policy: same-origin`, `Permissions-Policy: camera=(self), geolocation=(self)`, a reasonable CSP).
- Supabase Auth's built-in rate limits protect login. The scan endpoint relies on the HMAC (unguessable) plus the unique constraint.
- Privacy (RA 10173):
  - Show a privacy notice on the login page.
  - Record guardian consent before any SMS.
  - Keep data minimal: no grades, no addresses.
  - School Head-only audit access.
  - Back up the database weekly during the pilot with `supabase db dump`, encrypted and stored per the ethics protocol.

---

## 9. Authentication and Accounts

### 9.1 Account model

- Every person has an `auth.users` row + `profiles` row + ≥1 `user_roles` rows + a role table row (`teachers` / `learners` / `guardians`).
- Staff create all accounts through server actions using `supabase.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { roles, must_change_password: true } })`.
- `app_metadata` is **not editable by users**. It mirrors the roles for **routing only**. Authorization always reads `user_roles`.

### 9.2 Username → email mapping (`lib/auth/username.ts`)

```ts
export function normalizeLoginId(raw: string): string {
  const s = raw.trim();
  if (s.includes('@')) return s.toLowerCase();                 // staff created with real email
  const digits = s.replace(/[\s-]/g, '');
  if (/^(\+?63|0)9\d{9}$/.test(digits)) return '0' + digits.slice(-10);  // guardian mobile → 09XXXXXXXXX
  return s.toLowerCase();                                       // LRN (12 digits) or employee id
}
export function loginEmail(raw: string, domain: string): string {
  const id = normalizeLoginId(raw);
  return id.includes('@') ? id : `${id}@${domain}`;
}
```

LRNs are 12 digits and mobiles are 11 digits starting `09`, so the two can never collide.

### 9.3 First login and password reset

- The proxy/middleware reads the claims. If `app_metadata.must_change_password` is true, it redirects to `/change-password`.
- After `supabase.auth.updateUser({ password })` succeeds, a server action:
  1. sets `app_metadata.must_change_password = false` via the admin API;
  2. calls `supabase.auth.refreshSession()` so the new claims apply.
- "Forgot password?" (Fig 23) shows: *"Ask your class adviser or the registrar to reset your password."* Staff reset it with `auth.admin.updateUserById(id, { password, app_metadata: { …, must_change_password: true } })`. Synthetic emails cannot receive reset mail.

### 9.4 Role management rules (server action `assignRoles`)

- School Head may grant/revoke any role.
- Registrar may grant/revoke only `teacher`, `learner` and `guardian`.
- Nobody can remove their own `school_head` role if they are the last School Head.
- After a change, sync `app_metadata.roles`. This write is audit-logged by the trigger.

### 9.5 Bulk import (Fig 25 "Import from LIS (CSV)")

**Learners CSV columns:**
`lrn,last_name,first_name,section_name,guardian_full_name,guardian_mobile,guardian_relationship`

1. Validate every row first (LRN 12 digits, the section exists, the mobile is valid) and show a preview with errors.
2. Then create accounts in batches of 20.
3. Generate a random 10-character temporary password per account.
4. Produce **printable credential slips** (PDF/print page). Passwords are shown **once** and never stored in plain text.
5. Guardians are created **unverified, without consent, and without a login**. "Create parent login" is a separate action per guardian.

**Teachers CSV columns:** `employee_id,full_name,position,specialization,is_cross_level,email(optional)`.

Account creation is not atomic across `auth.users` and `public`. If the `provision_profile` RPC fails after `createUser`, call `auth.admin.deleteUser(id)` to undo it.

---

## 10. Module A: QR Attendance and Class Sessions

### 10.1 Session lifecycle

```
scheduled ──open_session (teacher, window)──▶ open ──close_session (teacher)──▶ closed
    │                                           └──auto-close job (D-17)──────▶ closed (auto_closed, notices_confirmed=false)
    ├──never opened, ends_at + 30 min passed──▶ not_held
    └──calendar exception / superseded schedule──▶ cancelled
```

- Opening window: from `starts_at − session_open_early_minutes` to `ends_at`.
- Only the session's own `teacher_id` may open or close it.

### 10.2 QR token (`lib/qr/token.ts`)

```ts
import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';

const VERSION = 'v1';
const b64url = (b: Buffer) => b.toString('base64url');

export function currentWindow(windowSeconds: number, nowMs = Date.now()) {
  return Math.floor(nowMs / 1000 / windowSeconds);
}
function sign(secret: string, sessionId: string, window: number) {
  return b64url(createHmac('sha256', Buffer.from(secret, 'base64'))
    .update(`${VERSION}|${sessionId}|${window}`).digest()).slice(0, 22);  // 132 bits
}
export function issueToken(secret: string, sessionId: string, windowSeconds: number, nowMs = Date.now()) {
  const w = currentWindow(windowSeconds, nowMs);
  return {
    token: `${VERSION}.${sessionId}.${w}.${sign(secret, sessionId, w)}`,
    windowEndsAt: new Date((w + 1) * windowSeconds * 1000).toISOString(),
    serverNow: new Date(nowMs).toISOString(),
  };
}
export type VerifyResult = { ok: true; sessionId: string } | { ok: false; code: 'CODE_INVALID' | 'CODE_EXPIRED' };
export function verifyToken(secret: string, token: string, windowSeconds: number, nowMs = Date.now()): VerifyResult {
  const parts = token.split('.');
  if (parts.length !== 4 || parts[0] !== VERSION) return { ok: false, code: 'CODE_INVALID' };
  const [, sessionId, wStr, sig] = parts;
  if (!/^[0-9a-f-]{36}$/i.test(sessionId) || !/^\d+$/.test(wStr)) return { ok: false, code: 'CODE_INVALID' };
  const w = Number(wStr);
  const expected = Buffer.from(sign(secret, sessionId, w));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return { ok: false, code: 'CODE_INVALID' };
  const cur = currentWindow(windowSeconds, nowMs);
  if (w !== cur && w !== cur - 1) return { ok: false, code: 'CODE_EXPIRED' };   // current or previous window only
  return { ok: true, sessionId };
}
```

- **QR content** is a URL: `${APP_URL}/scan?t=${token}`. Learners can scan with the in-app scanner (Fig 37) **or** the phone's camera app. Both land on `/scan`, which asks for location and submits.
- **Validity:** a code is accepted for its own 15-second window plus the next one, so 15–30 s. A photo forwarded later fails with `CODE_EXPIRED`.
- **Teacher screen (Fig 32):**
  1. `GET /api/sessions/{id}/qr` returns `{token, windowEndsAt, serverNow}`.
  2. Compute the clock offset as `serverNow − Date.now()`.
  3. Schedule the next fetch at `windowEndsAt − offset + 200 ms`.
  4. Render with `qrcode.toCanvas(canvas, url, { errorCorrectionLevel: 'M', margin: 2, width: 320 })`.
  5. Show the "New code in N s" countdown.
- `GET /api/sessions/{id}/qr` returns 403 unless the caller is the session teacher, and 409 unless the session is `open`.

### 10.3 Geofence (`lib/geo/distance.ts`)

```ts
export function distanceMeters(a: {lat:number,lng:number}, b: {lat:number,lng:number}) {
  const R = 6371008.8, rad = (d: number) => d * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat/2)**2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng/2)**2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
export type GeoCode = 'OK'|'LOCATION_UNAVAILABLE'|'LOCATION_IMPRECISE'|'TOO_FAR'|'ROOM_LOCATION_NOT_SET';
export function checkGeofence(p: {lat?:number,lng?:number,accuracy?:number} | null,
  room: {lat:number|null,lng:number|null,radius:number}, maxAccuracy: number): {code: GeoCode, distance?: number} {
  if (room.lat == null || room.lng == null) return { code: 'ROOM_LOCATION_NOT_SET' };
  if (!p || p.lat == null || p.lng == null || p.accuracy == null) return { code: 'LOCATION_UNAVAILABLE' };
  if (p.accuracy > maxAccuracy) return { code: 'LOCATION_IMPRECISE' };
  const d = distanceMeters({lat: p.lat, lng: p.lng}, {lat: room.lat, lng: room.lng});
  return d <= room.radius ? { code: 'OK', distance: d } : { code: 'TOO_FAR', distance: d };
}
```

- **Browser call:** `navigator.geolocation.getCurrentPosition(ok, err, { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 })`.
- **Room coordinates:** in Settings → Rooms, staff stand in the room and press **"Use my current location"**. The page takes 5 readings over about 10 s, keeps those with accuracy ≤ 20 m, and saves their average.
- **Pilot tuning:** the radius and maximum accuracy are settings (Sec 1.5 says the radius "will be tested during the pilot and adjusted"). Every scan stores `scan_accuracy_m` and `scan_distance_m`, so the team can report rejection rates.
- **If `geofence_enabled = false`:** the check is skipped and the scan is recorded with a null distance. Changing this setting is audit-logged.
- **Known limitation (state it in the paper):** browser location can be spoofed with developer tools or mock-location apps. The geofence raises the effort needed to cheat but does not prove presence.

### 10.4 Scan endpoint `POST /api/attendance/scan`

Request (zod): `{ token: string, lat?: number, lng?: number, accuracy?: number, deviceHash?: string }`.

Steps, in order (the first failure returns its code, from Appendix A):

1. `getUser()`. If there is no user → `NOT_SIGNED_IN` (401). If the user lacks the `learner` role → `NOT_A_LEARNER` (403).
2. `verifyToken` → `CODE_INVALID` / `CODE_EXPIRED`.
3. Admin client: load the session and room, plus the settings.
4. Session status ≠ `open` → `SESSION_NOT_OPEN` (with `closed`/`scheduled` detail).
5. Enrollment (`enrollments` where `learner_id = user.id` and `section_id = session.section_id` and `term_id = session.term_id`) missing → `NOT_ON_CLASS_LIST`.
6. If the geofence is enabled: run `checkGeofence` (radius = `room.geofence_radius_m ?? settings.geofence_radius_m`). Any non-OK result rejects the scan.
7. `rpc('record_scan', {...})`. The RPC re-checks steps 4–5 atomically and returns `OK` or `ALREADY_RECORDED`.
8. Return `{ result, status: 'present'|'late', timeIn, subject, section, teacher }` for Fig 38.

`deviceHash` is a random id kept in `localStorage` (try/catch). It is stored as-is, never as a fingerprint. If the same hash appears for two learners in one session, the roster flags *"same device as …"* for the teacher to review. It never blocks the scan.

### 10.5 `0009_rpc_attendance.sql`

```sql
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

-- Manual entry while the session is OPEN (Fig 33). After close, use correct_attendance.
create or replace function public.record_manual(
  p_actor uuid, p_session uuid, p_learner uuid, p_status public.attendance_status,
  p_time_in timestamptz, p_time_out timestamptz, p_is_excused boolean, p_engagement smallint, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.class_sessions; v_id uuid;
begin
  perform set_config('app.actor_id', p_actor::text, true);
  perform set_config('app.reason', coalesce(p_reason,''), true);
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
          'manual', p_actor, p_reason,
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

-- Learners flagged as possible cuts (D-07), shown on the close dialog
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

-- Close (teacher) or auto-close (job). See 10.6.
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
```

### 10.6 Close flow UI (Figs 34–35)

1. The teacher taps **Close session**.
2. The dialog calls `possible_cuts(session)` and lists those learners with checkboxes, all *unchecked* by default, each with "present in {earlier subject} at {time}".
3. The dialog shows the counts: "X learners without a record will be marked Absent; their guardians will get an SMS."
4. **Confirm** → server action `closeSession(sessionId, checkedLearnerIds)`. Then `after(() => dispatchNotifications())` (Section 12.4).

### 10.7 Corrections and excuses (`correct_attendance`)

```sql
create or replace function public.correct_attendance(
  p_actor uuid, p_record uuid, p_status public.attendance_status, p_is_excused boolean,
  p_time_out timestamptz, p_engagement smallint, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; v_is_teacher boolean; v_is_adviser boolean; v_week date;
begin
  if coalesce(length(trim(p_reason)),0) = 0 then return jsonb_build_object('result','REASON_REQUIRED'); end if;
  perform set_config('app.actor_id', p_actor::text, true);
  perform set_config('app.reason', p_reason, true);
  select ar.*, cs.teacher_id, cs.section_id, cs.session_date, cs.status as s_status, cs.notices_confirmed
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
    time_in    = case when p_status in ('present','late','early_dismissal') then coalesce(time_in, now()) else time_in end,
    time_out   = case when p_status = 'early_dismissal' then coalesce(p_time_out, time_out, now()) else time_out end,
    engagement = case when p_status in ('absent','excused','cut_class') then 0
                      else coalesce(p_engagement, nullif(engagement,0), 1) end,
    reason     = p_reason,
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
```

The original values stay in `audit_log.old_data` (Fig 35: *"Corrections keep the original entry, who changed it, and why"*). An SMS already sent is **not** retracted. The UI warns: *"A notice was already sent for the original status."*

### 10.8 Session generation on publish

See `approve_and_publish_schedule` in Section 13.8. A calendar exception added after publishing cancels that day's scheduled sessions:

```sql
create or replace function private.cancel_sessions_on_exception() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.class_sessions set status = 'cancelled'
   where term_id = new.term_id and session_date = new.day and status = 'scheduled';
  return new;
end $$;
create trigger calendar_exception_cancel after insert on public.calendar_exceptions
  for each row execute function private.cancel_sessions_on_exception();
```

### 10.9 Time rules (`lib/time/manila.ts`)

```ts
export const TZ = 'Asia/Manila';
// 'YYYY-MM-DD' of the Manila calendar day (en-CA formats as ISO date)
export const manilaToday = (d: Date = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
// Monday of the week containing dateIso; pure calendar math, no time zone involved
export function weekStart(dateIso: string) {
  const d = new Date(`${dateIso}T00:00:00Z`);
  const isoDow = d.getUTCDay() === 0 ? 7 : d.getUTCDay();
  d.setUTCDate(d.getUTCDate() - (isoDow - 1));
  return d.toISOString().slice(0, 10);
}
export const fmtTime = (iso: string) =>
  new Intl.DateTimeFormat('en-PH', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
```

- **Database:** `session_date` is the Manila date. `starts_at`/`ends_at` are built with `(date + time) at time zone 'Asia/Manila'`. Week math uses `session_date` (never `starts_at::date`, which would be the UTC date).
- **Late:** `now() > starts_at + grace` (server clock only; never the phone's clock).

---

## 11. Module B: Attendance Rules (Weekly Conversion)

### 11.1 Rule (D-09)

- **Strike** = an attendance record with (`status = 'late'` and `not is_excused`) **or** `status = 'cut_class'`.
- Week = Monday–Friday of the session's `session_date` (Manila).
- Strikes are ordered by `starts_at`, then `id`. Strikes `3i−2 … 3i` form conversion number `i`. With threshold *k*, the number of conversions is `floor(strikes / k)`.
- Conversions are **recomputed idempotently** after every change. A conversion whose source group changed is **revoked** and recreated. The SMS dedupe key `conv:{learner}:{week}:{seq}:{guardian}` ensures a guardian is **not texted twice** for the same conversion number.
- **SF2 interplay:** converted absences are reported in summaries and the SF2-aid export as a separate column ("Converted absences"). The per-subject records keep their original statuses.

### 11.2 `0010_rpc_rules_notifications.sql` (part 1)

```sql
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
```

When `v_groups = 0`, the loop `for i in 1 .. 0` simply does not run.

### 11.3 Flags shown to advisers, program heads and the School Head (Figs 24, 30)

| Flag | Condition |
|---|---|
| **Converted absence** | an active conversion this week |
| **Watch** | 2 strikes this week (one more converts) |
| **2+ absences** | ≥2 days this week with Absent in all sessions of that day |
| **Manual-entry review** | manual entries this week (adviser verifies, per Fig 33 note) |
| **Same device** | same `device_hash` used for 2+ learners in one session |
| **SMS failed / no verified contact** | from `notifications` |
| **Auto-closed, notices pending** | `auto_closed and not notices_confirmed` |

Implement these as `security_invoker` views in `0012_views.sql` (e.g., `v_weekly_learner_summary`), so RLS on the base tables applies automatically:

```sql
create view public.v_weekly_learner_summary with (security_invoker = true) as
select ar.learner_id,
       cs.session_date - (extract(isodow from cs.session_date)::int - 1) as week_start,
       count(*) filter (where ar.status = 'present')                          as present,
       count(*) filter (where ar.status = 'late')                             as late,
       count(*) filter (where ar.status = 'absent')                           as absent,
       count(*) filter (where ar.status = 'cut_class')                        as cut,
       count(*) filter (where ar.status = 'excused')                          as excused,
       count(*) filter (where ar.status = 'early_dismissal')                  as early_dismissal,
       count(*) filter (where ar.entry_method = 'manual')                     as manual_entries,
       count(*) filter (where (ar.status = 'late' and not ar.is_excused) or ar.status = 'cut_class') as strikes,
       round(avg(ar.engagement) filter (where ar.status in ('present','late','early_dismissal')), 1) as avg_engagement
from public.attendance_records ar
join public.class_sessions cs on cs.id = ar.session_id
group by 1, 2;
```

---

## 12. Module C: Parent Notification (SMS)

### 12.1 Trigger rules (D-01, D-21)

| Record state (session closed & confirmed) | Event | SMS? |
|---|---|---|
| `absent` | absent | yes |
| `late`, not excused | late | yes |
| `late`, excused | – | no |
| `cut_class` | cut_class | yes |
| `early_dismissal` (authorized or not) | early_dismissal | yes (wording differs) |
| `excused`, `present` | – | no |
| new active conversion | weekly_conversion | yes |

The notification goes to **every guardian linked with `receives_sms = true`**. The row is created as `queued` only if the guardian `is_verified and sms_consent`. Otherwise it is `skipped` with a reason. If no guardian is linked, one `skipped` row with `no_contact_on_file` is created. These skipped rows drive the "flag missing contacts" requirement (Table 4).

### 12.2 `0010_rpc_rules_notifications.sql` (part 2)

```sql
create or replace function public.enqueue_record_notifications(p_record uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare r record; v_event public.notif_event; g record; n int := 0;
begin
  select ar.id, ar.learner_id, ar.status, ar.is_excused into r from public.attendance_records ar where ar.id = p_record;
  if not found then return; end if;
  v_event := case
    when r.status = 'absent' then 'absent'
    when r.status = 'cut_class' then 'cut_class'
    when r.status = 'late' and not r.is_excused then 'late'
    when r.status = 'early_dismissal' then 'early_dismissal'
  end;
  if v_event is null then return; end if;
  for g in select gd.id, gd.is_verified, gd.sms_consent
           from public.learner_guardians lg join public.guardians gd on gd.id = lg.guardian_id
           where lg.learner_id = r.learner_id and lg.receives_sms loop
    n := n + 1;
    insert into public.notifications (learner_id, guardian_id, event_type, attendance_record_id, dedupe_key, status, skip_reason)
    values (r.learner_id, g.id, v_event, r.id, format('att:%s:%s:%s', r.id, v_event, g.id),
            case when g.is_verified and g.sms_consent then 'queued' else 'skipped' end::public.notif_status,
            case when not g.is_verified then 'contact_not_verified' when not g.sms_consent then 'no_consent' end)
    on conflict (dedupe_key) do nothing;
  end loop;
  if n = 0 then
    insert into public.notifications (learner_id, event_type, attendance_record_id, dedupe_key, status, skip_reason)
    values (r.learner_id, v_event, r.id, format('att:%s:%s:none', r.id, v_event), 'skipped', 'no_contact_on_file')
    on conflict (dedupe_key) do nothing;
  end if;
end $$;

create or replace function public.enqueue_conversion_notifications(p_conversion uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare c record; g record; n int := 0;
begin
  select * into c from public.attendance_conversions where id = p_conversion;
  if not found then return; end if;
  for g in select gd.id, gd.is_verified, gd.sms_consent
           from public.learner_guardians lg join public.guardians gd on gd.id = lg.guardian_id
           where lg.learner_id = c.learner_id and lg.receives_sms loop
    n := n + 1;
    insert into public.notifications (learner_id, guardian_id, event_type, conversion_id, dedupe_key, status, skip_reason)
    values (c.learner_id, g.id, 'weekly_conversion', c.id,
            format('conv:%s:%s:%s:%s', c.learner_id, c.week_start, c.seq, g.id),
            case when g.is_verified and g.sms_consent then 'queued' else 'skipped' end::public.notif_status,
            case when not g.is_verified then 'contact_not_verified' when not g.sms_consent then 'no_consent' end)
    on conflict (dedupe_key) do nothing;
  end loop;
  if n = 0 then
    insert into public.notifications (learner_id, event_type, conversion_id, dedupe_key, status, skip_reason)
    values (c.learner_id, 'weekly_conversion', c.id, format('conv:%s:%s:%s:none', c.learner_id, c.week_start, c.seq),
            'skipped', 'no_contact_on_file')
    on conflict (dedupe_key) do nothing;
  end if;
end $$;

-- Dispatcher claim (SKIP LOCKED makes concurrent runs safe)
create or replace function public.claim_notifications(p_limit int)
returns setof public.notifications language sql security definer set search_path = '' as $$
  update public.notifications n set status = 'sending', attempts = n.attempts + 1, claimed_at = now()
  where n.id in (select id from public.notifications
                 where status = 'queued' and next_attempt_at <= now()
                 order by created_at limit p_limit for update skip locked)
  returning n.*;
$$;

-- Crash recovery: rows stuck in 'sending' > 10 min go back to the queue
create or replace function public.requeue_stuck_notifications()
returns void language sql security definer set search_path = '' as $$
  update public.notifications set status = 'queued', next_attempt_at = now()
  where status = 'sending' and claimed_at < now() - interval '10 minutes'
    and provider_message_id is null;
-- Known edge: if the process dies after Semaphore accepted a message but before provider_message_id
-- was saved, the requeue can send it twice. Acceptable for the pilot; document in limitations.
$$;
```

### 12.3 Phone numbers and GSM-7 (`lib/sms/phone.ts`, `lib/sms/gsm.ts`)

- **Storage:** `+639XXXXXXXXX`. Input accepts `09…`, `639…` and `+639…`.
- **Sending to Semaphore:** local format `09XXXXXXXXX`. Verify with a single real send in Sprint 4 (test case TC-SMS-07).
- **`toGsm7(s)`:**
  1. Apply `s.normalize('NFD').replace(/[̀-ͯ]/g, '')` (Ñ→N, é→e).
  2. Replace characters outside printable ASCII with `?`.
  3. Remove the GSM-extended characters `^{}[]~\|€`, which each cost 2 units.

  This keeps one message ≤160 characters, which is one Semaphore credit. Unicode would cut the limit to 70 characters.
- **Never start a message with "TEST".** Semaphore ignores such messages. All templates start with `MyPNHS:`.

### 12.4 Dispatcher (`lib/sms/dispatch.ts`) and `POST /api/cron/notifications`

```
POST /api/cron/notifications       header: Authorization: Bearer ${CRON_SECRET}
 1. rpc requeue_stuck_notifications()
 2. settings = select sms_enabled
 3. rows = rpc claim_notifications(50)
 4. for each row:
      if !settings.sms_enabled → status='skipped', skip_reason='sms_disabled'
      ctx = load learner name, section, subject, session times, adviser name, guardian mobile
      message = composeSms(row.event_type, ctx)            // ≤160 GSM-7, unit-tested
      try   res = provider.send(mobileLocal, message)
            → status = map(res.status) ('submitted'|'pending'|'sent'|'failed'),
              provider_message_id, submitted_at=now(), message
      catch → if attempts < 3: status='queued', next_attempt_at = now() + 2^attempts minutes, last_error
              else: status='failed', final_status_at=now(); guardians.last_sms_failed_at = now()
 5. poll: rows where status in ('submitted','pending') and submitted_at > now()-48h
          and (status_checked_at is null or status_checked_at < now()-2min) limit 50
      → provider.status(id) → update status; set final_status_at when sent/failed/refunded;
        on failed/refunded → guardians.last_sms_failed_at = now()
      after 48 h still pending → leave 'pending', shown as "Unknown" in reports (3.7.6)
 6. return { claimed, sent, failed, polled }
```

The same function is also called with `after()` right after `closeSession` and `confirm_auto_closed`, so notices go out within seconds. The cron job is the safety net.

### 12.5 Semaphore provider (`lib/sms/semaphore.ts`)

```ts
import 'server-only';
const BASE = 'https://api.semaphore.co/api/v4';
type SemStatus = 'Queued'|'Pending'|'Sent'|'Failed'|'Refunded'|string;
export function mapStatus(s: SemStatus) {
  switch ((s ?? '').toLowerCase()) {
    case 'queued': return 'submitted';
    case 'pending': return 'pending';
    case 'sent': return 'sent';
    case 'failed': return 'failed';
    case 'refunded': return 'refunded';
    default: return 'pending';
  }
}
export async function send(number09: string, message: string) {
  const body = new URLSearchParams({
    apikey: process.env.SEMAPHORE_API_KEY!, number: number09, message,
    ...(process.env.SEMAPHORE_SENDER_NAME ? { sendername: process.env.SEMAPHORE_SENDER_NAME } : {}),
  });
  const r = await fetch(`${BASE}/messages`, { method: 'POST', body, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`Semaphore ${r.status}: ${await r.text()}`);
  const data = await r.json();
  const m = Array.isArray(data) ? data[0] : data;
  if (!m?.message_id) throw new Error(`Semaphore unexpected response: ${JSON.stringify(data).slice(0, 300)}`);
  return { id: String(m.message_id), status: mapStatus(m.status) };
}
export async function status(id: string) {
  const r = await fetch(`${BASE}/messages/${encodeURIComponent(id)}?apikey=${process.env.SEMAPHORE_API_KEY}`,
                        { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`Semaphore ${r.status}`);
  const data = await r.json();
  const m = Array.isArray(data) ? data[0] : data;
  return mapStatus(m?.status);
}
```

**Mock provider (`mock.ts`):** logs the message to the console and returns `{id: 'mock-…', status: 'submitted'}`. Its `status()` returns `sent`, or `failed` for numbers ending in `0000`, so failure paths are testable. It is selected with `SMS_PROVIDER=mock`, which is **mandatory in tests and CI**.

### 12.6 Guardian contacts screen (Fig 29)

Cards show learner counts: verified / not yet verified / no contact.

**Verification flow:**
1. Staff copy the number from the enrollment record.
2. The adviser or staff confirm it with the parent by call or in person.
3. Staff click **Mark verified**. This sets `is_verified`, `verified_at` and `verified_by`.

**Consent:** staff tick **"Consent form on file"** and pick the date the form was signed. This sets `sms_consent` and `consent_recorded_at`.

**"2 numbers failed this week" panel:** lists guardians whose `last_sms_failed_at` falls within the current week. **Check number** resets verification.

---

## 13. Module D: CP-SAT Class Scheduling

### 13.1 Inputs encoded by staff (Fig 25 tabs)

| Tab | Table(s) | Notes |
|---|---|---|
| Teachers | `teachers`, `teacher_qualifications`, `teacher_unavailability` | JHS periods/ARAL/auxiliary are unavailability rows. The load bar shows average daily minutes vs. `max_daily_teaching_minutes` (yellow = under, red = over). |
| Subjects & hours | `subjects` | required room type (lab/gym/speech lab) |
| Sections | `sections` | home room, adviser, program |
| Rooms | `rooms` | type, coordinates |
| Loads | `teaching_loads` | D-13: teacher × subject × section × meetings/week |
| Time grid | `time_slots` | defaults in 13.2 |
| Rules | settings + solver options | Section 13.4 |

### 13.2 Default time grid (D-11), seeded per term, editable

| Period | Mon, Tue, Thu, Fri | Wed |
|---|---|---|
| 1 | 07:30–08:30 class | same |
| 2 | 08:30–09:30 class | same |
| 3 | 09:30–09:45 break | same |
| 4 | 09:45–10:45 class | same |
| 5 | 10:45–11:45 class | same |
| 6 | 11:45–13:00 lunch | same |
| 7 | 13:00–14:00 class | same |
| 8 | 14:00–14:15 break | same |
| 9 | 14:15–15:00 class | same |
| 10 | 15:00–17:00 special_program | **15:00–17:00 lac** (LAC 2 h/week) |

This gives 6 class slots × 5 days = **30 class slots/week per section**. Breaks and lunch are never class slots, so "every teacher gets a morning and an afternoon break" holds automatically. LAC slots are never scheduled.

### 13.3 Layer 1: input validation (`lib/scheduling/validate-inputs.ts`)

Runs in Next.js before any solve. Errors block the solve. Warnings are shown but allowed.

| Code | Level | Check |
|---|---|---|
| L1-01 | error | Every teaching load's teacher is active and **qualified** (`teacher_qualifications` has teacher×subject). Fig 26 "specialization". |
| L1-02 | error | Each load has ≥1 allowed room: required type (`room_type_override ?? subject.required_room_type`) → rooms of that type exist; else the section has a `home_room_id`. |
| L1-03 | error | For each load, the count of usable slots (class slots minus slots overlapping the teacher's unavailability; special slots too if enabled) is **≥ meetings_per_week**. |
| L1-04 | error | Section total meetings ≤ section's usable slots. |
| L1-05 | error | Teacher total meetings ≤ teacher's usable slots. |
| L1-06 | error | Teacher weekly teaching minutes (Σ meetings × the *minimum* class-slot length) ≤ 5 × (`max_daily_teaching_minutes` + `overload_daily_minutes`). |
| L1-07 | error | `overload_daily_minutes > 0` only when `can_overload` (master/head teachers, Fig 26). |
| L1-08 | error | Demand per room type: Σ meetings needing type T ≤ (#rooms of T × #usable slots). |
| L1-09 | error | Time grid sanity: slots of the same day don't overlap and are ordered by `period_no`. |
| L1-10 | warning | Subject with only one qualified teacher (Fig 27 "Mandarin Speaking has only 1 qualified teacher"). |
| L1-11 | warning | Teacher underloaded: weekly minutes < 5 × `max_daily_teaching_minutes` × 0.8 (yellow bar). |
| L1-12 | warning | Teacher uses overload (Fig 27 "Overload: … gets 1 extra load"). |
| L1-13 | warning | Section weekly minutes differ from the curriculum's expected total (if staff enter one). |

**Unavailability → slots:** a slot is unavailable to a teacher if `slot.start < u.end and u.start < slot.end` on the same day.

### 13.4 Layer 2: CP-SAT model (`solver/api/_mypnhs_solver/model.py`)

**Variables:** `x[l,s,r] ∈ {0,1}` for each load *l*, each usable slot *s* (class slots, plus special slots if allowed, minus teacher-unavailable slots) and each allowed room *r*. Unavailability is enforced by **not creating** variables.

**Hard constraints (H)** (the "7 hard rules" of Fig 26/27):

| ID | Fig 26 rule | Encoding |
|---|---|---|
| H1 | No teacher/section/room booked twice | Σ x over (teacher,slot) ≤ 1; (section,slot) ≤ 1; (room,slot) ≤ 1 |
| H2 | Teachers handle only their specialization | Layer 1 (L1-01). Loading is input. |
| H3 | Teaching load within limit | ∀ teacher, day: Σ minutes·x ≤ max_daily + overload_daily |
| H4 | Morning + afternoon break | Grid: break slots are never variables |
| H5 | LAC protected (Wed 3–5) | Grid: `lac` slots are never variables |
| H6 | Labs/gym/speech lab for the right subjects | Allowed-room sets per load |
| H7 | JHS periods of cross-level teachers free | No variables in unavailable slots |
| (base) | Required meetings | ∀ load: Σ x = meetings_per_week |
| (base) | At most `max(2, ⌈m/5⌉)` meetings of a load per day | ∀ load, day |

**Soft preferences (S)** (the objective minimizes the weighted sum):

| ID | Fig 26 preference | Encoding | Weight |
|---|---|---|---|
| S1 | Reserve 3:00–5:00 for special programs / remediation | penalty per x on a `special_program` slot | 100 |
| S2 | Spread each subject's hours across the week | ∀ load, day: Σ x ≤ ⌈m/5⌉ + e, e ∈ [0,2] | 10·e |
| S3 | No more than 3 consecutive periods for a teacher (toggle, default **off** as in the mockup) | ∀ teacher, day, 4 consecutive class slots: Σ busy ≤ 3 + p | 20·p |
| S4 | "Optimize for: balanced teacher loads" (Fig 27 option) | ∀ teacher: M_t ≥ daily minutes each day | 1·M_t |
| – | Overload order / remove auxiliary before underloading | **Layer 1 warnings** (L1-11/L1-12), because loading is input (D-13) | – |

"Consecutive" means adjacent class slots of the same day where `slot[i].end == slot[i+1].start`. Breaks interrupt the sequence.

**Infeasibility explanation:**
- If the main solve returns `INFEASIBLE`, the solver re-builds the model in **diagnose mode**: every constraint group gets an enforcement literal, all literals are passed as **assumptions**, there is no objective, `num_workers = 1`, and the limit is 60 s.
- `solver.sufficient_assumptions_for_infeasibility()` returns the literal indices, which map to human labels such as *"Teacher Ma. Teresa Agcaoili – Monday load limit"* and *"Gen. Chemistry 1 – 11 STEM A needs 4 meetings"*.
- These labels are listed as "Rules that clash" (Fig 19 "Show which rules clash").

### 13.5 Solver contract

**Request** `POST {SOLVER_URL}` with header `Authorization: Bearer {SOLVER_SHARED_SECRET}`:

```json
{
  "run_id": "uuid",
  "time_limit_s": 240,
  "num_workers": 4,
  "options": { "allow_special_program_slots": true, "max_consecutive_enabled": false,
               "max_consecutive": 3, "balance_loads": true },
  "slots":    [{ "id": "uuid", "day": 1, "start": "07:30", "end": "08:30", "minutes": 60, "kind": "class" }],
  "teachers": [{ "id": "uuid", "label": "Agcaoili, M.T.", "max_daily_minutes": 360, "unavailable_slot_ids": ["uuid"] }],
  "loads":    [{ "id": "uuid", "label": "Gen. Chemistry 1 – 11 STEM A", "section_id": "uuid",
                 "teacher_id": "uuid", "meetings": 4, "allowed_room_ids": ["uuid"] }]
}
```

`max_daily_minutes` already includes overload. Only `class` and `special_program` slots are sent.

**Response** `200`:

```json
{
  "status": "OPTIMAL | FEASIBLE | INFEASIBLE | UNKNOWN | MODEL_INVALID | INVALID_INPUT",
  "assignments": [{ "load_id": "uuid", "slot_id": "uuid", "room_id": "uuid" }],
  "hard_rules_met": 7, "hard_rules_total": 7,
  "preferences": [{ "id": "S1", "label": "Keep 3:00–5:00 PM for special programs", "met": true, "detail": "" }],
  "clashing_rules": ["Teacher Agcaoili, M.T. – Monday load limit"],
  "objective": 120.0, "wall_time_s": 11.4
}
```

- `UNKNOWN` = time limit reached with no solution. Report: *"No schedule found within the time limit. Reduce constraints or try again."*
- `FEASIBLE` (found, not proven optimal) is a valid draft.

### 13.6 Solver code

`solver/requirements.txt`

```
fastapi>=0.115,<1
pydantic>=2.7,<3
ortools>=9.10,<10
```

`solver/vercel.json`

```json
{
  "functions": {
    "api/solve.py": { "maxDuration": 300, "includeFiles": "api/_mypnhs_solver/**" }
  }
}
```

`solver/api/solve.py`

```python
import hmac, os, sys
sys.path.insert(0, os.path.dirname(__file__))          # makes _mypnhs_solver importable on Vercel and locally

from fastapi import FastAPI, Header, HTTPException
import ortools
from _mypnhs_solver.schema import Problem
from _mypnhs_solver.model import solve

app = FastAPI()

@app.get("/api/solve")
def health():
    return {"ok": True, "ortools": ortools.__version__}

@app.post("/api/solve")
def solve_endpoint(problem: Problem, authorization: str = Header(default="")):
    expected = f"Bearer {os.environ.get('SOLVER_SHARED_SECRET', '')}"
    if not os.environ.get("SOLVER_SHARED_SECRET") or not hmac.compare_digest(authorization, expected):
        raise HTTPException(status_code=401, detail="unauthorized")
    return solve(problem)
```

`solver/api/_mypnhs_solver/schema.py`

```python
from typing import Literal
from pydantic import BaseModel, Field

class Slot(BaseModel):
    id: str; day: int = Field(ge=1, le=5); start: str; end: str
    minutes: int = Field(gt=0); kind: Literal["class", "special_program"]

class Teacher(BaseModel):
    id: str; label: str; max_daily_minutes: int = Field(gt=0)
    unavailable_slot_ids: list[str] = []

class Load(BaseModel):
    id: str; label: str; section_id: str; teacher_id: str
    meetings: int = Field(ge=1, le=10); allowed_room_ids: list[str] = Field(min_length=1)

class Options(BaseModel):
    allow_special_program_slots: bool = True
    max_consecutive_enabled: bool = False
    max_consecutive: int = 3
    balance_loads: bool = True

class Problem(BaseModel):
    run_id: str
    time_limit_s: float = Field(default=240, gt=0, le=270)
    num_workers: int = Field(default=4, ge=1, le=16)
    options: Options = Options()
    slots: list[Slot]; teachers: list[Teacher]; loads: list[Load]
```

`solver/api/_mypnhs_solver/model.py`

```python
import math
from collections import defaultdict
from ortools.sat.python import cp_model
from .schema import Problem

W_SPECIAL, W_SPREAD, W_CONSEC, W_BAL = 100, 10, 20, 1
HARD_TOTAL = 7
DAYS = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]

def _build(p: Problem, diagnose: bool):
    m = cp_model.CpModel()
    slots = {s.id: s for s in p.slots}
    teachers = {t.id: t for t in p.teachers}
    loads = {l.id: l for l in p.loads}
    guards: dict[int, tuple] = {}                     # literal index -> (literal, human label); diagnose only

    def guard(ct, label):
        if diagnose:
            lit = m.new_bool_var(label)
            ct.only_enforce_if(lit)
            guards[lit.index] = (lit, label)

    x = {}
    for l in p.loads:
        blocked = set(teachers[l.teacher_id].unavailable_slot_ids)
        for s in p.slots:
            if s.id in blocked or (s.kind == "special_program" and not p.options.allow_special_program_slots):
                continue
            for r in l.allowed_room_ids:
                x[l.id, s.id, r] = m.new_bool_var(f"x_{l.id}_{s.id}_{r}")

    by_load = defaultdict(list); by_t_slot = defaultdict(list); by_sec_slot = defaultdict(list)
    by_room_slot = defaultdict(list); by_load_day = defaultdict(list); by_t_day = defaultdict(list)
    for (lid, sid, rid), v in x.items():
        l, s = loads[lid], slots[sid]
        by_load[lid].append(v); by_t_slot[l.teacher_id, sid].append(v)
        by_sec_slot[l.section_id, sid].append(v); by_room_slot[rid, sid].append(v)
        by_load_day[lid, s.day].append(v); by_t_day[l.teacher_id, s.day].append((v, s.minutes))

    obj = []
    # base: required meetings
    for l in p.loads:
        guard(m.add(sum(by_load[l.id]) == l.meetings), f"{l.label} needs {l.meetings} meetings")
    # H1 no double booking
    for (tid, sid), vs in by_t_slot.items():
        if len(vs) > 1: guard(m.add(sum(vs) <= 1), f"Teacher {teachers[tid].label} – one class at a time")
    for (sec, sid), vs in by_sec_slot.items():
        if len(vs) > 1: guard(m.add(sum(vs) <= 1), f"Section {sec} – one class at a time")
    for (rid, sid), vs in by_room_slot.items():
        if len(vs) > 1: guard(m.add(sum(vs) <= 1), f"Room {rid} – one class at a time")
    # H3 daily load
    for (tid, day), pairs in by_t_day.items():
        cap = teachers[tid].max_daily_minutes
        if sum(mins for _, mins in pairs) > cap:
            guard(m.add(sum(mins * v for v, mins in pairs) <= cap),
                  f"Teacher {teachers[tid].label} – {DAYS[day]} load limit")
    # base: per-day cap; S2 spread
    for (lid, day), vs in by_load_day.items():
        mtg = loads[lid].meetings
        hard_cap, soft_cap = max(2, math.ceil(mtg / 5)), math.ceil(mtg / 5)
        if len(vs) > hard_cap:
            guard(m.add(sum(vs) <= hard_cap), f"{loads[lid].label} – max {hard_cap} per day")
        if not diagnose and len(vs) > soft_cap:
            e = m.new_int_var(0, hard_cap - soft_cap, f"spread_{lid}_{day}")
            m.add(sum(vs) <= soft_cap + e); obj.append(W_SPREAD * e)

    extras = {"special": [], "consec": [], "spread": []}
    if not diagnose:
        # S1 special-program slots
        for (lid, sid, rid), v in x.items():
            if slots[sid].kind == "special_program":
                obj.append(W_SPECIAL * v); extras["special"].append(v)
        # S3 consecutive
        if p.options.max_consecutive_enabled:
            k = p.options.max_consecutive
            for t in p.teachers:
                for day in range(1, 6):
                    day_slots = sorted((s for s in p.slots if s.day == day and s.kind == "class"), key=lambda s: s.start)
                    runs, cur = [], []
                    for s in day_slots:
                        if cur and cur[-1].end != s.start: runs.append(cur); cur = []
                        cur.append(s)
                    if cur: runs.append(cur)
                    for run in runs:
                        for i in range(len(run) - k):
                            window = run[i:i + k + 1]
                            busy = [v for s in window for v in by_t_slot.get((t.id, s.id), [])]
                            if len(busy) > k:
                                pen = m.new_bool_var(f"consec_{t.id}_{day}_{i}")
                                m.add(sum(busy) <= k + pen); obj.append(W_CONSEC * pen); extras["consec"].append(pen)
        # S4 balance
        if p.options.balance_loads:
            for t in p.teachers:
                days = [d for d in range(1, 6) if by_t_day.get((t.id, d))]
                if not days: continue
                mx = m.new_int_var(0, t.max_daily_minutes, f"max_{t.id}")
                for d in days:
                    m.add(mx >= sum(mins * v for v, mins in by_t_day[t.id, d]))
                obj.append(W_BAL * mx)
        if obj: m.minimize(sum(obj))
    else:
        m.add_assumptions([lit for lit, _ in guards.values()])     # literals, not indices
    return m, x, guards, extras

def _usable_slot_count(p: Problem, load) -> int:
    teacher = next(t for t in p.teachers if t.id == load.teacher_id)
    blocked = set(teacher.unavailable_slot_ids)
    return sum(1 for s in p.slots if s.id not in blocked
               and (s.kind == "class" or p.options.allow_special_program_slots))

def solve(p: Problem) -> dict:
    # Pre-check BEFORE building: a load with fewer usable slots than meetings would make
    # sum([]) == k evaluate to a Python bool inside the model. Layer 1 (L1-03) should already prevent this.
    short = [l.label for l in p.loads if _usable_slot_count(p, l) < l.meetings]
    if short:
        return {"status": "INVALID_INPUT", "assignments": [], "hard_rules_met": 0, "hard_rules_total": HARD_TOTAL,
                "preferences": [], "clashing_rules": [f"{s}: not enough usable slots" for s in short],
                "objective": None, "wall_time_s": 0.0}

    m, x, _, extras = _build(p, diagnose=False)
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = p.time_limit_s
    solver.parameters.num_workers = p.num_workers
    solver.parameters.random_seed = 42
    st = solver.solve(m)
    name = solver.status_name(st)

    if st in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        assignments = [{"load_id": l, "slot_id": s, "room_id": r}
                       for (l, s, r), v in x.items() if solver.boolean_value(v)]
        special_used = sum(solver.boolean_value(v) for v in extras["special"])
        consec_hits = sum(solver.boolean_value(v) for v in extras["consec"])
        prefs = [
            {"id": "S1", "label": "Keep 3:00–5:00 PM for special programs", "met": special_used == 0,
             "detail": f"{special_used} class(es) placed in special-program slots" if special_used else ""},
            {"id": "S3", "label": f"No more than {p.options.max_consecutive} consecutive periods", "met": consec_hits == 0,
             "detail": f"{consec_hits} teacher-day(s) exceed" if consec_hits else ""} if p.options.max_consecutive_enabled else None,
        ]
        return {"status": name, "assignments": assignments, "hard_rules_met": HARD_TOTAL,
                "hard_rules_total": HARD_TOTAL, "preferences": [q for q in prefs if q],
                "clashing_rules": [], "objective": solver.objective_value, "wall_time_s": solver.wall_time}

    if st == cp_model.INFEASIBLE:
        dm, _, guards, _ = _build(p, diagnose=True)
        ds = cp_model.CpSolver()
        # stay inside Vercel's 300 s maxDuration: main solve + diagnosis ≤ ~280 s
        ds.parameters.max_time_in_seconds = max(5.0, min(60.0, 280.0 - solver.wall_time))
        ds.parameters.num_workers = 1
        ds.solve(dm)
        core = [guards[i][1] for i in ds.sufficient_assumptions_for_infeasibility() if i in guards]
        return {"status": "INFEASIBLE", "assignments": [], "hard_rules_met": 0, "hard_rules_total": HARD_TOTAL,
                "preferences": [], "clashing_rules": core or ["Constraints conflict (no smaller explanation found)"],
                "objective": None, "wall_time_s": solver.wall_time + ds.wall_time}

    return {"status": name, "assignments": [], "hard_rules_met": 0, "hard_rules_total": HARD_TOTAL,
            "preferences": [], "clashing_rules": [], "objective": None, "wall_time_s": solver.wall_time}
```

Notes:
- S2 (spread) is reported by the web app from the saved entries: count load-days above `⌈m/5⌉`. This keeps the solver response small.
- Section labels in diagnose messages: Next.js sends section names in `loads[].label`. The section-slot guard message uses `section_id`, and Next.js maps that id to the section name when it displays `clashing_rules`. The same applies to room ids.

### 13.7 Web side: start a run (`app/api/schedule/runs/route.ts`)

```ts
export const maxDuration = 300;                 // keeps after() alive long enough
import { after } from 'next/server';

export async function POST(req: Request) {
  const user = await requireRole(['school_head', 'registrar']);         // 401/403 otherwise
  const { termId, options } = RunSchema.parse(await req.json());
  const inputs = await loadSchedulingInputs(termId);                     // admin client
  const findings = validateInputs(inputs);                               // Layer 1
  const admin = createAdminClient();
  if (findings.errors.length) {
    const { data } = await admin.from('schedule_runs').insert({ term_id: termId, requested_by: user.id,
      status: 'invalid_input', options, report: findings, finished_at: new Date().toISOString() }).select('id').single();
    return Response.json({ runId: data!.id, status: 'invalid_input', findings }, { status: 422 });
  }
  const { data: run } = await admin.from('schedule_runs').insert({ term_id: termId, requested_by: user.id,
    status: 'queued', options, report: { layer1: findings } }).select('id').single();
  after(async () => {
    await admin.from('schedule_runs').update({ status: 'running', started_at: new Date().toISOString() }).eq('id', run!.id);
    try {
      const res = await fetch(process.env.SOLVER_URL!, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.SOLVER_SHARED_SECRET}` },
        body: JSON.stringify(buildProblem(run!.id, inputs, options)),
        signal: AbortSignal.timeout(285_000),
      });
      if (!res.ok) throw new Error(`solver HTTP ${res.status}`);
      const out = await res.json();
      if (out.status === 'OPTIMAL' || out.status === 'FEASIBLE') {
        const { error } = await admin.rpc('save_generated_schedule',
          { p_actor: user.id, p_run: run!.id, p_assignments: out.assignments, p_report: { ...findings, solver: out } });
        if (error) throw error;
      } else {
        await admin.from('schedule_runs').update({
          status: out.status === 'INFEASIBLE' || out.status === 'INVALID_INPUT' ? 'infeasible'
                : out.status === 'UNKNOWN' ? 'timeout' : 'failed',
          report: { layer1: findings, solver: out }, finished_at: new Date().toISOString() }).eq('id', run!.id);
      }
    } catch (e) {
      await admin.from('schedule_runs').update({ status: 'failed', error: String(e),
        finished_at: new Date().toISOString() }).eq('id', run!.id);
    }
  });
  return Response.json({ runId: run!.id, status: 'queued' }, { status: 202 });
}
```

The client polls `schedule_runs` (RLS allows staff) every 3 s until the status is no longer `queued`/`running`.

### 13.8 `0011_rpc_scheduling.sql`

```sql
create or replace function public.save_generated_schedule(p_actor uuid, p_run uuid, p_assignments jsonb, p_report jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_run public.schedule_runs; v_sched uuid; v_ver int;
begin
  perform set_config('app.actor_id', p_actor::text, true);
  select * into v_run from public.schedule_runs where id = p_run for update;
  if not found then raise exception 'run not found'; end if;
  select coalesce(max(version), 0) + 1 into v_ver from public.schedules where term_id = v_run.term_id;
  insert into public.schedules (term_id, version, status, run_id, created_by)
  values (v_run.term_id, v_ver, 'draft', p_run, p_actor) returning id into v_sched;
  insert into public.schedule_entries (schedule_id, teaching_load_id, time_slot_id, room_id)
  select v_sched, a.load_id, a.slot_id, a.room_id
  from jsonb_to_recordset(p_assignments) as a(load_id uuid, slot_id uuid, room_id uuid);
  update public.schedule_runs set status = 'succeeded', schedule_id = v_sched, report = p_report,
         finished_at = now() where id = p_run;
  return v_sched;           -- deferred uniqueness constraints are checked at commit
end $$;

create or replace function public.move_schedule_entry(p_actor uuid, p_entry uuid, p_slot uuid, p_room uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare e record; s public.time_slots; v_conflicts jsonb := '[]'::jsonb; v_req public.room_type; v_room public.rooms;
        v_cap int; v_day_minutes int;
begin
  perform set_config('app.actor_id', p_actor::text, true);
  if not exists (select 1 from public.user_roles where user_id = p_actor and role in ('school_head','registrar')) then
    return jsonb_build_object('result','NOT_ALLOWED'); end if;
  select se.*, sc.status as sched_status, tl.subject_id, tl.room_type_override
    into e from public.schedule_entries se
    join public.schedules sc on sc.id = se.schedule_id
    join public.teaching_loads tl on tl.id = se.teaching_load_id
   where se.id = p_entry for update of se;
  if not found then return jsonb_build_object('result','NOT_FOUND'); end if;
  if e.sched_status not in ('draft','returned') then return jsonb_build_object('result','SCHEDULE_LOCKED'); end if;
  select * into s from public.time_slots where id = p_slot;
  if s.kind not in ('class','special_program') then
    v_conflicts := v_conflicts || jsonb_build_object('rule','H4/H5','msg','Not a class period (break, lunch or LAC)'); end if;
  if exists (select 1 from public.schedule_entries x where x.schedule_id = e.schedule_id and x.id <> p_entry
             and x.time_slot_id = p_slot and x.teacher_id = e.teacher_id) then
    v_conflicts := v_conflicts || jsonb_build_object('rule','H1','msg','Teacher already has a class then'); end if;
  if exists (select 1 from public.schedule_entries x where x.schedule_id = e.schedule_id and x.id <> p_entry
             and x.time_slot_id = p_slot and x.section_id = e.section_id) then
    v_conflicts := v_conflicts || jsonb_build_object('rule','H1','msg','Section already has a class then'); end if;
  if exists (select 1 from public.schedule_entries x where x.schedule_id = e.schedule_id and x.id <> p_entry
             and x.time_slot_id = p_slot and x.room_id = p_room) then
    v_conflicts := v_conflicts || jsonb_build_object('rule','H1','msg','Room already booked then'); end if;
  if exists (select 1 from public.teacher_unavailability u join public.schedules sc on sc.term_id = u.term_id
             where sc.id = e.schedule_id and u.teacher_id = e.teacher_id and u.day_of_week = s.day_of_week
               and s.start_time < u.end_time and u.start_time < s.end_time) then
    v_conflicts := v_conflicts || jsonb_build_object('rule','H7','msg','Teacher unavailable (JHS/ARAL/duty)'); end if;
  select coalesce(e.room_type_override, sub.required_room_type) into v_req from public.subjects sub where sub.id = e.subject_id;
  select * into v_room from public.rooms where id = p_room;
  if v_req is not null and v_room.room_type <> v_req then
    v_conflicts := v_conflicts || jsonb_build_object('rule','H6','msg','Subject needs a '||v_req::text); end if;
  select t.max_daily_teaching_minutes + t.overload_daily_minutes into v_cap from public.teachers t where t.user_id = e.teacher_id;
  select coalesce(sum(extract(epoch from (ts.end_time - ts.start_time)) / 60), 0)::int into v_day_minutes
    from public.schedule_entries x join public.time_slots ts on ts.id = x.time_slot_id
   where x.schedule_id = e.schedule_id and x.teacher_id = e.teacher_id and x.id <> p_entry and ts.day_of_week = s.day_of_week;
  if v_day_minutes + extract(epoch from (s.end_time - s.start_time))::int / 60 > v_cap then
    v_conflicts := v_conflicts || jsonb_build_object('rule','H3','msg','Exceeds teacher daily load'); end if;
  if jsonb_array_length(v_conflicts) > 0 then return jsonb_build_object('result','BLOCKED','conflicts',v_conflicts); end if;
  update public.schedule_entries set time_slot_id = p_slot, room_id = p_room, is_manual_edit = true where id = p_entry;
  return jsonb_build_object('result','OK');
end $$;

create or replace function public.submit_schedule(p_actor uuid, p_schedule uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('app.actor_id', p_actor::text, true);
  if not exists (select 1 from public.user_roles where user_id = p_actor and role in ('school_head','registrar')) then
    return jsonb_build_object('result','NOT_ALLOWED'); end if;
  update public.schedules set status = 'submitted', submitted_by = p_actor, submitted_at = now()
   where id = p_schedule and status in ('draft','returned');
  if not found then return jsonb_build_object('result','INVALID_STATE'); end if;
  return jsonb_build_object('result','OK');
end $$;

create or replace function public.return_schedule(p_actor uuid, p_schedule uuid, p_comment text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('app.actor_id', p_actor::text, true);
  perform set_config('app.reason', coalesce(p_comment,''), true);
  if not exists (select 1 from public.user_roles where user_id = p_actor and role = 'school_head') then
    return jsonb_build_object('result','NOT_ALLOWED'); end if;
  if coalesce(length(trim(p_comment)),0) = 0 then return jsonb_build_object('result','COMMENT_REQUIRED'); end if;
  update public.schedules set status = 'returned', reviewed_by = p_actor, reviewed_at = now(), review_comment = p_comment
   where id = p_schedule and status = 'submitted';
  if not found then return jsonb_build_object('result','INVALID_STATE'); end if;
  return jsonb_build_object('result','OK');
end $$;

create or replace function public.approve_and_publish_schedule(p_actor uuid, p_schedule uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.schedules; t public.terms; v_today date := (now() at time zone 'Asia/Manila')::date; v_from date; n int;
begin
  perform set_config('app.actor_id', p_actor::text, true);
  if not exists (select 1 from public.user_roles where user_id = p_actor and role = 'school_head') then
    return jsonb_build_object('result','NOT_ALLOWED'); end if;
  select * into v from public.schedules where id = p_schedule for update;
  if not found or v.status <> 'submitted' then return jsonb_build_object('result','INVALID_STATE'); end if;
  select * into t from public.terms where id = v.term_id;

  -- supersede the previous published schedule; cancel its future, never-opened sessions
  update public.class_sessions cs set status = 'cancelled'
    from public.schedule_entries se, public.schedules s
   where cs.schedule_entry_id = se.id and se.schedule_id = s.id
     and s.term_id = v.term_id and s.status = 'published'
     and cs.status = 'scheduled' and cs.starts_at > now();
  update public.schedules set status = 'superseded' where term_id = v.term_id and status = 'published';

  update public.schedules set status = 'published', approved_by = p_actor, approved_at = now() where id = p_schedule;

  v_from := greatest(t.start_date, v_today);
  insert into public.class_sessions
    (schedule_entry_id, term_id, session_date, starts_at, ends_at, teacher_id, section_id, subject_id, room_id)
  select se.id, t.id, d.day,
         (d.day + ts.start_time) at time zone 'Asia/Manila',
         (d.day + ts.end_time)   at time zone 'Asia/Manila',
         se.teacher_id, se.section_id, tl.subject_id, se.room_id
  from public.schedule_entries se
  join public.time_slots ts     on ts.id = se.time_slot_id
  join public.teaching_loads tl on tl.id = se.teaching_load_id
  cross join lateral (select v_from + g as day from generate_series(0, t.end_date - v_from) as g) d
  where se.schedule_id = p_schedule
    and extract(isodow from d.day) = ts.day_of_week
    and not exists (select 1 from public.calendar_exceptions ce where ce.term_id = t.id and ce.day = d.day)
    and (d.day + ts.start_time) at time zone 'Asia/Manila' > now()
  on conflict (schedule_entry_id, session_date) do nothing;
  get diagnostics n = row_count;
  return jsonb_build_object('result','OK','sessions_created', n);
end $$;
```

`date + time` produces a `timestamp without time zone`. Then `at time zone 'Asia/Manila'` converts it to the correct `timestamptz`. `generate_series(0, end − from)` is used over integers on purpose, to avoid timestamp-overload ambiguity. If `v_from > end_date`, the series is empty.

### 13.9 Review & approval UI (Fig 28)

- Grid by **section / teacher / room** (tabs).
- **Drag** an entry → `move_schedule_entry`. If the result is `BLOCKED`, show the conflicts and snap back. Hard violations are never saved.
- Right panel:
  - prepared by / submitted / reviewed history
  - rule check summary: double bookings (0 by DB constraint), teachers over the limit, LAC window kept free, breaks, specialized rooms matched
  - School Head buttons **Approve and publish** / **Return for revision** (comment required)
- **Draft history** (Fig 27): all `schedules` of the term with status and comment.

---

## 14. Screens and Routes

| Fig | Screen | Route | Roles |
|---|---|---|---|
| 23 | Login (desktop + phone) | `/login` | all |
| – | First-login password change | `/change-password` | all |
| 24 | School Head dashboard | `/staff` | school_head, registrar, program_head (scoped) |
| 25 | Scheduling inputs (tabs) | `/staff/scheduling/inputs` | school_head, registrar |
| 26 | Rules tab | `/staff/scheduling/inputs?tab=rules` | school_head, registrar |
| 27 | Generate draft + conflict report + history | `/staff/scheduling/generate` | school_head, registrar |
| 28 | Review & approve | `/staff/scheduling/review/[scheduleId]` | school_head (approve), registrar (edit/submit) |
| 29 | Guardian contacts | `/staff/guardians` | school_head, registrar |
| 30 | Attendance monitoring + flags + SF2-aid export | `/staff/attendance` | school_head, program_head; advisers via `/teacher/advisory` |
| – | Notification log | `/staff/notifications` | school_head, program_head |
| – | Users & access, CSV import, credential slips | `/staff/users` | school_head, registrar |
| – | Settings (school settings, terms, calendar, rooms + geolocation) | `/staff/settings` | school_head (settings), staff (terms/rooms) |
| 31 | Teacher today | `/teacher` | teacher |
| 32 | Live session QR | `/teacher/session/[id]` | session teacher |
| 33–34 | Roster, engagement, manual entry sheet, close dialog | `/teacher/session/[id]/roster` | session teacher |
| 35 | Class records + corrections | `/teacher/records` | teacher |
| – | Advisory (section summary, excuse records, flags) | `/teacher/advisory` | adviser |
| 36 | Learner home + schedule | `/learner`, `/learner/schedule` | learner |
| 37 | QR scanner | `/learner/scan` | learner |
| 38 | Scan result | shown in `/learner/scan` and `/scan` | learner |
| 39 | Learner attendance | `/learner/attendance` | learner |
| 40 | Parent view | `/guardian` | guardian |

**Routing guard (proxy/middleware):**
1. Refresh the Supabase session.
2. Unauthenticated → `/login`.
3. `must_change_password` → `/change-password`.
4. Route prefix not allowed by `app_metadata.roles` → `/` (role home).

The guard is **for UX only**. Every page and action also checks on the server.

**Role home (`/`):** school_head/registrar/program_head → `/staff`. Teacher → `/teacher`. Learner → `/learner`. Guardian → `/guardian`. Users with several roles get a role switcher in the header.

---

## 15. Background Jobs

`0014_cron.sql` is run on the **cloud** project after setting the Vault secrets. It is not applied by `supabase db reset` locally.

```sql
-- one-time secrets (run in SQL editor, not committed):
-- select vault.create_secret('https://mypnhs-web.vercel.app', 'app_url');
-- select vault.create_secret('<CRON_SECRET>', 'cron_secret');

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

select cron.schedule('mypnhs-auto-close', '*/5 * * * *', $$ select public.auto_close_stale_sessions(); $$);

select cron.schedule('mypnhs-dispatch-sms', '* * * * *', $$
  select net.http_post(
    url     := (select decrypted_secret from vault.decrypted_secrets where name = 'app_url') || '/api/cron/notifications',
    headers := jsonb_build_object('Content-Type','application/json',
               'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body    := '{}'::jsonb,
    timeout_milliseconds := 55000);
$$);
```

- `close_session(null, …, true)` runs with a null actor (system). The `not p_auto` branches are skipped, so no teacher check applies.
- Re-run the `0013_grants.sql` body after adding `auto_close_stale_sessions`. `pg_cron` runs as `postgres`, so it is unaffected by the revoke.

---

## 16. Testing Strategy and Test-Case Catalogue

### 16.1 Layers

| Layer | Tool | What |
|---|---|---|
| Unit (TS) | Vitest | token, geofence, Manila time, username mapping, Layer 1 rules, SMS compose/GSM, Semaphore status mapping |
| Database | pgTAP via `supabase test db` | RLS allow/deny per Table 5 cell, RPC behavior, conversion math, grants |
| Solver | pytest | hard rules, infeasibility core, time limit, determinism |
| E2E | Playwright (mobile viewport + geolocation emulation) | teacher open → learner scan → close → SMS (mock) |
| Performance | scripted (k6 or a Node script) | 45 concurrent scans in one session; `/api/attendance/scan` p95 (Sec 3.7.6 Eq. 8) |

RLS tests impersonate a user like this:

```sql
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated"}';
```

### 16.2 Test-case catalogue (minimum set; IDs used in the Sec 3.5 test matrix)

| ID | Area | Case | Expected |
|---|---|---|---|
| TC-RBAC-01 | RBAC | Teacher reads attendance of another teacher's session | 0 rows |
| TC-RBAC-02 | RBAC | Adviser reads own section's attendance | rows visible |
| TC-RBAC-03 | RBAC | Program head reads a section of another program | 0 rows |
| TC-RBAC-04 | RBAC | Guardian reads a learner who is not their child | 0 rows |
| TC-RBAC-05 | RBAC | Registrar reads attendance_records | 0 rows (Table 5) |
| TC-RBAC-06 | RBAC | Teacher/adviser reads guardians table | 0 rows |
| TC-RBAC-07 | RBAC | Learner reads draft (unpublished) schedule entries | 0 rows |
| TC-RBAC-08 | RBAC | Registrar grants school_head role | rejected |
| TC-SEC-01 | Security | Learner calls `rpc('record_scan')` with own JWT | permission denied |
| TC-SEC-02 | Security | Browser bundle contains no secret env values | none found (grep build output) |
| TC-SEC-03 | Security | Unauthenticated GET of any `/staff` page | redirect `/login` |
| TC-SEC-04 | Security | `/api/cron/notifications` without/with wrong bearer | 401 |
| TC-SEC-05 | Security | `authenticated` has EXECUTE on any `public` function | none |
| TC-SEC-06 | Security | Correction writes audit row with actor + reason + old values | present |
| TC-QR-01 | QR | Valid token, enrolled, in range, open session | OK, Present |
| TC-QR-02 | QR | Token from 2 windows ago | CODE_EXPIRED |
| TC-QR-03 | QR | Tampered signature / malformed token | CODE_INVALID |
| TC-QR-04 | QR | Learner not enrolled in section | NOT_ON_CLASS_LIST |
| TC-QR-05 | QR | Second scan same session | ALREADY_RECORDED |
| TC-QR-06 | QR | Session closed / not yet open | SESSION_NOT_OPEN |
| TC-QR-07 | QR | Location denied | LOCATION_UNAVAILABLE |
| TC-QR-08 | QR | Accuracy 80 m (max 30) | LOCATION_IMPRECISE |
| TC-QR-09 | QR | 25 m from room (radius 10) | TOO_FAR |
| TC-QR-10 | QR | Room has no coordinates | ROOM_LOCATION_NOT_SET |
| TC-QR-11 | QR | Scan at start + 11 min (grace 10) | Late |
| TC-QR-12 | QR | 45 learners scan concurrently | 45 records, 0 duplicates, 0 errors |
| TC-ATT-01 | Session | Open outside window / other teacher | OUTSIDE_SESSION_WINDOW / NOT_YOUR_CLASS |
| TC-ATT-02 | Session | Close: present get time_out = min(close, end) | correct |
| TC-ATT-03 | Session | Close: unrecorded → Absent, engagement 0, entry_method system | correct |
| TC-ATT-04 | Session | possible_cuts lists learner present in an earlier period, absent now | listed |
| TC-ATT-05 | Session | Confirmed cut → cut_class; unconfirmed → absent | correct |
| TC-ATT-06 | Manual | Manual entry without reason | rejected |
| TC-ATT-07 | Manual | Early dismissal requires time_out; authorized flag | stored |
| TC-ATT-08 | Engagement | Set 0 on Present / 2 on Absent | rejected |
| TC-ATT-09 | Correction | Adviser changes Present→Absent | ADVISER_CAN_ONLY_EXCUSE |
| TC-ATT-10 | Auto-close | Open session 31 min past end | closed, auto_closed, no SMS queued |
| TC-ATT-11 | Auto-close | Teacher confirms | SMS queued |
| TC-ATT-12 | Not held | Never-opened session past end + 30 | not_held, no records |
| TC-RULE-01 | Conversion | 2 lates + 1 cut in a week | 1 conversion, SMS queued |
| TC-RULE-02 | Conversion | 6 strikes | 2 conversions |
| TC-RULE-03 | Conversion | 3 lates, one later excused | conversion revoked, no new SMS |
| TC-RULE-04 | Conversion | 2 strikes Fri + 1 strike next Mon | 0 conversions (weekly reset) |
| TC-RULE-05 | Conversion | Excused late not counted | correct |
| TC-RULE-06 | Conversion | Re-run recompute twice | idempotent (no duplicates) |
| TC-SMS-01 | SMS | Absent with verified+consenting guardian | 1 queued → sent (mock) |
| TC-SMS-02 | SMS | Unverified / no consent / no guardian | skipped with correct reason |
| TC-SMS-03 | SMS | Close same session twice / recompute | no duplicate notification |
| TC-SMS-04 | SMS | Present / excused | no notification |
| TC-SMS-05 | SMS | Provider error ×3 | failed after 3 attempts, guardian flagged |
| TC-SMS-06 | SMS | All templates with longest names | ≤160 GSM-7 chars |
| TC-SMS-07 | SMS | One real Semaphore send to a team phone | status reaches Sent |
| TC-SMS-08 | SMS | sms_enabled = false | skipped `sms_disabled` |
| TC-SCH-01 | Layer 1 | Teacher not qualified | L1-01 error, no solve |
| TC-SCH-02 | Layer 1 | Lab subject, no lab room | L1-02 error |
| TC-SCH-03 | Layer 2 | Generated draft: no teacher/section/room double booking | 0 conflicts |
| TC-SCH-04 | Layer 2 | Every load gets exactly its meetings | true |
| TC-SCH-05 | Layer 2 | No entry in LAC, break, lunch, or teacher-unavailable slots | true |
| TC-SCH-06 | Layer 2 | Lab subjects only in lab rooms | true |
| TC-SCH-07 | Layer 2 | Teacher daily minutes ≤ cap | true |
| TC-SCH-08 | Layer 2 | Infeasible input (teacher cap too low) | INFEASIBLE + clashing rule names teacher |
| TC-SCH-09 | Layer 2 | Full PNHS-size synthetic data (14 sections, 22 teachers) | solution < 240 s; record wall time |
| TC-SCH-10 | Review | Drag into teacher-busy slot | BLOCKED (H1) |
| TC-SCH-11 | Approval | Registrar tries approve | NOT_ALLOWED |
| TC-SCH-12 | Approval | Return without comment | COMMENT_REQUIRED |
| TC-SCH-13 | Publish | Sessions generated only on matching weekdays, skip calendar exceptions, Manila times correct (07:30 local = 23:30 UTC previous day) | correct |
| TC-SCH-14 | Publish | Re-publish new version: old future sessions cancelled, old schedule superseded | correct |
| TC-INT-01 | Integration | Publish → teacher sees today's sessions → open → scan → close → SMS | end-to-end pass |
| TC-INT-02 | Regression | Full suite green before each Sprint Review | pass |

Report these with the pass-rate and coverage formulas of paper Sec 3.7.6 (Eq. 5, Eq. 6).

---

## 17. Sprint Plan

Each sprint is about 2 weeks (paper Sec 3.1.1). **Definition of Done** (paper): acceptance criteria met, tests pass, server-side authorization enforced, peer-reviewed PR, changes documented.

### Sprint 0: Setup and spikes (~1 week, before Sprint 1)

- Repository, branch protection, Supabase project (Singapore), two Vercel projects, env vars, Semaphore account + **Sender Name application**.
- Spikes S0-1, S0-2, S0-3 (Section 6.4), with results recorded in the development log.
- **Done when:** all three spikes pass, or their fallback is chosen and recorded.

### Sprint 1: User accounts and access foundation

- Migrations 0001–0008 and 0013. Login, first-login password change, proxy guard, role homes.
- Staff screens for users, roles, sections, programs, rooms, terms, guardians (CRUD). CSV import and credential slips.
- pgTAP suite for RLS.
- **Acceptance:** TC-RBAC-01…08, TC-SEC-01, 03, 05.

### Sprint 2: QR-based attendance

- `seed-demo.ts` creates a **controlled sample published schedule with sessions** (paper: "test sessions will have sample data based off a controlled schedule").
- Teacher today screen, open session, live QR, learner scanner, `/scan`, scan endpoint, geofence, room geolocation capture, roster, manual entry.
- **Acceptance:** TC-QR-01…12, TC-ATT-01, 06, 07.

### Sprint 3: Attendance rules and records

- Close flow with possible cuts, time-out, engagement, corrections/excuses, audit, weekly conversion, flags, auto-close/not-held job, learner attendance view, class records, advisory view, staff attendance monitoring, SF2-aid export.
- **Acceptance:** TC-ATT-02…05, 08…12, TC-RULE-01…06, TC-SEC-06.

### Sprint 4: Parent notification

- Guardian verification and consent UI, enqueue functions, dispatcher, mock and Semaphore providers, cron job, status polling, notification log, guardian portal (Fig 40).
- **Acceptance:** TC-SMS-01…08, TC-SEC-04.

### Sprint 5: Two-layer class scheduling

- Scheduling inputs (all tabs), default time grid seeding, Layer 1, solver (model + API + pytest), run start/poll, conflict report, draft history.
- Test on **synthetic or de-identified data** (paper Sec 1.5).
- **Acceptance:** TC-SCH-01…09.

### Sprint 6: Schedule review and integration

- Review grid with drag/move, submit/return/approve, publish → session generation, superseding, calendar exceptions, published schedule views (learner, teacher, adviser, program head).
- Replace the Sprint-2 sample schedule with a real published one.
- **Acceptance:** TC-SCH-10…14, TC-INT-01.

### Sprint 7: Hardening and pilot readiness

- Security headers and a dependency audit (`npm audit`, `pip-audit`).
- Load test (TC-QR-12 + p95), recovery tests (solver down, Semaphore down, DB restore from dump), accessibility pass (labels, contrast, 44 px tap targets).
- User guide per role, privacy notice, consent form, orientation slides.
- **Acceptance:** TC-INT-02, all critical cases (authentication, authorization, attendance integrity, scheduling) pass, as required by paper Sec 3.7.6 before the pilot.

---

## 18. Deployment and Pilot Checklist

- [ ] `supabase db push` to the cloud project. Vault secrets set. `0014_cron.sql` applied. Cron jobs visible in `cron.job`.
- [ ] Auth: sign-ups OFF, minimum password 8.
- [ ] Vercel env vars set for **Production and Preview**. `SMS_PROVIDER=mock` on Preview, `semaphore` on Production.
- [ ] `school_settings.sms_enabled = false` until URERB clearance, SDS/School Head permission, and guardian consent are complete (paper Sec 3.6 Step 7).
- [ ] Room coordinates captured for every pilot room. Geofence rejection rate checked on day 1. Radius adjusted if needed (Sec 1.5).
- [ ] Pilot sections, teachers, learners and guardians imported. Credential slips distributed in sealed form.
- [ ] Orientation done for teachers, advisers, learners and staff (Sec 3.6 Step 7). The official attendance process (SF2) continues in parallel.
- [ ] Weekly `supabase db dump` backup during the pilot (encrypted, stored per ethics protocol).
- [ ] Monitoring: Vercel runtime logs, Supabase logs, notification log "failed" count checked daily.
- [ ] Data for Chapter 3.7 metrics comes straight from the tables:
  - scan rejection reasons (from logs; add a `scan_attempts` table if the panel wants per-reason counts)
  - `notifications` status distribution
  - `schedule_runs.report.solver.wall_time_s`
  - `audit_log`

---

## 19. Paper Edits Needed

Make these so the paper and the system agree. The panel will check.

1. **"AI" wording** (Figs 16, 19, 22, 24–28; use-case "Create draft schedule with AI"; sequence "AI-Assisted Class Scheduling"; sidebar "AI-ASSISTED SCHEDULING") → "CP-SAT", "auto-generated draft" (D-10).
2. **SMS triggers:** Sec 1.2 ("sends an SMS when a student leaves the house and is reported absent after every class period", which is also garbled), 1.4, 1.6 "Parent Notification", 2.4 → *exceptions only* (D-01). Make Table 4 and Fig 16 the authority.
3. **Hosting:** Sec 4.3 / Fig 15 say "hosting not yet selected". Change them to Vercel (web + solver) and Supabase, matching Sec 2.4 (D-02, D-18).
4. **Fig 15 labels:** "MyPNHS Mobile App" → "MyPNHS web app (PWA)". There is no app-store app.
5. **SMS gateway:** name **Semaphore** in Sec 2.4 / Fig 12 / Fig 15, and explain "Sent = carrier-accepted" (D-20).
6. **Time-out mechanism** (D-05), **late cutoff** (D-06), **cut-class confirmation** (D-07), **auto-close** (D-17): add to Sec 1.2 or 4.2.
7. **Geofence:** add the location check to the sequence diagram (Fig 20) and the rejection reasons to Fig 38 (D-08). Add the spoofing limitation to Sec 1.5.
8. **Engagement:** clarify that 0 is automatic for Absent and the teacher records 1–3 (D-14). Sec 3.1.1 Sprint 3 says "between 0 and 3".
9. **Teacher loading is an input:** Fig 26's "teachers handle only subjects in their specialization" and "overload goes to master teachers first" are **validation checks**, not solver decisions (D-13). Fig 27's "gets 1 extra load" is a **warning** about encoded loading.
10. **Class diagram (Fig 17):**
    - `User.role` → many-to-many roles (D-15).
    - Drop `ClassSession.qrToken/tokenExpiry` (D-16) or mark them as derived.
    - Add `AttendanceConversion`.
    - `Notification` links to a guardian and an attendance record or conversion.
11. **Section 4.1** is a heading with no content. Add the findings of the initial discussion.
12. **Sec 3.3 placeholders:** "[total number of SHS learners]" and "[ ] percent".
13. **Ch.4 intro:** "initial output for the second objective… evaluation results for the third objective" → design is **Objective 3** and evaluation is **Objective 4** (Sec 1.3).
14. **Sec 3.7.7:** "Due to not being able to send SMS messages live" contradicts Sec 3.6 Step 7 (live SMS to consenting guardians). Make it conditional.
15. **Fig 23:** "Employee ID or email" → "Employee ID, LRN, or mobile number (email for staff)" (D-22).
16. **Sec 1.6 "Dynamic QR Code":** state the refresh interval (15 s, with one-window grace).

---

## 20. Items to Confirm with PNHS

These are configurable defaults, **not blockers**. Confirm them during requirements confirmation (paper Sec 3.5 checklist):

| Item | Default in system |
|---|---|
| Late grace period | 10 minutes |
| Max daily teaching minutes; overload limit for master/head teachers | 360 min; up to 180 min, only if `can_overload` |
| Official bell schedule | Section 13.2 grid |
| Strand/program list and section names | from enrollment |
| Geofence radius / max accuracy | 10 m / 30 m |
| SMS sender name | `PNHS` (pending Semaphore approval) |
| Whether authorized early dismissal should also text parents | yes (D-21) |
| Consent form wording and who keeps the signed forms | adviser → registrar |
| Who may reset passwords | registrar + School Head |
| Whether registrar should see attendance (Table 5 says no) | no |

---

## Appendix A: Error and Result Codes

| Code | Where | Learner-facing message (Fig 38) |
|---|---|---|
| OK | scan | "You're marked present" / "You're marked late" |
| NOT_SIGNED_IN | scan | "Please sign in first." |
| NOT_A_LEARNER | scan | "Only learner accounts can scan class codes." |
| CODE_INVALID | scan | "This is not a valid MyPNHS class code." |
| CODE_EXPIRED | scan | "This code has expired. Scan the code on your teacher's screen again." |
| SESSION_NOT_OPEN | scan | "This class session is not open (not started yet or already closed)." |
| NOT_ON_CLASS_LIST | scan | "You are not on this class's list." |
| ALREADY_RECORDED | scan | "Your attendance for this session is already recorded." |
| LOCATION_UNAVAILABLE | scan | "Turn on location and allow MyPNHS to use it, then scan again." |
| LOCATION_IMPRECISE | scan | "Your location is not precise enough. Move near a window or ask your teacher to record you." |
| TOO_FAR | scan | "You seem to be outside the classroom. Ask your teacher if you are inside." |
| ROOM_LOCATION_NOT_SET | scan | "This room's location is not set yet. Your teacher can record you manually." |
| NOT_YOUR_CLASS, OUTSIDE_SESSION_WINDOW, SESSION_NOT_OPENABLE | teacher | shown as toasts |
| REASON_REQUIRED, ADVISER_CAN_ONLY_EXCUSE, INVALID_ENGAGEMENT | corrections | form errors |
| BLOCKED (+conflicts), SCHEDULE_LOCKED, NOT_ALLOWED, INVALID_STATE, COMMENT_REQUIRED | scheduling | dialog |

Every failed scan screen ends with: *"Still not working? Tell your subject teacher. They can record you manually."*

---

## Appendix B: SMS Templates

`composeSms` builds these strings. Every string is passed through `toGsm7` and must be ≤160 characters, with names truncated first (learner name ≤ 24 chars, subject ≤ 24 chars). Times use Manila `h:mm`. `{Sec}` is the short section name (e.g., `11-STEM A`).

| Event | Template |
|---|---|
| absent | `MyPNHS: {First} {L}. ({Sec}) was marked ABSENT in {Subject}, {Mon D} {h:mm}-{h:mm}. Concerns? Contact adviser {Adviser}.` |
| late | `MyPNHS: {First} {L}. ({Sec}) arrived LATE in {Subject}, {Mon D}, time-in {h:mm}. 3 lates/cuts in a week = 1 absence.` |
| cut_class | `MyPNHS: {First} {L}. ({Sec}) was present earlier but MISSED {Subject}, {Mon D} {h:mm}-{h:mm} (cutting class). Contact adviser {Adviser}.` |
| early_dismissal (authorized) | `MyPNHS: {First} {L}. ({Sec}) was dismissed early from {Subject} at {h:mm}, {Mon D}. Reason: {Reason≤30}.` |
| early_dismissal (unauthorized) | `MyPNHS: {First} {L}. ({Sec}) LEFT {Subject} early at {h:mm}, {Mon D} without permission. Contact adviser {Adviser}.` |
| weekly_conversion | `MyPNHS: {First} {L}. ({Sec}) has {3n} lates/cuts this week ({Mon D}-{Mon D}), counted as {n} day(s) of absence per school rule. Contact adviser.` |

**Unit test:** for each template, use 24-character names, a 24-character subject and a 20-character adviser name. Assert `length ≤ 160` and that every character is in the GSM-7 basic set. If a template still exceeds 160 characters, drop the adviser clause first, then truncate the subject.

---

*End of guide.*

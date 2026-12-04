# MyPNHS Sprint 0 + Sprint 1 (Foundation) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Set up the repository, the cloud accounts and the three Sprint 0 spikes. Then deliver Sprint 1: the full database schema with row-level security, accounts and roles, login and first-login password change, role-based routing, and staff screens for programs, rooms, terms, sections, users (including CSV import with credential slips) and guardians.

**Architecture:**
- One Git repository with three parts:
  - `web/`: Next.js 16 App Router, deployed to Vercel
  - `solver/`: FastAPI + OR-Tools CP-SAT, deployed as a second Vercel project
  - `supabase/`: migrations, seed and pgTAP tests, managed by the Supabase CLI from the repository root
- Pages read data through the signed-in user's Supabase session, so row-level security (RLS) applies to every read.
- Privileged writes go through Postgres functions that only `service_role` can execute. Next.js server code calls them after checking the user's role.

**Tech Stack:** Next.js 16.4.6, React 19.3, TypeScript 5, Tailwind CSS 4.3, zod 4.6.7, @supabase/supabase-js 2.119.2, @supabase/ssr 0.12.7, Supabase CLI 3.4.0, Vitest 5.1.2, papaparse 5.7.1, qr-scanner 1.4.2, Python 3.12, FastAPI, pydantic 2, ortools 9.x (installed 9.15), pytest, pgTAP.

**Spec:** `docs/MyPNHS-Build-Guide.md` (the "Guide"). Section numbers below (e.g. "Guide §7.2") refer to it. Executors read both files.

## Global Constraints

- All dates and times use **Asia/Manila** (UTC+8). Never use the server's local date. (Guide §0, §10.9)
- **Next.js 16:** the request interceptor file is `web/proxy.ts`, exporting `proxy`. It runs on Node.js. `cookies()`, `headers()`, `params` and `searchParams` are **async** and must be awaited. Read `web/node_modules/next/dist/docs/` before using any other Next API (see `web/AGENTS.md`).
- **Secrets never reach the browser:** `SUPABASE_SECRET_KEY`, `QR_SIGNING_SECRET`, `SOLVER_SHARED_SECRET`, `CRON_SECRET`, `SEMAPHORE_API_KEY`. Every module that reads them starts with `import 'server-only';`.
- **Server identity:** use `supabase.auth.getClaims()` only. Never trust `getSession()` on the server.
- **Database writes from the app:**
  - Reference-data CRUD (programs, rooms, terms, sections, guardians, enrollments, program_heads) uses the user's client, so RLS staff policies apply.
  - Account and role changes use RPCs called with the admin client, after `requireRole()`.
- **Every `public` function** must end up executable only by `service_role` (Guide §8.4). Each migration that adds a `public` function ends with `select private.lock_down_public_functions();`.
- **Migrations** are numbered sequentially (`0001_…`, `0002_…`). Never insert a number lower than one already pushed. *(This deviates from Guide §5's fixed list. The Guide is updated by this plan.)*
- **UI wording:** never "AI". Scheduling is "CP-SAT" / "auto-generated". (Guide D-10)
- **Accounts:**
  - School-issued only. Public sign-up is OFF.
  - Temporary passwords are shown **once** and never stored or logged.
  - `app_metadata.must_change_password = true` forces `/change-password`.
- **Login IDs:**
  - Staff: employee ID (or real email)
  - Learners: 12-digit LRN
  - Guardians: mobile number `09XXXXXXXXX`
- **Mobile numbers:** stored as `+639XXXXXXXXX`. Lists show them masked (`0917 ••• 4521`).
- **Commits** end with the trailer line `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Shell:** commands are written for **PowerShell** on Windows. Separate commands with `;` (Windows PowerShell 5.1 has no `&&`).

## Current State (already done before this plan)

- `git init -b main` ran at the repository root. There are **no commits yet**.
- `web/` was scaffolded with `create-next-app@16.4.6 --ts --tailwind --eslint --app --no-src-dir --import-alias "@/*" --use-npm --disable-git`.
- Installed in `web/`:
  - dependencies: `@supabase/supabase-js@2.119.2`, `@supabase/ssr@0.12.7`, `zod@4.6.7`, `server-only@0.0.1`
  - dev dependencies: `@types/node@^24`, `vitest@5.1.2`, `supabase@3.4.0`
- Tools on the machine: Node 26.13, npm 11.4, git 2.56, Python 3.12.3 (`py -3.12`).
- **Missing: Docker Desktop.** Task 0.2 installs it.

## File Map

```
/ (repo root)
├── .gitignore                         root ignores (env files, venvs, supabase temp)
├── package.json                       Supabase CLI + db:* scripts
├── README.md                          how to run everything
├── docs/MyPNHS-Build-Guide.md         spec (Task 1.14 updates §5, §8.4, §9.2)
├── docs/dev-log.md                    spike results, decisions, sprint notes
├── supabase/
│   ├── config.toml                    auth: signups off, min password 8
│   ├── seed.sql                       programs
│   ├── migrations/0001…0009_*.sql     schema, RLS, account RPCs, lockdown
│   └── tests/001…004_*.test.sql       pgTAP
├── solver/
│   ├── .python-version, requirements.txt, requirements-dev.txt, vercel.json
│   ├── api/solve.py                   FastAPI app (GET/POST /api/solve)
│   ├── api/_mypnhs_solver/{__init__,schema,model}.py
│   └── tests/{sample_problem.json,test_model.py,test_api.py}
└── web/
    ├── proxy.ts                       session refresh + route guard
    ├── next.config.ts                 security headers
    ├── vitest.config.mts, .env.example
    ├── scripts/{spike-auth.mts,bootstrap-head.mts}
    ├── app/
    │   ├── layout.tsx, globals.css, page.tsx, no-access/page.tsx
    │   ├── (auth)/login/{page,login-form,actions}.tsx|ts
    │   ├── (auth)/change-password/{page,change-password-form,actions}.tsx|ts
    │   ├── staff/layout.tsx, staff/page.tsx
    │   ├── staff/{programs,rooms,terms,sections}/{page.tsx,actions.ts}
    │   ├── staff/users/{page.tsx,actions.ts,create-account-form.tsx,reset-password-button.tsx}
    │   ├── staff/users/import/{page.tsx,actions.ts,import-forms.tsx}
    │   ├── staff/guardians/{page.tsx,actions.ts,parent-login-button.tsx}
    │   ├── teacher/{layout,page}.tsx, learner/{layout,page}.tsx, guardian/{layout,page}.tsx
    │   └── spike/device/{page,device-spike}.tsx   (Sprint 0 only; deleted in Task 1.14)
    ├── components/{banner,submit-button,sign-out-button,temp-password,role-shell}.tsx
    ├── lib/
    │   ├── env.ts, format.ts, database.types.ts (generated)
    │   ├── supabase/{server,admin}.ts
    │   ├── actions/result.ts
    │   ├── auth/{roles,role-rules,route-guard,username,password,require-user,resolve-login,actions}.ts
    │   └── accounts/{provision,claims,messages,guardians,csv}.ts
    ├── public/templates/{learners,teachers}.csv
    └── tests/{username,route-guard,role-rules,password,format,csv}.test.ts
```

---

# SPRINT 0: Setup and Spikes

### Task 0.1: Repository root and first commit

**Files:**
- Create: `.gitignore`, `package.json`, `README.md`, `docs/dev-log.md`
- Modify: `web/package.json` (move Supabase CLI to root; add scripts and engines)

**Interfaces:**
- Produces: root npm scripts `db:start`, `db:stop`, `db:reset`, `db:test`, `db:types`, `db:status`. `web` scripts `test`, `typecheck`.

- [ ] **Step 1: Move the Supabase CLI from `web/` to the root**

```powershell
cd web; npm uninstall supabase; cd ..
```

- [ ] **Step 2: Create root `package.json`**

```json
{
  "name": "mypnhs",
  "private": true,
  "scripts": {
    "db:start": "supabase start",
    "db:stop": "supabase stop",
    "db:status": "supabase status",
    "db:reset": "supabase db reset",
    "db:test": "supabase test db",
    "db:types": "supabase gen types typescript --local > web/lib/database.types.ts"
  },
  "devDependencies": {
    "supabase": "3.4.0"
  }
}
```

Run: `npm install`
Expected: `added … packages`, and `npx supabase --version` prints `3.4.0`.

npm runs scripts through `cmd.exe` on Windows, so the `>` redirect in `db:types` writes UTF-8 correctly.

- [ ] **Step 3: Create root `.gitignore`**

```gitignore
node_modules/
.env
.env.*
!.env.example
.venv/
__pycache__/
*.pyc
.pytest_cache/
supabase/.temp/
supabase/.branches/
.vercel/
```

- [ ] **Step 4: Add scripts and engines to `web/package.json`**

Replace the `"scripts"` block and add `"engines"` (keep all other keys unchanged):

```json
  "engines": { "node": ">=22" },
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "eslint",
    "typecheck": "tsc --noEmit",
    "test": "vitest run"
  },
```

- [ ] **Step 5: Create `README.md`**

````markdown
# MyPNHS

QR attendance, parent SMS notification and CP-SAT class scheduling for the SHS of Paoay National High School.

- Spec: `docs/MyPNHS-Build-Guide.md`
- Plans: `docs/superpowers/plans/`
- Dev log (spike results, decisions): `docs/dev-log.md`

## Prerequisites
Node ≥ 22 (dev machine uses 26), Python 3.12, Docker Desktop (for local Supabase), Git.

## Run locally
```powershell
npm install                 # repo root: Supabase CLI
npm run db:start            # starts local Supabase in Docker
npm run db:reset            # applies migrations + seed
npm run db:types            # regenerates web/lib/database.types.ts
cd web; npm install; npm run dev     # http://localhost:3000
```

## Tests
```powershell
npm run db:test                          # pgTAP (repo root)
cd web; npm test; npm run typecheck; npm run lint
cd solver; .venv\Scripts\python -m pytest -q
```
````

- [ ] **Step 6: Create `docs/dev-log.md`**

```markdown
# MyPNHS Development Log

## Sprint 0 spikes

### S0-1 OR-Tools on Vercel
- Date:
- Result (PASS/FAIL):
- Function bundle size (from Vercel build log):
- GET /api/solve output:
- POST sample problem: status, wall_time_s:
- Fallback taken (if FAIL):

### S0-2 Synthetic login emails
- Date:
- AUTH_EMAIL_DOMAIN tried:
- Local result:
- Cloud result:
- Final AUTH_EMAIL_DOMAIN:

### S0-3 Camera + geolocation over HTTPS
| Device / browser | Secure context | Camera opens | QR decodes | Location accuracy inside PNHS room (m) |
|---|---|---|---|---|
| | | | | |
- Proposed `geofence_max_accuracy_m` default:

## Decisions
- 2026-11-26: Migrations numbered sequentially; each migration adding public functions ends with `select private.lock_down_public_functions();` (replaces Guide §5 fixed numbering).
- 2026-11-26: Login resolves the auth email from `profiles.username`, so staff created with a real email can still sign in with their employee ID.
```

- [ ] **Step 7: Verify the scaffold builds**

Run: `cd web; npm run build; cd ..`
Expected: `✓ Compiled successfully`, and the route list shows `/`.

- [ ] **Step 8: Commit**

```powershell
git add .gitignore package.json package-lock.json README.md docs web
git commit -m "chore: scaffold repo, Next.js 16 web app, build guide and plan" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Expected: the commit succeeds. `git status` shows a clean tree, and `web/node_modules` is not committed (ignored by `web/.gitignore`).

---

### Task 0.2: Docker Desktop and local Supabase

**Files:**
- Create (generated): `supabase/config.toml`
- Modify: `supabase/config.toml` (auth settings)
- Create: `supabase/seed.sql`

- [ ] **Step 1: Install Docker Desktop (manual, needs admin)**

```powershell
winget install --id Docker.DockerDesktop -e
```

Reboot if asked. Start Docker Desktop and accept the WSL 2 backend prompt.
Run: `docker version`
Expected: both `Client` and `Server` sections print. If `Server` errors, Docker Desktop is not running yet.

- [ ] **Step 2: Initialize the Supabase project at the repository root**

Run: `npx supabase init`
Expected: `Finished supabase init.` and a new `supabase/config.toml`. If it asks to generate VS Code / IntelliJ settings, answer `N`.

- [ ] **Step 3: Configure auth in `supabase/config.toml`**

In the `[auth]` table, set these keys (they already exist; change their values):

```toml
enable_signup = false
minimum_password_length = 8
```

In the `[auth.email]` table, set:

```toml
enable_signup = false
enable_confirmations = false
```

- [ ] **Step 4: Create `supabase/seed.sql` as a placeholder**

The tables do not exist until Sprint 1, so the real seed is added in Task 1.1 Step 4. For now the file contains only:

```sql
-- filled in Task 1.1
```

- [ ] **Step 5: Start the local stack**

Run: `npm run db:start`
Expected: the first run pulls images (several minutes), then prints `API URL: http://127.0.0.1:54321`, `Studio URL: http://127.0.0.1:54323`, plus keys. The keys are labelled **Publishable key / Secret key**; older CLIs label them `anon key` / `service_role key`. Either pair works locally.

- [ ] **Step 6: Create `web/.env.local` from the printed values**

```dotenv
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable or anon key>
SUPABASE_SECRET_KEY=<secret or service_role key>
AUTH_EMAIL_DOMAIN=accounts.mypnhs.example
ENABLE_SPIKES=1
```

- [ ] **Step 7: Commit (the env file is ignored)**

```powershell
git add supabase/config.toml supabase/seed.sql
git commit -m "chore: init Supabase project (signups off, min password 8)" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 0.3: Cloud accounts and projects (manual checklist)

**Files:** none (record IDs in `docs/dev-log.md` → a new `## Environments` section). **Do not record secrets in the log.**

- [ ] **Step 1: GitHub.** Create a **private** repository `mypnhs`. Then:

```powershell
git remote add origin https://github.com/<org>/mypnhs.git
git push -u origin main
```

Expected: the push succeeds and the repository shows `web/`, `supabase/`, `docs/`.

- [ ] **Step 2: Supabase cloud project.** In the dashboard, create a new project:
  - name `mypnhs-dev`, region **Southeast Asia (Singapore)**
  - store the database password in the team password manager
  - Authentication → Sign In / Providers → **turn OFF "Allow new users to sign up"**; minimum password length **8**
  - Database → Extensions → enable `pg_cron` and `pg_net`

  Record the project ref in the dev log.

- [ ] **Step 3: Link the CLI** (repository root):

```powershell
npx supabase login
npx supabase link --project-ref <project-ref>
```

Expected: `Finished supabase link.`

- [ ] **Step 4: Semaphore.**
  1. Create an account at semaphore.co.
  2. Load a small credit.
  3. **Apply for Sender Name `PNHS`** (approval takes days).
  4. Copy the API key into the team password manager.

- [ ] **Step 5: Vercel project `mypnhs-solver`.** Add New → Project → import the GitHub repository. Settings:
  - **Root Directory `solver`**, Framework Preset **Other**
  - env var `SOLVER_SHARED_SECRET` = output of `openssl rand -base64 32` (or `[Convert]::ToBase64String((1..32 | % { Get-Random -Max 256 }) -as [byte[]])`)
  - **Do not deploy yet.** Task 0.5 adds the code.

- [ ] **Step 6: Vercel project `mypnhs-web`.** Import the same repository again. Settings:
  - **Root Directory `web`**, Framework **Next.js**, Node.js version **24.x**
  - env vars (Production + Preview):
    - `NEXT_PUBLIC_SUPABASE_URL`
    - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
    - `SUPABASE_SECRET_KEY` (all from Supabase → Project Settings → API Keys)
    - `AUTH_EMAIL_DOMAIN=accounts.mypnhs.example`
    - `ENABLE_SPIKES=1` (Preview only)

- [ ] **Step 7: Commit the dev-log update**

```powershell
git add docs/dev-log.md
git commit -m "docs: record environments" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 0.4: CP-SAT solver package (local, test-first)

**Files:**
- Create: `solver/.python-version`, `solver/requirements.txt`, `solver/requirements-dev.txt`
- Create: `solver/api/_mypnhs_solver/__init__.py`, `schema.py`, `model.py`
- Test: `solver/tests/test_model.py`

**Interfaces:**
- Produces: `solve(p: Problem) -> dict` with the response contract of Guide §13.5 (`status`, `assignments[{load_id,slot_id,room_id}]`, `hard_rules_met`, `hard_rules_total`, `preferences[]`, `clashing_rules[]`, `objective`, `wall_time_s`). `Problem` is the pydantic model of Guide §13.6 `schema.py`.

- [ ] **Step 1: Create the Python files**

`solver/.python-version`:
```
3.12
```

`solver/requirements.txt`:
```
fastapi>=0.115,<1
pydantic>=2.7,<3
ortools>=9.10,<10
```

`solver/requirements-dev.txt`:
```
-r requirements.txt
pytest>=8,<9
httpx>=0.27,<1
```

`solver/api/_mypnhs_solver/__init__.py`: an empty file.

- [ ] **Step 2: Create the virtual environment and install**

```powershell
cd solver; py -3.12 -m venv .venv; .venv\Scripts\python -m pip install -r requirements-dev.txt; cd ..
```

Expected: `Successfully installed … ortools-9.… fastapi-… pytest-…`

- [ ] **Step 3: Write the failing tests** in `solver/tests/test_model.py`

```python
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "api"))

from _mypnhs_solver.schema import Problem  # noqa: E402
from _mypnhs_solver.model import solve  # noqa: E402


def slots_grid(per_day=2, minutes=60):
    out = []
    for day in range(1, 6):
        for p in range(per_day):
            h = 7 + p
            out.append({"id": f"s{day}{p}", "day": day, "start": f"{h:02d}:30",
                        "end": f"{h + 1:02d}:30", "minutes": minutes, "kind": "class"})
    return out


def base_problem(**overrides):
    data = {
        "run_id": "test",
        "time_limit_s": 20,
        "num_workers": 2,
        "slots": slots_grid(),
        "teachers": [
            {"id": "tA", "label": "Teacher A", "max_daily_minutes": 360},
            {"id": "tB", "label": "Teacher B", "max_daily_minutes": 360},
        ],
        "loads": [
            {"id": "L1", "label": "Math - Sec1", "section_id": "sec1", "teacher_id": "tA", "meetings": 4, "allowed_room_ids": ["r1"]},
            {"id": "L2", "label": "Sci - Sec1", "section_id": "sec1", "teacher_id": "tB", "meetings": 4, "allowed_room_ids": ["r1"]},
            {"id": "L3", "label": "Math - Sec2", "section_id": "sec2", "teacher_id": "tA", "meetings": 4, "allowed_room_ids": ["r2"]},
            {"id": "L4", "label": "Sci - Sec2", "section_id": "sec2", "teacher_id": "tB", "meetings": 4, "allowed_room_ids": ["r2"]},
        ],
    }
    data.update(overrides)
    return Problem.model_validate(data)


def test_feasible_two_sections_meets_all_hard_rules():
    p = base_problem()
    out = solve(p)
    assert out["status"] in ("OPTIMAL", "FEASIBLE")
    a = out["assignments"]
    loads = {l.id: l for l in p.loads}
    for l in p.loads:
        assert sum(1 for x in a if x["load_id"] == l.id) == l.meetings
    seen_t, seen_s, seen_r = set(), set(), set()
    for x in a:
        l = loads[x["load_id"]]
        for key, seen in (((l.teacher_id, x["slot_id"]), seen_t),
                          ((l.section_id, x["slot_id"]), seen_s),
                          ((x["room_id"], x["slot_id"]), seen_r)):
            assert key not in seen, f"double booking {key}"
            seen.add(key)
    assert out["hard_rules_met"] == out["hard_rules_total"] == 7


def test_teacher_unavailability_respected():
    p = base_problem()
    p.teachers[0].unavailable_slot_ids = ["s10", "s11"]  # Teacher A busy all Monday (JHS)
    out = solve(p)
    assert out["status"] in ("OPTIMAL", "FEASIBLE")
    assert not any(x["load_id"] in {"L1", "L3"} and x["slot_id"] in {"s10", "s11"} for x in out["assignments"])


def test_infeasible_reports_clashing_rules():
    p = base_problem()
    p.teachers[0].max_daily_minutes = 60  # 1 class/day but 8 meetings needed
    out = solve(p)
    assert out["status"] == "INFEASIBLE"
    assert out["assignments"] == []
    assert len(out["clashing_rules"]) >= 1


def test_too_few_usable_slots_is_invalid_input():
    p = base_problem()
    p.teachers[0].unavailable_slot_ids = [s.id for s in p.slots][:7]  # only 3 usable slots
    out = solve(p)
    assert out["status"] == "INVALID_INPUT"
    assert any("Math - Sec1" in m for m in out["clashing_rules"])


def test_special_program_slots_avoided_when_class_slots_suffice():
    slots = slots_grid() + [
        {"id": f"sp{d}", "day": d, "start": "15:00", "end": "17:00", "minutes": 120, "kind": "special_program"}
        for d in range(1, 6)
    ]
    out = solve(base_problem(slots=slots))
    assert out["status"] in ("OPTIMAL", "FEASIBLE")
    assert not any(x["slot_id"].startswith("sp") for x in out["assignments"])
    s1 = next(q for q in out["preferences"] if q["id"] == "S1")
    assert s1["met"] is True
```

- [ ] **Step 4: Run the tests to verify they fail**

Run: `cd solver; .venv\Scripts\python -m pytest tests/test_model.py -q; cd ..`
Expected: FAIL with `ModuleNotFoundError: No module named '_mypnhs_solver.schema'`.

- [ ] **Step 5: Implement**
  - `solver/api/_mypnhs_solver/schema.py`: copy the **`schema.py`** code block from Guide §13.6 exactly.
  - `solver/api/_mypnhs_solver/model.py`: copy the **`model.py`** code block from Guide §13.6 exactly. It is the corrected version: the pre-check runs before `_build`, `add_assumptions` receives literals, and the diagnosis time is capped.

- [ ] **Step 6: Run the tests to verify they pass**

Run: `cd solver; .venv\Scripts\python -m pytest tests/test_model.py -q; cd ..`
Expected: `5 passed`.

- [ ] **Step 7: Commit**

```powershell
git add solver
git commit -m "feat(solver): CP-SAT model with hard rules, preferences and infeasibility report" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 0.5: Solver HTTP API and Spike S0-1 (deploy to Vercel)

**Files:**
- Create: `solver/api/solve.py`, `solver/vercel.json`, `solver/tests/sample_problem.json`
- Test: `solver/tests/test_api.py`

**Interfaces:**
- Consumes: `solve`, `Problem` (Task 0.4)
- Produces:
  - `GET /api/solve` → `{"ok": true, "ortools": "<version>"}`
  - `POST /api/solve` with header `Authorization: Bearer <SOLVER_SHARED_SECRET>` → Guide §13.5 response. Without the header → 401.

- [ ] **Step 1: Create `solver/tests/sample_problem.json`**

```json
{
  "run_id": "spike",
  "time_limit_s": 20,
  "num_workers": 2,
  "slots": [
    {"id": "s10", "day": 1, "start": "07:30", "end": "08:30", "minutes": 60, "kind": "class"},
    {"id": "s11", "day": 1, "start": "08:30", "end": "09:30", "minutes": 60, "kind": "class"},
    {"id": "s20", "day": 2, "start": "07:30", "end": "08:30", "minutes": 60, "kind": "class"},
    {"id": "s21", "day": 2, "start": "08:30", "end": "09:30", "minutes": 60, "kind": "class"},
    {"id": "s30", "day": 3, "start": "07:30", "end": "08:30", "minutes": 60, "kind": "class"},
    {"id": "s31", "day": 3, "start": "08:30", "end": "09:30", "minutes": 60, "kind": "class"},
    {"id": "s40", "day": 4, "start": "07:30", "end": "08:30", "minutes": 60, "kind": "class"},
    {"id": "s41", "day": 4, "start": "08:30", "end": "09:30", "minutes": 60, "kind": "class"},
    {"id": "s50", "day": 5, "start": "07:30", "end": "08:30", "minutes": 60, "kind": "class"},
    {"id": "s51", "day": 5, "start": "08:30", "end": "09:30", "minutes": 60, "kind": "class"}
  ],
  "teachers": [
    {"id": "tA", "label": "Teacher A", "max_daily_minutes": 360},
    {"id": "tB", "label": "Teacher B", "max_daily_minutes": 360}
  ],
  "loads": [
    {"id": "L1", "label": "Math - Sec1", "section_id": "sec1", "teacher_id": "tA", "meetings": 4, "allowed_room_ids": ["r1"]},
    {"id": "L2", "label": "Sci - Sec1", "section_id": "sec1", "teacher_id": "tB", "meetings": 4, "allowed_room_ids": ["r1"]},
    {"id": "L3", "label": "Math - Sec2", "section_id": "sec2", "teacher_id": "tA", "meetings": 4, "allowed_room_ids": ["r2"]},
    {"id": "L4", "label": "Sci - Sec2", "section_id": "sec2", "teacher_id": "tB", "meetings": 4, "allowed_room_ids": ["r2"]}
  ]
}
```

- [ ] **Step 2: Write the failing API tests** in `solver/tests/test_api.py`

```python
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
os.environ["SOLVER_SHARED_SECRET"] = "test-secret"

from fastapi.testclient import TestClient  # noqa: E402
from api.solve import app  # noqa: E402

client = TestClient(app)
with open(os.path.join(os.path.dirname(__file__), "sample_problem.json"), encoding="utf-8") as f:
    SAMPLE = json.load(f)


def test_health_reports_ortools_version():
    r = client.get("/api/solve")
    assert r.status_code == 200
    assert r.json()["ok"] is True
    assert r.json()["ortools"].startswith("9.")


def test_rejects_missing_secret():
    assert client.post("/api/solve", json=SAMPLE).status_code == 401


def test_rejects_wrong_secret():
    r = client.post("/api/solve", json=SAMPLE, headers={"Authorization": "Bearer nope"})
    assert r.status_code == 401


def test_solves_with_secret():
    r = client.post("/api/solve", json=SAMPLE, headers={"Authorization": "Bearer test-secret"})
    assert r.status_code == 200
    assert r.json()["status"] in ("OPTIMAL", "FEASIBLE")
    assert len(r.json()["assignments"]) == 16
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `cd solver; .venv\Scripts\python -m pytest tests/test_api.py -q; cd ..`
Expected: FAIL with `ModuleNotFoundError: No module named 'api.solve'`.

- [ ] **Step 4: Implement**
  - `solver/api/solve.py`: copy the **`solver/api/solve.py`** block from Guide §13.6 exactly.
  - `solver/vercel.json`: copy the **`solver/vercel.json`** block from Guide §13.6 exactly.

- [ ] **Step 5: Run all solver tests**

Run: `cd solver; .venv\Scripts\python -m pytest -q; cd ..`
Expected: `9 passed`.

- [ ] **Step 6: Commit and push (this triggers the Vercel deploy of `mypnhs-solver`)**

```powershell
git add solver
git commit -m "feat(solver): FastAPI /api/solve with shared-secret auth" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git push
```

- [ ] **Step 7: Run Spike S0-1 against the deployment**

1. In Vercel → `mypnhs-solver` → Deployments, open the build log and note the function size.
2. Then run:

```powershell
$S = "https://<mypnhs-solver-domain>.vercel.app/api/solve"
curl.exe -s $S
curl.exe -s -X POST $S -H "Authorization: Bearer <SOLVER_SHARED_SECRET>" -H "Content-Type: application/json" --data-binary "@solver/tests/sample_problem.json"
```

Expected:
- the first call prints `{"ok":true,"ortools":"9.…"}`
- the second prints JSON with `"status":"OPTIMAL"` and 16 assignments, in under 10 s

Record the results in `docs/dev-log.md` § S0-1.

**If the build fails** with a size or dependency error, follow Guide §6.4: deploy the same `solver/` as a Docker FastAPI service on Render, and record that decision.

- [ ] **Step 8: Commit the dev log**

```powershell
git add docs/dev-log.md
git commit -m "docs: record spike S0-1 result" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 0.6: Spike S0-2 (synthetic login emails)

**Files:**
- Create: `web/scripts/spike-auth.mts`

- [ ] **Step 1: Create `web/scripts/spike-auth.mts`**

```ts
// Usage (from web/): node --env-file=.env.local scripts/spike-auth.mts
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const pub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secret = process.env.SUPABASE_SECRET_KEY;
const domain = process.env.AUTH_EMAIL_DOMAIN;
if (!url || !pub || !secret || !domain) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY / SUPABASE_SECRET_KEY / AUTH_EMAIL_DOMAIN');
  process.exit(1);
}
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, secret, opts);
const anon = createClient(url, pub, opts);

const email = `spike-${Date.now()}@${domain}`;
const password = `Spike-${crypto.randomUUID()}`;
const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
if (created.error || !created.data.user) {
  console.error(`FAIL createUser (${email}): ${created.error?.message}`);
  process.exit(1);
}
const signed = await anon.auth.signInWithPassword({ email, password });
console.log(signed.error ? `FAIL signIn: ${signed.error.message}` : `PASS: signed in as ${signed.data.user?.email}`);
await admin.auth.admin.deleteUser(created.data.user.id);
process.exit(signed.error ? 1 : 0);
```

- [ ] **Step 2: Run against local Supabase**

Run: `cd web; node --env-file=.env.local scripts/spike-auth.mts; cd ..`
Expected: `PASS: signed in as spike-…@accounts.mypnhs.example`.

- [ ] **Step 3: Run against the cloud project**

Create `web/.env.cloud` (ignored by git) with the cloud URL and keys plus the same `AUTH_EMAIL_DOMAIN`.
Run: `cd web; node --env-file=.env.cloud scripts/spike-auth.mts; cd ..`
Expected: `PASS: …`

**If you see `FAIL createUser … invalid`**, change `AUTH_EMAIL_DOMAIN` to a subdomain of a domain the team owns and re-run. Update the env var in Vercel too.

- [ ] **Step 4: Record in `docs/dev-log.md` § S0-2 and commit**

```powershell
git add web/scripts/spike-auth.mts docs/dev-log.md
git commit -m "chore: spike S0-2 synthetic login email check" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 0.7: Spike S0-3 (camera + geolocation over HTTPS on phones)

**Files:**
- Create: `web/app/spike/device/page.tsx`, `web/app/spike/device/device-spike.tsx`
- Modify: `web/package.json` (add `qr-scanner`)

- [ ] **Step 1: Install qr-scanner**

Run: `cd web; npm install qr-scanner@1.4.2; cd ..`

- [ ] **Step 2: Create `web/app/spike/device/page.tsx`**

```tsx
import { notFound } from 'next/navigation';
import { DeviceSpike } from './device-spike';

export const dynamic = 'force-dynamic';

export default function SpikeDevicePage() {
  if (process.env.ENABLE_SPIKES !== '1') notFound();
  return <DeviceSpike />;
}
```

- [ ] **Step 3: Create `web/app/spike/device/device-spike.tsx`**

```tsx
'use client';

import { useEffect, useRef, useState } from 'react';
import QrScanner from 'qr-scanner';

export function DeviceSpike() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const scannerRef = useRef<QrScanner | null>(null);
  const [secure, setSecure] = useState<string>('checking…');
  const [geo, setGeo] = useState('not tested');
  const [qr, setQr] = useState('not tested');

  useEffect(() => {
    setSecure(window.isSecureContext ? 'yes' : 'NO (camera and location will fail)');
    return () => scannerRef.current?.destroy();
  }, []);

  function testLocation() {
    if (!('geolocation' in navigator)) {
      setGeo('Geolocation API not available');
      return;
    }
    setGeo('requesting…');
    navigator.geolocation.getCurrentPosition(
      (p) => setGeo(`lat ${p.coords.latitude.toFixed(6)}, lng ${p.coords.longitude.toFixed(6)}, accuracy ${Math.round(p.coords.accuracy)} m`),
      (e) => setGeo(`error ${e.code}: ${e.message}`),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  }

  async function testCamera() {
    if (!videoRef.current) return;
    scannerRef.current?.destroy();
    setQr('starting camera…');
    const scanner = new QrScanner(
      videoRef.current,
      (result) => {
        setQr(`decoded: ${result.data}`);
        scanner.stop();
      },
      { returnDetailedScanResult: true, preferredCamera: 'environment', highlightScanRegion: true },
    );
    scannerRef.current = scanner;
    try {
      await scanner.start();
      setQr('scanning… point the camera at any QR code');
    } catch (e) {
      setQr(`camera error: ${String(e)}`);
    }
  }

  return (
    <main className="mx-auto max-w-md space-y-4 p-4">
      <h1 className="text-xl font-semibold">Device spike (S0-3)</h1>
      <p>Secure context: <b>{secure}</b></p>
      <button type="button" onClick={testLocation} className="w-full rounded-md bg-slate-900 px-4 py-3 text-white">Test location</button>
      <p className="text-sm">{geo}</p>
      <button type="button" onClick={testCamera} className="w-full rounded-md bg-slate-900 px-4 py-3 text-white">Test camera + QR</button>
      <p className="text-sm break-all">{qr}</p>
      <video ref={videoRef} className="w-full rounded-md bg-black" muted playsInline />
    </main>
  );
}
```

- [ ] **Step 4: Verify locally**

Run: `cd web; npm run typecheck; npm run dev`
Expected: no type errors. `http://localhost:3000/spike/device` shows "Secure context: yes" (localhost counts as secure), and "Test location" asks for permission.

- [ ] **Step 5: Commit, push to a branch, and open a Vercel preview**

```powershell
git checkout -b spike/device
git add web/package.json web/package-lock.json web/app/spike
git commit -m "chore: spike S0-3 camera and geolocation test page" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git push -u origin spike/device
```

Vercel builds a **Preview** deployment for the branch, which has `ENABLE_SPIKES=1`.

- [ ] **Step 6: Test on real phones inside a PNHS classroom**
  1. On Android Chrome and on iOS Safari, open `https://<preview-url>/spike/device`.
  2. Run both tests. Scan any QR code, for example one generated on a laptop.
  3. Fill in the S0-3 table in `docs/dev-log.md`, including the **accuracy values seen indoors**.

- [ ] **Step 7: Merge and commit the dev log**

```powershell
git checkout main; git merge --no-ff spike/device -m "Merge spike S0-3"
git add docs/dev-log.md
git commit -m "docs: record spike S0-3 results" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git push
```

**Sprint 0 is done when:** S0-1, S0-2 and S0-3 are recorded as PASS (or their fallback is recorded), the Semaphore sender-name application is submitted, and both Vercel projects exist.

---

# SPRINT 1: User Accounts and Access Foundation

### Task 1.1: Schema migrations 0001–0005 and schema test

**Files:**
- Create: `supabase/migrations/0001_extensions_enums.sql` … `0005_notifications_audit.sql`
- Modify: `supabase/seed.sql`
- Test: `supabase/tests/001_schema.test.sql`

**Interfaces:**
- Produces: every table, enum and trigger in Guide §7, including the `private` schema, `private.audit_row()` and `private.schedule_entry_fill()`.

- [ ] **Step 1: Write the failing schema test** `supabase/tests/001_schema.test.sql`

```sql
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select has_table('public', 'profiles', 'profiles table exists');
select has_table('public', 'attendance_records', 'attendance_records table exists');
select has_table('public', 'notifications', 'notifications table exists');
select is((select count(*) from public.school_settings), 1::bigint, 'exactly one school_settings row');
select throws_ok(
  $$ insert into public.learners (user_id, lrn, first_name, last_name) values (gen_random_uuid(), '123', 'A', 'B') $$,
  '23514', null, 'LRN must be exactly 12 digits');
select throws_ok(
  $$ insert into public.guardians (full_name, mobile_e164) values ('X', '09171234567') $$,
  '23514', null, 'mobile must be stored as +639XXXXXXXXX');

select * from finish();
rollback;
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm run db:test`
Expected: FAIL with `relation "public.school_settings" does not exist`, or the `has_table` assertions failing.

- [ ] **Step 3: Create the five migration files.** The SQL content of each file is the matching Guide code block, copied exactly:

| File | Guide block |
|---|---|
| `supabase/migrations/0001_extensions_enums.sql` | §7.1 |
| `supabase/migrations/0002_core_tables.sql` | §7.2 |
| `supabase/migrations/0003_scheduling_tables.sql` | §7.3 |
| `supabase/migrations/0004_attendance_tables.sql` | §7.4 |
| `supabase/migrations/0005_notifications_audit.sql` | §7.5 (includes `claimed_at`) |

- [ ] **Step 4: Put the program seed into `supabase/seed.sql`** (replacing the placeholder comment)

```sql
-- Reference data for local development. Edit codes/names to match PNHS strands.
insert into public.programs (code, name) values
  ('STEM',    'Science, Technology, Engineering and Mathematics'),
  ('ABM',     'Accountancy, Business and Management'),
  ('HUMSS',   'Humanities and Social Sciences'),
  ('TVL-ICT', 'TVL – Information and Communications Technology')
on conflict (code) do nothing;
```

- [ ] **Step 5: Apply the migrations and run the test**

Run: `npm run db:reset; npm run db:test`
Expected:
- `db reset` prints `Applying migration 0001_extensions_enums.sql` … `0005_…` and `Seeding data from supabase/seed.sql`
- the test prints `001_schema.test.sql .. ok` and `All tests successful.`

- [ ] **Step 6: Commit**

```powershell
git add supabase
git commit -m "feat(db): core, scheduling, attendance, notification and audit schema" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 1.2: RLS helpers and policies (0006–0007) with the RLS test

**Files:**
- Create: `supabase/migrations/0006_rls_helpers.sql`, `0007_rls_policies.sql`
- Test: `supabase/tests/003_rls.test.sql`

**Interfaces:**
- Produces: `private.has_role`, `private.is_staff`, `private.is_adviser_of_section`, `private.is_program_head_of_section`, `private.is_enrolled_in_section`, `private.is_guardian_of`, `private.teaches_section`, `private.can_view_learner`, `private.can_view_attendance`, `private.learner_in_my_scope`, plus all policies of Guide §8.3 (including the guardian clause of `sessions_read`).

- [ ] **Step 1: Write the failing RLS test** `supabase/tests/003_rls.test.sql`

```sql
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
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm run db:test`
Expected: `003_rls.test.sql` FAILS. Without RLS, the "0 rows" assertions return rows and the `throws_ok` assertions do not throw.

- [ ] **Step 3: Create the migrations**

| File | Content |
|---|---|
| `supabase/migrations/0006_rls_helpers.sql` | Guide §8.2 block, exactly |
| `supabase/migrations/0007_rls_policies.sql` | Guide §8.3 block, exactly (its `sessions_read` already includes the guardian clause) |

- [ ] **Step 4: Apply and test**

Run: `npm run db:reset; npm run db:test`
Expected: `001_schema … ok`, `003_rls … ok`, `All tests successful.`

- [ ] **Step 5: Commit**

```powershell
git add supabase
git commit -m "feat(db): row-level security helpers and policies (Table 5)" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 1.3: Account RPCs (0008), function lockdown (0009), grants and accounts tests

**Files:**
- Create: `supabase/migrations/0008_rpc_accounts.sql`, `supabase/migrations/0009_lockdown.sql`
- Test: `supabase/tests/002_grants.test.sql`, `supabase/tests/004_accounts.test.sql`

**Interfaces:**
- Produces (all return `jsonb` `{"result": "<CODE>", …}`; callable **only** by `service_role`):
  - `public.bootstrap_school_head(p_user_id uuid, p_username text, p_full_name text)` → `OK | ALREADY_BOOTSTRAPPED`
  - `public.provision_profile(p_actor uuid, p_user_id uuid, p_username text, p_full_name text, p_roles app_role[], p_employee_id text default null, p_position text default null, p_specialization text default null, p_is_cross_level boolean default false, p_lrn text default null, p_first_name text default null, p_last_name text default null, p_guardian_id uuid default null)` → `OK | NOT_ALLOWED | NO_ROLES | INVALID_PROFILE | USERNAME_TAKEN | MISSING_EMPLOYEE_ID | INVALID_LEARNER | INVALID_GUARDIAN`
  - `public.set_user_roles(p_actor uuid, p_user uuid, p_roles app_role[], p_employee_id text default null)` → `OK | NOT_ALLOWED | NOT_SUPPORTED | LAST_SCHOOL_HEAD | MISSING_EMPLOYEE_ID`
  - `private.actor_can_assign(p_actor uuid, p_role app_role) returns boolean`
  - `private.lock_down_public_functions() returns void`

- [ ] **Step 1: Write the failing tests**

`supabase/tests/002_grants.test.sql`:

```sql
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

select is_empty(
  $$ select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and has_function_privilege('authenticated', p.oid, 'EXECUTE') $$,
  'TC-SEC-05 authenticated cannot execute any public function');
select is_empty(
  $$ select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'EXECUTE') $$,
  'anon cannot execute any public function');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-000000000099","role":"authenticated"}';
select throws_ok(
  $$ select public.bootstrap_school_head('00000000-0000-0000-0000-000000000099', 'x', 'X') $$,
  '42501', null, 'TC-SEC-01 a signed-in user cannot call a privileged RPC');
reset role;

select * from finish();
rollback;
```

`supabase/tests/004_accounts.test.sql`:

```sql
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000000' || n)::uuid, 'acct' || n || '@test.invalid'
from generate_series(91, 96) as n;
insert into public.profiles (id, username, full_name) values
  ('00000000-0000-0000-0000-000000000091', 'fx91', 'Head 91'),
  ('00000000-0000-0000-0000-000000000092', 'fx92', 'Registrar 92');
-- make 91 the only School Head inside this transaction
delete from public.user_roles where role = 'school_head';
insert into public.user_roles (user_id, role) values
  ('00000000-0000-0000-0000-000000000091', 'school_head'),
  ('00000000-0000-0000-0000-000000000092', 'registrar');

select is(public.provision_profile('00000000-0000-0000-0000-000000000092', '00000000-0000-0000-0000-000000000094',
            'fx94', 'X', array['school_head']::public.app_role[]) ->> 'result',
          'NOT_ALLOWED', 'TC-RBAC-08 registrar cannot grant school_head');
select is(public.provision_profile('00000000-0000-0000-0000-000000000092', '00000000-0000-0000-0000-000000000093',
            'fx-t93', 'Teacher 93', array['teacher']::public.app_role[], p_employee_id => 'FX-T93') ->> 'result',
          'OK', 'registrar can create a teacher');
select is((select count(*) from public.teachers where user_id = '00000000-0000-0000-0000-000000000093'), 1::bigint,
          'teacher row created with the profile');
select is(public.provision_profile('00000000-0000-0000-0000-000000000091', '00000000-0000-0000-0000-000000000095',
            'fx95', 'Learner 95', array['learner']::public.app_role[], p_lrn => '12') ->> 'result',
          'INVALID_LEARNER', 'learner LRN is validated');
select is(public.provision_profile('00000000-0000-0000-0000-000000000091', '00000000-0000-0000-0000-000000000096',
            'fx-t93', 'Dup', array['teacher']::public.app_role[], p_employee_id => 'FX-T96') ->> 'result',
          'USERNAME_TAKEN', 'usernames are unique');
select is(public.set_user_roles('00000000-0000-0000-0000-000000000091', '00000000-0000-0000-0000-000000000091',
            '{}'::public.app_role[]) ->> 'result',
          'LAST_SCHOOL_HEAD', 'the last School Head cannot be removed');
select is(public.bootstrap_school_head('00000000-0000-0000-0000-000000000094', 'fx94b', 'Y') ->> 'result',
          'ALREADY_BOOTSTRAPPED', 'bootstrap only works when no School Head exists');

select * from finish();
rollback;
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npm run db:test`
Expected: `002_grants` and `004_accounts` FAIL with `function public.bootstrap_school_head(...) does not exist`.

- [ ] **Step 3: Create `supabase/migrations/0008_rpc_accounts.sql`**

```sql
create or replace function private.actor_can_assign(p_actor uuid, p_role public.app_role) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles ur where ur.user_id = p_actor and ur.role = 'school_head')
      or (p_role in ('teacher', 'learner', 'guardian')
          and exists (select 1 from public.user_roles ur where ur.user_id = p_actor and ur.role = 'registrar'));
$$;

create or replace function public.bootstrap_school_head(p_user_id uuid, p_username text, p_full_name text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.user_roles where role = 'school_head') then
    return jsonb_build_object('result', 'ALREADY_BOOTSTRAPPED');
  end if;
  insert into public.profiles (id, username, full_name) values (p_user_id, trim(p_username), trim(p_full_name));
  insert into public.user_roles (user_id, role) values (p_user_id, 'school_head');
  return jsonb_build_object('result', 'OK');
end $$;

create or replace function public.provision_profile(
  p_actor uuid, p_user_id uuid, p_username text, p_full_name text, p_roles public.app_role[],
  p_employee_id text default null, p_position text default null, p_specialization text default null,
  p_is_cross_level boolean default false, p_lrn text default null, p_first_name text default null,
  p_last_name text default null, p_guardian_id uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.app_role;
begin
  if p_actor is null then return jsonb_build_object('result', 'NOT_ALLOWED'); end if;
  if p_roles is null or cardinality(p_roles) = 0 then return jsonb_build_object('result', 'NO_ROLES'); end if;
  foreach r in array p_roles loop
    if not private.actor_can_assign(p_actor, r) then
      return jsonb_build_object('result', 'NOT_ALLOWED', 'role', r);
    end if;
  end loop;
  if coalesce(trim(p_username), '') = '' or coalesce(trim(p_full_name), '') = '' then
    return jsonb_build_object('result', 'INVALID_PROFILE');
  end if;
  if exists (select 1 from public.profiles where username = trim(p_username)) then
    return jsonb_build_object('result', 'USERNAME_TAKEN');
  end if;
  if 'teacher' = any(p_roles) and coalesce(trim(p_employee_id), '') = '' then
    return jsonb_build_object('result', 'MISSING_EMPLOYEE_ID');
  end if;
  if 'learner' = any(p_roles) and (coalesce(p_lrn, '') !~ '^\d{12}$'
      or coalesce(trim(p_first_name), '') = '' or coalesce(trim(p_last_name), '') = '') then
    return jsonb_build_object('result', 'INVALID_LEARNER');
  end if;
  if 'guardian' = any(p_roles) and not exists (
      select 1 from public.guardians g where g.id = p_guardian_id and g.user_id is null) then
    return jsonb_build_object('result', 'INVALID_GUARDIAN');
  end if;

  perform set_config('app.actor_id', p_actor::text, true);
  insert into public.profiles (id, username, full_name) values (p_user_id, trim(p_username), trim(p_full_name));
  insert into public.user_roles (user_id, role) select distinct p_user_id, x from unnest(p_roles) as x;
  if 'teacher' = any(p_roles) then
    insert into public.teachers (user_id, employee_id, position, specialization, is_cross_level)
    values (p_user_id, trim(p_employee_id), coalesce(nullif(trim(p_position), ''), 'Teacher I'),
            nullif(trim(p_specialization), ''), coalesce(p_is_cross_level, false));
  end if;
  if 'learner' = any(p_roles) then
    insert into public.learners (user_id, lrn, first_name, last_name)
    values (p_user_id, p_lrn, trim(p_first_name), trim(p_last_name));
  end if;
  if 'guardian' = any(p_roles) then
    update public.guardians set user_id = p_user_id where id = p_guardian_id;
  end if;
  return jsonb_build_object('result', 'OK');
end $$;

create or replace function public.set_user_roles(p_actor uuid, p_user uuid, p_roles public.app_role[],
                                                 p_employee_id text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_before public.app_role[];
  v_after  public.app_role[] := coalesce(p_roles, '{}'::public.app_role[]);
  r public.app_role;
begin
  select coalesce(array_agg(ur.role), '{}'::public.app_role[]) into v_before
  from public.user_roles ur where ur.user_id = p_user;

  for r in
    select a.x from (select unnest(v_before) except select unnest(v_after)) as a(x)
    union
    select b.y from (select unnest(v_after) except select unnest(v_before)) as b(y)
  loop
    if r in ('learner', 'guardian') then return jsonb_build_object('result', 'NOT_SUPPORTED', 'role', r); end if;
    if not private.actor_can_assign(p_actor, r) then return jsonb_build_object('result', 'NOT_ALLOWED', 'role', r); end if;
  end loop;

  if 'school_head' = any(v_before) and not ('school_head' = any(v_after))
     and (select count(*) from public.user_roles where role = 'school_head') <= 1 then
    return jsonb_build_object('result', 'LAST_SCHOOL_HEAD');
  end if;

  if 'teacher' = any(v_after) and not exists (select 1 from public.teachers where user_id = p_user) then
    if coalesce(trim(p_employee_id), '') = '' then return jsonb_build_object('result', 'MISSING_EMPLOYEE_ID'); end if;
    insert into public.teachers (user_id, employee_id, position) values (p_user, trim(p_employee_id), 'Teacher I');
  end if;

  perform set_config('app.actor_id', p_actor::text, true);
  delete from public.user_roles where user_id = p_user and not (role = any(v_after));
  insert into public.user_roles (user_id, role) select p_user, x from unnest(v_after) as x on conflict do nothing;
  return jsonb_build_object('result', 'OK');
end $$;
```

- [ ] **Step 4: Create `supabase/migrations/0009_lockdown.sql`**

```sql
-- Guide §8.4: only service_role may execute functions in the exposed `public` schema.
create or replace function private.lock_down_public_functions() returns void
language plpgsql security definer set search_path = '' as $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

revoke execute on function private.lock_down_public_functions() from public, anon, authenticated;
-- Removes Supabase's per-schema default grants to anon/authenticated for FUTURE functions.
-- (PUBLIC's built-in EXECUTE cannot be revoked per schema, which is why every migration that
--  adds a public function must still end with the lockdown call below; pgTAP 002 enforces it.)
alter default privileges in schema public revoke execute on functions from anon, authenticated;

select private.lock_down_public_functions();
```

Every later migration that creates a `public` function must end with:

```sql
select private.lock_down_public_functions();
```

- [ ] **Step 5: Apply and test**

Run: `npm run db:reset; npm run db:test`
Expected: all four test files `ok`, `All tests successful.` (`003_rls` was written in Task 1.2.)

- [ ] **Step 6: Commit**

```powershell
git add supabase
git commit -m "feat(db): account provisioning RPCs and public function lockdown" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 1.4: Generated types, Supabase clients, env, constants, test runner

**Files:**
- Create: `web/lib/database.types.ts` (generated), `web/lib/env.ts`, `web/lib/supabase/server.ts`, `web/lib/supabase/admin.ts`, `web/lib/auth/roles.ts`, `web/lib/constants.ts`, `web/lib/actions/result.ts`, `web/vitest.config.mts`, `web/.env.example`

**Interfaces:**
- Produces:
  - `type Database` (generated)
  - `serverEnv(): { NEXT_PUBLIC_SUPABASE_URL; NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY; SUPABASE_SECRET_KEY; AUTH_EMAIL_DOMAIN }`
  - `createClient(): Promise<SupabaseClient<Database>>` (user session, `lib/supabase/server.ts`)
  - `createAdminClient(): SupabaseClient<Database>` (`lib/supabase/admin.ts`)
  - `APP_ROLES`, `type AppRole`, `ADMIN_ROLES`, `STAFF_ROLES`, `STAFF_ASSIGNABLE`, `type StaffAssignableRole`, `ROLE_LABELS` (`lib/auth/roles.ts`)
  - `ROOM_TYPES`, `type RoomType`, `ROOM_TYPE_LABELS` (`lib/constants.ts`)
  - `fail(path, message): never`, `done(path, message?): never` (`lib/actions/result.ts`)

- [ ] **Step 1: Generate the types**

Run (repo root): `npm run db:types`
Expected: `web/lib/database.types.ts` exists and contains `export type Database =` and `app_role: "school_head" | "registrar" | …`.

- [ ] **Step 2: Create `web/lib/env.ts`**

```ts
import 'server-only';
import { z } from 'zod';

const Schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  SUPABASE_SECRET_KEY: z.string().min(1),
  AUTH_EMAIL_DOMAIN: z.string().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/, 'AUTH_EMAIL_DOMAIN must be a domain'),
});

export type ServerEnv = z.infer<typeof Schema>;

export function serverEnv(): ServerEnv {
  return Schema.parse(process.env);
}
```

- [ ] **Step 3: Create `web/lib/supabase/server.ts`**

```ts
import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { Database } from '@/lib/database.types';

export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // Called from a Server Component: cookies are read-only there. proxy.ts refreshes sessions.
          }
        },
      },
    },
  );
}
```

- [ ] **Step 4: Create `web/lib/supabase/admin.ts`**

```ts
import 'server-only';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/database.types';
import { serverEnv } from '@/lib/env';

// Bypasses RLS. Use ONLY after requireRole() passed, or in unauthenticated flows that need it (login lookup).
export function createAdminClient() {
  const env = serverEnv();
  return createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
```

- [ ] **Step 5: Create `web/lib/auth/roles.ts`**

```ts
export const APP_ROLES = ['school_head', 'registrar', 'program_head', 'teacher', 'learner', 'guardian'] as const;
export type AppRole = (typeof APP_ROLES)[number];

export const ADMIN_ROLES: AppRole[] = ['school_head', 'registrar'];
export const STAFF_ROLES: AppRole[] = ['school_head', 'registrar', 'program_head'];

/** Roles that can be ticked on the Users screen. Learner/guardian accounts are created elsewhere. */
export const STAFF_ASSIGNABLE = ['school_head', 'registrar', 'program_head', 'teacher'] as const;
export type StaffAssignableRole = (typeof STAFF_ASSIGNABLE)[number];

export const ROLE_LABELS: Record<AppRole, string> = {
  school_head: 'School Head',
  registrar: 'Registrar / Staff',
  program_head: 'Program Head',
  teacher: 'Teacher',
  learner: 'Learner',
  guardian: 'Parent / Guardian',
};
```

- [ ] **Step 6: Create `web/lib/constants.ts`**

```ts
export const ROOM_TYPES = ['classroom', 'science_lab', 'ict_lab', 'speech_lab', 'gym', 'other'] as const;
export type RoomType = (typeof ROOM_TYPES)[number];

export const ROOM_TYPE_LABELS: Record<RoomType, string> = {
  classroom: 'Classroom',
  science_lab: 'Science Lab',
  ict_lab: 'ICT Lab',
  speech_lab: 'Speech Lab',
  gym: 'Gymnasium',
  other: 'Other',
};
```

- [ ] **Step 7: Create `web/lib/actions/result.ts`**

```ts
import 'server-only';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';

/** End a form action with an error banner on `path`. */
export function fail(path: string, message: string): never {
  redirect(`${path}?error=${encodeURIComponent(message)}`);
}

/** End a form action successfully: refresh `path` and show a success banner. */
export function done(path: string, message = 'Saved.'): never {
  revalidatePath(path);
  redirect(`${path}?ok=${encodeURIComponent(message)}`);
}
```

- [ ] **Step 8: Create `web/vitest.config.mts`**

```ts
import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./', import.meta.url)) } },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
```

- [ ] **Step 9: Create `web/.env.example`**

```dotenv
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SECRET_KEY=
AUTH_EMAIL_DOMAIN=accounts.mypnhs.example
# Sprint 0 spike page only
ENABLE_SPIKES=0
```

- [ ] **Step 10: Verify**

Run: `cd web; npm run typecheck; cd ..`
Expected: exit code 0, no output.

- [ ] **Step 11: Commit**

```powershell
git add web/lib web/vitest.config.mts web/.env.example
git commit -m "feat(web): Supabase clients, env validation, roles and constants" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 1.5: Pure auth and format libraries (test-first)

**Files:**
- Create: `web/lib/auth/username.ts`, `web/lib/auth/route-guard.ts`, `web/lib/auth/role-rules.ts`, `web/lib/auth/password.ts`, `web/lib/format.ts`
- Test: `web/tests/username.test.ts`, `web/tests/route-guard.test.ts`, `web/tests/role-rules.test.ts`, `web/tests/password.test.ts`, `web/tests/format.test.ts`

**Interfaces:**
- Consumes: `AppRole` (Task 1.4)
- Produces:
  - `isLrn(s: string): boolean`
  - `normalizePhMobile(raw: string): string | null` (returns `9XXXXXXXXX`)
  - `toE164(n9: string): string`
  - `e164ToLocal(e164: string): string`
  - `normalizeLoginId(raw: string): string`
  - `loginEmail(raw: string, domain: string): string`
  - `type SessionInfo = { roles: AppRole[]; mustChangePassword: boolean }`
  - `type Decision = { type: 'next' } | { type: 'redirect'; to: string }`
  - `homeFor(roles: AppRole[]): string`
  - `decideRoute(path: string, s: SessionInfo | null): Decision`
  - `canAssignRole(actorRoles: AppRole[], role: AppRole): boolean`
  - `canChangeRoles(actorRoles: AppRole[], before: AppRole[], after: AppRole[]): boolean`
  - `canManageAccount(actorRoles: AppRole[], targetRoles: AppRole[]): boolean`
  - `generateTempPassword(length?: number): string`
  - `maskMobile(e164: string | null): string`

- [ ] **Step 1: Write the failing tests**

`web/tests/username.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { e164ToLocal, isLrn, loginEmail, normalizeLoginId, normalizePhMobile, toE164 } from '@/lib/auth/username';

describe('username helpers', () => {
  it('recognizes 12-digit LRNs only', () => {
    expect(isLrn('136512120001')).toBe(true);
    expect(isLrn('13651212000')).toBe(false);
    expect(isLrn('13651212000a')).toBe(false);
  });
  it('normalizes PH mobile numbers to 9XXXXXXXXX', () => {
    expect(normalizePhMobile('09171234567')).toBe('9171234567');
    expect(normalizePhMobile('+63 917 123 4567')).toBe('9171234567');
    expect(normalizePhMobile('639171234567')).toBe('9171234567');
    expect(normalizePhMobile('0917-123-4567')).toBe('9171234567');
    expect(normalizePhMobile('08171234567')).toBeNull();
    expect(normalizePhMobile('0917123456')).toBeNull();
  });
  it('converts between E.164 and local format', () => {
    expect(toE164('9171234567')).toBe('+639171234567');
    expect(e164ToLocal('+639171234567')).toBe('09171234567');
  });
  it('normalizes login identifiers', () => {
    expect(normalizeLoginId(' 136512120001 ')).toBe('136512120001');
    expect(normalizeLoginId('+63 917 123 4567')).toBe('09171234567');
    expect(normalizeLoginId('T-2019-0147')).toBe('t-2019-0147');
    expect(normalizeLoginId('Head@DepEd.gov.ph')).toBe('head@deped.gov.ph');
  });
  it('builds synthetic login emails', () => {
    expect(loginEmail('T-2019-0147', 'accounts.mypnhs.example')).toBe('t-2019-0147@accounts.mypnhs.example');
    expect(loginEmail('head@deped.gov.ph', 'accounts.mypnhs.example')).toBe('head@deped.gov.ph');
  });
});
```

`web/tests/route-guard.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { decideRoute, homeFor } from '@/lib/auth/route-guard';

const head = { roles: ['school_head' as const], mustChangePassword: false };
const teacher = { roles: ['teacher' as const], mustChangePassword: false };

describe('homeFor', () => {
  it('picks the role home', () => {
    expect(homeFor(['school_head'])).toBe('/staff');
    expect(homeFor(['program_head', 'teacher'])).toBe('/staff');
    expect(homeFor(['teacher'])).toBe('/teacher');
    expect(homeFor(['learner'])).toBe('/learner');
    expect(homeFor(['guardian'])).toBe('/guardian');
    expect(homeFor([])).toBe('/no-access');
  });
});

describe('decideRoute', () => {
  it('sends anonymous users to /login, but lets them see /login', () => {
    expect(decideRoute('/staff', null)).toEqual({ type: 'redirect', to: '/login' });
    expect(decideRoute('/', null)).toEqual({ type: 'redirect', to: '/login' });
    expect(decideRoute('/login', null)).toEqual({ type: 'next' });
  });
  it('forces a password change before anything else', () => {
    const s = { roles: ['teacher' as const], mustChangePassword: true };
    expect(decideRoute('/teacher', s)).toEqual({ type: 'redirect', to: '/change-password' });
    expect(decideRoute('/login', s)).toEqual({ type: 'redirect', to: '/change-password' });
    expect(decideRoute('/change-password', s)).toEqual({ type: 'next' });
  });
  it('redirects signed-in users away from /login and / to their home', () => {
    expect(decideRoute('/login', head)).toEqual({ type: 'redirect', to: '/staff' });
    expect(decideRoute('/', teacher)).toEqual({ type: 'redirect', to: '/teacher' });
  });
  it('blocks areas the role may not use', () => {
    expect(decideRoute('/staff/users', teacher)).toEqual({ type: 'redirect', to: '/teacher' });
    expect(decideRoute('/teacher', head)).toEqual({ type: 'redirect', to: '/staff' });
    expect(decideRoute('/staff/users', head)).toEqual({ type: 'next' });
    expect(decideRoute('/teacher/records', teacher)).toEqual({ type: 'next' });
  });
  it('does not treat /staffroom as /staff', () => {
    expect(decideRoute('/staffroom', teacher)).toEqual({ type: 'next' });
  });
});
```

`web/tests/role-rules.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { canAssignRole, canChangeRoles, canManageAccount } from '@/lib/auth/role-rules';

describe('role rules (Guide §9.4)', () => {
  it('School Head may assign any role', () => {
    for (const r of ['school_head', 'registrar', 'program_head', 'teacher', 'learner', 'guardian'] as const) {
      expect(canAssignRole(['school_head'], r)).toBe(true);
    }
  });
  it('Registrar may assign only teacher, learner, guardian', () => {
    expect(canAssignRole(['registrar'], 'teacher')).toBe(true);
    expect(canAssignRole(['registrar'], 'learner')).toBe(true);
    expect(canAssignRole(['registrar'], 'guardian')).toBe(true);
    expect(canAssignRole(['registrar'], 'school_head')).toBe(false);
    expect(canAssignRole(['registrar'], 'registrar')).toBe(false);
    expect(canAssignRole(['registrar'], 'program_head')).toBe(false);
    expect(canAssignRole(['teacher'], 'teacher')).toBe(false);
  });
  it('checks only the roles that change', () => {
    expect(canChangeRoles(['registrar'], ['program_head'], ['program_head', 'teacher'])).toBe(true);
    expect(canChangeRoles(['registrar'], ['program_head', 'teacher'], ['teacher'])).toBe(false);
  });
  it('limits password reset / deactivation to manageable accounts', () => {
    expect(canManageAccount(['registrar'], ['teacher'])).toBe(true);
    expect(canManageAccount(['registrar'], ['learner'])).toBe(true);
    expect(canManageAccount(['registrar'], ['registrar'])).toBe(false);
    expect(canManageAccount(['registrar'], ['teacher', 'program_head'])).toBe(false);
    expect(canManageAccount(['school_head'], ['registrar'])).toBe(true);
  });
});
```

`web/tests/password.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { generateTempPassword } from '@/lib/auth/password';

describe('generateTempPassword', () => {
  it('makes 10-character passwords from an unambiguous alphabet with a letter and a digit', () => {
    for (let i = 0; i < 500; i++) {
      const p = generateTempPassword();
      expect(p).toHaveLength(10);
      expect(p).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789]+$/);
      expect(p).toMatch(/[0-9]/);
      expect(p).toMatch(/[A-Za-z]/);
    }
  });
  it('honours a custom length', () => {
    expect(generateTempPassword(14)).toHaveLength(14);
  });
});
```

`web/tests/format.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { maskMobile } from '@/lib/format';

describe('maskMobile', () => {
  it('masks the middle digits', () => {
    expect(maskMobile('+639171234521')).toBe('0917 ••• 4521');
  });
  it('handles missing numbers', () => {
    expect(maskMobile(null)).toBe('—');
  });
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `cd web; npm test; cd ..`
Expected: FAIL, 5 files with `Failed to resolve import "@/lib/auth/username"` (and the others).

- [ ] **Step 3: Implement**

`web/lib/auth/username.ts`:

```ts
export function isLrn(s: string): boolean {
  return /^\d{12}$/.test(s);
}

/** Returns the 10-digit national part (9XXXXXXXXX) of a PH mobile number, or null. */
export function normalizePhMobile(raw: string): string | null {
  const digits = raw.replace(/[\s()-]/g, '');
  const m = digits.match(/^(?:\+?63|0)(9\d{9})$/);
  return m ? m[1] : null;
}

export function toE164(national9: string): string {
  return `+63${national9}`;
}

export function e164ToLocal(e164: string): string {
  return `0${e164.slice(3)}`;
}

/** Employee ID → lowercase; LRN → as is; mobile → 09XXXXXXXXX; email → lowercase. */
export function normalizeLoginId(raw: string): string {
  const s = raw.trim();
  if (s.includes('@')) return s.toLowerCase();
  const mobile = normalizePhMobile(s);
  if (mobile) return `0${mobile}`;
  return s.toLowerCase();
}

export function loginEmail(raw: string, domain: string): string {
  const id = normalizeLoginId(raw);
  return id.includes('@') ? id : `${id}@${domain}`;
}
```

`web/lib/auth/route-guard.ts`:

```ts
import type { AppRole } from './roles';

export type SessionInfo = { roles: AppRole[]; mustChangePassword: boolean };
export type Decision = { type: 'next' } | { type: 'redirect'; to: string };

const AREA_ROLES: Record<string, AppRole[]> = {
  '/staff': ['school_head', 'registrar', 'program_head'],
  '/teacher': ['teacher'],
  '/learner': ['learner'],
  '/guardian': ['guardian'],
};

const next: Decision = { type: 'next' };
const to = (path: string): Decision => ({ type: 'redirect', to: path });

export function homeFor(roles: AppRole[]): string {
  if (roles.some((r) => r === 'school_head' || r === 'registrar' || r === 'program_head')) return '/staff';
  if (roles.includes('teacher')) return '/teacher';
  if (roles.includes('learner')) return '/learner';
  if (roles.includes('guardian')) return '/guardian';
  return '/no-access';
}

function areaOf(path: string): string | undefined {
  return Object.keys(AREA_ROLES).find((a) => path === a || path.startsWith(`${a}/`));
}

/** UX-only routing. Every page and action still checks roles on the server. */
export function decideRoute(path: string, s: SessionInfo | null): Decision {
  if (path === '/login') {
    if (!s) return next;
    return s.mustChangePassword ? to('/change-password') : to(homeFor(s.roles));
  }
  if (!s) return to('/login');
  if (s.mustChangePassword) return path === '/change-password' ? next : to('/change-password');
  if (path === '/') return to(homeFor(s.roles));
  const area = areaOf(path);
  if (area && !AREA_ROLES[area].some((r) => s.roles.includes(r))) return to(homeFor(s.roles));
  return next;
}
```

`web/lib/auth/role-rules.ts`:

```ts
import type { AppRole } from './roles';

const REGISTRAR_ASSIGNABLE: AppRole[] = ['teacher', 'learner', 'guardian'];

export function canAssignRole(actorRoles: AppRole[], role: AppRole): boolean {
  if (actorRoles.includes('school_head')) return true;
  return actorRoles.includes('registrar') && REGISTRAR_ASSIGNABLE.includes(role);
}

export function canChangeRoles(actorRoles: AppRole[], before: AppRole[], after: AppRole[]): boolean {
  const changed = [...before.filter((r) => !after.includes(r)), ...after.filter((r) => !before.includes(r))];
  return changed.every((r) => canAssignRole(actorRoles, r));
}

/** Reset password / deactivate: allowed only if the actor could assign every role the target holds. */
export function canManageAccount(actorRoles: AppRole[], targetRoles: AppRole[]): boolean {
  return targetRoles.every((r) => canAssignRole(actorRoles, r));
}
```

`web/lib/auth/password.ts`:

```ts
import { randomInt } from 'node:crypto';

// Server-side only (imported by server actions and scripts). No 0/O, 1/l/I.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';

export function generateTempPassword(length = 10): string {
  for (;;) {
    let out = '';
    for (let i = 0; i < length; i++) out += ALPHABET[randomInt(ALPHABET.length)];
    if (/[0-9]/.test(out) && /[A-Za-z]/.test(out)) return out;
  }
}
```

`web/lib/format.ts`:

```ts
/** '+639171234521' → '0917 ••• 4521' */
export function maskMobile(e164: string | null): string {
  if (!e164) return '—';
  const local = `0${e164.slice(3)}`;
  return `${local.slice(0, 4)} ••• ${local.slice(-4)}`;
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd web; npm test; cd ..`
Expected: `Test Files  5 passed`, all tests passing.

- [ ] **Step 5: Commit**

```powershell
git add web/lib/auth web/lib/format.ts web/tests
git commit -m "feat(web): login id, routing, role rule, password and masking helpers" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 1.6: Session plumbing: current user, claims sync, provisioning, proxy, shared UI

**Files:**
- Create: `web/lib/auth/require-user.ts`, `web/lib/auth/resolve-login.ts`, `web/lib/auth/actions.ts`, `web/lib/accounts/claims.ts`, `web/lib/accounts/messages.ts`, `web/lib/accounts/provision.ts`, `web/proxy.ts`
- Create: `web/components/banner.tsx`, `web/components/submit-button.tsx`, `web/components/sign-out-button.tsx`, `web/components/temp-password.tsx`, `web/components/role-shell.tsx`
- Modify: `web/app/layout.tsx`, `web/app/globals.css`

**Interfaces:**
- Consumes: `createClient`, `createAdminClient`, `serverEnv`, `homeFor`, `decideRoute`, `normalizeLoginId`, `loginEmail`, `generateTempPassword`, `AppRole`
- Produces:
  - `type CurrentUser = { id: string; fullName: string; roles: AppRole[] }`
  - `getCurrentUser(): Promise<CurrentUser | null>`
  - `requireRole(allowed: AppRole[]): Promise<CurrentUser>` (redirects to `/login` or to the role home)
  - `resolveLoginEmail(raw: string): Promise<string | null>`
  - `signOut(): Promise<void>` (server action)
  - `syncRoleClaims(userId: string, extra?: Record<string, unknown>): Promise<void>`
  - `rpcMessage(code: string | undefined): string`
  - `type ProvisionInput`, `type ProvisionResult`, `provisionAccount(input): Promise<ProvisionResult>`
  - `type SearchParams = Promise<Record<string, string | string[] | undefined>>`
  - components `Banner`, `SubmitButton`, `SignOutButton`, `TempPassword`, `RoleShell`
  - CSS classes `field`, `input`, `card`, `btn`

- [ ] **Step 1: Create `web/lib/auth/require-user.ts`**

```ts
import 'server-only';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { homeFor } from './route-guard';
import type { AppRole } from './roles';

export type CurrentUser = { id: string; fullName: string; roles: AppRole[] };

/** Identity from verified JWT claims; roles from the database (source of truth). */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  if (error || !sub) return null;
  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, user_roles(role)')
    .eq('id', sub)
    .maybeSingle();
  return {
    id: sub,
    fullName: profile?.full_name ?? '',
    roles: (profile?.user_roles ?? []).map((r) => r.role),
  };
}

export async function requireRole(allowed: AppRole[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (!user.roles.some((r) => allowed.includes(r))) redirect(homeFor(user.roles));
  return user;
}
```

- [ ] **Step 2: Create `web/lib/auth/resolve-login.ts`**

```ts
import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { normalizeLoginId } from './username';

/** Maps an Employee ID / LRN / mobile / email to the auth email. Returns null if unknown. */
export async function resolveLoginEmail(raw: string): Promise<string | null> {
  const id = normalizeLoginId(raw);
  if (id.includes('@')) return id;
  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('id').eq('username', id).maybeSingle();
  if (!profile) return null;
  const { data } = await admin.auth.admin.getUserById(profile.id);
  return data.user?.email ?? null;
}
```

- [ ] **Step 3: Create `web/lib/auth/actions.ts`**

```ts
'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/login');
}
```

- [ ] **Step 4: Create `web/lib/accounts/claims.ts`**

```ts
import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';

/** Mirrors user_roles into app_metadata.roles (routing only) and merges optional extra flags. */
export async function syncRoleClaims(userId: string, extra: Record<string, unknown> = {}): Promise<void> {
  const admin = createAdminClient();
  const [{ data: roles }, { data: user, error: getErr }] = await Promise.all([
    admin.from('user_roles').select('role').eq('user_id', userId),
    admin.auth.admin.getUserById(userId),
  ]);
  if (getErr) throw getErr;
  const app_metadata = {
    ...(user.user?.app_metadata ?? {}),
    roles: (roles ?? []).map((r) => r.role),
    ...extra,
  };
  const { error } = await admin.auth.admin.updateUserById(userId, { app_metadata });
  if (error) throw error;
}
```

- [ ] **Step 5: Create `web/lib/accounts/messages.ts`**

```ts
const MESSAGES: Record<string, string> = {
  OK: 'Done.',
  NOT_ALLOWED: 'You are not allowed to make that change.',
  NO_ROLES: 'Choose at least one role.',
  INVALID_PROFILE: 'Name and login ID are required.',
  USERNAME_TAKEN: 'That login ID is already used by another account.',
  MISSING_EMPLOYEE_ID: 'An employee ID is required for teachers.',
  INVALID_LEARNER: 'Learner needs a 12-digit LRN, first name and last name.',
  INVALID_GUARDIAN: 'Guardian not found or already has a login.',
  NOT_SUPPORTED: 'Learner and parent roles are managed from their own screens.',
  LAST_SCHOOL_HEAD: 'At least one School Head must remain.',
  ALREADY_BOOTSTRAPPED: 'A School Head already exists.',
};

export function rpcMessage(code: string | undefined): string {
  return (code && MESSAGES[code]) || `Unexpected error${code ? ` (${code})` : ''}.`;
}
```

- [ ] **Step 6: Create `web/lib/accounts/provision.ts`**

```ts
import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { serverEnv } from '@/lib/env';
import { loginEmail, normalizeLoginId } from '@/lib/auth/username';
import { generateTempPassword } from '@/lib/auth/password';
import type { AppRole } from '@/lib/auth/roles';
import { rpcMessage } from './messages';

export type ProvisionInput = {
  actorId: string;
  username: string;
  fullName: string;
  roles: AppRole[];
  email?: string | null;
  teacher?: { employeeId: string; position: string; specialization: string | null; isCrossLevel: boolean };
  learner?: { lrn: string; firstName: string; lastName: string };
  guardianId?: string;
};

export type ProvisionResult =
  | { ok: true; userId: string; username: string; tempPassword: string }
  | { ok: false; error: string };

/** Creates the auth user, then the profile/roles/role rows. Undoes the auth user if the RPC fails. */
export async function provisionAccount(input: ProvisionInput): Promise<ProvisionResult> {
  const admin = createAdminClient();
  const username = normalizeLoginId(input.username);
  const email = input.email?.trim() ? input.email.trim().toLowerCase() : loginEmail(username, serverEnv().AUTH_EMAIL_DOMAIN);
  const tempPassword = generateTempPassword();

  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password: tempPassword,
    email_confirm: true,
    app_metadata: { roles: input.roles, must_change_password: true },
  });
  if (createErr || !created.user) {
    return { ok: false, error: createErr?.message.includes('already') ? rpcMessage('USERNAME_TAKEN') : (createErr?.message ?? 'Could not create the account.') };
  }

  const { data, error } = await admin.rpc('provision_profile', {
    p_actor: input.actorId,
    p_user_id: created.user.id,
    p_username: username,
    p_full_name: input.fullName,
    p_roles: input.roles,
    p_employee_id: input.teacher?.employeeId,
    p_position: input.teacher?.position,
    p_specialization: input.teacher?.specialization ?? undefined,
    p_is_cross_level: input.teacher?.isCrossLevel ?? false,
    p_lrn: input.learner?.lrn,
    p_first_name: input.learner?.firstName,
    p_last_name: input.learner?.lastName,
    p_guardian_id: input.guardianId,
  });
  const result = (data as { result?: string } | null)?.result;
  if (error || result !== 'OK') {
    await admin.auth.admin.deleteUser(created.user.id);
    return { ok: false, error: error ? error.message : rpcMessage(result) };
  }
  return { ok: true, userId: created.user.id, username, tempPassword };
}
```

- [ ] **Step 7: Create `web/proxy.ts`**

```ts
import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { decideRoute, type SessionInfo } from '@/lib/auth/route-guard';
import type { AppRole } from '@/lib/auth/roles';

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  // Refreshes the session cookie when needed and verifies the JWT.
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const session: SessionInfo | null = claims
    ? {
        roles: (Array.isArray(claims.app_metadata?.roles) ? claims.app_metadata.roles : []) as AppRole[],
        mustChangePassword: claims.app_metadata?.must_change_password === true,
      }
    : null;

  const decision = decideRoute(request.nextUrl.pathname, session);
  if (decision.type === 'redirect') {
    const url = request.nextUrl.clone();
    url.pathname = decision.to;
    url.search = '';
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|api/|templates/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|csv)$).*)'],
};
```

- [ ] **Step 8: Replace `web/app/globals.css`**

```css
@import "tailwindcss";

@theme {
  --color-brand: #2b1d5c;
  --color-brand-600: #4a2f8f;
  --color-accent: #f2c230;
}

@layer components {
  .field { @apply flex flex-col gap-1 text-sm font-medium text-slate-700; }
  .input { @apply rounded-md border border-slate-300 bg-white px-3 py-2 text-base font-normal text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30; }
  .card { @apply rounded-lg border border-slate-200 bg-white p-4; }
  .btn { @apply inline-flex min-h-11 items-center justify-center rounded-md px-4 text-sm font-semibold disabled:opacity-50; }
}

@media print {
  .no-print { display: none !important; }
}
```

- [ ] **Step 9: Replace `web/app/layout.tsx`**

```tsx
import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'MyPNHS',
  description: 'Paoay National High School – SHS schedules and attendance',
};

export const viewport: Viewport = { themeColor: '#2b1d5c' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-slate-50 font-sans text-slate-900 antialiased">{children}</body>
    </html>
  );
}
```

- [ ] **Step 10: Create the shared components**

`web/components/banner.tsx`:

```tsx
export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export async function Banner({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const error = first(sp.error);
  const ok = first(sp.ok);
  if (error) return <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>;
  if (ok) return <p role="status" className="rounded-md bg-green-50 p-3 text-sm text-green-800">{ok}</p>;
  return null;
}
```

`web/components/submit-button.tsx`:

```tsx
'use client';

import { useFormStatus } from 'react-dom';

const STYLES = {
  primary: 'bg-brand text-white hover:bg-brand-600',
  secondary: 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50',
  danger: 'border border-red-300 bg-white text-red-700 hover:bg-red-50',
} as const;

export function SubmitButton({ children, variant = 'primary' }: { children: React.ReactNode; variant?: keyof typeof STYLES }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`btn ${STYLES[variant]}`}>
      {pending ? 'Working…' : children}
    </button>
  );
}
```

`web/components/sign-out-button.tsx`:

```tsx
import { signOut } from '@/lib/auth/actions';

export function SignOutButton({ className = '' }: { className?: string }) {
  return (
    <form action={signOut}>
      <button type="submit" className={`text-sm underline ${className}`}>Sign out</button>
    </form>
  );
}
```

`web/components/temp-password.tsx`:

```tsx
export function TempPassword({ name, username, password }: { name: string; username: string; password: string }) {
  return (
    <div role="status" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm">
      <p className="font-semibold">Account ready for {name}</p>
      <p>Login ID: <code>{username}</code></p>
      <p>Temporary password: <code className="text-base font-bold">{password}</code></p>
      <p className="text-xs text-amber-800">Shown only once. The user must change it at first sign-in.</p>
    </div>
  );
}
```

`web/components/role-shell.tsx`:

```tsx
import { SignOutButton } from './sign-out-button';

/** Phone-first shell for teacher, learner and guardian areas. */
export function RoleShell({ title, name, children }: { title: string; name: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto min-h-dvh max-w-md bg-white">
      <header className="flex items-center justify-between bg-brand px-4 py-4 text-white">
        <div>
          <p className="text-xs text-white/70">myPNHS · {title}</p>
          <p className="font-semibold">{name}</p>
        </div>
        <SignOutButton className="text-white" />
      </header>
      <main className="space-y-4 p-4">{children}</main>
    </div>
  );
}
```

- [ ] **Step 11: Verify**

Run: `cd web; npm run typecheck; npm run lint; npm test; cd ..`
Expected: no type errors, no lint errors, all unit tests pass.

- [ ] **Step 12: Commit**

```powershell
git add web
git commit -m "feat(web): session proxy, current user, provisioning and shared UI" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 1.7: Login, change password, home redirect, role homes

**Files:**
- Create: `web/app/(auth)/login/page.tsx`, `login-form.tsx`, `actions.ts`
- Create: `web/app/(auth)/change-password/page.tsx`, `change-password-form.tsx`, `actions.ts`
- Create: `web/app/no-access/page.tsx`
- Create: `web/app/teacher/layout.tsx`, `page.tsx`; `web/app/learner/layout.tsx`, `page.tsx`; `web/app/guardian/layout.tsx`, `page.tsx`
- Modify: `web/app/page.tsx`
- Delete: `web/public/file.svg`, `globe.svg`, `next.svg`, `vercel.svg`, `window.svg`

**Interfaces:**
- Consumes: `resolveLoginEmail`, `createClient`, `syncRoleClaims`, `getCurrentUser`, `requireRole`, `homeFor`, `RoleShell`, `SignOutButton`
- Produces:
  - `login(prev: LoginState, fd: FormData): Promise<LoginState>`
  - `changePassword(prev: ChangePasswordState, fd: FormData): Promise<ChangePasswordState>`

- [ ] **Step 1: `web/app/(auth)/login/actions.ts`**

```ts
'use server';

import { z } from 'zod';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { resolveLoginEmail } from '@/lib/auth/resolve-login';

export type LoginState = { error?: string };

const GENERIC = 'Incorrect ID or password, or the account is inactive.';
const Schema = z.object({ loginId: z.string().trim().min(1).max(100), password: z.string().min(1).max(200) });

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = Schema.safeParse({ loginId: formData.get('loginId'), password: formData.get('password') });
  if (!parsed.success) return { error: 'Enter your ID and password.' };
  const email = await resolveLoginEmail(parsed.data.loginId);
  if (!email) return { error: GENERIC };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password: parsed.data.password });
  if (error) return { error: GENERIC };
  redirect('/');
}
```

- [ ] **Step 2: `web/app/(auth)/login/login-form.tsx`**

```tsx
'use client';

import { useActionState, useState } from 'react';
import { login, type LoginState } from './actions';

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  const [showHelp, setShowHelp] = useState(false);
  return (
    <form action={action} className="space-y-4">
      <label className="field">
        Employee ID, LRN, or mobile number
        <input name="loginId" autoComplete="username" required className="input" />
      </label>
      <label className="field">
        Password
        <input name="password" type="password" autoComplete="current-password" required className="input" />
      </label>
      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      <button type="submit" disabled={pending} className="btn w-full bg-brand text-white hover:bg-brand-600">
        {pending ? 'Signing in…' : 'Sign in'}
      </button>
      <button type="button" onClick={() => setShowHelp((v) => !v)} className="text-sm text-brand underline">
        Forgot password?
      </button>
      {showHelp && <p className="text-sm text-slate-600">Ask your class adviser or the registrar to reset your password.</p>}
    </form>
  );
}
```

- [ ] **Step 3: `web/app/(auth)/login/page.tsx`**

```tsx
import type { Metadata } from 'next';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Sign in · MyPNHS' };

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh md:grid-cols-2">
      <section className="hidden flex-col justify-between bg-brand p-10 text-white md:flex">
        <p className="font-semibold">
          myPNHS <span className="ml-2 rounded bg-accent px-2 py-0.5 text-xs text-brand">Senior High School</span>
        </p>
        <div>
          <h1 className="text-3xl font-bold leading-tight">Schedules and attendance for Paoay National High School, in one place.</h1>
          <p className="mt-3 text-white/80">CP-SAT class scheduling, per-subject QR attendance, and SMS notices to parents.</p>
        </div>
        <p className="text-xs text-white/60">Schools Division of Ilocos Norte</p>
      </section>
      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-6">
          <div className="rounded-xl bg-brand p-6 text-center text-white md:hidden">
            <p className="text-xl font-bold">myPNHS</p>
            <p className="text-xs text-white/80">QR attendance for Paoay National High School</p>
          </div>
          <div>
            <h2 className="text-xl font-semibold">Sign in</h2>
            <p className="text-sm text-slate-600">Use the account issued by the school.</p>
          </div>
          <LoginForm />
          <p className="rounded-md bg-slate-100 p-3 text-xs text-slate-600">
            What you can see depends on your role. Learner and parent data are protected under the Data Privacy Act of
            2012 (RA 10173) and are used only for school attendance and scheduling.
          </p>
          <p className="text-center text-xs text-slate-500">
            No phone or mobile data? Your subject teacher can still record your attendance manually.
          </p>
        </div>
      </section>
    </main>
  );
}
```

- [ ] **Step 4: `web/app/(auth)/change-password/actions.ts`**

```ts
'use server';

import { z } from 'zod';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { syncRoleClaims } from '@/lib/accounts/claims';

export type ChangePasswordState = { error?: string };

const Schema = z
  .object({ password: z.string().min(8, 'Use at least 8 characters.').max(72, 'Use at most 72 characters.'), confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: 'The passwords do not match.', path: ['confirm'] });

export async function changePassword(_prev: ChangePasswordState, formData: FormData): Promise<ChangePasswordState> {
  const parsed = Schema.safeParse({ password: formData.get('password'), confirm: formData.get('confirm') });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Invalid password.' };
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect('/login');
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: error.message };
  await syncRoleClaims(userId, { must_change_password: false });
  await supabase.auth.refreshSession();
  redirect('/');
}
```

- [ ] **Step 5: `web/app/(auth)/change-password/change-password-form.tsx`**

```tsx
'use client';

import { useActionState } from 'react';
import { changePassword, type ChangePasswordState } from './actions';

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState<ChangePasswordState, FormData>(changePassword, {});
  return (
    <form action={action} className="space-y-4">
      <label className="field">
        New password
        <input name="password" type="password" autoComplete="new-password" minLength={8} required className="input" />
      </label>
      <label className="field">
        Confirm new password
        <input name="confirm" type="password" autoComplete="new-password" minLength={8} required className="input" />
      </label>
      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      <button type="submit" disabled={pending} className="btn w-full bg-brand text-white hover:bg-brand-600">
        {pending ? 'Saving…' : 'Save new password'}
      </button>
    </form>
  );
}
```

- [ ] **Step 6: `web/app/(auth)/change-password/page.tsx`**

```tsx
import type { Metadata } from 'next';
import { ChangePasswordForm } from './change-password-form';
import { SignOutButton } from '@/components/sign-out-button';

export const metadata: Metadata = { title: 'Change password · MyPNHS' };

export default function ChangePasswordPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="card w-full max-w-sm space-y-5">
        <div>
          <h1 className="text-xl font-semibold">Set your own password</h1>
          <p className="text-sm text-slate-600">Replace the temporary password the school gave you. Use at least 8 characters.</p>
        </div>
        <ChangePasswordForm />
        <SignOutButton />
      </div>
    </main>
  );
}
```

- [ ] **Step 7: Replace `web/app/page.tsx` and create `web/app/no-access/page.tsx`**

`web/app/page.tsx`:

```tsx
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/require-user';
import { homeFor } from '@/lib/auth/route-guard';

export default async function Home() {
  const user = await getCurrentUser();
  redirect(user ? homeFor(user.roles) : '/login');
}
```

`web/app/no-access/page.tsx`:

```tsx
import { SignOutButton } from '@/components/sign-out-button';

export default function NoAccessPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="card max-w-sm space-y-3 text-center">
        <h1 className="text-lg font-semibold">No role assigned</h1>
        <p className="text-sm text-slate-600">Your account has no role yet. Please contact the registrar.</p>
        <SignOutButton />
      </div>
    </main>
  );
}
```

- [ ] **Step 8: Role areas**

`web/app/teacher/layout.tsx`:

```tsx
import { requireRole } from '@/lib/auth/require-user';
import { RoleShell } from '@/components/role-shell';

export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole(['teacher']);
  return <RoleShell title="Teacher" name={user.fullName}>{children}</RoleShell>;
}
```

`web/app/teacher/page.tsx`:

```tsx
import { requireRole } from '@/lib/auth/require-user';
import { createClient } from '@/lib/supabase/server';

export default async function TeacherHome() {
  const user = await requireRole(['teacher']);
  const supabase = await createClient();
  const { data: advisory } = await supabase.from('sections').select('id, name').eq('adviser_id', user.id).order('name');
  return (
    <>
      <section className="card">
        <h1 className="font-semibold">Today&apos;s classes</h1>
        <p className="text-sm text-slate-600">Your classes appear here once the School Head publishes the class schedule.</p>
      </section>
      <section className="card">
        <h2 className="font-semibold">My advisory</h2>
        {advisory && advisory.length > 0 ? (
          <ul className="text-sm">{advisory.map((s) => <li key={s.id}>{s.name}</li>)}</ul>
        ) : (
          <p className="text-sm text-slate-600">You are not a class adviser this school year.</p>
        )}
      </section>
    </>
  );
}
```

`web/app/learner/layout.tsx`:

```tsx
import { requireRole } from '@/lib/auth/require-user';
import { RoleShell } from '@/components/role-shell';

export default async function LearnerLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole(['learner']);
  return <RoleShell title="Learner" name={user.fullName}>{children}</RoleShell>;
}
```

`web/app/learner/page.tsx`:

```tsx
import { requireRole } from '@/lib/auth/require-user';
import { createClient } from '@/lib/supabase/server';

export default async function LearnerHome() {
  const user = await requireRole(['learner']);
  const supabase = await createClient();
  const [{ data: learner }, { data: enrollment }] = await Promise.all([
    supabase.from('learners').select('lrn').eq('user_id', user.id).maybeSingle(),
    supabase
      .from('enrollments')
      .select('sections(name), terms!inner(school_year, semester, is_current)')
      .eq('learner_id', user.id)
      .eq('terms.is_current', true)
      .maybeSingle(),
  ]);
  return (
    <section className="card space-y-1">
      <p className="text-sm text-slate-600">LRN {learner?.lrn ?? '—'}</p>
      <p className="font-semibold">{enrollment?.sections?.name ?? 'Not enrolled in the current term'}</p>
      <p className="text-sm text-slate-600">Your schedule, QR scanner and attendance appear here in the next releases.</p>
    </section>
  );
}
```

`web/app/guardian/layout.tsx`:

```tsx
import { requireRole } from '@/lib/auth/require-user';
import { RoleShell } from '@/components/role-shell';

export default async function GuardianLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole(['guardian']);
  return <RoleShell title="Parent" name={user.fullName}>{children}</RoleShell>;
}
```

`web/app/guardian/page.tsx`:

```tsx
import { requireRole } from '@/lib/auth/require-user';
import { createClient } from '@/lib/supabase/server';

export default async function GuardianHome() {
  await requireRole(['guardian']);
  const supabase = await createClient();
  const { data: links } = await supabase.from('learner_guardians').select('relationship, learners(user_id, first_name, last_name, lrn)');
  return (
    <section className="card space-y-2">
      <h1 className="font-semibold">My children</h1>
      {(links ?? []).length === 0 && <p className="text-sm text-slate-600">No learner is linked to your account yet.</p>}
      <ul className="text-sm">
        {(links ?? []).map((l) =>
          l.learners ? (
            <li key={l.learners.user_id}>{l.learners.first_name} {l.learners.last_name} ({l.relationship})</li>
          ) : null,
        )}
      </ul>
      <p className="text-xs text-slate-500">You can see only your own child&apos;s attendance. Grades and other records are not shown here.</p>
    </section>
  );
}
```

- [ ] **Step 9: Remove the scaffold images**

```powershell
Remove-Item web/public/file.svg, web/public/globe.svg, web/public/next.svg, web/public/vercel.svg, web/public/window.svg
```

- [ ] **Step 10: Verify**

Run: `cd web; npm run typecheck; npm run lint; npm run build; cd ..`
Expected: the build succeeds and the route list includes `/login`, `/change-password`, `/teacher`, `/learner`, `/guardian`, `/no-access`, and `ƒ Proxy (Middleware)` (or `Proxy`).

Then run `npm run dev` in `web/` and open `http://localhost:3000/teacher`.
Expected: it redirects to `/login` (TC-SEC-03 partial).

- [ ] **Step 11: Commit**

```powershell
git add -A web
git commit -m "feat(web): login, first-login password change and role home pages" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 1.8: Bootstrap the first School Head

**Files:**
- Create: `web/scripts/bootstrap-head.mts`

**Interfaces:**
- Consumes: RPC `bootstrap_school_head` (Task 1.3)

- [ ] **Step 1: Create `web/scripts/bootstrap-head.mts`**

```ts
// Usage (from web/): node --env-file=.env.local scripts/bootstrap-head.mts <employee-id> "<Full Name>" [real-email]
// Creates the very first School Head. Refuses if one already exists.
import { createClient } from '@supabase/supabase-js';
import { randomInt } from 'node:crypto';

const [employeeId, fullName, realEmail] = process.argv.slice(2);
if (!employeeId || !fullName) {
  console.error('Usage: node --env-file=.env.local scripts/bootstrap-head.mts <employee-id> "<Full Name>" [real-email]');
  process.exit(1);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
const domain = process.env.AUTH_EMAIL_DOMAIN;
if (!url || !secret || !domain) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY / AUTH_EMAIL_DOMAIN');
  process.exit(1);
}

const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
const username = employeeId.trim().toLowerCase();
const email = (realEmail ?? `${username}@${domain}`).trim().toLowerCase();
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
const password = Array.from({ length: 11 }, () => alphabet[randomInt(alphabet.length)]).join('') + String(randomInt(10));

const { data, error } = await admin.auth.admin.createUser({
  email, password, email_confirm: true,
  app_metadata: { roles: ['school_head'], must_change_password: true },
});
if (error || !data.user) {
  console.error(`createUser failed: ${error?.message}`);
  process.exit(1);
}
const { data: rpc, error: rpcError } = await admin.rpc('bootstrap_school_head', {
  p_user_id: data.user.id, p_username: username, p_full_name: fullName.trim(),
});
const result = (rpc as { result?: string } | null)?.result;
if (rpcError || result !== 'OK') {
  await admin.auth.admin.deleteUser(data.user.id);
  console.error(`bootstrap failed: ${rpcError?.message ?? result}`);
  process.exit(1);
}
console.log(`School Head created.\n  Login ID: ${employeeId}\n  Temporary password: ${password}\n  (must be changed at first sign-in)`);
```

- [ ] **Step 2: Run it against local Supabase**

Run: `cd web; node --env-file=.env.local scripts/bootstrap-head.mts T-0001 "Demo School Head"; cd ..`
Expected: `School Head created.` and a temporary password.

Running it again prints `bootstrap failed: ALREADY_BOOTSTRAPPED`.

- [ ] **Step 3: Manual check**
  1. `npm run dev` (in `web/`).
  2. Sign in at `/login` with `T-0001` and the temporary password. Expect a redirect to `/change-password`.
  3. Set a new password. Expect to land on `/staff` (Task 1.9 builds this page; a 404 is acceptable until then).
  4. Sign in with a wrong password. Expect "Incorrect ID or password…".

- [ ] **Step 4: Commit**

```powershell
git add web/scripts/bootstrap-head.mts
git commit -m "feat: bootstrap script for the first School Head account" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 1.9: Staff shell, dashboard, programs and rooms

**Files:**
- Create: `web/app/staff/layout.tsx`, `web/app/staff/page.tsx`
- Create: `web/app/staff/programs/page.tsx`, `actions.ts`
- Create: `web/app/staff/rooms/page.tsx`, `actions.ts`

**Interfaces:**
- Consumes: `requireRole`, `createClient`, `fail`, `done`, `Banner`, `SearchParams`, `SubmitButton`, `SignOutButton`, `ADMIN_ROLES`, `STAFF_ROLES`, `ROLE_LABELS`, `ROOM_TYPES`, `ROOM_TYPE_LABELS`
- Produces: server actions `createProgram`, `deleteProgram`, `createRoom`, `deleteRoom` (each `(fd: FormData) => Promise<never>`)

- [ ] **Step 1: `web/app/staff/layout.tsx`**

```tsx
import Link from 'next/link';
import { requireRole } from '@/lib/auth/require-user';
import { ROLE_LABELS, STAFF_ROLES } from '@/lib/auth/roles';
import { SignOutButton } from '@/components/sign-out-button';

const ADMIN_LINKS = [
  { href: '/staff/users', label: 'Users and access' },
  { href: '/staff/guardians', label: 'Guardian contacts' },
  { href: '/staff/sections', label: 'Sections' },
  { href: '/staff/programs', label: 'Programs' },
  { href: '/staff/rooms', label: 'Rooms' },
  { href: '/staff/terms', label: 'Terms' },
];

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole(STAFF_ROLES);
  const isAdmin = user.roles.includes('school_head') || user.roles.includes('registrar');
  const links = [{ href: '/staff', label: 'Dashboard' }, ...(isAdmin ? ADMIN_LINKS : [])];
  return (
    <div className="min-h-dvh md:flex">
      <aside className="no-print flex flex-col gap-4 bg-brand p-4 text-white md:min-h-dvh md:w-60">
        <p className="font-semibold">myPNHS <span className="block text-xs font-normal text-white/70">Paoay National HS</span></p>
        <nav className="flex flex-wrap gap-2 md:flex-col md:gap-1">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="rounded px-3 py-2 text-sm hover:bg-white/10">{l.label}</Link>
          ))}
        </nav>
        <div className="mt-auto rounded-md bg-white/10 p-3 text-sm">
          <p className="font-semibold">{user.fullName}</p>
          <p className="text-xs text-white/70">{user.roles.map((r) => ROLE_LABELS[r]).join(', ')}</p>
          <SignOutButton className="mt-2 text-white" />
        </div>
      </aside>
      <main className="flex-1 space-y-6 p-4 md:p-8">{children}</main>
    </div>
  );
}
```

- [ ] **Step 2: `web/app/staff/page.tsx`**

```tsx
import { requireRole } from '@/lib/auth/require-user';
import { STAFF_ROLES } from '@/lib/auth/roles';
import { createClient } from '@/lib/supabase/server';

export default async function StaffDashboard() {
  await requireRole(STAFF_ROLES);
  const supabase = await createClient();
  const [learners, teachers, sections] = await Promise.all([
    supabase.from('learners').select('*', { count: 'exact', head: true }),
    supabase.from('teachers').select('*', { count: 'exact', head: true }),
    supabase.from('sections').select('*', { count: 'exact', head: true }),
  ]);
  const cards = [
    { label: 'Learners you can see', value: learners.count ?? 0 },
    { label: 'Teachers', value: teachers.count ?? 0 },
    { label: 'Sections', value: sections.count ?? 0 },
  ];
  return (
    <>
      <h1 className="text-2xl font-semibold">Dashboard</h1>
      <div className="grid gap-4 sm:grid-cols-3">
        {cards.map((c) => (
          <div key={c.label} className="card">
            <p className="text-sm text-slate-600">{c.label}</p>
            <p className="text-3xl font-bold">{c.value}</p>
          </div>
        ))}
      </div>
      <p className="text-sm text-slate-600">Attendance and scheduling summaries appear here once those modules are released.</p>
    </>
  );
}
```

- [ ] **Step 3: `web/app/staff/programs/actions.ts`**

```ts
'use server';

import { z } from 'zod';
import { requireRole } from '@/lib/auth/require-user';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { createClient } from '@/lib/supabase/server';
import { done, fail } from '@/lib/actions/result';

const PATH = '/staff/programs';
const Schema = z.object({
  code: z.string().trim().min(1).max(20).transform((s) => s.toUpperCase()),
  name: z.string().trim().min(1).max(120),
});

export async function createProgram(formData: FormData) {
  await requireRole(ADMIN_ROLES);
  const parsed = Schema.safeParse({ code: formData.get('code'), name: formData.get('name') });
  if (!parsed.success) fail(PATH, 'Enter a code and a name.');
  const supabase = await createClient();
  const { error } = await supabase.from('programs').insert(parsed.data);
  if (error) fail(PATH, error.code === '23505' ? 'That code already exists.' : error.message);
  done(PATH, 'Program added.');
}

export async function deleteProgram(formData: FormData) {
  await requireRole(ADMIN_ROLES);
  const id = z.guid().safeParse(formData.get('id'));
  if (!id.success) fail(PATH, 'Invalid program.');
  const supabase = await createClient();
  const { error } = await supabase.from('programs').delete().eq('id', id.data);
  if (error) fail(PATH, error.code === '23503' ? 'Cannot delete: sections or subjects use this program.' : error.message);
  done(PATH, 'Program deleted.');
}
```

- [ ] **Step 4: `web/app/staff/programs/page.tsx`**

```tsx
import { requireRole } from '@/lib/auth/require-user';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { createClient } from '@/lib/supabase/server';
import { Banner, type SearchParams } from '@/components/banner';
import { SubmitButton } from '@/components/submit-button';
import { createProgram, deleteProgram } from './actions';

export default async function ProgramsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireRole(ADMIN_ROLES);
  const supabase = await createClient();
  const { data: programs } = await supabase.from('programs').select('id, code, name').order('code');
  return (
    <section className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold">Programs / strands</h1>
      <Banner searchParams={searchParams} />
      <form action={createProgram} className="card grid gap-3 sm:grid-cols-[8rem_1fr_auto] sm:items-end">
        <label className="field">Code<input name="code" required maxLength={20} placeholder="STEM" className="input" /></label>
        <label className="field">Name<input name="name" required maxLength={120} className="input" /></label>
        <SubmitButton>Add</SubmitButton>
      </form>
      <ul className="card divide-y p-0">
        {(programs ?? []).map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-3 p-3">
            <span><b>{p.code}</b> — {p.name}</span>
            <form action={deleteProgram}>
              <input type="hidden" name="id" value={p.id} />
              <SubmitButton variant="danger">Delete</SubmitButton>
            </form>
          </li>
        ))}
      </ul>
    </section>
  );
}
```

- [ ] **Step 5: `web/app/staff/rooms/actions.ts`**

```ts
'use server';

import { z } from 'zod';
import { requireRole } from '@/lib/auth/require-user';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { ROOM_TYPES } from '@/lib/constants';
import { createClient } from '@/lib/supabase/server';
import { done, fail } from '@/lib/actions/result';

const PATH = '/staff/rooms';
const Schema = z.object({ name: z.string().trim().min(1).max(60), room_type: z.enum(ROOM_TYPES) });

export async function createRoom(formData: FormData) {
  await requireRole(ADMIN_ROLES);
  const parsed = Schema.safeParse({ name: formData.get('name'), room_type: formData.get('room_type') });
  if (!parsed.success) fail(PATH, 'Enter a room name and type.');
  const supabase = await createClient();
  const { error } = await supabase.from('rooms').insert(parsed.data);
  if (error) fail(PATH, error.code === '23505' ? 'A room with that name already exists.' : error.message);
  done(PATH, 'Room added.');
}

export async function deleteRoom(formData: FormData) {
  await requireRole(ADMIN_ROLES);
  const id = z.guid().safeParse(formData.get('id'));
  if (!id.success) fail(PATH, 'Invalid room.');
  const supabase = await createClient();
  const { error } = await supabase.from('rooms').delete().eq('id', id.data);
  if (error) fail(PATH, error.code === '23503' ? 'Cannot delete: this room is used by a schedule.' : error.message);
  done(PATH, 'Room deleted.');
}
```

- [ ] **Step 6: `web/app/staff/rooms/page.tsx`**

```tsx
import { requireRole } from '@/lib/auth/require-user';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { ROOM_TYPES, ROOM_TYPE_LABELS, type RoomType } from '@/lib/constants';
import { createClient } from '@/lib/supabase/server';
import { Banner, type SearchParams } from '@/components/banner';
import { SubmitButton } from '@/components/submit-button';
import { createRoom, deleteRoom } from './actions';

export default async function RoomsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireRole(ADMIN_ROLES);
  const supabase = await createClient();
  const { data: rooms } = await supabase.from('rooms').select('id, name, room_type, latitude').order('name');
  return (
    <section className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold">Rooms</h1>
      <Banner searchParams={searchParams} />
      <form action={createRoom} className="card grid gap-3 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
        <label className="field">Name<input name="name" required maxLength={60} placeholder="Room 201" className="input" /></label>
        <label className="field">
          Type
          <select name="room_type" defaultValue="classroom" className="input">
            {ROOM_TYPES.map((t) => <option key={t} value={t}>{ROOM_TYPE_LABELS[t]}</option>)}
          </select>
        </label>
        <SubmitButton>Add</SubmitButton>
      </form>
      <ul className="card divide-y p-0">
        {(rooms ?? []).map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 p-3">
            <span>
              <b>{r.name}</b> · {ROOM_TYPE_LABELS[r.room_type as RoomType]}
              <span className="ml-2 text-xs text-slate-500">{r.latitude == null ? 'location not set (set in Sprint 2)' : 'location set'}</span>
            </span>
            <form action={deleteRoom}>
              <input type="hidden" name="id" value={r.id} />
              <SubmitButton variant="danger">Delete</SubmitButton>
            </form>
          </li>
        ))}
      </ul>
    </section>
  );
}
```

- [ ] **Step 7: Verify**

Run: `cd web; npm run typecheck; npm run lint; cd ..`. Then `npm run dev` and sign in as the School Head:
1. Add room "Room 201": a success banner appears.
2. Add it again: "A room with that name already exists."
3. Add program "GAS": it is listed.

- [ ] **Step 8: Commit**

```powershell
git add web/app/staff
git commit -m "feat(web): staff shell, dashboard, programs and rooms" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 1.10: Terms and sections

**Files:**
- Create: `web/app/staff/terms/page.tsx`, `actions.ts`
- Create: `web/app/staff/sections/page.tsx`, `actions.ts`

**Interfaces:**
- Produces: `createTerm`, `setCurrentTerm`, `createSection`, `deleteSection` (each `(fd: FormData) => Promise<never>`)

- [ ] **Step 1: `web/app/staff/terms/actions.ts`**

```ts
'use server';

import { z } from 'zod';
import { requireRole } from '@/lib/auth/require-user';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { createClient } from '@/lib/supabase/server';
import { done, fail } from '@/lib/actions/result';

const PATH = '/staff/terms';
const Schema = z
  .object({
    school_year: z.string().regex(/^\d{4}-\d{4}$/, 'School year must look like 2026-2027.'),
    semester: z.coerce.number().int().min(1).max(2),
    start_date: z.iso.date(),
    end_date: z.iso.date(),
  })
  .refine((v) => Number(v.school_year.slice(5)) === Number(v.school_year.slice(0, 4)) + 1, {
    message: 'School year must be two consecutive years, e.g. 2026-2027.',
  })
  .refine((v) => v.end_date > v.start_date, { message: 'End date must be after the start date.' });

export async function createTerm(formData: FormData) {
  await requireRole(ADMIN_ROLES);
  const parsed = Schema.safeParse({
    school_year: formData.get('school_year'),
    semester: formData.get('semester'),
    start_date: formData.get('start_date'),
    end_date: formData.get('end_date'),
  });
  if (!parsed.success) fail(PATH, parsed.error.issues[0]?.message ?? 'Check the term details.');
  const supabase = await createClient();
  const { error } = await supabase.from('terms').insert(parsed.data);
  if (error) fail(PATH, error.code === '23505' ? 'That term already exists.' : error.message);
  done(PATH, 'Term added.');
}

export async function setCurrentTerm(formData: FormData) {
  await requireRole(ADMIN_ROLES);
  const id = z.guid().safeParse(formData.get('id'));
  if (!id.success) fail(PATH, 'Invalid term.');
  const supabase = await createClient();
  const { error: clearErr } = await supabase.from('terms').update({ is_current: false }).eq('is_current', true);
  if (clearErr) fail(PATH, clearErr.message);
  const { error } = await supabase.from('terms').update({ is_current: true }).eq('id', id.data);
  if (error) fail(PATH, error.message);
  done(PATH, 'Current term updated.');
}
```

- [ ] **Step 2: `web/app/staff/terms/page.tsx`**

```tsx
import { requireRole } from '@/lib/auth/require-user';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { createClient } from '@/lib/supabase/server';
import { Banner, type SearchParams } from '@/components/banner';
import { SubmitButton } from '@/components/submit-button';
import { createTerm, setCurrentTerm } from './actions';

export default async function TermsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireRole(ADMIN_ROLES);
  const supabase = await createClient();
  const { data: terms } = await supabase
    .from('terms')
    .select('id, school_year, semester, start_date, end_date, is_current')
    .order('school_year', { ascending: false })
    .order('semester', { ascending: false });
  return (
    <section className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold">Terms</h1>
      <Banner searchParams={searchParams} />
      <form action={createTerm} className="card grid gap-3 sm:grid-cols-5 sm:items-end">
        <label className="field">School year<input name="school_year" required placeholder="2026-2027" className="input" /></label>
        <label className="field">
          Semester
          <select name="semester" className="input"><option value="1">1st</option><option value="2">2nd</option></select>
        </label>
        <label className="field">Start<input name="start_date" type="date" required className="input" /></label>
        <label className="field">End<input name="end_date" type="date" required className="input" /></label>
        <SubmitButton>Add term</SubmitButton>
      </form>
      <ul className="card divide-y p-0">
        {(terms ?? []).map((t) => (
          <li key={t.id} className="flex items-center justify-between gap-3 p-3">
            <span>
              S.Y. {t.school_year}, semester {t.semester} · {t.start_date} to {t.end_date}
              {t.is_current && <span className="ml-2 rounded bg-accent px-2 py-0.5 text-xs font-semibold text-brand">Current</span>}
            </span>
            {!t.is_current && (
              <form action={setCurrentTerm}>
                <input type="hidden" name="id" value={t.id} />
                <SubmitButton variant="secondary">Make current</SubmitButton>
              </form>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
```

- [ ] **Step 3: `web/app/staff/sections/actions.ts`**

```ts
'use server';

import { z } from 'zod';
import { requireRole } from '@/lib/auth/require-user';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { createClient } from '@/lib/supabase/server';
import { done, fail } from '@/lib/actions/result';

const PATH = '/staff/sections';
const optionalId = z.preprocess((v) => (v === '' || v == null ? null : v), z.guid().nullable());
const Schema = z.object({
  school_year: z.string().regex(/^\d{4}-\d{4}$/),
  grade_level: z.coerce.number().int().refine((n) => n === 11 || n === 12, 'Grade must be 11 or 12.'),
  program_id: z.guid(),
  name: z.string().trim().min(1).max(60),
  adviser_id: optionalId,
  home_room_id: optionalId,
});

export async function createSection(formData: FormData) {
  await requireRole(ADMIN_ROLES);
  const parsed = Schema.safeParse({
    school_year: formData.get('school_year'),
    grade_level: formData.get('grade_level'),
    program_id: formData.get('program_id'),
    name: formData.get('name'),
    adviser_id: formData.get('adviser_id'),
    home_room_id: formData.get('home_room_id'),
  });
  if (!parsed.success) fail(PATH, parsed.error.issues[0]?.message ?? 'Check the section details.');
  const supabase = await createClient();
  const { error } = await supabase.from('sections').insert(parsed.data);
  if (error) fail(PATH, error.code === '23505' ? 'A section with that name already exists for that school year.' : error.message);
  done(PATH, 'Section added.');
}

export async function deleteSection(formData: FormData) {
  await requireRole(ADMIN_ROLES);
  const id = z.guid().safeParse(formData.get('id'));
  if (!id.success) fail(PATH, 'Invalid section.');
  const supabase = await createClient();
  const { error } = await supabase.from('sections').delete().eq('id', id.data);
  if (error) fail(PATH, error.code === '23503' ? 'Cannot delete: learners or loads use this section.' : error.message);
  done(PATH, 'Section deleted.');
}
```

- [ ] **Step 4: `web/app/staff/sections/page.tsx`**

```tsx
import { requireRole } from '@/lib/auth/require-user';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { createClient } from '@/lib/supabase/server';
import { Banner, type SearchParams } from '@/components/banner';
import { SubmitButton } from '@/components/submit-button';
import { createSection, deleteSection } from './actions';

export default async function SectionsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireRole(ADMIN_ROLES);
  const supabase = await createClient();
  const [{ data: sections }, { data: programs }, { data: teachers }, { data: rooms }, { data: current }] = await Promise.all([
    supabase
      .from('sections')
      .select('id, school_year, grade_level, name, programs(code), adviser:teachers(profiles(full_name)), rooms(name)')
      .order('school_year', { ascending: false })
      .order('name'),
    supabase.from('programs').select('id, code').order('code'),
    supabase.from('teachers').select('user_id, profiles(full_name)'),
    supabase.from('rooms').select('id, name').order('name'),
    supabase.from('terms').select('school_year').eq('is_current', true).maybeSingle(),
  ]);
  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold">Sections</h1>
      <Banner searchParams={searchParams} />
      <form action={createSection} className="card grid gap-3 md:grid-cols-3 md:items-end">
        <label className="field">School year<input name="school_year" required defaultValue={current?.school_year ?? ''} placeholder="2026-2027" className="input" /></label>
        <label className="field">
          Grade
          <select name="grade_level" className="input"><option value="11">11</option><option value="12">12</option></select>
        </label>
        <label className="field">
          Program
          <select name="program_id" required className="input">
            {(programs ?? []).map((p) => <option key={p.id} value={p.id}>{p.code}</option>)}
          </select>
        </label>
        <label className="field">Section name<input name="name" required maxLength={60} placeholder="11 – STEM A" className="input" /></label>
        <label className="field">
          Adviser
          <select name="adviser_id" className="input">
            <option value="">— none —</option>
            {(teachers ?? []).map((t) => <option key={t.user_id} value={t.user_id}>{t.profiles?.full_name}</option>)}
          </select>
        </label>
        <label className="field">
          Home room
          <select name="home_room_id" className="input">
            <option value="">— none —</option>
            {(rooms ?? []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </label>
        <SubmitButton>Add section</SubmitButton>
      </form>
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-100 text-xs uppercase text-slate-600">
            <tr><th className="p-3">Section</th><th className="p-3">S.Y.</th><th className="p-3">Program</th><th className="p-3">Adviser</th><th className="p-3">Home room</th><th className="p-3" /></tr>
          </thead>
          <tbody>
            {(sections ?? []).map((s) => (
              <tr key={s.id} className="border-t">
                <td className="p-3 font-medium">{s.name}</td>
                <td className="p-3">{s.school_year}</td>
                <td className="p-3">{s.programs?.code}</td>
                <td className="p-3">{s.adviser?.profiles?.full_name ?? '—'}</td>
                <td className="p-3">{s.rooms?.name ?? '—'}</td>
                <td className="p-3">
                  <form action={deleteSection}>
                    <input type="hidden" name="id" value={s.id} />
                    <SubmitButton variant="danger">Delete</SubmitButton>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
```

- [ ] **Step 5: Verify**

Run: `cd web; npm run typecheck; npm run lint; cd ..`
Expected: no errors. If `typecheck` reports that `s.adviser` or `s.programs` is an array, regenerate the types (`npm run db:types` at the root) and re-check that the migrations were applied.

Then, in the browser:
1. Add term 2026-2027 sem 2 and make it current.
2. Add section "11 – STEM A" with program STEM and home room "Room 201". It appears in the table.

- [ ] **Step 6: Commit**

```powershell
git add web/app/staff
git commit -m "feat(web): terms and sections management" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 1.11: Users and access

**Files:**
- Create: `web/app/staff/users/actions.ts`, `page.tsx`, `create-account-form.tsx`, `reset-password-button.tsx`

**Interfaces:**
- Consumes: `provisionAccount`, `syncRoleClaims`, `rpcMessage`, `canAssignRole`, `canChangeRoles`, `canManageAccount`, `generateTempPassword`, `isLrn`, `normalizePhMobile`, `TempPassword`
- Produces:
  - `type CreateAccountState = { error?: string; name?: string; username?: string; tempPassword?: string; warning?: string }`
  - `createAccount(prev, fd)`
  - `type ResetState = { error?: string; tempPassword?: string }`
  - `resetPassword(prev, fd)`
  - `setRoles(fd)`, `setProgramScope(fd)`, `setActive(fd)`

- [ ] **Step 1: `web/app/staff/users/actions.ts`**

```ts
'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { requireRole } from '@/lib/auth/require-user';
import { ADMIN_ROLES, ROLE_LABELS, STAFF_ASSIGNABLE, type AppRole } from '@/lib/auth/roles';
import { canAssignRole, canChangeRoles, canManageAccount } from '@/lib/auth/role-rules';
import { isLrn, normalizePhMobile } from '@/lib/auth/username';
import { generateTempPassword } from '@/lib/auth/password';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { provisionAccount } from '@/lib/accounts/provision';
import { syncRoleClaims } from '@/lib/accounts/claims';
import { rpcMessage } from '@/lib/accounts/messages';
import { done, fail } from '@/lib/actions/result';

const PATH = '/staff/users';
const str = (fd: FormData, k: string) => String(fd.get(k) ?? '');

export type CreateAccountState = { error?: string; name?: string; username?: string; tempPassword?: string; warning?: string };

const CreateSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter the full name.').max(100),
  username: z
    .string()
    .trim()
    .min(3, 'Employee ID is too short.')
    .max(50)
    .regex(/^[A-Za-z0-9._-]+$/, 'Employee ID may use letters, numbers, dot, dash and underscore only.')
    .refine((v) => !isLrn(v) && !normalizePhMobile(v), 'Employee ID must not look like an LRN or a mobile number.'),
  email: z.union([z.literal(''), z.email('Enter a valid email or leave it blank.')]),
  roles: z.array(z.enum(STAFF_ASSIGNABLE)).min(1, 'Choose at least one role.'),
  position: z.string().trim().max(60),
  specialization: z.string().trim().max(120),
  isCrossLevel: z.boolean(),
  programIds: z.array(z.guid()),
});

export async function createAccount(_prev: CreateAccountState, formData: FormData): Promise<CreateAccountState> {
  const actor = await requireRole(ADMIN_ROLES);
  const parsed = CreateSchema.safeParse({
    fullName: str(formData, 'fullName'),
    username: str(formData, 'username'),
    email: str(formData, 'email'),
    roles: formData.getAll('roles'),
    position: str(formData, 'position'),
    specialization: str(formData, 'specialization'),
    isCrossLevel: formData.get('isCrossLevel') === 'on',
    programIds: formData.getAll('programIds'),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Check the form.' };
  const d = parsed.data;
  const forbidden = d.roles.filter((r) => !canAssignRole(actor.roles, r));
  if (forbidden.length) return { error: `You cannot assign: ${forbidden.map((r) => ROLE_LABELS[r]).join(', ')}.` };

  const res = await provisionAccount({
    actorId: actor.id,
    username: d.username,
    fullName: d.fullName,
    roles: d.roles,
    email: d.email || null,
    teacher: d.roles.includes('teacher')
      ? { employeeId: d.username, position: d.position || 'Teacher I', specialization: d.specialization || null, isCrossLevel: d.isCrossLevel }
      : undefined,
  });
  if (!res.ok) return { error: res.error };

  let warning: string | undefined;
  if (d.roles.includes('program_head') && d.programIds.length > 0) {
    const supabase = await createClient();
    const { error } = await supabase
      .from('program_heads')
      .insert(d.programIds.map((programId) => ({ user_id: res.userId, program_id: programId })));
    if (error) warning = `Account created, but programs were not saved: ${error.message}`;
  }
  revalidatePath(PATH);
  return { name: d.fullName, username: res.username, tempPassword: res.tempPassword, warning };
}

export async function setRoles(formData: FormData) {
  const actor = await requireRole(ADMIN_ROLES);
  const userId = z.guid().safeParse(formData.get('userId'));
  const requested = z.array(z.enum(STAFF_ASSIGNABLE)).safeParse(formData.getAll('roles'));
  if (!userId.success || !requested.success) fail(PATH, 'Invalid role change.');
  const admin = createAdminClient();
  const { data: current } = await admin.from('user_roles').select('role').eq('user_id', userId.data);
  const before: AppRole[] = (current ?? []).map((r) => r.role);
  const fixed = before.filter((r) => r === 'learner' || r === 'guardian');
  const after: AppRole[] = [...new Set<AppRole>([...fixed, ...requested.data])];
  if (!canChangeRoles(actor.roles, before, after)) fail(PATH, rpcMessage('NOT_ALLOWED'));
  const { data: profile } = await admin.from('profiles').select('username').eq('id', userId.data).single();
  const { data, error } = await admin.rpc('set_user_roles', {
    p_actor: actor.id,
    p_user: userId.data,
    p_roles: after,
    p_employee_id: profile?.username,
  });
  const result = (data as { result?: string } | null)?.result;
  if (error || result !== 'OK') fail(PATH, error ? error.message : rpcMessage(result));
  await syncRoleClaims(userId.data);
  done(PATH, 'Roles updated.');
}

export async function setProgramScope(formData: FormData) {
  await requireRole(['school_head']);
  const userId = z.guid().safeParse(formData.get('userId'));
  const programIds = z.array(z.guid()).safeParse(formData.getAll('programIds'));
  if (!userId.success || !programIds.success) fail(PATH, 'Invalid program selection.');
  const supabase = await createClient();
  const { error: delErr } = await supabase.from('program_heads').delete().eq('user_id', userId.data);
  if (delErr) fail(PATH, delErr.message);
  if (programIds.data.length > 0) {
    const { error } = await supabase
      .from('program_heads')
      .insert(programIds.data.map((programId) => ({ user_id: userId.data, program_id: programId })));
    if (error) fail(PATH, error.message);
  }
  done(PATH, 'Program scope updated.');
}

export type ResetState = { error?: string; tempPassword?: string };

export async function resetPassword(_prev: ResetState, formData: FormData): Promise<ResetState> {
  const actor = await requireRole(ADMIN_ROLES);
  const id = z.guid().safeParse(formData.get('userId'));
  if (!id.success) return { error: 'Invalid user.' };
  if (id.data === actor.id) return { error: 'Use "Change password" for your own account.' };
  const admin = createAdminClient();
  const { data: roles } = await admin.from('user_roles').select('role').eq('user_id', id.data);
  if (!canManageAccount(actor.roles, (roles ?? []).map((r) => r.role))) return { error: 'You cannot reset this account.' };
  const tempPassword = generateTempPassword();
  const { error } = await admin.auth.admin.updateUserById(id.data, { password: tempPassword });
  if (error) return { error: error.message };
  await syncRoleClaims(id.data, { must_change_password: true });
  return { tempPassword };
}

export async function setActive(formData: FormData) {
  const actor = await requireRole(ADMIN_ROLES);
  const id = z.guid().safeParse(formData.get('userId'));
  const active = formData.get('active') === 'true';
  if (!id.success) fail(PATH, 'Invalid user.');
  if (id.data === actor.id) fail(PATH, 'You cannot deactivate your own account.');
  const admin = createAdminClient();
  const { data: roles } = await admin.from('user_roles').select('role').eq('user_id', id.data);
  if (!canManageAccount(actor.roles, (roles ?? []).map((r) => r.role))) fail(PATH, rpcMessage('NOT_ALLOWED'));
  const { error } = await admin.auth.admin.updateUserById(id.data, { ban_duration: active ? 'none' : '876000h' });
  if (error) fail(PATH, error.message);
  const { error: profErr } = await admin.from('profiles').update({ is_active: active }).eq('id', id.data);
  if (profErr) fail(PATH, profErr.message);
  done(PATH, active ? 'Account reactivated.' : 'Account deactivated. The user is signed out within one hour.');
}
```

- [ ] **Step 2: `web/app/staff/users/create-account-form.tsx`**

```tsx
'use client';

import { useActionState } from 'react';
import { ROLE_LABELS, STAFF_ASSIGNABLE, type StaffAssignableRole } from '@/lib/auth/roles';
import { TempPassword } from '@/components/temp-password';
import { createAccount, type CreateAccountState } from './actions';

export function CreateAccountForm({ programs, assignable }: { programs: { id: string; code: string }[]; assignable: StaffAssignableRole[] }) {
  const [state, action, pending] = useActionState<CreateAccountState, FormData>(createAccount, {});
  return (
    <form action={action} className="card space-y-4">
      <h2 className="font-semibold">Create a staff or teacher account</h2>
      <div className="grid gap-3 md:grid-cols-3">
        <label className="field">Full name<input name="fullName" required className="input" /></label>
        <label className="field">Employee ID (login ID)<input name="username" required className="input" placeholder="T-2019-0147" /></label>
        <label className="field">Email (optional, real DepEd email)<input name="email" type="email" className="input" /></label>
      </div>
      <fieldset className="flex flex-wrap gap-4 text-sm">
        <legend className="mb-1 text-sm font-medium text-slate-700">Roles</legend>
        {STAFF_ASSIGNABLE.map((r) => (
          <label key={r} className="flex items-center gap-2">
            <input type="checkbox" name="roles" value={r} disabled={!assignable.includes(r)} />
            {ROLE_LABELS[r]}
          </label>
        ))}
      </fieldset>
      <div className="grid gap-3 md:grid-cols-3">
        <label className="field">Position (teachers)<input name="position" className="input" placeholder="Teacher III" /></label>
        <label className="field">Specialization (teachers)<input name="specialization" className="input" placeholder="General Chemistry" /></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isCrossLevel" />Also teaches JHS (cross-level)</label>
      </div>
      {programs.length > 0 && assignable.includes('program_head') && (
        <fieldset className="flex flex-wrap gap-4 text-sm">
          <legend className="mb-1 text-sm font-medium text-slate-700">Programs (for Program Heads)</legend>
          {programs.map((p) => (
            <label key={p.id} className="flex items-center gap-2"><input type="checkbox" name="programIds" value={p.id} />{p.code}</label>
          ))}
        </fieldset>
      )}
      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      {state.warning && <p className="text-sm text-amber-800">{state.warning}</p>}
      {state.tempPassword && state.username && state.name && (
        <TempPassword name={state.name} username={state.username} password={state.tempPassword} />
      )}
      <button type="submit" disabled={pending} className="btn bg-brand text-white hover:bg-brand-600">
        {pending ? 'Creating…' : 'Create account'}
      </button>
    </form>
  );
}
```

- [ ] **Step 3: `web/app/staff/users/reset-password-button.tsx`**

```tsx
'use client';

import { useActionState } from 'react';
import { resetPassword, type ResetState } from './actions';

export function ResetPasswordButton({ userId }: { userId: string }) {
  const [state, action, pending] = useActionState<ResetState, FormData>(resetPassword, {});
  return (
    <form action={action} className="space-y-1">
      <input type="hidden" name="userId" value={userId} />
      <button type="submit" disabled={pending} className="btn border border-slate-300 bg-white text-slate-800 hover:bg-slate-50">
        {pending ? 'Resetting…' : 'Reset password'}
      </button>
      {state.error && <p className="text-xs text-red-700">{state.error}</p>}
      {state.tempPassword && (
        <p className="text-xs">New temporary password: <code className="text-sm font-bold">{state.tempPassword}</code> (shown once)</p>
      )}
    </form>
  );
}
```

- [ ] **Step 4: `web/app/staff/users/page.tsx`**

```tsx
import Link from 'next/link';
import { requireRole } from '@/lib/auth/require-user';
import { ADMIN_ROLES, APP_ROLES, ROLE_LABELS, STAFF_ASSIGNABLE, type AppRole } from '@/lib/auth/roles';
import { canAssignRole, canManageAccount } from '@/lib/auth/role-rules';
import { createClient } from '@/lib/supabase/server';
import { Banner, type SearchParams } from '@/components/banner';
import { SubmitButton } from '@/components/submit-button';
import { CreateAccountForm } from './create-account-form';
import { ResetPasswordButton } from './reset-password-button';
import { setActive, setProgramScope, setRoles } from './actions';

export default async function UsersPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requireRole(ADMIN_ROLES);
  const sp = await searchParams;
  const roleFilter = typeof sp.role === 'string' && (APP_ROLES as readonly string[]).includes(sp.role) ? (sp.role as AppRole) : null;
  const q = typeof sp.q === 'string' ? sp.q.trim().toLowerCase() : '';
  const supabase = await createClient();
  const [{ data: users }, { data: programs }, { data: scopes }] = await Promise.all([
    supabase.from('profiles').select('id, username, full_name, is_active, user_roles(role)').order('full_name'),
    supabase.from('programs').select('id, code').order('code'),
    supabase.from('program_heads').select('user_id, program_id'),
  ]);
  const rows = (users ?? [])
    .map((u) => ({ ...u, roles: u.user_roles.map((r) => r.role) as AppRole[] }))
    .filter((u) => !roleFilter || u.roles.includes(roleFilter))
    .filter((u) => !q || u.full_name.toLowerCase().includes(q) || u.username.includes(q));
  const assignable = STAFF_ASSIGNABLE.filter((r) => canAssignRole(actor.roles, r));

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Users and access</h1>
        <Link href="/staff/users/import" className="btn bg-brand text-white hover:bg-brand-600">Import learners / teachers (CSV)</Link>
      </div>
      <Banner searchParams={searchParams} />
      <CreateAccountForm programs={programs ?? []} assignable={[...assignable]} />

      <form className="flex flex-wrap items-end gap-3" method="get">
        <label className="field">Search<input name="q" defaultValue={q} className="input" placeholder="name or login ID" /></label>
        <label className="field">
          Role
          <select name="role" defaultValue={roleFilter ?? ''} className="input">
            <option value="">All roles</option>
            {APP_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
          </select>
        </label>
        <button type="submit" className="btn border border-slate-300 bg-white">Filter</button>
      </form>

      <p className="text-sm text-slate-600">Showing {Math.min(rows.length, 200)} of {rows.length} accounts.</p>
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-100 text-xs uppercase text-slate-600">
            <tr><th className="p-3">Person</th><th className="p-3">Roles</th><th className="p-3">Account</th></tr>
          </thead>
          <tbody>
            {rows.slice(0, 200).map((u) => (
              <tr key={u.id} className="border-t align-top">
                <td className="p-3">
                  <p className="font-medium">{u.full_name}</p>
                  <p className="text-xs text-slate-500">{u.username}</p>
                  {!u.is_active && <p className="text-xs font-semibold text-red-700">Inactive</p>}
                </td>
                <td className="p-3">
                  <form action={setRoles} className="flex flex-wrap items-center gap-3">
                    <input type="hidden" name="userId" value={u.id} />
                    {STAFF_ASSIGNABLE.map((role) => {
                      const checked = u.roles.includes(role);
                      const allowed = canAssignRole(actor.roles, role);
                      return (
                        <label key={role} className="flex items-center gap-1 text-xs">
                          <input type="checkbox" name="roles" value={role} defaultChecked={checked} disabled={!allowed} />
                          {ROLE_LABELS[role]}
                          {!allowed && checked && <input type="hidden" name="roles" value={role} />}
                        </label>
                      );
                    })}
                    {u.roles
                      .filter((r) => r === 'learner' || r === 'guardian')
                      .map((r) => <span key={r} className="rounded bg-slate-100 px-2 py-0.5 text-xs">{ROLE_LABELS[r]}</span>)}
                    <SubmitButton variant="secondary">Save roles</SubmitButton>
                  </form>
                  {u.roles.includes('program_head') && actor.roles.includes('school_head') && (
                    <form action={setProgramScope} className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                      <input type="hidden" name="userId" value={u.id} />
                      <span>Programs:</span>
                      {(programs ?? []).map((p) => (
                        <label key={p.id} className="flex items-center gap-1">
                          <input
                            type="checkbox"
                            name="programIds"
                            value={p.id}
                            defaultChecked={(scopes ?? []).some((s) => s.user_id === u.id && s.program_id === p.id)}
                          />
                          {p.code}
                        </label>
                      ))}
                      <SubmitButton variant="secondary">Save programs</SubmitButton>
                    </form>
                  )}
                </td>
                <td className="p-3">
                  {u.id !== actor.id && canManageAccount(actor.roles, u.roles) && (
                    <div className="flex flex-col gap-2">
                      <ResetPasswordButton userId={u.id} />
                      <form action={setActive}>
                        <input type="hidden" name="userId" value={u.id} />
                        <input type="hidden" name="active" value={u.is_active ? 'false' : 'true'} />
                        <SubmitButton variant={u.is_active ? 'danger' : 'secondary'}>{u.is_active ? 'Deactivate' : 'Reactivate'}</SubmitButton>
                      </form>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
```

- [ ] **Step 5: Verify (manual, local)**

Run: `cd web; npm run typecheck; npm run lint; cd ..`. Then, as the School Head:
1. Create the Registrar `R-0001` (role Registrar). A temporary password is shown once.
2. Create the Teacher `T-0002` (role Teacher, position Teacher III).
3. Sign out and sign in as `R-0001`. You are forced to change the password, then land on `/staff`.
4. As the Registrar, the "School Head", "Registrar" and "Program Head" checkboxes are disabled (TC-RBAC-08 UI).
5. Reset `T-0002`'s password, then sign in as `T-0002`. You are forced to change the password, then land on `/teacher`.
6. Deactivate `T-0002` and try to sign in. You see "Incorrect ID or password, or the account is inactive."

- [ ] **Step 6: Commit**

```powershell
git add web/app/staff/users
git commit -m "feat(web): users and access (create, roles, program scope, reset, deactivate)" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 1.12: CSV import and credential slips (test-first parser)

**Files:**
- Create: `web/lib/accounts/csv.ts`, `web/lib/accounts/guardians.ts`
- Create: `web/app/staff/users/import/page.tsx`, `actions.ts`, `import-forms.tsx`
- Create: `web/public/templates/learners.csv`, `web/public/templates/teachers.csv`
- Test: `web/tests/csv.test.ts`
- Modify: `web/package.json` (add `papaparse`, `@types/papaparse`)

**Interfaces:**
- Produces:
  - `type CsvError = { line: number; message: string }`
  - `type LearnerRow = { line; lrn; lastName; firstName; sectionName; guardianFullName: string | null; guardianMobile9: string | null; guardianRelationship: string | null }`
  - `parseLearnerCsv(text: string): { rows: LearnerRow[]; errors: CsvError[] }`
  - `type TeacherRow = { line; employeeId; fullName; position; specialization: string | null; isCrossLevel: boolean; email: string | null }`
  - `parseTeacherCsv(text: string): { rows: TeacherRow[]; errors: CsvError[] }`
  - `linkGuardian(supabase, learnerId, fullName, mobileE164, relationship): Promise<string | null>` (returns an error message or null)
  - `type ImportResult = { line: number; name: string; username?: string; tempPassword?: string; error?: string; warning?: string }`
  - `type ImportState = { results: ImportResult[]; errors: CsvError[] }`
  - `importLearners(prev, fd)`, `importTeachers(prev, fd)`

- [ ] **Step 1: Install papaparse**

Run: `cd web; npm install papaparse@5.7.1; npm install -D @types/papaparse@5.5.2; cd ..`

- [ ] **Step 2: Write the failing parser tests** in `web/tests/csv.test.ts`

```ts
import { describe, expect, it } from 'vitest';
import { parseLearnerCsv, parseTeacherCsv } from '@/lib/accounts/csv';

const HEADER = 'lrn,last_name,first_name,section_name,guardian_full_name,guardian_mobile,guardian_relationship';

describe('parseLearnerCsv', () => {
  it('parses valid rows (with BOM) and normalizes mobiles', () => {
    const text = `﻿${HEADER}\n136512120001,Agbayani,Rhea,11 – STEM A,Rosa Agbayani,0917 123 4567,Mother\n136512120002,Dumlao,Arvin,11 – STEM A,,,\n`;
    const { rows, errors } = parseLearnerCsv(text);
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ line: 2, lrn: '136512120001', firstName: 'Rhea', guardianMobile9: '9171234567', guardianRelationship: 'Mother' });
    expect(rows[1]).toMatchObject({ line: 3, guardianFullName: null, guardianMobile9: null });
  });
  it('reports bad LRNs, duplicates, missing names and bad mobiles with line numbers', () => {
    const text = [
      HEADER,
      '12345,A,B,S1,,,',
      '136512120001,A,B,S1,,,',
      '136512120001,A,B,S1,,,',
      '136512120003,,B,S1,,,',
      '136512120004,A,B,S1,Juan,0817 000 0000,Father',
      '136512120005,A,B,S1,,09171234567,',
    ].join('\n');
    const { errors } = parseLearnerCsv(text);
    expect(errors).toEqual([
      { line: 2, message: 'LRN must be exactly 12 digits' },
      { line: 4, message: 'Duplicate LRN in file' },
      { line: 5, message: 'First and last name are required' },
      { line: 6, message: 'Guardian mobile must be a PH mobile number (09XXXXXXXXX)' },
      { line: 7, message: 'Guardian name is required when a mobile number is given' },
    ]);
  });
  it('rejects files missing required columns', () => {
    expect(parseLearnerCsv('lrn,first_name\n136512120001,A').errors[0].message).toMatch(/Missing column/);
  });
});

describe('parseTeacherCsv', () => {
  it('parses teachers and yes/no flags', () => {
    const text = 'employee_id,full_name,position,specialization,is_cross_level,email\nT-0147,Liza Calucag,Teacher II,Oral Communication,yes,\nT-0148,Noel Fontanilla,Head Teacher III,ICT,no,noel@deped.gov.ph\n';
    const { rows, errors } = parseTeacherCsv(text);
    expect(errors).toEqual([]);
    expect(rows[0]).toMatchObject({ employeeId: 'T-0147', isCrossLevel: true, email: null });
    expect(rows[1]).toMatchObject({ isCrossLevel: false, email: 'noel@deped.gov.ph' });
  });
  it('rejects LRN-like employee IDs and duplicate IDs', () => {
    const text = 'employee_id,full_name\n136512120001,A B\nT-1,A B\nt-1,C D\n';
    expect(parseTeacherCsv(text).errors).toEqual([
      { line: 2, message: 'Employee ID must not look like an LRN or a mobile number' },
      { line: 4, message: 'Duplicate employee ID in file' },
    ]);
  });
});
```

- [ ] **Step 3: Run them to verify they fail**

Run: `cd web; npx vitest run tests/csv.test.ts; cd ..`
Expected: FAIL with `Failed to resolve import "@/lib/accounts/csv"`.

- [ ] **Step 4: Implement `web/lib/accounts/csv.ts`**

```ts
import Papa from 'papaparse';
import { isLrn, normalizePhMobile } from '@/lib/auth/username';

export type CsvError = { line: number; message: string };

export type LearnerRow = {
  line: number;
  lrn: string;
  lastName: string;
  firstName: string;
  sectionName: string;
  guardianFullName: string | null;
  guardianMobile9: string | null;
  guardianRelationship: string | null;
};

export type TeacherRow = {
  line: number;
  employeeId: string;
  fullName: string;
  position: string;
  specialization: string | null;
  isCrossLevel: boolean;
  email: string | null;
};

function parse(text: string, required: string[]) {
  const res = Papa.parse<Record<string, string>>(text.replace(/^﻿/, ''), {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim().toLowerCase(),
  });
  const fields = res.meta.fields ?? [];
  const missing = required.filter((h) => !fields.includes(h));
  const parseErrors: CsvError[] = res.errors.map((e) => ({ line: (e.row ?? 0) + 2, message: e.message }));
  return { data: res.data, missing, parseErrors };
}

const cell = (raw: Record<string, string>, k: string) => (raw[k] ?? '').trim();

export function parseLearnerCsv(text: string): { rows: LearnerRow[]; errors: CsvError[] } {
  const { data, missing, parseErrors } = parse(text, ['lrn', 'last_name', 'first_name', 'section_name']);
  if (missing.length) return { rows: [], errors: [{ line: 1, message: `Missing column(s): ${missing.join(', ')}` }] };
  const rows: LearnerRow[] = [];
  const errors: CsvError[] = [...parseErrors];
  const seen = new Set<string>();
  data.forEach((raw, i) => {
    const line = i + 2;
    const lrn = cell(raw, 'lrn');
    const lastName = cell(raw, 'last_name');
    const firstName = cell(raw, 'first_name');
    const sectionName = cell(raw, 'section_name');
    const gName = cell(raw, 'guardian_full_name');
    const gMobile = cell(raw, 'guardian_mobile');
    const gRel = cell(raw, 'guardian_relationship');
    if (!isLrn(lrn)) { errors.push({ line, message: 'LRN must be exactly 12 digits' }); return; }
    if (seen.has(lrn)) { errors.push({ line, message: 'Duplicate LRN in file' }); return; }
    if (!lastName || !firstName) { errors.push({ line, message: 'First and last name are required' }); return; }
    if (!sectionName) { errors.push({ line, message: 'Section name is required' }); return; }
    let mobile9: string | null = null;
    if (gMobile) {
      mobile9 = normalizePhMobile(gMobile);
      if (!mobile9) { errors.push({ line, message: 'Guardian mobile must be a PH mobile number (09XXXXXXXXX)' }); return; }
      if (!gName) { errors.push({ line, message: 'Guardian name is required when a mobile number is given' }); return; }
    }
    seen.add(lrn);
    rows.push({
      line, lrn, lastName, firstName, sectionName,
      guardianFullName: gName || null,
      guardianMobile9: mobile9,
      guardianRelationship: gRel || (gName ? 'Guardian' : null),
    });
  });
  return { rows, errors };
}

const YES = new Set(['yes', 'y', 'true', '1']);

export function parseTeacherCsv(text: string): { rows: TeacherRow[]; errors: CsvError[] } {
  const { data, missing, parseErrors } = parse(text, ['employee_id', 'full_name']);
  if (missing.length) return { rows: [], errors: [{ line: 1, message: `Missing column(s): ${missing.join(', ')}` }] };
  const rows: TeacherRow[] = [];
  const errors: CsvError[] = [...parseErrors];
  const seen = new Set<string>();
  data.forEach((raw, i) => {
    const line = i + 2;
    const employeeId = cell(raw, 'employee_id');
    const fullName = cell(raw, 'full_name');
    const email = cell(raw, 'email');
    if (!/^[A-Za-z0-9._-]{3,50}$/.test(employeeId)) { errors.push({ line, message: 'Employee ID must be 3–50 letters, numbers, dot, dash or underscore' }); return; }
    if (isLrn(employeeId) || normalizePhMobile(employeeId)) { errors.push({ line, message: 'Employee ID must not look like an LRN or a mobile number' }); return; }
    const key = employeeId.toLowerCase();
    if (seen.has(key)) { errors.push({ line, message: 'Duplicate employee ID in file' }); return; }
    if (fullName.length < 2) { errors.push({ line, message: 'Full name is required' }); return; }
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { errors.push({ line, message: 'Email is not valid' }); return; }
    seen.add(key);
    rows.push({
      line, employeeId, fullName,
      position: cell(raw, 'position') || 'Teacher I',
      specialization: cell(raw, 'specialization') || null,
      isCrossLevel: YES.has(cell(raw, 'is_cross_level').toLowerCase()),
      email: email ? email.toLowerCase() : null,
    });
  });
  return { rows, errors };
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `cd web; npx vitest run tests/csv.test.ts; cd ..`
Expected: `5 passed`.

- [ ] **Step 6: Create `web/lib/accounts/guardians.ts`**

```ts
import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/database.types';

/** Reuses a guardian with the same mobile (siblings) or creates one (unverified, no consent), then links the learner. */
export async function linkGuardian(
  supabase: SupabaseClient<Database>,
  learnerId: string,
  fullName: string,
  mobileE164: string,
  relationship: string,
): Promise<string | null> {
  const { data: existing } = await supabase.from('guardians').select('id').eq('mobile_e164', mobileE164).limit(1).maybeSingle();
  let guardianId = existing?.id;
  if (!guardianId) {
    const { data, error } = await supabase.from('guardians').insert({ full_name: fullName, mobile_e164: mobileE164 }).select('id').single();
    if (error) return `Guardian not saved: ${error.message}`;
    guardianId = data.id;
  }
  const { error } = await supabase.from('learner_guardians').insert({ learner_id: learnerId, guardian_id: guardianId, relationship });
  if (error && error.code !== '23505') return `Guardian link failed: ${error.message}`;
  return null;
}
```

- [ ] **Step 7: Create `web/app/staff/users/import/actions.ts`**

```ts
'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { requireRole } from '@/lib/auth/require-user';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { toE164 } from '@/lib/auth/username';
import { createClient } from '@/lib/supabase/server';
import { provisionAccount } from '@/lib/accounts/provision';
import { linkGuardian } from '@/lib/accounts/guardians';
import { parseLearnerCsv, parseTeacherCsv, type CsvError } from '@/lib/accounts/csv';

export type ImportResult = { line: number; name: string; username?: string; tempPassword?: string; error?: string; warning?: string };
export type ImportState = { results: ImportResult[]; errors: CsvError[] };

const MAX_BYTES = 1_000_000;

async function readCsv(formData: FormData): Promise<string | CsvError[]> {
  const file = formData.get('file');
  if (!(file instanceof File) || file.size === 0) return [{ line: 0, message: 'Choose a CSV file.' }];
  if (file.size > MAX_BYTES) return [{ line: 0, message: 'File is larger than 1 MB. Split it by section.' }];
  return file.text();
}

export async function importLearners(_prev: ImportState, formData: FormData): Promise<ImportState> {
  const actor = await requireRole(ADMIN_ROLES);
  const termId = z.guid().safeParse(formData.get('termId'));
  if (!termId.success) return { results: [], errors: [{ line: 0, message: 'Choose a term.' }] };
  const text = await readCsv(formData);
  if (typeof text !== 'string') return { results: [], errors: text };
  const { rows, errors } = parseLearnerCsv(text);
  if (errors.length) return { results: [], errors };

  const supabase = await createClient();
  const { data: term } = await supabase.from('terms').select('id, school_year').eq('id', termId.data).maybeSingle();
  if (!term) return { results: [], errors: [{ line: 0, message: 'Term not found.' }] };
  const { data: sections } = await supabase.from('sections').select('id, name').eq('school_year', term.school_year);
  const byName = new Map((sections ?? []).map((s) => [s.name.trim().toLowerCase(), s.id]));
  const unknown = rows.filter((r) => !byName.has(r.sectionName.toLowerCase()));
  if (unknown.length) {
    return { results: [], errors: unknown.map((r) => ({ line: r.line, message: `Unknown section "${r.sectionName}" for S.Y. ${term.school_year}` })) };
  }

  const results: ImportResult[] = [];
  for (const r of rows) {
    const name = `${r.firstName} ${r.lastName}`;
    const { data: existing } = await supabase.from('learners').select('user_id').eq('lrn', r.lrn).maybeSingle();
    if (existing) { results.push({ line: r.line, name, error: 'This LRN already has an account.' }); continue; }
    const acc = await provisionAccount({
      actorId: actor.id, username: r.lrn, fullName: name, roles: ['learner'],
      learner: { lrn: r.lrn, firstName: r.firstName, lastName: r.lastName },
    });
    if (!acc.ok) { results.push({ line: r.line, name, error: acc.error }); continue; }
    const warnings: string[] = [];
    const { error: enrollErr } = await supabase
      .from('enrollments')
      .insert({ term_id: term.id, learner_id: acc.userId, section_id: byName.get(r.sectionName.toLowerCase())! });
    if (enrollErr) warnings.push(`Enrollment failed: ${enrollErr.message}`);
    if (r.guardianFullName && r.guardianMobile9) {
      const gErr = await linkGuardian(supabase, acc.userId, r.guardianFullName, toE164(r.guardianMobile9), r.guardianRelationship ?? 'Guardian');
      if (gErr) warnings.push(gErr);
    }
    results.push({ line: r.line, name, username: acc.username, tempPassword: acc.tempPassword, warning: warnings.join(' ') || undefined });
  }
  revalidatePath('/staff/users');
  return { results, errors: [] };
}

export async function importTeachers(_prev: ImportState, formData: FormData): Promise<ImportState> {
  const actor = await requireRole(ADMIN_ROLES);
  const text = await readCsv(formData);
  if (typeof text !== 'string') return { results: [], errors: text };
  const { rows, errors } = parseTeacherCsv(text);
  if (errors.length) return { results: [], errors };
  const results: ImportResult[] = [];
  for (const r of rows) {
    const acc = await provisionAccount({
      actorId: actor.id, username: r.employeeId, fullName: r.fullName, roles: ['teacher'], email: r.email,
      teacher: { employeeId: r.employeeId, position: r.position, specialization: r.specialization, isCrossLevel: r.isCrossLevel },
    });
    results.push(acc.ok
      ? { line: r.line, name: r.fullName, username: acc.username, tempPassword: acc.tempPassword }
      : { line: r.line, name: r.fullName, error: acc.error });
  }
  revalidatePath('/staff/users');
  return { results, errors: [] };
}
```

- [ ] **Step 8: Create `web/app/staff/users/import/import-forms.tsx`**

```tsx
'use client';

import { useActionState } from 'react';
import { importLearners, importTeachers, type ImportState } from './actions';

const EMPTY: ImportState = { results: [], errors: [] };

function Results({ state }: { state: ImportState }) {
  if (state.errors.length) {
    return (
      <div role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">
        <p className="font-semibold">Nothing was imported. Fix these rows and upload again:</p>
        <ul className="list-disc pl-5">{state.errors.map((e, i) => <li key={i}>{e.line > 0 ? `Line ${e.line}: ` : ''}{e.message}</li>)}</ul>
      </div>
    );
  }
  if (!state.results.length) return null;
  const created = state.results.filter((r) => r.tempPassword);
  const failed = state.results.filter((r) => r.error);
  return (
    <div className="space-y-3">
      <p className="no-print text-sm">Created {created.length}, failed {failed.length}. Passwords are shown once. Print the slips now.</p>
      {failed.length > 0 && (
        <ul className="no-print list-disc pl-5 text-sm text-red-700">{failed.map((r) => <li key={r.line}>Line {r.line} ({r.name}): {r.error}</li>)}</ul>
      )}
      <button type="button" onClick={() => window.print()} className="no-print btn bg-brand text-white">Print credential slips</button>
      <div className="grid gap-3 sm:grid-cols-2 print:grid-cols-2">
        {created.map((r) => (
          <div key={r.line} className="break-inside-avoid rounded border border-dashed border-slate-400 p-3 text-sm">
            <p className="font-semibold">myPNHS account: {r.name}</p>
            <p>Login ID: <code>{r.username}</code></p>
            <p>Temporary password: <code className="font-bold">{r.tempPassword}</code></p>
            <p className="text-xs text-slate-600">Sign in at the school&apos;s MyPNHS address and set your own password. Keep this slip private.</p>
            {r.warning && <p className="no-print text-xs text-amber-800">{r.warning}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ImportForms({ terms }: { terms: { id: string; label: string; isCurrent: boolean }[] }) {
  const [learnerState, learnerAction, learnerPending] = useActionState(importLearners, EMPTY);
  const [teacherState, teacherAction, teacherPending] = useActionState(importTeachers, EMPTY);
  return (
    <div className="space-y-8">
      <form action={learnerAction} className="card no-print space-y-3">
        <h2 className="font-semibold">Learners</h2>
        <p className="text-sm text-slate-600">
          Columns: lrn, last_name, first_name, section_name, guardian_full_name, guardian_mobile, guardian_relationship.{' '}
          <a href="/templates/learners.csv" className="text-brand underline">Download template</a>. In Excel, format the LRN column as Text so the digits are kept.
        </p>
        <label className="field">
          Term
          <select name="termId" defaultValue={terms.find((t) => t.isCurrent)?.id} className="input">
            {terms.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </label>
        <input type="file" name="file" accept=".csv,text/csv" required className="block text-sm" />
        <button type="submit" disabled={learnerPending} className="btn bg-brand text-white">{learnerPending ? 'Importing… (keep this tab open)' : 'Import learners'}</button>
      </form>
      <Results state={learnerState} />

      <form action={teacherAction} className="card no-print space-y-3">
        <h2 className="font-semibold">Teachers</h2>
        <p className="text-sm text-slate-600">
          Columns: employee_id, full_name, position, specialization, is_cross_level (yes/no), email (optional).{' '}
          <a href="/templates/teachers.csv" className="text-brand underline">Download template</a>.
        </p>
        <input type="file" name="file" accept=".csv,text/csv" required className="block text-sm" />
        <button type="submit" disabled={teacherPending} className="btn bg-brand text-white">{teacherPending ? 'Importing…' : 'Import teachers'}</button>
      </form>
      <Results state={teacherState} />
    </div>
  );
}
```

- [ ] **Step 9: Create `web/app/staff/users/import/page.tsx`**

```tsx
import { requireRole } from '@/lib/auth/require-user';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { createClient } from '@/lib/supabase/server';
import { ImportForms } from './import-forms';

// Imports create many accounts in one action; allow up to 5 minutes.
export const maxDuration = 300;

export default async function ImportPage() {
  await requireRole(ADMIN_ROLES);
  const supabase = await createClient();
  const { data: terms } = await supabase
    .from('terms')
    .select('id, school_year, semester, is_current')
    .order('school_year', { ascending: false })
    .order('semester', { ascending: false });
  return (
    <section className="max-w-4xl space-y-6">
      <h1 className="no-print text-2xl font-semibold">Import accounts from CSV</h1>
      <p className="no-print text-sm text-slate-600">
        The whole file is checked first. If any row has an error, nothing is imported. Guardians are created as
        <b> not verified</b> and <b>without SMS consent</b>. Verify them on the Guardian contacts screen.
      </p>
      <ImportForms
        terms={(terms ?? []).map((t) => ({ id: t.id, label: `S.Y. ${t.school_year} · semester ${t.semester}`, isCurrent: t.is_current }))}
      />
    </section>
  );
}
```

- [ ] **Step 10: Create the templates**

`web/public/templates/learners.csv`:
```csv
lrn,last_name,first_name,section_name,guardian_full_name,guardian_mobile,guardian_relationship
136512120001,Agbayani,Rhea,11 – STEM A,Rosa Agbayani,09171234567,Mother
```

`web/public/templates/teachers.csv`:
```csv
employee_id,full_name,position,specialization,is_cross_level,email
T-2019-0147,Liza Calucag,Teacher II,Oral Communication,yes,
```

- [ ] **Step 11: Verify**

Run: `cd web; npm test; npm run typecheck; npm run lint; cd ..`
Expected: all tests pass, no errors.

Manual check:
1. Import the learner template for the current term. One slip is shown, and the learner can sign in with the LRN.
2. Upload a file with a bad LRN. "Nothing was imported" appears with the line number.

- [ ] **Step 12: Commit**

```powershell
git add web
git commit -m "feat(web): CSV import of learners and teachers with credential slips" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 1.13: Guardian contacts (CRUD + parent login)

Verification and consent toggles arrive in Sprint 4, per Guide §12.6.

**Files:**
- Create: `web/app/staff/guardians/actions.ts`, `page.tsx`, `parent-login-button.tsx`

**Interfaces:**
- Consumes: `linkGuardian`, `provisionAccount`, `maskMobile`, `normalizePhMobile`, `toE164`, `e164ToLocal`, `isLrn`, `TempPassword`
- Produces:
  - `addGuardian(fd)`, `updateMobile(fd)`, `unlinkLearner(fd)`
  - `type ParentLoginState = { error?: string; name?: string; username?: string; tempPassword?: string }`
  - `createParentLogin(prev, fd)`

- [ ] **Step 1: `web/app/staff/guardians/actions.ts`**

```ts
'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { requireRole } from '@/lib/auth/require-user';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { e164ToLocal, isLrn, normalizePhMobile, toE164 } from '@/lib/auth/username';
import { createClient } from '@/lib/supabase/server';
import { linkGuardian } from '@/lib/accounts/guardians';
import { provisionAccount } from '@/lib/accounts/provision';
import { done, fail } from '@/lib/actions/result';

const PATH = '/staff/guardians';
const str = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();

export async function addGuardian(formData: FormData) {
  await requireRole(ADMIN_ROLES);
  const fullName = str(formData, 'fullName');
  const relationship = str(formData, 'relationship') || 'Guardian';
  const lrn = str(formData, 'lrn');
  const mobile9 = normalizePhMobile(str(formData, 'mobile'));
  if (fullName.length < 2) fail(PATH, 'Enter the guardian\'s full name.');
  if (!mobile9) fail(PATH, 'Enter a PH mobile number like 09171234567.');
  if (!isLrn(lrn)) fail(PATH, 'Enter the learner\'s 12-digit LRN.');
  const supabase = await createClient();
  const { data: learner } = await supabase.from('learners').select('user_id').eq('lrn', lrn).maybeSingle();
  if (!learner) fail(PATH, 'No learner with that LRN.');
  const err = await linkGuardian(supabase, learner.user_id, fullName, toE164(mobile9), relationship);
  if (err) fail(PATH, err);
  done(PATH, 'Guardian saved and linked.');
}

export async function updateMobile(formData: FormData) {
  await requireRole(ADMIN_ROLES);
  const id = z.guid().safeParse(formData.get('guardianId'));
  const mobile9 = normalizePhMobile(str(formData, 'mobile'));
  if (!id.success) fail(PATH, 'Invalid guardian.');
  if (!mobile9) fail(PATH, 'Enter a PH mobile number like 09171234567.');
  const supabase = await createClient();
  const { error } = await supabase
    .from('guardians')
    .update({ mobile_e164: toE164(mobile9), is_verified: false, verified_at: null, verified_by: null })
    .eq('id', id.data);
  if (error) fail(PATH, error.message);
  done(PATH, 'Mobile number updated. It must be verified again before SMS is sent.');
}

export async function unlinkLearner(formData: FormData) {
  await requireRole(ADMIN_ROLES);
  const guardianId = z.guid().safeParse(formData.get('guardianId'));
  const learnerId = z.guid().safeParse(formData.get('learnerId'));
  if (!guardianId.success || !learnerId.success) fail(PATH, 'Invalid link.');
  const supabase = await createClient();
  const { error } = await supabase.from('learner_guardians').delete().eq('guardian_id', guardianId.data).eq('learner_id', learnerId.data);
  if (error) fail(PATH, error.message);
  done(PATH, 'Learner unlinked.');
}

export type ParentLoginState = { error?: string; name?: string; username?: string; tempPassword?: string };

export async function createParentLogin(_prev: ParentLoginState, formData: FormData): Promise<ParentLoginState> {
  const actor = await requireRole(ADMIN_ROLES);
  const id = z.guid().safeParse(formData.get('guardianId'));
  if (!id.success) return { error: 'Invalid guardian.' };
  const supabase = await createClient();
  const { data: g } = await supabase.from('guardians').select('id, full_name, mobile_e164, user_id').eq('id', id.data).maybeSingle();
  if (!g) return { error: 'Guardian not found.' };
  if (g.user_id) return { error: 'This guardian already has a login.' };
  if (!g.mobile_e164) return { error: 'Add a mobile number first. It becomes the login ID.' };
  const res = await provisionAccount({
    actorId: actor.id, username: e164ToLocal(g.mobile_e164), fullName: g.full_name, roles: ['guardian'], guardianId: g.id,
  });
  if (!res.ok) return { error: res.error };
  revalidatePath(PATH);
  return { name: g.full_name, username: res.username, tempPassword: res.tempPassword };
}
```

- [ ] **Step 2: `web/app/staff/guardians/parent-login-button.tsx`**

```tsx
'use client';

import { useActionState } from 'react';
import { TempPassword } from '@/components/temp-password';
import { createParentLogin, type ParentLoginState } from './actions';

export function ParentLoginButton({ guardianId }: { guardianId: string }) {
  const [state, action, pending] = useActionState<ParentLoginState, FormData>(createParentLogin, {});
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="guardianId" value={guardianId} />
      {!state.tempPassword && (
        <button type="submit" disabled={pending} className="btn border border-slate-300 bg-white text-slate-800 hover:bg-slate-50">
          {pending ? 'Creating…' : 'Create parent login'}
        </button>
      )}
      {state.error && <p className="text-xs text-red-700">{state.error}</p>}
      {state.tempPassword && state.username && state.name && <TempPassword name={state.name} username={state.username} password={state.tempPassword} />}
    </form>
  );
}
```

- [ ] **Step 3: `web/app/staff/guardians/page.tsx`**

```tsx
import { requireRole } from '@/lib/auth/require-user';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { maskMobile } from '@/lib/format';
import { createClient } from '@/lib/supabase/server';
import { Banner, type SearchParams } from '@/components/banner';
import { SubmitButton } from '@/components/submit-button';
import { addGuardian, unlinkLearner, updateMobile } from './actions';
import { ParentLoginButton } from './parent-login-button';

export default async function GuardiansPage({ searchParams }: { searchParams: SearchParams }) {
  await requireRole(ADMIN_ROLES);
  const supabase = await createClient();
  const { data: guardians } = await supabase
    .from('guardians')
    .select('id, full_name, mobile_e164, is_verified, sms_consent, user_id, learner_guardians(relationship, learners(user_id, lrn, first_name, last_name))')
    .order('full_name');
  const list = guardians ?? [];
  const verified = list.filter((g) => g.is_verified).length;
  const noNumber = list.filter((g) => !g.mobile_e164).length;
  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold">Guardian contacts</h1>
      <p className="text-sm text-slate-600">Only verified numbers with SMS consent will receive attendance SMS. Teachers and learners never see these numbers (Data Privacy Act of 2012).</p>
      <Banner searchParams={searchParams} />
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card"><p className="text-sm text-slate-600">Guardians</p><p className="text-3xl font-bold">{list.length}</p></div>
        <div className="card"><p className="text-sm text-slate-600">Verified</p><p className="text-3xl font-bold text-green-700">{verified}</p></div>
        <div className="card"><p className="text-sm text-slate-600">No number</p><p className="text-3xl font-bold text-red-700">{noNumber}</p></div>
      </div>
      <form action={addGuardian} className="card grid gap-3 md:grid-cols-5 md:items-end">
        <label className="field">Guardian full name<input name="fullName" required className="input" /></label>
        <label className="field">Mobile<input name="mobile" required className="input" placeholder="09171234567" /></label>
        <label className="field">Learner LRN<input name="lrn" required className="input" inputMode="numeric" /></label>
        <label className="field">Relationship<input name="relationship" className="input" placeholder="Mother" /></label>
        <SubmitButton>Add and link</SubmitButton>
      </form>
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-100 text-xs uppercase text-slate-600">
            <tr><th className="p-3">Guardian</th><th className="p-3">Mobile</th><th className="p-3">Status</th><th className="p-3">Learners</th><th className="p-3">Login</th></tr>
          </thead>
          <tbody>
            {list.map((g) => (
              <tr key={g.id} className="border-t align-top">
                <td className="p-3 font-medium">{g.full_name}</td>
                <td className="p-3">
                  <p>{maskMobile(g.mobile_e164)}</p>
                  <details className="mt-1 text-xs">
                    <summary className="cursor-pointer text-brand underline">Change number</summary>
                    <form action={updateMobile} className="mt-2 flex gap-2">
                      <input type="hidden" name="guardianId" value={g.id} />
                      <input name="mobile" required className="input w-40" placeholder="09171234567" />
                      <SubmitButton variant="secondary">Save</SubmitButton>
                    </form>
                  </details>
                </td>
                <td className="p-3 text-xs">
                  <p className={g.is_verified ? 'text-green-700' : 'text-amber-700'}>{g.is_verified ? 'Verified' : 'Not verified'}</p>
                  <p className={g.sms_consent ? 'text-green-700' : 'text-slate-500'}>{g.sms_consent ? 'SMS consent on file' : 'No SMS consent'}</p>
                </td>
                <td className="p-3">
                  <ul className="space-y-1">
                    {g.learner_guardians.map((lg) =>
                      lg.learners ? (
                        <li key={lg.learners.user_id} className="flex items-center gap-2 text-xs">
                          {lg.learners.first_name} {lg.learners.last_name} ({lg.relationship})
                          <form action={unlinkLearner}>
                            <input type="hidden" name="guardianId" value={g.id} />
                            <input type="hidden" name="learnerId" value={lg.learners.user_id} />
                            <button type="submit" className="text-red-700 underline">unlink</button>
                          </form>
                        </li>
                      ) : null,
                    )}
                  </ul>
                </td>
                <td className="p-3">{g.user_id ? <span className="text-xs text-green-700">Has login</span> : <ParentLoginButton guardianId={g.id} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
```

- [ ] **Step 4: Verify**

Run: `cd web; npm run typecheck; npm run lint; cd ..`. Manual check:
1. Add a guardian for the imported learner. The mobile shows masked (`0917 ••• 4567`).
2. Create a parent login. A temporary password appears.
3. Sign in with `09171234567`. You are forced to change the password, then land on `/guardian`, which lists only that child.

- [ ] **Step 5: Commit**

```powershell
git add web/app/staff/guardians
git commit -m "feat(web): guardian contacts, learner links and parent logins" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 1.14: Security headers, spike cleanup, guide sync and Sprint 1 acceptance

**Files:**
- Modify: `web/next.config.ts`, `docs/MyPNHS-Build-Guide.md` (§5, §8.4, §9.2), `docs/dev-log.md`
- Delete: `web/app/spike/` (the device spike page)

- [ ] **Step 1: Replace `web/next.config.ts`**

```ts
import type { NextConfig } from 'next';

const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'same-origin' },
  { key: 'Permissions-Policy', value: 'camera=(self), geolocation=(self), microphone=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
];

const nextConfig: NextConfig = {
  turbopack: {
    // The repo root also has a package-lock.json (Supabase CLI); pin the app root to web/.
    root: __dirname,
    // Tailwind CSS v4 (from create-next-app). Removing this rule turns all styling off.
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
```

A Content-Security-Policy with nonces is scheduled for Sprint 7 (Guide §17).

- [ ] **Step 2: Remove the spike page** (the spike results are already in the dev log)

```powershell
Remove-Item -Recurse -Force web/app/spike
```

`qr-scanner` stays installed because Sprint 2 uses it.

- [ ] **Step 3: Sync the Guide with the decisions made in this plan**

In `docs/MyPNHS-Build-Guide.md`:
- **§5:** replace the `migrations/` list under `supabase/` with:
  `migrations/  0001_extensions_enums … 0009_lockdown (Sprint 1); later sprints append 0010+ in creation order, each ending with select private.lock_down_public_functions();`
- **§8.4:** replace the code block with the `0009_lockdown.sql` content from Task 1.3 Step 4. Replace the sentence "Re-run this migration body…" with "Every later migration that adds a `public` function ends with `select private.lock_down_public_functions();`."
- **§9.2:** after the code block, add: "At sign-in, the server looks up `profiles.username` = `normalizeLoginId(input)` and uses that user's auth email (`lib/auth/resolve-login.ts`), so staff created with a real email can still sign in with their employee ID."

- [ ] **Step 4: Run the full verification suite**

```powershell
npm run db:reset; npm run db:test
cd web; npm test; npm run typecheck; npm run lint; npm run build; cd ..
cd solver; .venv\Scripts\python -m pytest -q; cd ..
```

Expected:
- `All tests successful.` (4 pgTAP files)
- Vitest: 6 files passed
- typecheck and lint clean
- `next build` succeeds
- `9 passed` (solver)

- [ ] **Step 5: Acceptance checks (record each result in `docs/dev-log.md` under `## Sprint 1 acceptance`)**

1. **TC-SEC-03.** With `npm run dev` running:
   `curl.exe -s -o NUL -w "%{http_code} %{redirect_url}\n" http://localhost:3000/staff/users`
   Expected: `307 http://localhost:3000/login`.
2. **TC-SEC-02.** After `npm run build`, the secret key must not appear in browser bundles:
   `Get-ChildItem web/.next/static -Recurse -File | Select-String -SimpleMatch "<first 16 characters of SUPABASE_SECRET_KEY>"`
   Expected: no output.
3. **TC-RBAC-01…07, TC-SEC-01, TC-SEC-05:** covered by `npm run db:test`. List the passing assertion names.
4. **TC-RBAC-08:** covered by pgTAP `004_accounts` and Vitest `role-rules`. Also manual (Task 1.11 Step 5.4).
5. Response headers: `curl.exe -sI http://localhost:3000/login` shows `x-frame-options: DENY` and `permissions-policy: camera=(self), geolocation=(self), microphone=()`.

- [ ] **Step 6: Deploy to the cloud**

1. Push the schema to the cloud database:

```powershell
npx supabase db push
```

Expected: it lists `0001` … `0009` and finishes with `Finished supabase db push.`

2. Seed the programs: run `supabase/seed.sql` once in the cloud project (Supabase SQL editor).
3. Bootstrap the real School Head against the cloud: `cd web; node --env-file=.env.cloud scripts/bootstrap-head.mts <employee-id> "<School Head name>"; cd ..`
4. Hand the temporary password over in person.
5. Push `main`. Vercel deploys `mypnhs-web`. Open the production URL. `/login` loads, the School Head signs in, and is forced to change the password.

- [ ] **Step 7: Commit**

```powershell
git add -A
git commit -m "chore: security headers, remove spike page, sync guide; Sprint 1 acceptance" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git push
```

**Sprint 1 is done when** every check in Step 4 and Step 5 passes and is recorded, the production deployment shows the login page, and the School Head account works in the cloud. This meets Guide §17's Sprint 1 acceptance: TC-RBAC-01…08, TC-SEC-01, 03, 05.

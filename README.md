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

## Try QR attendance (Sprint 2)
```powershell
cd web
npm run seed:demo        # School Head, teacher, learner, term, room, section (once)
npm run seed:schedule    # sample published schedule + 2 weeks of class sessions (once)
npm run demo:live        # a "Homeroom (live demo)" class that starts NOW (re-run any time)
npm run dev
```
1. Teacher `T-2019-0147` → Today → **Open attendance session** → live QR.
2. Learner `100000000001` (another browser or an InPrivate window) → scan the QR, or on one PC use the
   "open the current scan link" link under the QR (development only).
3. Location: on a PC, either set Room 201's location from Staff → Rooms while sitting at that PC, or turn the
   geofence off in Staff → School settings (School Head) for desk testing.

Phones need https for the camera and location: run `npm run dev:https` (self-signed certificate; accept the warning
on the phone) and put the PC's network address from the "Network:" line in `DEV_ORIGINS` in `web/.env.local`.

Checks: `npm test`, `npm run typecheck`, `npm run lint`, and with the dev server running
`npm run e2e:attendance`, `npm run e2e:rules` and `npm run e2e:pages` (they create and delete their own test data).

## Attendance rules and records (Sprint 3)
- Teacher: **End session** lists possible cut classes to confirm; closed classes can be corrected (**Correct**), every change is audit-logged. **Records** lists the week, **Advisory** shows the section summary, flags and absences/lates to excuse.
- Learner: **Attendance** tab (this week / this month, by subject).
- School Head / program head: Staff → **Attendance monitoring** with flags and the SF2-aid CSV (an aid only; the official SF2 continues).
- Classes left open are closed automatically 30 minutes after they end (pg_cron, `supabase/cloud/cron_auto_close.sql`); the teacher then confirms the records.

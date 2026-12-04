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

## Sprint 2: QR attendance (2026-12-04)

Built (Guide §10, §17 Sprint 2): migration `0010_rpc_attendance.sql` (open_session, record_scan, record_manual,
set_engagement, close_session), signed rotating QR (`lib/qr/token.ts`), geofence (`lib/geo/distance.ts`),
Manila time helpers, `GET /api/sessions/[id]/qr`, `POST /api/attendance/scan`, teacher Today + live session page
(QR, roster, manual entry, engagement, same-device flag, close), learner home + in-app scanner + `/scan` result page,
room location capture + per-room radius, School settings page, sample published schedule (`npm run seed:schedule`).

Verification: unit tests 41/41; `npm run e2e:attendance` 31/31 (TC-QR-01…11, TC-ATT-01, 06, 07, plus 10 concurrent
scans → 1 record); `npm run e2e:pages` 12/12. TC-QR-12 (45 learners, p95) stays in Sprint 7 (load test).

Decisions / deviations:
- 2026-12-04: Migration is `0010_rpc_attendance.sql` (sequential numbering, see Sprint 1 decision).
- 2026-12-04: `close_session` ships in its Sprint 2 form (Guide steps 1–4: time-out, default engagement, confirmed cuts,
  absent). Sprint 3 replaces it to add weekly conversion; Sprint 4 adds notifications. The possible-cuts dialog is Sprint 3,
  so the Sprint 2 close passes an empty cut list.
- 2026-12-04: `record_manual` returns `REASON_REQUIRED`, `INVALID_STATUS` (cut class is only confirmed at close; excused flag
  only for late/early dismissal) and `INVALID_ENGAGEMENT` instead of failing on table constraints.
- 2026-12-04: API routes (outside proxy.ts) also refuse accounts that still must change their temporary password.
- 2026-12-04: In development only, the live QR panel shows an "open the current scan link" link so the flow can be tested
  on one PC. It is hidden when NODE_ENV=production.
- 2026-12-04: Sprint 1 bug fixed: the Task 1.14 next.config.ts overwrote the Tailwind turbopack loader (no styling).

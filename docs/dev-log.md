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

## Sprint 3: Attendance rules and records (2026-12-04)

Built (Guide §10.5–10.7, §11, §15, §17 Sprint 3): migrations `0011_rpc_rules.sql` (recompute_weekly_conversions,
possible_cuts, full close_session, confirm_auto_closed, correct_attendance, auto_close_stale_sessions) and
`0012_views.sql` (v_weekly_learner_summary, security_invoker). pg_cron job `mypnhs-auto-close` every 5 minutes
(`supabase/cloud/cron_auto_close.sql`, cloud only). UI: close dialog with possible cuts, corrections (teacher) and
excuses (adviser) with audit, auto-closed confirmation, `/teacher/records`, `/teacher/advisory` (summary + flags +
excuse list), `/learner/attendance` (Fig 39), `/staff/attendance` (Fig 30) with SF2-aid CSV export.

Verification: unit 51/51; `npm run e2e:rules` 20/20 (TC-ATT-02…05, 08…12, TC-RULE-01…06, TC-SEC-06);
`npm run e2e:attendance` 31/31; `npm run e2e:pages` 23/23; browser flow (close with a ticked cut → correction →
adviser excuse) 11/11.

Decisions / deviations:
- 2026-12-04: SMS is deferred, so `enqueue_record_notifications` / `enqueue_conversion_notifications` are no-op stubs
  in 0011. Sprint 4 replaces them; close_session/correct_attendance already call them as in the Guide.
  TC-ATT-11 therefore checks `notices_confirmed` now; the queued SMS part is verified in Sprint 4.
- 2026-12-04: `correct_attendance` sets a missing time_in to the session start (not now()), so after-class
  corrections never get a time-in after the class or after time_out. It also rejects engagement outside 1–3.
- 2026-12-04: Views are `0012_views.sql` (Guide said 0012 too). Cron is not a migration (cloud only, Guide §15).
- 2026-12-04: Attendance monitoring is for the School Head and program heads only; registrars are redirected
  (Table 5: registrar cannot read attendance). SF2 aid: P = attended any class that day (a cut means in school),
  A = absent/excused in every class that day; "Converted absences" = active conversions of weeks starting in the month.

// Sprint 2 acceptance (Guide §16/§17: TC-QR-01…11, TC-ATT-01, 06, 07) against the RUNNING app + database.
// Usage (from web/, with `npm run dev` running): node --env-file=.env.local scripts/e2e-attendance.mts [baseUrl]
//
// Creates its own throw-away accounts/section/room/sessions (all named "E2E …"), signs in exactly like
// the browser does (@supabase/ssr cookies), runs the checks, and deletes everything it created — even on failure.
// Requires: geofence enabled in School settings (the default) and a School Head (run seed-demo.mts first).
import { createClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { createHmac, randomInt } from 'node:crypto';

const BASE = process.argv[2] ?? 'http://localhost:3000';
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const secret = process.env.SUPABASE_SECRET_KEY!;
const domain = process.env.AUTH_EMAIL_DOMAIN!;
const qrSecret = process.env.QR_SIGNING_SECRET!;
if (!url || !anonKey || !secret || !domain || !qrSecret) { console.error('Missing env (see .env.example)'); process.exit(1); }
const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

// ---------------------------------------------------------------- helpers
let passed = 0; let failed = 0;
function check(name: string, ok: boolean, detail = '') {
  if (ok) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${detail ? `  → ${detail}` : ''}`); }
}
const must = <T,>(r: { data: T; error: unknown }, step: string): NonNullable<T> => {
  if (r.error || r.data == null) throw new Error(`${step}: ${JSON.stringify(r.error)}`);
  return r.data as NonNullable<T>;
};
const pw = () => Array.from({ length: 14 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[randomInt(31)]).join('') + '7Q';

// Same token format as lib/qr/token.ts, so the test can also mint OLD tokens.
function mint(sessionId: string, windowSeconds: number, windowOffset = 0) {
  const w = Math.floor(Date.now() / 1000 / windowSeconds) + windowOffset;
  const sig = createHmac('sha256', Buffer.from(qrSecret, 'base64')).update(`v1|${sessionId}|${w}`).digest().toString('base64url').slice(0, 22);
  return `v1.${sessionId}.${w}.${sig}`;
}

/** Signs in like the browser: returns the Cookie header @supabase/ssr would set. */
async function cookieFor(email: string, password: string): Promise<string> {
  let jar: { name: string; value: string }[] = [];
  const sb = createServerClient(url, anonKey, {
    cookies: { getAll: () => jar, setAll: (c) => { jar = c.map(({ name, value }) => ({ name, value })); } },
  });
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`sign-in ${email}: ${error.message}`);
  return jar.map((c) => `${c.name}=${c.value}`).join('; ');
}

async function scan(cookie: string | null, body: Record<string, unknown>) {
  const res = await fetch(`${BASE}/api/attendance/scan`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) as Record<string, unknown> };
}
async function qr(cookie: string | null, sessionId: string) {
  const res = await fetch(`${BASE}/api/sessions/${sessionId}/qr`, { headers: cookie ? { Cookie: cookie } : {} });
  return { status: res.status, body: await res.json().catch(() => ({})) as Record<string, unknown> };
}

// ---------------------------------------------------------------- fixtures
const created = { users: [] as string[], room: '', section: '', loads: [] as string[], entries: [] as string[], sessions: [] as string[] };
const ROOM = { lat: 18.0614, lng: 120.5219 }; // any fixed point; the test sends positions relative to it
const north = (m: number) => ({ lat: ROOM.lat + m / 111_195, lng: ROOM.lng });

async function makeUser(username: string, role: 'teacher' | 'learner', headId: string, extra: Record<string, unknown>) {
  const password = pw();
  const email = `${username}@${domain}`;
  const created_ = await admin.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { roles: [role], must_change_password: false } });
  if (created_.error || !created_.data.user) throw new Error(`create ${username}: ${created_.error?.message}`);
  const u = created_.data.user;
  created.users.push(u.id);
  const r = must(await admin.rpc('provision_profile', { p_actor: headId, p_user_id: u.id, p_username: username, p_full_name: `E2E ${username}`, p_roles: [role], ...extra }), `provision ${username}`) as { result: string };
  if (r.result !== 'OK') throw new Error(`provision ${username}: ${r.result}`);
  return { id: u.id, email, password };
}

async function cleanup() {
  if (created.sessions.length) await admin.from('attendance_records').delete().in('session_id', created.sessions);
  if (created.sessions.length) await admin.from('class_sessions').delete().in('id', created.sessions);
  if (created.entries.length) await admin.from('schedule_entries').delete().in('id', created.entries);
  if (created.loads.length) await admin.from('teaching_loads').delete().in('id', created.loads);
  if (created.section) { await admin.from('enrollments').delete().eq('section_id', created.section); await admin.from('sections').delete().eq('id', created.section); }
  if (created.room) await admin.from('rooms').delete().eq('id', created.room);
  for (const id of created.users) await admin.auth.admin.deleteUser(id); // cascades to profiles, roles, teachers, learners
}

try {
  const settings = must(await admin.from('school_settings').select('*').eq('id', 1).single(), 'settings') as Record<string, number | boolean>;
  if (!settings.geofence_enabled) throw new Error('Turn the geofence ON in School settings before running this test.');
  const W = settings.qr_window_seconds as number;
  const term = must(await admin.from('terms').select('id, school_year').eq('is_current', true).single(), 'current term');
  const head = must(await admin.from('user_roles').select('user_id').eq('role', 'school_head').limit(1).single(), 'school head');
  const schedule = must(await admin.from('schedules').select('id').eq('term_id', term.id).eq('status', 'published').single(), 'published schedule (run seed-schedule.mts)');
  const program = must(await admin.from('programs').select('id').eq('code', 'STEM').single(), 'STEM program');
  const subject = must(await admin.from('subjects').select('id').eq('code', 'GENMATH').single(), 'subject GENMATH (run seed-schedule.mts)');
  const slots = must(await admin.from('time_slots').select('id').eq('term_id', term.id).eq('day_of_week', 1).in('period_no', [2, 5, 10]).order('period_no'), 'time slots');

  const stamp = Date.now().toString(36);
  const teacher = await makeUser(`e2e-t-${stamp}`, 'teacher', head.user_id, { p_employee_id: `E2E-${stamp}` });
  const other = await makeUser(`e2e-t2-${stamp}`, 'teacher', head.user_id, { p_employee_id: `E2E2-${stamp}` });
  const lrn = () => `9${Date.now().toString().slice(-8)}${randomInt(100, 999)}`;
  const learner = await makeUser(`e2e-l-${stamp}`, 'learner', head.user_id, { p_lrn: lrn(), p_first_name: 'Ena', p_last_name: 'E2E' });
  const outsider = await makeUser(`e2e-x-${stamp}`, 'learner', head.user_id, { p_lrn: lrn(), p_first_name: 'Xan', p_last_name: 'E2E' });

  created.room = must(await admin.from('rooms').insert({ name: `E2E Room ${stamp}` }).select('id').single(), 'room').id;
  created.section = must(await admin.from('sections').insert({ school_year: term.school_year, grade_level: 11, program_id: program.id, name: `E2E Section ${stamp}`, home_room_id: created.room }).select('id').single(), 'section').id;
  must(await admin.from('enrollments').insert({ term_id: term.id, learner_id: learner.id, section_id: created.section }).select('learner_id').single(), 'enroll');
  const load = must(await admin.from('teaching_loads').insert({ term_id: term.id, section_id: created.section, subject_id: subject.id, teacher_id: teacher.id, meetings_per_week: 3 }).select('id').single(), 'load');
  created.loads.push(load.id);
  for (const slot of slots) {
    const e = must(await admin.from('schedule_entries').insert({ schedule_id: schedule.id, teaching_load_id: load.id, time_slot_id: slot.id, room_id: created.room, teacher_id: teacher.id, section_id: created.section }).select('id').single(), 'entry');
    created.entries.push(e.id);
  }
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
  const at = (min: number) => new Date(Date.now() + min * 60_000).toISOString();
  const mk = async (entry: string, start: number, end: number) => {
    const s = must(await admin.from('class_sessions').insert({ schedule_entry_id: entry, term_id: term.id, session_date: today, starts_at: at(start), ends_at: at(end), teacher_id: teacher.id, section_id: created.section, subject_id: subject.id, room_id: created.room }).select('id').single(), 'session');
    created.sessions.push(s.id);
    return s.id;
  };
  const sNow = await mk(created.entries[0], -2, 58);     // on time
  const sLate = await mk(created.entries[1], -12, 48);   // TC-QR-11: started 12 min ago, grace 10
  const sFuture = await mk(created.entries[2], 180, 240); // outside the opening window

  const tCookie = await cookieFor(teacher.email, teacher.password);
  const t2Cookie = await cookieFor(other.email, other.password);
  const lCookie = await cookieFor(learner.email, learner.password);
  const xCookie = await cookieFor(outsider.email, outsider.password);
  const good = { ...north(3), accuracy: 8 };

  console.log('\nSession lifecycle (TC-ATT-01)');
  const r1 = must(await admin.rpc('open_session', { p_actor: teacher.id, p_session: sFuture }), 'rpc') as { result: string };
  check('opening outside the window → OUTSIDE_SESSION_WINDOW', r1.result === 'OUTSIDE_SESSION_WINDOW', r1.result);
  const r2 = must(await admin.rpc('open_session', { p_actor: other.id, p_session: sNow }), 'rpc') as { result: string };
  check("another teacher's class → NOT_YOUR_CLASS", r2.result === 'NOT_YOUR_CLASS', r2.result);

  console.log('\nQR endpoint (Guide §10.2)');
  check('not signed in → 401', (await qr(null, sNow)).status === 401);
  check('session not open yet → 409', (await qr(tCookie, sNow)).status === 409);
  const sc0 = await scan(lCookie, { token: mint(sNow, W), ...good });
  check('TC-QR-06 scan before the class is opened → SESSION_NOT_OPEN', sc0.body.result === 'SESSION_NOT_OPEN', JSON.stringify(sc0.body));

  for (const s of [sNow, sLate]) {
    const r = must(await admin.rpc('open_session', { p_actor: teacher.id, p_session: s }), 'rpc') as { result: string };
    if (r.result !== 'OK') throw new Error(`open: ${r.result}`);
  }
  const q = await qr(tCookie, sNow);
  check('teacher of an open class → 200 with a token', q.status === 200 && typeof q.body.token === 'string', `${q.status}`);
  check('another teacher → 403', (await qr(t2Cookie, sNow)).status === 403);
  check('a learner → 403', (await qr(lCookie, sNow)).status === 403);
  const liveToken = String(q.body.token);

  console.log('\nScan endpoint (Guide §10.4)');
  check('not signed in → NOT_SIGNED_IN', (await scan(null, { token: liveToken, ...good })).body.result === 'NOT_SIGNED_IN');
  check('teacher account → NOT_A_LEARNER', (await scan(tCookie, { token: liveToken, ...good })).body.result === 'NOT_A_LEARNER');
  const tampered = liveToken.slice(0, -1) + (liveToken.endsWith('A') ? 'B' : 'A');
  check('TC-QR-03 tampered signature → CODE_INVALID', (await scan(lCookie, { token: tampered, ...good })).body.result === 'CODE_INVALID');
  check('TC-QR-03 malformed token → CODE_INVALID', (await scan(lCookie, { token: 'hello', ...good })).body.result === 'CODE_INVALID');
  check('TC-QR-02 token from 2 windows ago → CODE_EXPIRED', (await scan(lCookie, { token: mint(sNow, W, -2), ...good })).body.result === 'CODE_EXPIRED');
  check('TC-QR-04 learner not on the class list → NOT_ON_CLASS_LIST', (await scan(xCookie, { token: liveToken, ...good })).body.result === 'NOT_ON_CLASS_LIST');
  check('TC-QR-10 room has no coordinates → ROOM_LOCATION_NOT_SET', (await scan(lCookie, { token: liveToken, ...good })).body.result === 'ROOM_LOCATION_NOT_SET');

  await admin.from('rooms').update({ latitude: ROOM.lat, longitude: ROOM.lng, geofence_radius_m: 10 }).eq('id', created.room);
  check('TC-QR-07 location denied → LOCATION_UNAVAILABLE', (await scan(lCookie, { token: mint(sNow, W) })).body.result === 'LOCATION_UNAVAILABLE');
  check('TC-QR-08 accuracy 80 m (max 30) → LOCATION_IMPRECISE', (await scan(lCookie, { token: mint(sNow, W), ...north(2), accuracy: 80 })).body.result === 'LOCATION_IMPRECISE');
  const far = await scan(lCookie, { token: mint(sNow, W), ...north(25), accuracy: 8 });
  check('TC-QR-09 25 m away (radius 10) → TOO_FAR', far.body.result === 'TOO_FAR' && far.body.distance === 25, JSON.stringify(far.body));

  // previous window is still accepted (15–30 s validity)
  const ok = await scan(lCookie, { token: mint(sNow, W, -1), ...good, deviceHash: 'e2e-device-1' });
  check('TC-QR-01 valid scan in range → OK, Present', ok.body.result === 'OK' && ok.body.status === 'present', JSON.stringify(ok.body));
  check('result screen data (Fig 38) has subject, section, teacher', !!ok.body.subject && !!ok.body.section && !!ok.body.teacher);
  check('TC-QR-05 second scan → ALREADY_RECORDED', (await scan(lCookie, { token: mint(sNow, W), ...good })).body.result === 'ALREADY_RECORDED');
  const rec = must(await admin.from('attendance_records').select('entry_method, scan_distance_m, scan_accuracy_m, device_hash').eq('session_id', sNow).eq('learner_id', learner.id).single(), 'record');
  check('scan stores method, distance, accuracy and device id', rec.entry_method === 'qr' && Math.round(Number(rec.scan_distance_m)) === 3 && Number(rec.scan_accuracy_m) === 8 && rec.device_hash === 'e2e-device-1', JSON.stringify(rec));

  const burst = await Promise.all(Array.from({ length: 10 }, () => scan(lCookie, { token: mint(sLate, W), ...good })));
  const oks = burst.filter((b) => b.body.result === 'OK');
  check('10 simultaneous scans → exactly 1 record, 9 ALREADY_RECORDED', oks.length === 1 && burst.filter((b) => b.body.result === 'ALREADY_RECORDED').length === 9,
    burst.map((b) => String(b.body.result)).join(','));
  check('TC-QR-11 scan at start + 12 min (grace 10) → Late', oks[0]?.body.status === 'late', JSON.stringify(oks[0]?.body));

  console.log('\nManual entry (TC-ATT-06, 07)');
  // The outsider is not enrolled; enroll them now so manual entry is allowed.
  must(await admin.from('enrollments').insert({ term_id: term.id, learner_id: outsider.id, section_id: created.section }).select('learner_id').single(), 'enroll outsider');
  const m0 = must(await admin.rpc('record_manual', { p_actor: teacher.id, p_session: sNow, p_learner: outsider.id, p_status: 'present', p_time_in: null, p_time_out: null, p_is_excused: false, p_engagement: 1, p_reason: '  ' } as never), 'rpc') as { result: string };
  check('TC-ATT-06 manual entry without a reason → rejected', m0.result === 'REASON_REQUIRED', m0.result);
  const m1 = must(await admin.rpc('record_manual', { p_actor: other.id, p_session: sNow, p_learner: outsider.id, p_status: 'present', p_time_in: null, p_time_out: null, p_is_excused: false, p_engagement: 1, p_reason: 'No phone' } as never), 'rpc') as { result: string };
  check("manual entry in another teacher's class → NOT_YOUR_CLASS", m1.result === 'NOT_YOUR_CLASS', m1.result);
  const leftAt = new Date(Date.now() - 60_000).toISOString();
  const m2 = must(await admin.rpc('record_manual', { p_actor: teacher.id, p_session: sNow, p_learner: outsider.id, p_status: 'early_dismissal', p_time_in: at(-2), p_time_out: leftAt, p_is_excused: true, p_engagement: 2, p_reason: 'Clinic, parent fetched' } as never), 'rpc') as { result: string };
  const ed = must(await admin.from('attendance_records').select('status, is_excused, time_out, entry_method, reason, recorded_by').eq('session_id', sNow).eq('learner_id', outsider.id).single(), 'ED record');
  check('TC-ATT-07 early dismissal stored with time-out and authorized flag', m2.result === 'OK' && ed.status === 'early_dismissal' && ed.is_excused && new Date(ed.time_out!).getTime() === new Date(leftAt).getTime() && ed.entry_method === 'manual' && ed.recorded_by === teacher.id, JSON.stringify(ed));

  console.log('\nClose (Sprint 2 version)');
  // sLate: learner present (late); outsider has no record → absent
  const c = must(await admin.rpc('close_session', { p_actor: teacher.id, p_session: sLate, p_cut_learners: [], p_auto: false }), 'rpc') as { result: string };
  const after = must(await admin.from('attendance_records').select('learner_id, status, time_out, engagement').eq('session_id', sLate), 'records after close');
  const lr = after.find((r) => r.learner_id === learner.id); const xr = after.find((r) => r.learner_id === outsider.id);
  check('close → learners without a record become Absent', c.result === 'OK' && xr?.status === 'absent' && xr.engagement === 0, JSON.stringify(xr));
  check('close → checked-in learners get a time-out and engagement 1', !!lr?.time_out && lr.engagement === 1, JSON.stringify(lr));
  check('scan after close → SESSION_NOT_OPEN', (await scan(lCookie, { token: mint(sLate, W), ...good })).body.result === 'SESSION_NOT_OPEN');
  check('QR endpoint after close → 409', (await qr(tCookie, sLate)).status === 409);
} catch (e) {
  failed++;
  console.error(`\n✗ Test aborted: ${e instanceof Error ? e.message : String(e)}`);
} finally {
  await cleanup();
  console.log(`\n${passed} passed, ${failed} failed. Test data removed.`);
  process.exit(failed ? 1 : 0);
}

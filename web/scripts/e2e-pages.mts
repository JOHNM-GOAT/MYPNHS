// Render smoke test for the Sprint 2 pages against the RUNNING app (catches server-component/runtime errors).
// Usage (from web/, with `npm run dev` running): node --env-file=.env.local scripts/e2e-pages.mts [baseUrl]
// Creates a temporary registrar, School Head, teacher and learner in section 11 – STEM A, loads each page, then deletes them.
import { createClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { randomInt } from 'node:crypto';

const BASE = process.argv[2] ?? 'http://localhost:3000';
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const domain = process.env.AUTH_EMAIL_DOMAIN!;
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });

let passed = 0; let failed = 0;
const users: string[] = [];
const extraRecords: string[] = [];
let restore: null | (() => Promise<void>) = null;
const pw = () => Array.from({ length: 14 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[randomInt(31)]).join('') + '7Q';

async function makeUser(username: string, role: string, headId: string, extra: Record<string, unknown>) {
  const password = pw();
  const email = `${username}@${domain}`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { roles: [role], must_change_password: false } });
  if (error || !data.user) throw new Error(`create ${username}: ${error?.message}`);
  users.push(data.user.id);
  const { data: r } = await admin.rpc('provision_profile', { p_actor: headId, p_user_id: data.user.id, p_username: username, p_full_name: `E2E ${username}`, p_roles: [role], ...extra });
  if ((r as { result?: string })?.result !== 'OK') throw new Error(`provision ${username}: ${JSON.stringify(r)}`);
  let jar: { name: string; value: string }[] = [];
  const sb = createServerClient(url, anonKey, { cookies: { getAll: () => jar, setAll: (c) => { jar = c.map(({ name, value }) => ({ name, value })); } } });
  const { error: e2 } = await sb.auth.signInWithPassword({ email, password });
  if (e2) throw new Error(`sign-in ${username}: ${e2.message}`);
  return { id: data.user.id, cookie: jar.map((c) => `${c.name}=${c.value}`).join('; ') };
}

async function page(name: string, path: string, cookie: string, expect: string[]) {
  const res = await fetch(`${BASE}${path}`, { headers: { Cookie: cookie }, redirect: 'manual' });
  const html = await res.text();
  const missing = expect.filter((t) => !html.includes(t));
  const broken = /Application error|Unhandled Runtime Error|Internal Server Error/.test(html);
  const ok = res.status === 200 && missing.length === 0 && !broken;
  if (ok) passed++; else failed++;
  console.log(`  ${ok ? '✓' : '✗'} ${name} (${path}) → ${res.status}${missing.length ? `, missing: ${missing.join(' | ')}` : ''}${broken ? ', error page' : ''}`);
}

async function expectStatus(name: string, path: string, cookie: string, status: number, contentType?: string, body?: string) {
  const res = await fetch(`${BASE}${path}`, { headers: { Cookie: cookie }, redirect: 'manual' });
  const text = await res.text();
  const ok = res.status === status && (!contentType || (res.headers.get('content-type') ?? '').includes(contentType)) && (!body || text.includes(body));
  if (ok) passed++; else failed++;
  console.log(`  ${ok ? '✓' : '✗'} ${name} (${path}) → ${res.status} ${res.headers.get('content-type') ?? ''}`);
}

try {
  const { data: head } = await admin.from('user_roles').select('user_id').eq('role', 'school_head').limit(1).single();
  const { data: term } = await admin.from('terms').select('id').eq('is_current', true).single();
  const { data: section } = await admin.from('sections').select('id, adviser_id').eq('name', '11 – STEM A').single();
  if (!head || !term || !section) throw new Error('Run seed-demo.mts and seed-schedule.mts first.');
  const stamp = Date.now().toString(36);

  // The demo teacher owns the demo sessions; this test teacher gets one of them for the duration of the test.
  const registrar = await makeUser(`e2e-r-${stamp}`, 'registrar', head.user_id, {});
  const schoolHead = await makeUser(`e2e-h-${stamp}`, 'school_head', head.user_id, {});
  const teacher = await makeUser(`e2e-pt-${stamp}`, 'teacher', head.user_id, { p_employee_id: `E2EP-${stamp}` });
  const learner = await makeUser(`e2e-pl-${stamp}`, 'learner', head.user_id, { p_lrn: `8${Date.now().toString().slice(-8)}${randomInt(100, 999)}`, p_first_name: 'Pia', p_last_name: 'E2E' });
  await admin.from('enrollments').insert({ term_id: term.id, learner_id: learner.id, section_id: section.id });

  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
  const { data: todays } = await admin.from('class_sessions')
    .select('id, teacher_id, status, schedule_entries(teaching_load_id)').eq('section_id', section.id).eq('session_date', today).order('starts_at');
  const target = (todays ?? []).at(-1);
  // RLS lets a teacher see learners only in sections they have a teaching load for, so borrow the load too.
  const loadId = (target?.schedule_entries as unknown as { teaching_load_id: string } | null)?.teaching_load_id;

  console.log('\nTeacher');
  await page('Today (no classes for a new teacher)', '/teacher', teacher.cookie, ['Today', 'No more classes today']);
  if (target) {
    // Temporarily hand the demo session to the test teacher, open it, render, then restore.
    await admin.from('class_sessions').update({ teacher_id: teacher.id }).eq('id', target.id);
    if (loadId) await admin.from('teaching_loads').update({ teacher_id: teacher.id }).eq('id', loadId);
    await admin.from('sections').update({ adviser_id: teacher.id }).eq('id', section.id); // advisory checks
    restore = async () => {
      await admin.from('sections').update({ adviser_id: section.adviser_id }).eq('id', section.id);
      await admin.from('class_sessions').update({ teacher_id: target.teacher_id, status: target.status, opened_at: null, opened_by: null }).eq('id', target.id);
      if (loadId) await admin.from('teaching_loads').update({ teacher_id: target.teacher_id }).eq('id', loadId);
    };
    await page('Session page (scheduled)', `/teacher/sessions/${target.id}`, teacher.cookie, ['Class list', 'Pia']);
    await admin.from('class_sessions').update({ status: 'open', opened_at: new Date().toISOString(), opened_by: teacher.id }).eq('id', target.id);
    await page('Today with an open class', '/teacher', teacher.cookie, ['SESSION OPEN', 'Show class QR']);
    await page('Session page (open: QR + roster + manual entry)', `/teacher/sessions/${target.id}`, teacher.cookie, ['SESSION OPEN', 'Checked in', 'Record manually', 'End session']);
    await page('Learner home lists the open class', '/learner', learner.cookie, ['Open now', 'is open now', 'Scan class QR']);
    const { data: rec } = await admin.from('attendance_records').insert({ session_id: target.id, learner_id: learner.id, status: 'late', time_in: new Date().toISOString(), entry_method: 'qr', recorded_by: learner.id, device_hash: 'same' }).select('id').single();
    if (rec) extraRecords.push(rec.id);
    await page('Session page shows the late record', `/teacher/sessions/${target.id}`, teacher.cookie, ['Late', 'QR scan']);
    await page('Learner home shows own status', '/learner', learner.cookie, ['Late']);
    await page('Learner attendance view (Fig 39)', '/learner/attendance', learner.cookie, ['My attendance', 'By subject', '1 late']);
    await page('Learner attendance, month tab', '/learner/attendance?range=month', learner.cookie, ['My attendance']);
    await page('Class records (Fig 35)', '/teacher/records', teacher.cookie, ['Class records', 'Open now']);
    await page('Advisory: summary, flags and excuse list', '/teacher/advisory', teacher.cookie, ['Advisory', 'Pia', 'Records you can excuse', 'Excuse late arrival']);
    await admin.from('class_sessions').update({ status: 'closed', closed_at: new Date().toISOString(), closed_by: teacher.id }).eq('id', target.id);
    await page('Closed session offers corrections', `/teacher/sessions/${target.id}`, teacher.cookie, ['Correct', 'Closed.']);
    await admin.from('class_sessions').update({ auto_closed: true, notices_confirmed: false }).eq('id', target.id);
    await page('Auto-closed session asks the teacher to confirm', `/teacher/sessions/${target.id}`, teacher.cookie, ['Closed automatically', 'Records are correct, confirm']);
    await page('Staff monitoring shows the pending auto-close and the flag', '/staff/attendance', schoolHead.cookie, ['Attendance monitoring', 'By section', 'Needs attention', 'Auto-closed']);
    await admin.from('class_sessions').update({ auto_closed: false, notices_confirmed: true }).eq('id', target.id);
  } else {
    console.log('  (no demo session today: run seed-schedule.mts --live for the session-page checks)');
  }

  console.log('\nLearner');
  await page('Scanner page', '/learner/scan', learner.cookie, ['Scan class QR', "Point at your teacher"]);
  await page('Scan result page (expired code → error screen renders)', '/scan?t=v1.00000000-0000-0000-0000-000000000000.1.AAAAAAAAAAAAAAAAAAAAAA', learner.cookie, ['myPNHS']);

  console.log('\nStaff (registrar)');
  await page('Rooms with location capture', '/staff/rooms', registrar.cookie, ['Use my current location', 'Room 201']);
  await page('School settings (read-only for registrar)', '/staff/settings', registrar.cookie, ['School settings', 'Only the School Head can change']);
  await page('Dashboard', '/staff', registrar.cookie, ['Dashboard']);
  await expectStatus('Registrar cannot open attendance monitoring (Table 5)', '/staff/attendance', registrar.cookie, 307);
  await expectStatus('Registrar cannot download the SF2 aid', `/staff/attendance/export?section=${section.id}&month=${today.slice(0, 7)}`, registrar.cookie, 403);

  console.log('\nStaff (School Head)');
  await page('Attendance monitoring', '/staff/attendance', schoolHead.cookie, ['Attendance monitoring', 'By section', 'SF2 aid']);
  await expectStatus('SF2-aid CSV download', `/staff/attendance/export?section=${section.id}&month=${today.slice(0, 7)}`, schoolHead.cookie, 200, 'text/csv', 'LRN,Last name,First name');
} catch (e) {
  failed++;
  console.error(`\n✗ Aborted: ${e instanceof Error ? e.message : String(e)}`);
} finally {
  if (restore) await restore();
  if (extraRecords.length) await admin.from('attendance_records').delete().in('id', extraRecords);
  for (const id of users) {
    await admin.from('enrollments').delete().eq('learner_id', id);
    await admin.auth.admin.deleteUser(id);
  }
  console.log(`\n${passed} passed, ${failed} failed. Temporary accounts removed.`);
  process.exit(failed ? 1 : 0);
}

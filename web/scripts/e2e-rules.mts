// Sprint 3 acceptance (Guide §16: TC-ATT-02…05, 08…12, TC-RULE-01…06, TC-SEC-06) against the database.
// Usage (from web/): node --env-file=.env.local scripts/e2e-rules.mts
// Creates throw-away accounts/section/sessions (all named "E2E …") and deletes them at the end, even on failure.
// Note: TC-ATT-10/12 run public.auto_close_stale_sessions(), which also closes/marks real stale sessions —
// exactly what the 5-minute cron job does anyway.
import { createClient } from '@supabase/supabase-js';
import { randomInt } from 'node:crypto';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const domain = process.env.AUTH_EMAIL_DOMAIN!;
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });

let passed = 0; let failed = 0;
function check(name: string, ok: boolean, detail = '') {
  if (ok) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${detail ? `  → ${detail}` : ''}`); }
}
function must<T>(r: { data: T; error: unknown }, step: string): NonNullable<T> {
  if (r.error || r.data == null) throw new Error(`${step}: ${JSON.stringify(r.error)}`);
  return r.data as NonNullable<T>;
}
const rpc = async (fn: string, args: Record<string, unknown>) =>
  must(await admin.rpc(fn as never, args as never), fn) as unknown as { result?: string };

const created = { users: [] as string[], learners: [] as string[], room: '', section: '', load: '', entries: [] as string[], sessions: [] as string[] };

async function makeUser(username: string, role: string, headId: string, extra: Record<string, unknown>) {
  const password = Array.from({ length: 14 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[randomInt(31)]).join('') + '7Q';
  const r = await admin.auth.admin.createUser({ email: `${username}@${domain}`, password, email_confirm: true, app_metadata: { roles: [role], must_change_password: false } });
  if (r.error || !r.data.user) throw new Error(`create ${username}: ${r.error?.message}`);
  created.users.push(r.data.user.id);
  const p = await rpc('provision_profile', { p_actor: headId, p_user_id: r.data.user.id, p_username: username, p_full_name: `E2E ${username}`, p_roles: [role], ...extra });
  if (p.result !== 'OK') throw new Error(`provision ${username}: ${p.result}`);
  return r.data.user.id;
}

async function cleanup() {
  if (created.learners.length) await admin.from('attendance_conversions').delete().in('learner_id', created.learners);
  if (created.sessions.length) await admin.from('attendance_records').delete().in('session_id', created.sessions);
  if (created.sessions.length) await admin.from('class_sessions').delete().in('id', created.sessions);
  if (created.entries.length) await admin.from('schedule_entries').delete().in('id', created.entries);
  if (created.load) await admin.from('teaching_loads').delete().eq('id', created.load);
  if (created.section) { await admin.from('enrollments').delete().eq('section_id', created.section); await admin.from('sections').delete().eq('id', created.section); }
  if (created.room) await admin.from('rooms').delete().eq('id', created.room);
  for (const id of created.users) await admin.auth.admin.deleteUser(id);
}

try {
  const settings = must(await admin.from('school_settings').select('auto_close_after_minutes, conversion_threshold').eq('id', 1).single(), 'settings');
  if (settings.conversion_threshold !== 3 || settings.auto_close_after_minutes !== 30) {
    throw new Error(`These cases assume conversion threshold 3 and auto-close 30 min (now ${settings.conversion_threshold} / ${settings.auto_close_after_minutes}).`);
  }
  const term = must(await admin.from('terms').select('id, school_year').eq('is_current', true).single(), 'current term');
  const head = must(await admin.from('user_roles').select('user_id').eq('role', 'school_head').limit(1).single(), 'school head');
  const schedule = must(await admin.from('schedules').select('id').eq('term_id', term.id).eq('status', 'published').single(), 'published schedule');
  const program = must(await admin.from('programs').select('id').eq('code', 'STEM').single(), 'program');
  const subjects = must(await admin.from('subjects').select('id, code, name').in('code', ['GCHEM1', 'ORALCOM']), 'subjects');
  const subjectA = subjects.find((s) => s.code === 'GCHEM1')!; const subjectB = subjects.find((s) => s.code === 'ORALCOM')!;
  const slots = must(await admin.from('time_slots').select('id, period_no').eq('term_id', term.id).eq('day_of_week', 1).order('period_no'), 'slots');

  const stamp = Date.now().toString(36);
  const teacher = await makeUser(`e2e-rt-${stamp}`, 'teacher', head.user_id, { p_employee_id: `E2ERT-${stamp}` });
  const adviser = await makeUser(`e2e-ra-${stamp}`, 'teacher', head.user_id, { p_employee_id: `E2ERA-${stamp}` });
  const lrn = () => `6${Date.now().toString().slice(-8)}${randomInt(100, 999)}`;
  const L: string[] = [];
  for (const n of ['Ana', 'Ben', 'Cy']) {
    const id = await makeUser(`e2e-r${n.toLowerCase()}-${stamp}`, 'learner', head.user_id, { p_lrn: lrn(), p_first_name: n, p_last_name: 'E2E' });
    L.push(id); created.learners.push(id);
  }
  const [L1, L2, L3] = L;

  created.room = must(await admin.from('rooms').insert({ name: `E2E Rules Room ${stamp}` }).select('id').single(), 'room').id;
  created.section = must(await admin.from('sections').insert({ school_year: term.school_year, grade_level: 11, program_id: program.id, name: `E2E Rules ${stamp}`, adviser_id: adviser, home_room_id: created.room }).select('id').single(), 'section').id;
  for (const id of L) must(await admin.from('enrollments').insert({ term_id: term.id, learner_id: id, section_id: created.section }).select('learner_id').single(), 'enroll');
  created.load = must(await admin.from('teaching_loads').insert({ term_id: term.id, section_id: created.section, subject_id: subjectA.id, teacher_id: teacher, meetings_per_week: 5 }).select('id').single(), 'load').id;
  for (const slot of slots) {
    created.entries.push(must(await admin.from('schedule_entries').insert({ schedule_id: schedule.id, teaching_load_id: created.load, time_slot_id: slot.id, room_id: created.room, teacher_id: teacher, section_id: created.section }).select('id').single(), 'entry').id);
  }

  // session helper: entry index = "period", explicit date and times, optional status
  const mk = async (period: number, date: string, startsAt: Date, endsAt: Date, status = 'scheduled', subjectId = subjectA.id) => {
    const s = must(await admin.from('class_sessions').insert({
      schedule_entry_id: created.entries[period], term_id: term.id, session_date: date, starts_at: startsAt.toISOString(), ends_at: endsAt.toISOString(),
      teacher_id: teacher, section_id: created.section, subject_id: subjectId, room_id: created.room, status,
      ...(status === 'open' ? { opened_at: startsAt.toISOString(), opened_by: teacher } : {}),
    }).select('id').single(), 'session');
    created.sessions.push(s.id); return s.id;
  };
  const rec = async (session: string, learner: string, status: string, timeIn?: Date, extra: Record<string, unknown> = {}) =>
    must(await admin.from('attendance_records').insert({
      session_id: session, learner_id: learner, status, time_in: timeIn?.toISOString() ?? null,
      entry_method: status === 'cut_class' ? 'manual' : 'qr', reason: status === 'cut_class' ? 'E2E cut' : null,
      engagement: status === 'cut_class' || status === 'absent' ? 0 : null, recorded_by: teacher, ...extra,
    }).select('id').single(), `record ${status}`).id;
  const min = (m: number) => new Date(Date.now() + m * 60_000);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());

  // ------------------------------------------------------------------ close flow
  console.log('\nClose flow (TC-ATT-02…05)');
  // earlier class today (Chemistry): L2 and L3 were present
  const early = await mk(0, today, min(-120), min(-60), 'closed', subjectB.id);
  await rec(early, L2, 'present', min(-118)); await rec(early, L3, 'present', min(-117));
  // the class being closed: started 50 min ago, ended 5 min ago; L1 scanned in
  const s1 = await mk(1, today, min(-50), min(-5), 'open');
  await rec(s1, L1, 'present', min(-48));
  const cuts = must(await admin.rpc('possible_cuts' as never, { p_session: s1 } as never), 'possible_cuts') as unknown as { learner_id: string; earlier_subject: string }[];
  check('TC-ATT-04 possible_cuts lists learners present earlier today, missing now', cuts.length === 2 && cuts.every((c) => [L2, L3].includes(c.learner_id)) && cuts[0].earlier_subject === subjectB.name, JSON.stringify(cuts));
  const c1 = await rpc('close_session', { p_actor: teacher, p_session: s1, p_cut_learners: [L2], p_auto: false });
  const after = must(await admin.from('attendance_records').select('learner_id, status, time_out, engagement, entry_method').eq('session_id', s1), 'records');
  const s1Row = must(await admin.from('class_sessions').select('ends_at').eq('id', s1).single(), 's1');
  const r1 = after.find((r) => r.learner_id === L1); const r2 = after.find((r) => r.learner_id === L2); const r3 = after.find((r) => r.learner_id === L3);
  check('TC-ATT-02 present learner gets time_out = min(close, end)', c1.result === 'OK' && new Date(r1!.time_out!).getTime() === new Date(s1Row.ends_at).getTime(), JSON.stringify(r1));
  check('TC-ATT-03 unrecorded learner → Absent, engagement 0, entry_method system', r3?.status === 'absent' && r3.engagement === 0 && r3.entry_method === 'system', JSON.stringify(r3));
  check('TC-ATT-05 confirmed cut → cut_class; unconfirmed → absent', r2?.status === 'cut_class' && r3?.status === 'absent', `${r2?.status} / ${r3?.status}`);

  // ------------------------------------------------------------------ engagement + corrections
  console.log('\nEngagement and corrections (TC-ATT-08, 09, TC-SEC-06)');
  const r1Id = must(await admin.from('attendance_records').select('id').eq('session_id', s1).eq('learner_id', L1).single(), 'r1').id;
  const r3Id = must(await admin.from('attendance_records').select('id').eq('session_id', s1).eq('learner_id', L3).single(), 'r3').id;
  const e0 = await rpc('set_engagement', { p_actor: teacher, p_record: r1Id, p_value: 0 });
  const e2 = await rpc('set_engagement', { p_actor: teacher, p_record: r3Id, p_value: 2 });
  check('TC-ATT-08 engagement 0 on Present / 2 on Absent → rejected', e0.result === 'INVALID_ENGAGEMENT' && e2.result === 'INVALID_ENGAGEMENT', `${e0.result} / ${e2.result}`);
  const a1 = await rpc('correct_attendance', { p_actor: adviser, p_record: r1Id, p_status: 'absent', p_is_excused: false, p_time_out: null, p_engagement: null, p_reason: 'test' });
  check('TC-ATT-09 adviser changes Present→Absent → ADVISER_CAN_ONLY_EXCUSE', a1.result === 'ADVISER_CAN_ONLY_EXCUSE', a1.result);
  const a0 = await rpc('correct_attendance', { p_actor: adviser, p_record: r3Id, p_status: 'excused', p_is_excused: false, p_time_out: null, p_engagement: null, p_reason: '  ' });
  check('correction without a reason → REASON_REQUIRED', a0.result === 'REASON_REQUIRED', a0.result);
  const a2 = await rpc('correct_attendance', { p_actor: adviser, p_record: r3Id, p_status: 'excused', p_is_excused: false, p_time_out: null, p_engagement: null, p_reason: 'Medical certificate' });
  const fixed = must(await admin.from('attendance_records').select('status, reason, recorded_by, entry_method').eq('id', r3Id).single(), 'r3 after');
  check('adviser excuses an absence → Excused, reason kept, marked manual', a2.result === 'OK' && fixed.status === 'excused' && fixed.reason === 'Medical certificate' && fixed.recorded_by === adviser && fixed.entry_method === 'manual', JSON.stringify(fixed));
  const audit = must(await admin.from('audit_log').select('actor_id, reason, old_data, new_data').eq('table_name', 'attendance_records').eq('record_id', r3Id).eq('action', 'UPDATE').order('id', { ascending: false }).limit(1), 'audit');
  const a = audit[0] as { actor_id: string; reason: string; old_data: { status: string }; new_data: { status: string } } | undefined;
  check('TC-SEC-06 correction writes audit row with actor, reason and old values', a?.actor_id === adviser && a.reason === 'Medical certificate' && a.old_data.status === 'absent' && a.new_data.status === 'excused', JSON.stringify(a));
  const t1 = await rpc('correct_attendance', { p_actor: teacher, p_record: r1Id, p_status: 'absent', p_is_excused: false, p_time_out: null, p_engagement: null, p_reason: 'Left before the class, confirmed' });
  check('subject teacher may change any status (Present→Absent)', t1.result === 'OK', t1.result);

  // ------------------------------------------------------------------ auto-close / not held
  console.log('\nAuto-close job (TC-ATT-10…12)');
  const s3 = await mk(2, today, min(-100), min(-31), 'open');
  await rec(s3, L1, 'present', min(-95));
  const s4 = await mk(3, today, min(-100), min(-31), 'scheduled');
  { const { error } = await admin.rpc('auto_close_stale_sessions' as never); if (error) throw new Error(`auto_close_stale_sessions: ${error.message}`); } // returns void
  const s3Row = must(await admin.from('class_sessions').select('status, auto_closed, notices_confirmed').eq('id', s3).single(), 's3');
  const s3Recs = must(await admin.from('attendance_records').select('learner_id, status').eq('session_id', s3), 's3 records');
  const s3Notifs = must(await admin.from('notifications').select('id').in('learner_id', L), 'notifications');
  check('TC-ATT-10 open session 31 min past end → closed, auto_closed, no SMS queued',
    s3Row.status === 'closed' && s3Row.auto_closed && !s3Row.notices_confirmed && s3Recs.filter((r) => r.status === 'absent').length === 2 && s3Notifs.length === 0, JSON.stringify(s3Row));
  const conf = await rpc('confirm_auto_closed', { p_actor: teacher, p_session: s3 });
  const conf2 = await rpc('confirm_auto_closed', { p_actor: teacher, p_session: s3 });
  const s3After = must(await admin.from('class_sessions').select('notices_confirmed').eq('id', s3).single(), 's3 after');
  check('TC-ATT-11 teacher confirms → notices confirmed (SMS queue arrives in Sprint 4)', conf.result === 'OK' && s3After.notices_confirmed && conf2.result === 'NOTHING_TO_CONFIRM', `${conf.result} / ${conf2.result}`);
  const s4Row = must(await admin.from('class_sessions').select('status').eq('id', s4).single(), 's4');
  const s4Recs = must(await admin.from('attendance_records').select('id').eq('session_id', s4), 's4 records');
  check('TC-ATT-12 never-opened session past end + 30 → not_held, no records', s4Row.status === 'not_held' && s4Recs.length === 0, `${s4Row.status} / ${s4Recs.length}`);

  // ------------------------------------------------------------------ weekly conversion
  console.log('\nWeekly 3-strike conversion (TC-RULE-01…06)');
  const W = '2027-03-01'; // a Monday; sessions are placed in that week (and the next) so they never mix with real data
  const at = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00+08:00`);
  const ses = async (period: number, date: string) => mk(period, date, at(date, `${String(7 + period).padStart(2, '0')}:00`), at(date, `${String(7 + period).padStart(2, '0')}:50`), 'closed');
  const conv = async (learner: string, week: string) =>
    must(await admin.from('attendance_conversions').select('id, seq, status, source_record_ids').eq('learner_id', learner).eq('week_start', week).order('created_at'), 'conversions');
  const recompute = async (learner: string, week: string) => { // returns void
    const { error } = await admin.rpc('recompute_weekly_conversions' as never, { p_learner: learner, p_week_start: week } as never);
    if (error) throw new Error(`recompute: ${error.message}`);
  };

  // L1: 2 lates + 1 cut
  const mon1 = await ses(0, '2027-03-01'); const mon2 = await ses(1, '2027-03-01'); const tue1 = await ses(0, '2027-03-02');
  const x1 = await rec(mon1, L1, 'late', at('2027-03-01', '07:15')); const x2 = await rec(mon2, L1, 'late', at('2027-03-01', '08:15')); const x3 = await rec(tue1, L1, 'cut_class');
  await recompute(L1, W);
  let c = await conv(L1, W);
  check('TC-RULE-01 2 lates + 1 cut in a week → 1 conversion (in time order)', c.length === 1 && c[0].status === 'active' && JSON.stringify(c[0].source_record_ids) === JSON.stringify([x1, x2, x3]), JSON.stringify(c));
  const wed1 = await ses(0, '2027-03-03'); const wed2 = await ses(1, '2027-03-03'); const thu1 = await ses(0, '2027-03-04');
  await rec(wed1, L1, 'late', at('2027-03-03', '07:20')); await rec(wed2, L1, 'cut_class'); await rec(thu1, L1, 'late', at('2027-03-04', '07:12'));
  await recompute(L1, W);
  c = await conv(L1, W);
  check('TC-RULE-02 6 strikes → 2 conversions', c.filter((x) => x.status === 'active').length === 2 && c.length === 2, JSON.stringify(c.map((x) => `${x.seq}:${x.status}`)));
  await recompute(L1, W); await recompute(L1, W);
  const c6 = await conv(L1, W);
  check('TC-RULE-06 re-running recompute twice → no duplicates', c6.length === 2 && c6.every((x) => x.status === 'active'), JSON.stringify(c6.map((x) => `${x.seq}:${x.status}`)));
  const view = must(await admin.from('v_weekly_learner_summary').select('strikes, late, cut').eq('learner_id', L1).eq('week_start', W).single(), 'view');
  check('weekly summary view counts 6 strikes (4 late, 2 cut)', view.strikes === 6 && view.late === 4 && view.cut === 2, JSON.stringify(view));

  // L2: 3 lates, one later excused by the adviser → conversion revoked
  const y1 = await rec(mon1, L2, 'late', at('2027-03-01', '07:15'));
  await rec(mon2, L2, 'late', at('2027-03-01', '08:15')); await rec(tue1, L2, 'late', at('2027-03-02', '07:15'));
  await recompute(L2, W);
  const before = await conv(L2, W);
  const ex = await rpc('correct_attendance', { p_actor: adviser, p_record: y1, p_status: 'late', p_is_excused: true, p_time_out: null, p_engagement: null, p_reason: 'Jeepney breakdown, parent letter' });
  const c3 = await conv(L2, W);
  check('TC-RULE-03 3 lates, one excused → conversion revoked, none active', before.length === 1 && ex.result === 'OK' && c3.length === 1 && c3[0].status === 'revoked', JSON.stringify(c3.map((x) => `${x.seq}:${x.status}`)));

  // L3: 2 lates + 1 excused late → nothing; and 2 strikes Fri + 1 strike next Mon → nothing (weekly reset)
  await rec(mon1, L3, 'late', at('2027-03-01', '07:15')); await rec(mon2, L3, 'late', at('2027-03-01', '08:15'));
  await rec(tue1, L3, 'late', at('2027-03-02', '07:15'), { is_excused: true, entry_method: 'manual', reason: 'Excused' });
  await recompute(L3, W);
  check('TC-RULE-05 excused late not counted (2 lates + 1 excused → 0 conversions)', (await conv(L3, W)).length === 0);
  const fri1 = await ses(0, '2027-03-12'); const fri2 = await ses(1, '2027-03-12'); const nextMon = await ses(0, '2027-03-15');
  await rec(fri1, L3, 'late', at('2027-03-12', '07:15')); await rec(fri2, L3, 'cut_class'); await rec(nextMon, L3, 'late', at('2027-03-15', '07:15'));
  await recompute(L3, '2027-03-08'); await recompute(L3, '2027-03-15');
  check('TC-RULE-04 2 strikes Fri + 1 strike next Mon → 0 conversions (weekly reset)',
    (await conv(L3, '2027-03-08')).length === 0 && (await conv(L3, '2027-03-15')).length === 0);
} catch (e) {
  failed++;
  console.error(`\n✗ Test aborted: ${e instanceof Error ? e.message : String(e)}`);
} finally {
  await cleanup();
  console.log(`\n${passed} passed, ${failed} failed. Test data removed.`);
  process.exit(failed ? 1 : 0);
}

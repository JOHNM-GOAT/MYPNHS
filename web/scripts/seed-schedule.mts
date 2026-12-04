// Sprint 2 sample schedule (Guide §17: "a controlled sample published schedule with sessions").
// Run seed-demo.mts first. Usage (from web/):
//   node --env-file=.env.local scripts/seed-schedule.mts          → schedule + sessions for the next 2 weeks
//   node --env-file=.env.local scripts/seed-schedule.mts --live   → also (re)creates a class that starts NOW
//
// Section 11 – STEM A, teacher T-2019-0147, Room 201. Default bell grid (Guide D-11), Mon–Fri:
//   7:30 Gen. Chemistry 1 · 9:45 Oral Communication · 1:00 Gen. Mathematics · 2:15 Homeroom (live demo)
// Safe to re-run: existing rows are kept. --live resets ONLY today's "Homeroom (live demo)" class.
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) { console.error('Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY'); process.exit(1); }
const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
const LIVE = process.argv.includes('--live');

function fail(step: string, err: unknown): never {
  console.error(`✗ ${step}: ${err instanceof Error ? err.message : JSON.stringify(err)}`);
  process.exit(1);
}
const manilaToday = (d = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const manilaAt = (date: string, hhmm: string) => new Date(`${date}T${hhmm.slice(0, 5)}:00+08:00`).toISOString();
const isoDow = (date: string) => { const d = new Date(`${date}T00:00:00Z`).getUTCDay(); return d === 0 ? 7 : d; };
const addDays = (date: string, n: number) => { const d = new Date(`${date}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

// ---- what seed-demo created --------------------------------------------------
const { data: term } = await admin.from('terms').select('id').eq('is_current', true).maybeSingle();
const { data: teacherProfile } = await admin.from('profiles').select('id').eq('username', 't-2019-0147').maybeSingle();
const { data: head } = await admin.from('user_roles').select('user_id').eq('role', 'school_head').limit(1).maybeSingle();
const { data: section } = await admin.from('sections').select('id, program_id, home_room_id').eq('name', '11 – STEM A').maybeSingle();
if (!term || !teacherProfile || !head || !section?.home_room_id) fail('prerequisites', 'Run scripts/seed-demo.mts first.');
const teacherId = teacherProfile.id;

// ---- subjects ------------------------------------------------------------------
const SUBJECTS = [
  { code: 'GCHEM1', name: 'Gen. Chemistry 1', program_id: section.program_id },
  { code: 'ORALCOM', name: 'Oral Communication', program_id: null },
  { code: 'GENMATH', name: 'Gen. Mathematics', program_id: null },
  { code: 'HR-DEMO', name: 'Homeroom (live demo)', program_id: null },
];
const { data: subjects, error: subErr } = await admin.from('subjects')
  .upsert(SUBJECTS.map((s) => ({ ...s, grade_level: 11 })), { onConflict: 'code' }).select('id, code');
if (subErr) fail('subjects', subErr);
const subjectId = (code: string) => subjects!.find((s) => s.code === code)!.id;

// teacher qualifications (used by scheduling in Sprint 5)
await admin.from('teacher_qualifications').upsert(
  subjects!.map((s) => ({ teacher_id: teacherId, subject_id: s.id })), { onConflict: 'teacher_id,subject_id', ignoreDuplicates: true });

// ---- teaching loads (D-13: loading is input) -------------------------------------
const { data: loads, error: loadErr } = await admin.from('teaching_loads').upsert(
  SUBJECTS.map((s) => ({ term_id: term.id, section_id: section.id, subject_id: subjectId(s.code), teacher_id: teacherId, meetings_per_week: 5 })),
  { onConflict: 'term_id,section_id,subject_id' },
).select('id, subject_id');
if (loadErr) fail('teaching loads', loadErr);
const loadId = (code: string) => loads!.find((l) => l.subject_id === subjectId(code))!.id;

// ---- default bell grid (Guide D-11), Mon–Fri -----------------------------------
const GRID: { period: number; start: string; end: string; kind: string; subject?: string }[] = [
  { period: 1, start: '07:30', end: '08:30', kind: 'class', subject: 'GCHEM1' },
  { period: 2, start: '08:30', end: '09:30', kind: 'class' },
  { period: 3, start: '09:30', end: '09:45', kind: 'break' },
  { period: 4, start: '09:45', end: '10:45', kind: 'class', subject: 'ORALCOM' },
  { period: 5, start: '10:45', end: '11:45', kind: 'class' },
  { period: 6, start: '11:45', end: '13:00', kind: 'lunch' },
  { period: 7, start: '13:00', end: '14:00', kind: 'class', subject: 'GENMATH' },
  { period: 8, start: '14:00', end: '14:15', kind: 'break' },
  { period: 9, start: '14:15', end: '15:00', kind: 'class', subject: 'HR-DEMO' },
  { period: 10, start: '15:00', end: '17:00', kind: 'special_program' },
];
const slotRows = [1, 2, 3, 4, 5].flatMap((day) =>
  GRID.map((g) => ({ term_id: term.id, day_of_week: day, period_no: g.period, start_time: g.start, end_time: g.end, kind: g.kind })));
const { data: slots, error: slotErr } = await admin.from('time_slots')
  .upsert(slotRows, { onConflict: 'term_id,day_of_week,period_no' }).select('id, day_of_week, period_no, start_time, end_time');
if (slotErr) fail('time slots', slotErr);

// ---- published schedule v1 -------------------------------------------------------
let { data: schedule } = await admin.from('schedules').select('id').eq('term_id', term.id).eq('status', 'published').maybeSingle();
if (!schedule) {
  const { data, error } = await admin.from('schedules').insert({
    term_id: term.id, version: 1, status: 'published', created_by: head.user_id,
    submitted_by: head.user_id, submitted_at: new Date().toISOString(),
    approved_by: head.user_id, approved_at: new Date().toISOString(),
  }).select('id').single();
  if (error) fail('schedule', error);
  schedule = data;
}

// ---- schedule entries ----------------------------------------------------------
const { data: existingEntries } = await admin.from('schedule_entries').select('id, teaching_load_id, time_slot_id').eq('schedule_id', schedule.id);
const wanted = slots!.flatMap((slot) => {
  const g = GRID.find((x) => x.period === slot.period_no);
  return g?.subject ? [{ schedule_id: schedule!.id, teaching_load_id: loadId(g.subject), time_slot_id: slot.id, room_id: section.home_room_id! }] : [];
});
const missing = wanted.filter((w) => !(existingEntries ?? []).some((e) => e.teaching_load_id === w.teaching_load_id && e.time_slot_id === w.time_slot_id));
if (missing.length) {
  // teacher_id/section_id are filled by the schedule_entries_fill trigger; send placeholders to satisfy the API types.
  const { error } = await admin.from('schedule_entries').insert(missing.map((m) => ({ ...m, teacher_id: teacherId, section_id: section.id })));
  if (error) fail('schedule entries', error);
}
const { data: entries } = await admin.from('schedule_entries')
  .select('id, teaching_load_id, room_id, time_slot_id, time_slots(day_of_week, start_time, end_time), teaching_loads(subject_id)')
  .eq('schedule_id', schedule.id);

// ---- class sessions: today + next 13 days (weekdays) -------------------------------
const today = manilaToday();
const sessionRows: Record<string, unknown>[] = [];
for (let i = 0; i < 14; i++) {
  const date = addDays(today, i);
  const dow = isoDow(date);
  if (dow > 5) continue;
  for (const e of entries ?? []) {
    const ts = e.time_slots as unknown as { day_of_week: number; start_time: string; end_time: string };
    if (ts.day_of_week !== dow) continue;
    sessionRows.push({
      schedule_entry_id: e.id, term_id: term.id, session_date: date,
      starts_at: manilaAt(date, ts.start_time), ends_at: manilaAt(date, ts.end_time),
      teacher_id: teacherId, section_id: section.id,
      subject_id: (e.teaching_loads as unknown as { subject_id: string }).subject_id, room_id: e.room_id,
    });
  }
}
if (sessionRows.length) {
  const { error } = await admin.from('class_sessions').upsert(sessionRows, { onConflict: 'schedule_entry_id,session_date', ignoreDuplicates: true });
  if (error) fail('class sessions', error);
}
console.log(`✓ Published schedule for 11 – STEM A with ${(entries ?? []).length} weekly entries; ${sessionRows.length} class sessions from ${today} (weekdays, 2 weeks).`);

// ---- --live: a Homeroom class that starts now (for testing at any hour) ------------
if (LIVE) {
  const dow = Math.min(isoDow(today), 5); // weekends reuse Friday's entry
  const hrEntry = (entries ?? []).find((e) =>
    (e.teaching_loads as unknown as { subject_id: string }).subject_id === subjectId('HR-DEMO') &&
    (e.time_slots as unknown as { day_of_week: number }).day_of_week === dow);
  if (!hrEntry) fail('live demo', 'Homeroom entry not found');
  const now = Date.now();
  const startsAt = new Date(Math.floor(now / 60_000) * 60_000 - 2 * 60_000).toISOString();
  // Ends within the Manila day (a class never spans midnight; times are entered as HH:MM of the class day).
  const endsAt = new Date(Math.min(Math.floor(now / 60_000) * 60_000 + 58 * 60_000, Date.parse(`${today}T23:59:00+08:00`))).toISOString();

  const { data: old } = await admin.from('class_sessions').select('id').eq('schedule_entry_id', hrEntry.id).eq('session_date', today).maybeSingle();
  if (old) {
    const { error: delErr } = await admin.from('attendance_records').delete().eq('session_id', old.id);
    if (delErr) fail('reset live demo records', delErr);
    const { error } = await admin.from('class_sessions').update({
      starts_at: startsAt, ends_at: endsAt, status: 'scheduled', opened_at: null, opened_by: null,
      closed_at: null, closed_by: null, auto_closed: false, notices_confirmed: true,
    }).eq('id', old.id);
    if (error) fail('reset live demo session', error);
    // Deleted records may have been part of a weekly conversion (Sprint 3): recompute this week for the section.
    const monday = (() => { const d = new Date(`${today}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - (isoDow(today) - 1)); return d.toISOString().slice(0, 10); })();
    const { data: enrolled } = await admin.from('enrollments').select('learner_id').eq('section_id', section.id).eq('term_id', term.id);
    for (const e of enrolled ?? []) await admin.rpc('recompute_weekly_conversions', { p_learner: e.learner_id, p_week_start: monday });
  } else {
    const { error } = await admin.from('class_sessions').insert({
      schedule_entry_id: hrEntry.id, term_id: term.id, session_date: today, starts_at: startsAt, ends_at: endsAt,
      teacher_id: teacherId, section_id: section.id, subject_id: subjectId('HR-DEMO'), room_id: hrEntry.room_id,
    });
    if (error) fail('create live demo session', error);
  }
  const t = (iso: string) => new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
  console.log(`✓ Live demo: "Homeroom (live demo)" today ${t(startsAt)}–${t(endsAt)} (Manila). Sign in as T-2019-0147 and open it.`);
}

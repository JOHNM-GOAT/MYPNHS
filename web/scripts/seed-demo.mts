// Demo data for testing the foundation (Sprint 1). Safe to re-run: existing rows/accounts are kept.
// Usage (from web/): node --env-file=.env.local scripts/seed-demo.mts
//
// Creates: School Head (T-0001), teacher (T-2019-0147), learner (LRN 100000000001),
// the current term, Room 201 and section "11 – STEM A" (teacher = adviser, learner enrolled).
// Temporary passwords are printed ONCE; every account must change its password at first sign-in.
import { createClient } from '@supabase/supabase-js';
import { randomInt } from 'node:crypto';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
const domain = process.env.AUTH_EMAIL_DOMAIN;
if (!url || !secret || !domain) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY / AUTH_EMAIL_DOMAIN in .env.local');
  process.exit(1);
}
const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
function tempPassword(): string {
  for (;;) {
    let s = '';
    for (let i = 0; i < 10; i++) s += ALPHABET[randomInt(ALPHABET.length)];
    if (/\d/.test(s) && /[A-Za-z]/.test(s)) return s;
  }
}

function fail(step: string, err: unknown): never {
  console.error(`✗ ${step}: ${err instanceof Error ? err.message : JSON.stringify(err)}`);
  process.exit(1);
}

const printed: { role: string; loginId: string; password: string | null; name: string }[] = [];

async function profileId(username: string): Promise<string | null> {
  const { data, error } = await admin.from('profiles').select('id').eq('username', username).maybeSingle();
  if (error) fail(`look up ${username}`, error);
  return data?.id ?? null;
}

async function createAuthUser(username: string, roles: string[]) {
  const password = tempPassword();
  const { data, error } = await admin.auth.admin.createUser({
    email: `${username}@${domain}`,
    password,
    email_confirm: true,
    app_metadata: { roles, must_change_password: true },
  });
  if (error || !data.user) fail(`create login ${username}`, error);
  return { id: data.user.id, password };
}

// ---- 1. School Head -------------------------------------------------------
let headId = await profileId('t-0001');
if (!headId) {
  const { data: heads } = await admin.from('user_roles').select('user_id').eq('role', 'school_head').limit(1);
  if (heads && heads.length > 0) {
    headId = heads[0].user_id;
    console.log('• A School Head already exists; using it to create the other accounts.');
  } else {
    const u = await createAuthUser('t-0001', ['school_head']);
    const { data, error } = await admin.rpc('bootstrap_school_head', { p_user_id: u.id, p_username: 't-0001', p_full_name: 'Demo School Head' });
    if (error || (data as { result?: string })?.result !== 'OK') {
      await admin.auth.admin.deleteUser(u.id);
      fail('bootstrap School Head', error ?? data);
    }
    headId = u.id;
    printed.push({ role: 'School Head', loginId: 'T-0001', password: u.password, name: 'Demo School Head' });
  }
} else {
  printed.push({ role: 'School Head', loginId: 'T-0001', password: null, name: 'Demo School Head' });
}

// ---- 2. Teacher and learner accounts (same RPC the Users page uses) --------
async function provision(opts: {
  role: 'teacher' | 'learner'; username: string; loginId: string; fullName: string;
  extra: Record<string, unknown>;
}): Promise<string> {
  const existing = await profileId(opts.username);
  if (existing) {
    printed.push({ role: opts.role === 'teacher' ? 'Teacher' : 'Learner', loginId: opts.loginId, password: null, name: opts.fullName });
    return existing;
  }
  const u = await createAuthUser(opts.username, [opts.role]);
  const { data, error } = await admin.rpc('provision_profile', {
    p_actor: headId, p_user_id: u.id, p_username: opts.username, p_full_name: opts.fullName,
    p_roles: [opts.role], ...opts.extra,
  });
  if (error || (data as { result?: string })?.result !== 'OK') {
    await admin.auth.admin.deleteUser(u.id);
    fail(`create ${opts.role} ${opts.loginId}`, error ?? data);
  }
  printed.push({ role: opts.role === 'teacher' ? 'Teacher' : 'Learner', loginId: opts.loginId, password: u.password, name: opts.fullName });
  return u.id;
}

const teacherId = await provision({
  role: 'teacher', username: 't-2019-0147', loginId: 'T-2019-0147', fullName: 'Maria L. Santos',
  extra: { p_employee_id: 'T-2019-0147', p_position: 'Teacher III', p_specialization: 'Chemistry' },
});
const learnerId = await provision({
  role: 'learner', username: '100000000001', loginId: '100000000001', fullName: 'Juan P. Dela Cruz',
  extra: { p_lrn: '100000000001', p_first_name: 'Juan', p_last_name: 'Dela Cruz' },
});

// ---- 3. Reference data so the pages show something --------------------------
const SY = '2026-2027';
let { data: term } = await admin.from('terms').select('id').eq('is_current', true).maybeSingle();
if (!term) {
  const { data, error } = await admin.from('terms')
    .upsert({ school_year: SY, semester: 2, start_date: '2026-11-16', end_date: '2027-04-02', is_current: true }, { onConflict: 'school_year,semester' })
    .select('id').single();
  if (error) fail('create current term', error);
  term = data;
}

const { data: room, error: roomErr } = await admin.from('rooms')
  .upsert({ name: 'Room 201', room_type: 'classroom' }, { onConflict: 'name' }).select('id').single();
if (roomErr) fail('create Room 201', roomErr);

const { data: stem, error: stemErr } = await admin.from('programs').select('id').eq('code', 'STEM').single();
if (stemErr) fail('find STEM program (run the seed first)', stemErr);

const { data: section, error: secErr } = await admin.from('sections')
  .upsert(
    { school_year: SY, grade_level: 11, program_id: stem.id, name: '11 – STEM A', adviser_id: teacherId, home_room_id: room.id },
    { onConflict: 'school_year,name' },
  )
  .select('id').single();
if (secErr) fail('create section 11 – STEM A', secErr);

const { error: enrErr } = await admin.from('enrollments')
  .upsert({ term_id: term!.id, learner_id: learnerId, section_id: section.id }, { onConflict: 'term_id,learner_id' });
if (enrErr) fail('enroll learner', enrErr);

// ---- 4. Report ------------------------------------------------------------
console.log('\nDemo data ready: current term S.Y. 2026–2027 (2nd sem), Room 201, section 11 – STEM A.\n');
for (const p of printed) {
  console.log(`${p.role.padEnd(12)} ${p.name}`);
  console.log(`  Login ID:           ${p.loginId}`);
  console.log(`  Temporary password: ${p.password ?? '(account already existed – password unchanged)'}`);
}
console.log('\nEach account must set its own password at first sign-in.');

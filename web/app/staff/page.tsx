import Link from 'next/link';
import { requireRole } from '@/lib/auth/require-user';
import { STAFF_ROLES } from '@/lib/auth/roles';
import { createClient } from '@/lib/supabase/server';

const SEMESTER = { 1: '1st Semester', 2: '2nd Semester' } as const;

export default async function StaffDashboard() {
  const user = await requireRole(STAFF_ROLES);
  const isAdmin = user.roles.includes('school_head') || user.roles.includes('registrar');
  const supabase = await createClient();
  const count = (table: 'learners' | 'teachers' | 'sections' | 'programs' | 'rooms' | 'guardians') =>
    supabase.from(table).select('*', { count: 'exact', head: true });

  const [learners, teachers, sections, programs, rooms, guardians, term] = await Promise.all([
    count('learners'), count('teachers'), count('sections'), count('programs'), count('rooms'), count('guardians'),
    supabase.from('terms').select('school_year, semester').eq('is_current', true).maybeSingle(),
  ]);
  const n = {
    learners: learners.count ?? 0, teachers: teachers.count ?? 0, sections: sections.count ?? 0,
    programs: programs.count ?? 0, rooms: rooms.count ?? 0, guardians: guardians.count ?? 0,
  };
  const current = term.data;
  const termLabel = current
    ? `S.Y. ${current.school_year.replace('-', '–')}, ${SEMESTER[current.semester as 1 | 2]}`
    : 'No current term set';

  // Setup checklist, in the order the registrar should do it.
  const steps = [
    { label: 'Programs (strands)', done: n.programs > 0, detail: `${n.programs} added`, href: '/staff/programs' },
    { label: 'Current term', done: !!current, detail: current ? termLabel : 'Not set yet', href: '/staff/terms' },
    { label: 'Rooms', done: n.rooms > 0, detail: `${n.rooms} added`, href: '/staff/rooms' },
    { label: 'Teacher accounts', done: n.teachers > 0, detail: `${n.teachers} added`, href: '/staff/users' },
    { label: 'Sections and advisers', done: n.sections > 0, detail: `${n.sections} added`, href: '/staff/sections' },
    { label: 'Learner accounts (CSV import)', done: n.learners > 0, detail: `${n.learners} added`, href: '/staff/users/import' },
    { label: 'Guardian contacts', done: n.guardians > 0, detail: `${n.guardians} added`, href: '/staff/guardians' },
  ];
  const next = steps.find((s) => !s.done);
  const doneCount = steps.filter((s) => s.done).length;

  const stats = [
    { label: 'Learners', value: n.learners, note: 'with accounts' },
    { label: 'Teachers', value: n.teachers, note: 'with accounts' },
    { label: 'Sections', value: n.sections, note: current ? 'this school year' : 'all school years' },
  ];

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="page-eyebrow">Senior High School · {termLabel}</p>
          <h1 className="page-title">Dashboard</h1>
        </div>
        {isAdmin && (
          <div className="flex flex-wrap gap-3">
            <Link href="/staff/users/import" className="btn border border-line bg-white text-ink hover:bg-lavender">Import from LIS (CSV)</Link>
            <Link href="/staff/users" className="btn bg-brand text-white hover:bg-brand-600">Create account</Link>
          </div>
        )}
      </header>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="card">
            <p className="text-sm text-muted">{s.label}</p>
            <p className="mt-2 text-4xl font-bold tracking-tight">{s.value.toLocaleString()}</p>
            <p className="mt-1 text-sm text-muted">{s.note}</p>
          </div>
        ))}
        <div className="rounded-2xl border border-accent/60 bg-accent-soft p-6">
          <p className="text-sm text-[#6b5310]">{next ? 'Next setup step' : 'Setup'}</p>
          <p className="mt-2 text-2xl font-bold leading-tight text-[#3d2f06]">{next ? next.label : 'All set for Sprint 1'}</p>
          {next && isAdmin && (
            <Link href={next.href} className="mt-3 inline-block text-sm font-semibold text-[#3d2f06] underline underline-offset-2">
              Open →
            </Link>
          )}
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-[3fr_2fr]">
        <div className="card">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-xl font-bold">Getting the school set up</h2>
            <p className="text-sm text-muted">{doneCount} of {steps.length} done</p>
          </div>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-lavender">
            <div className="h-full rounded-full bg-brand" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
          </div>
          <ul className="mt-5 divide-y divide-line">
            {steps.map((s) => (
              <li key={s.label} className="flex items-center gap-3 py-3">
                <span className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold ${s.done ? 'bg-green-100 text-green-700' : 'bg-lavender text-muted'}`}>
                  {s.done ? '✓' : '·'}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{s.label}</p>
                  <p className="text-sm text-muted">{s.detail}</p>
                </div>
                {isAdmin && (
                  <Link href={s.href} className="text-sm font-semibold text-brand underline underline-offset-2">
                    {s.done ? 'Manage' : 'Set up'}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </div>

        <div className="card">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-xl font-bold">Coming next</h2>
            <span className="badge bg-lavender text-brand">Later sprints</span>
          </div>
          <ul className="mt-4 space-y-3">
            {[
              ['QR attendance per subject', 'Teachers open a session; learners scan a code that refreshes every 15 s.'],
              ['Attendance monitoring', 'Attendance by section, flagged learners, and the 3-strike weekly rule.'],
              ['Parent notifications', 'SMS for absences, lates, cutting and early dismissal.'],
              ['Class scheduling (CP-SAT)', 'Auto-generated drafts, reviewed and approved by the School Head.'],
            ].map(([title, body]) => (
              <li key={title} className="rounded-xl bg-lavender/60 p-4">
                <p className="font-semibold">{title}</p>
                <p className="text-sm text-muted">{body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}

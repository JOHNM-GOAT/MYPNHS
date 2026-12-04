import Link from 'next/link';
import { requireRole } from '@/lib/auth/require-user';
import { createClient } from '@/lib/supabase/server';
import { STATUS_LABELS, type AttendanceStatus } from '@/lib/attendance/messages';
import { isStrike } from '@/lib/attendance/flags';
import { addDays, fmtWeek, manilaToday, weekStart } from '@/lib/time/manila';

type Rec = { session_id: string; status: AttendanceStatus; is_excused: boolean };
type Ses = { id: string; session_date: string; starts_at: string; subjects: { name: string } | null };

const ATTENDED: AttendanceStatus[] = ['present', 'late', 'early_dismissal'];
const weekday = (d: string) => new Intl.DateTimeFormat('en-PH', { timeZone: 'UTC', weekday: 'short' }).format(new Date(`${d}T00:00:00Z`));

/** Fig 39: the learner's own attendance, this week or this month, overall and by subject. */
export default async function LearnerAttendance({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const user = await requireRole(['learner']);
  const range = (await searchParams).range === 'month' ? 'month' : 'week';
  const today = manilaToday();
  const from = range === 'week' ? weekStart(today) : `${today.slice(0, 7)}-01`;
  const to = range === 'week' ? addDays(from, 7) : addDays(`${today.slice(0, 7)}-01`, 31).slice(0, 7) + '-01';
  const monthName = new Intl.DateTimeFormat('en-PH', { timeZone: 'UTC', month: 'long' }).format(new Date(`${today.slice(0, 7)}-01T00:00:00Z`)); // the month tab is always this month

  const supabase = await createClient();
  const { data: recRows } = await supabase.from('attendance_records')
    .select('session_id, status, is_excused, class_sessions!inner(id, session_date, starts_at, subjects(name))')
    .eq('learner_id', user.id).gte('class_sessions.session_date', from).lt('class_sessions.session_date', to);
  const rows = (recRows ?? []) as unknown as (Rec & { class_sessions: Ses })[];
  const { data: conv } = await supabase.from('attendance_conversions').select('week_start, seq')
    .eq('learner_id', user.id).eq('status', 'active').gte('week_start', range === 'week' ? from : addDays(from, -6)).lt('week_start', to);

  const total = rows.length;
  const attended = rows.filter((r) => ATTENDED.includes(r.status)).length;
  const late = rows.filter((r) => r.status === 'late').length;
  const absent = rows.filter((r) => r.status === 'absent' || r.status === 'cut_class').length;
  const pct = total ? Math.round((attended / total) * 100) : null;
  const strikes = rows.filter(isStrike).length;

  const subjects = new Map<string, (Rec & { class_sessions: Ses })[]>();
  for (const r of rows) {
    const name = r.class_sessions.subjects?.name ?? 'Class';
    subjects.set(name, [...(subjects.get(name) ?? []), r]);
  }
  const note = (list: (Rec & { class_sessions: Ses })[]) => {
    const odd = list.filter((r) => r.status !== 'present').sort((a, b) => a.class_sessions.starts_at.localeCompare(b.class_sessions.starts_at));
    if (odd.length === 0) return 'All on time';
    return odd.map((r) => `${STATUS_LABELS[r.status].toLowerCase()}${r.is_excused ? ' (excused)' : ''} on ${weekday(r.class_sessions.session_date)}`).join(', ');
  };

  const tab = (value: 'week' | 'month', label: string) => (
    <Link href={`/learner/attendance?range=${value}`} aria-current={range === value ? 'page' : undefined}
      className={`flex min-h-11 flex-1 items-center justify-center rounded-xl text-sm font-semibold transition-colors ${range === value ? 'bg-white text-brand shadow-sm' : 'text-muted hover:text-ink'}`}>
      {label}
    </Link>
  );

  return (
    <div className="space-y-4 lg:grid lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start lg:gap-6 lg:space-y-0">
      <div className="space-y-4 lg:sticky lg:top-6">
        <section className="card space-y-4 p-4">
          <h1 className="px-1 text-xl font-bold">My attendance</h1>
          <div className="flex gap-1 rounded-2xl bg-lavender p-1">{tab('week', 'This week')}{tab('month', monthName)}</div>
        </section>
        <section className="flex items-center justify-between gap-4 rounded-3xl bg-brand-900 p-6 text-white">
          <div>
            <p className="text-sm text-white/70">{range === 'week' ? fmtWeek(from) : `${monthName} ${from.slice(0, 4)}`}</p>
            <p className="text-4xl font-bold">{pct == null ? '—' : `${pct}%`}</p>
            <p className="text-sm text-white/75">of class meetings attended</p>
          </div>
          <div className="space-y-2 text-sm font-semibold">
            <p className="rounded-full bg-white/12 px-3 py-1">{`${late} late`}</p>
            <p className="rounded-full bg-white/12 px-3 py-1">{`${absent} absent`}</p>
          </div>
        </section>
        {(conv ?? []).length > 0 ? (
          <p className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <b>{conv!.length} converted absence{conv!.length > 1 ? 's' : ''}.</b> Three unexcused lates or cut classes in one week count as one absence.
          </p>
        ) : range === 'week' && strikes > 0 ? (
          <p className="rounded-2xl bg-accent-soft p-4 text-sm text-[#3d2f06]">
            {strikes} unexcused late{strikes > 1 ? 's or cuts' : ' or cut'} this week. Three in one week count as one absence.
          </p>
        ) : null}
      </div>

      <section className="card space-y-1 p-4 lg:p-6">
        <h2 className="px-1 pb-2 text-lg font-bold">By subject</h2>
        {subjects.size === 0 && <p className="px-1 text-sm text-muted">No recorded classes yet {range === 'week' ? 'this week' : 'this month'}.</p>}
        <ul className="divide-y divide-line">
          {[...subjects.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([name, list]) => {
            const ok = list.filter((r) => ATTENDED.includes(r.status)).length;
            return (
              <li key={name} className="space-y-2 px-1 py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="font-semibold">{name}</p>
                  <p className="font-bold tabular-nums">{ok} / {list.length}</p>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-lavender">
                  <div className="h-full rounded-full bg-brand" style={{ width: `${(ok / list.length) * 100}%` }} />
                </div>
                <p className="text-sm text-muted">{note(list)}</p>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

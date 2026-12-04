import Link from 'next/link';
import { requireRole } from '@/lib/auth/require-user';
import { createClient } from '@/lib/supabase/server';
import { TimeBlock } from '@/components/time-block';
import { WeekNav } from '@/components/week-nav';
import { SESSION_SELECT, type SessionRow } from '@/lib/attendance/sessions';
import { addDays, fmtDate, parseWeek } from '@/lib/time/manila';

const STATUS_CHIP: Record<SessionRow['status'], { label: string; cls: string }> = {
  scheduled: { label: 'Scheduled', cls: 'bg-lavender text-muted' },
  open: { label: 'Open now', cls: 'bg-green-100 text-green-800' },
  closed: { label: 'Closed', cls: 'bg-lavender text-ink' },
  not_held: { label: 'Not held', cls: 'bg-red-50 text-red-700' },
  cancelled: { label: 'Cancelled', cls: 'bg-lavender text-muted' },
};

/** Fig 35: the teacher's class records by week. Open a class to see its list and correct records. */
export default async function TeacherRecords({ searchParams }: { searchParams: Promise<{ week?: string | string[] }> }) {
  const user = await requireRole(['teacher']);
  const week = parseWeek((await searchParams).week);
  const supabase = await createClient();
  const { data } = await supabase.from('class_sessions').select(SESSION_SELECT)
    .eq('teacher_id', user.id).gte('session_date', week).lt('session_date', addDays(week, 7))
    .order('starts_at');
  const sessions = (data ?? []) as unknown as SessionRow[];
  const ids = sessions.map((s) => s.id);
  const { data: recs } = ids.length
    ? await supabase.from('attendance_records').select('session_id, status').in('session_id', ids)
    : { data: [] as { session_id: string; status: string }[] };
  const count = (id: string) => {
    const mine = (recs ?? []).filter((r) => r.session_id === id);
    return { total: mine.length, attended: mine.filter((r) => ['present', 'late', 'early_dismissal'].includes(r.status)).length };
  };
  const pending = sessions.filter((s) => s.status === 'closed' && s.auto_closed && !s.notices_confirmed);
  const days = [...new Set(sessions.map((s) => s.session_date))];

  return (
    <div className="space-y-4">
      <section className="card space-y-3">
        <h1 className="text-xl font-bold">Class records</h1>
        <WeekNav path="/teacher/records" week={week} />
      </section>

      {pending.length > 0 && (
        <p className="rounded-2xl border border-accent/60 bg-accent-soft p-4 text-sm text-[#3d2f06]">
          <b>{pending.length} class{pending.length > 1 ? 'es were' : ' was'} closed automatically.</b> Open {pending.length > 1 ? 'each one' : 'it'} to check the records and confirm.
        </p>
      )}

      {days.length === 0 && <p className="card text-sm text-muted">No classes this week.</p>}
      {days.map((day) => (
        <section key={day} className="space-y-2">
          <h2 className="px-1 text-sm font-bold uppercase tracking-wide text-muted">{fmtDate(day)}</h2>
          {sessions.filter((s) => s.session_date === day).map((s) => {
            const c = count(s.id);
            const chip = STATUS_CHIP[s.status];
            const needsConfirm = s.status === 'closed' && s.auto_closed && !s.notices_confirmed;
            return (
              <Link key={s.id} href={`/teacher/sessions/${s.id}`}
                className={`flex items-center gap-3 rounded-2xl border bg-white p-4 transition-colors hover:border-brand hover:bg-lavender/40 active:bg-lavender ${needsConfirm ? 'border-accent' : 'border-line'}`}>
                <TimeBlock iso={s.starts_at} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{s.subjects?.name}</span>
                  <span className="block truncate text-sm text-muted">{s.sections?.name} · {s.rooms?.name}</span>
                </span>
                {s.status === 'closed' && <span className="hidden text-sm font-semibold text-muted sm:inline">{c.attended}/{c.total}</span>}
                <span className={`badge px-3 py-1 ${needsConfirm ? 'bg-accent text-brand-900' : chip.cls}`}>{needsConfirm ? 'Confirm' : chip.label}</span>
              </Link>
            );
          })}
        </section>
      ))}
    </div>
  );
}

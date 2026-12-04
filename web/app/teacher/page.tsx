import Link from 'next/link';
import { requireRole } from '@/lib/auth/require-user';
import { createClient } from '@/lib/supabase/server';
import { Banner, type SearchParams } from '@/components/banner';
import { SubmitButton } from '@/components/submit-button';
import { IconScan } from '@/components/icons';
import { SESSION_SELECT, phaseOf, type Phase, type SessionRow } from '@/lib/attendance/sessions';
import { loadSettings } from '@/lib/attendance/server';
import { fmtTime, manilaToday } from '@/lib/time/manila';
import { TimeBlock } from '@/components/time-block';
import { openSession } from './actions';

const PHASE_BADGE: Record<Phase, { label: string; cls: string }> = {
  later: { label: 'Later', cls: 'bg-lavender text-muted' },
  openable: { label: 'Ready', cls: 'bg-accent-soft text-[#6b5310]' },
  open: { label: 'Open now', cls: 'bg-green-100 text-green-800' },
  closed: { label: 'Closed', cls: 'bg-lavender text-muted' },
  missed: { label: 'Not opened', cls: 'bg-red-50 text-red-700' },
  cancelled: { label: 'Cancelled', cls: 'bg-lavender text-muted' },
};

function minutesUntil(iso: string) {
  return Math.max(0, Math.round((new Date(iso).getTime() - Date.now()) / 60_000));
}

export default async function TeacherToday({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireRole(['teacher']);
  const supabase = await createClient();
  const today = manilaToday();
  const [{ data }, { data: advisory }, settings] = await Promise.all([
    supabase.from('class_sessions').select(SESSION_SELECT).eq('teacher_id', user.id).eq('session_date', today).order('starts_at'),
    supabase.from('sections').select('id, name').eq('adviser_id', user.id).order('name'),
    loadSettings(),
  ]);
  const sessions = (data ?? []) as unknown as SessionRow[];

  // Counts per session (records the teacher can read through RLS)
  const ids = sessions.map((s) => s.id);
  const { data: records } = ids.length
    ? await supabase.from('attendance_records').select('session_id, status').in('session_id', ids)
    : { data: [] as { session_id: string; status: string }[] };
  const sectionIds = [...new Set(sessions.map((s) => s.section_id))];
  const { data: enrolled } = sectionIds.length
    ? await supabase.from('enrollments').select('section_id, term_id').in('section_id', sectionIds)
    : { data: [] as { section_id: string; term_id: string }[] };
  const termOf = new Map(sessions.map((s) => [s.section_id, s.term_id]));
  const classSize = (sectionId: string) =>
    (enrolled ?? []).filter((e) => e.section_id === sectionId && e.term_id === termOf.get(sectionId)).length;
  const checkedIn = (id: string) => (records ?? []).filter((r) => r.session_id === id && ['present', 'late', 'early_dismissal'].includes(r.status)).length;

  const withPhase = sessions.map((s) => ({ s, phase: phaseOf(s, settings.session_open_early_minutes) }));
  const featured = withPhase.find((x) => x.phase === 'open') ?? withPhase.find((x) => x.phase === 'openable') ?? withPhase.find((x) => x.phase === 'later');

  return (
    <div className="space-y-4 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-6 lg:space-y-0">
     <div className="min-w-0 space-y-4">
      {featured ? (
        <section className="rounded-3xl bg-white p-6 shadow-lg shadow-brand-900/10">
          <div className="flex items-center justify-between gap-3">
            <span className="badge bg-accent-soft px-3 py-1 text-[#6b5310]">
              {featured.phase === 'open' ? 'SESSION OPEN' : featured.phase === 'openable' ? 'READY TO OPEN' : `NEXT CLASS · in ${minutesUntil(featured.s.starts_at)} min`}
            </span>
            <span className="text-sm font-semibold text-muted">{fmtTime(featured.s.starts_at)}–{fmtTime(featured.s.ends_at)}</span>
          </div>
          <h1 className="mt-3 text-2xl font-bold">{featured.s.subjects?.name}</h1>
          <p className="text-muted">{featured.s.sections?.name} · {featured.s.rooms?.name} · {classSize(featured.s.section_id)} learners</p>
          {featured.phase === 'open' ? (
            <Link href={`/teacher/sessions/${featured.s.id}`} className="btn mt-5 min-h-14 w-full gap-3 bg-brand text-base text-white hover:bg-brand-600">
              <IconScan className="size-6 text-accent" /> Show class QR
            </Link>
          ) : featured.phase === 'openable' ? (
            <form action={openSession} className="mt-5 [&>button]:min-h-14 [&>button]:w-full [&>button]:gap-3 [&>button]:text-base">
              <input type="hidden" name="sessionId" value={featured.s.id} />
              <SubmitButton>Open attendance session</SubmitButton>
            </form>
          ) : (
            <p className="mt-4 rounded-xl bg-lavender p-3 text-sm text-muted">
              You can open this class {settings.session_open_early_minutes} minutes before it starts.
            </p>
          )}
        </section>
      ) : (
        <section className="rounded-3xl bg-white p-6 shadow-lg shadow-brand-900/10">
          <h1 className="text-xl font-bold">No more classes today</h1>
          <p className="mt-1 text-sm text-muted">Your classes appear here from the published class schedule.</p>
        </section>
      )}

      <Banner searchParams={searchParams} />

      {sessions.length > 0 && (
        <section className="space-y-3">
          <h2 className="px-1 text-lg font-bold">Today&apos;s classes</h2>
          {withPhase.map(({ s, phase }) => {
            const badge = PHASE_BADGE[phase];
            const isFeatured = featured?.s.id === s.id;
            return (
              <Link
                key={s.id}
                href={`/teacher/sessions/${s.id}`}
                className={`flex items-center gap-3 rounded-2xl border bg-white p-4 transition-colors hover:border-brand hover:bg-lavender/40 active:bg-lavender ${isFeatured ? 'border-2 border-brand' : 'border-line'}`}
              >
                <TimeBlock iso={s.starts_at} active={isFeatured} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{s.subjects?.name}</span>
                  <span className="block truncate text-sm text-muted">{s.sections?.name} · {s.rooms?.name}</span>
                </span>
                {phase === 'closed' || phase === 'open' ? (
                  <span className={`badge px-3 py-1 text-sm ${phase === 'open' ? badge.cls : 'bg-green-100 text-green-800'}`}>
                    {checkedIn(s.id)} / {classSize(s.section_id)}
                  </span>
                ) : (
                  <span className={`badge px-3 py-1 text-sm ${badge.cls}`}>{badge.label}</span>
                )}
              </Link>
            );
          })}
        </section>
      )}
     </div>

      <section className="card space-y-3 lg:mt-0">
        <h2 className="text-lg font-bold">My advisory</h2>
        {advisory && advisory.length > 0 ? (
          <ul className="flex flex-wrap gap-2">
            {advisory.map((s) => <li key={s.id} className="badge bg-lavender px-3 py-1.5 text-sm text-brand">{s.name}</li>)}
          </ul>
        ) : (
          <p className="text-sm text-muted">You are not a class adviser this school year.</p>
        )}
      </section>
    </div>
  );
}

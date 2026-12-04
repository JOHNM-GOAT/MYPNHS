import Link from 'next/link';
import { requireRole } from '@/lib/auth/require-user';
import { createClient } from '@/lib/supabase/server';
import { IconScan } from '@/components/icons';
import { SESSION_SELECT, type SessionRow } from '@/lib/attendance/sessions';
import { STATUS_LABELS, STATUS_STYLES, type AttendanceStatus } from '@/lib/attendance/messages';
import { manilaToday } from '@/lib/time/manila';
import { TimeBlock } from '@/components/time-block';

export default async function LearnerHome() {
  const user = await requireRole(['learner']);
  const supabase = await createClient();
  const [{ data: learner }, { data: enrollment }] = await Promise.all([
    supabase.from('learners').select('lrn').eq('user_id', user.id).maybeSingle(),
    supabase
      .from('enrollments')
      .select('section_id, term_id, sections(name), terms!inner(is_current)')
      .eq('learner_id', user.id)
      .eq('terms.is_current', true)
      .maybeSingle(),
  ]);

  let sessions: SessionRow[] = [];
  const mine = new Map<string, AttendanceStatus>();
  if (enrollment) {
    const { data } = await supabase
      .from('class_sessions')
      .select(SESSION_SELECT)
      .eq('section_id', enrollment.section_id)
      .eq('term_id', enrollment.term_id)
      .eq('session_date', manilaToday())
      .neq('status', 'cancelled')
      .order('starts_at');
    sessions = (data ?? []) as unknown as SessionRow[];
    if (sessions.length) {
      const { data: recs } = await supabase
        .from('attendance_records').select('session_id, status').eq('learner_id', user.id).in('session_id', sessions.map((s) => s.id));
      for (const r of recs ?? []) mine.set(r.session_id, r.status as AttendanceStatus);
    }
  }
  const openNow = sessions.find((s) => s.status === 'open' && !mine.has(s.id));

  return (
    <div className="space-y-4 lg:grid lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start lg:gap-6 lg:space-y-0">
      <section className="rounded-3xl bg-brand p-6 text-white shadow-lg shadow-brand-900/20 lg:sticky lg:top-6">
        <p className="text-sm text-white/70">My section</p>
        <p className="mt-1 text-2xl font-bold">{enrollment?.sections?.name ?? 'Not enrolled yet'}</p>
        <p className="mt-3 inline-block rounded-full bg-white/12 px-3 py-1 text-sm">LRN {learner?.lrn ?? '—'}</p>
        {openNow && (
          <p className="mt-5 flex items-center gap-2 text-sm text-white/85">
            <span className="size-2 shrink-0 animate-pulse rounded-full bg-green-400" aria-hidden />
            <span className="truncate"><b>{openNow.subjects?.name}</b> is open now</span>
          </p>
        )}
        <Link
          href="/learner/scan"
          className={`btn ${openNow ? 'mt-3' : 'mt-5'} min-h-14 w-full gap-3 bg-accent text-base text-brand-900 transition hover:brightness-95 active:brightness-90`}
        >
          <IconScan className="size-6" /> Scan class QR
        </Link>
      </section>

      <div className="min-w-0 space-y-4">
      <section className="card space-y-3 p-4 lg:p-6">
        <h2 className="px-1 text-lg font-bold">Today&apos;s classes</h2>
        {sessions.length === 0 && <p className="px-1 text-sm text-muted">No classes today.</p>}
        <ul className="space-y-2">
          {sessions.map((s) => {
            const st = mine.get(s.id);
            return (
              <li key={s.id} className={`flex items-center gap-3 rounded-2xl p-3 ${s.status === 'open' ? 'bg-green-50 ring-1 ring-green-200' : 'bg-canvas'}`}>
                <TimeBlock iso={s.starts_at} active={s.status === 'open'} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{s.subjects?.name}</span>
                  <span className="block truncate text-xs text-muted">{s.rooms?.name}</span>
                </span>
                {st ? (
                  <span className={`badge px-3 py-1 ${STATUS_STYLES[st]}`}>{STATUS_LABELS[st]}</span>
                ) : s.status === 'open' ? (
                  <span className="badge bg-green-100 px-3 py-1 text-green-800">Open now</span>
                ) : (
                  <span className="badge bg-lavender px-3 py-1 text-muted">{s.status === 'closed' ? 'Closed' : 'Later'}</span>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <p className="px-2 text-xs text-muted">No phone or mobile data? Your subject teacher can still record your attendance manually.</p>
      </div>
    </div>
  );
}

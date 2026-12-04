import { requireRole } from '@/lib/auth/require-user';
import { createClient } from '@/lib/supabase/server';
import { Banner } from '@/components/banner';
import { WeekNav } from '@/components/week-nav';
import { FlagChips } from '@/components/flag-chips';
import { loadSectionWeek } from '@/lib/attendance/weekly';
import { STATUS_LABELS, STATUS_STYLES } from '@/lib/attendance/messages';
import { fmtDate, fmtTime, parseWeek } from '@/lib/time/manila';
import { CorrectionForm, excuseTarget } from '../correction-form';

type Search = Promise<Record<string, string | string[] | undefined>>;

/** Adviser view (Guide §14 "/teacher/advisory"): weekly summary with flags, and records the adviser may excuse (D-12). */
export default async function Advisory({ searchParams }: { searchParams: Search }) {
  const user = await requireRole(['teacher']);
  const sp = await searchParams;
  const week = parseWeek(sp.week);
  const supabase = await createClient();
  const { data: term } = await supabase.from('terms').select('id, school_year').eq('is_current', true).maybeSingle();
  const { data: sections } = term
    ? await supabase.from('sections').select('id, name').eq('adviser_id', user.id).eq('school_year', term.school_year).order('name')
    : { data: [] as { id: string; name: string }[] };

  if (!term || !sections || sections.length === 0) {
    return (
      <section className="card space-y-2">
        <h1 className="text-xl font-bold">Advisory</h1>
        <p className="text-sm text-muted">You are not a class adviser this school year. The registrar assigns advisers on the Sections page.</p>
      </section>
    );
  }

  const data = await loadSectionWeek(supabase, sections.map((s) => s.id), term.id, week);
  const names = new Map(data.learners.map((l) => [l.user_id, `${l.first_name} ${l.last_name}`]));
  const sessionOf = new Map(data.sessions.map((s) => [s.id, s]));
  const back = `/teacher/advisory?week=${week}`;

  return (
    <div className="space-y-4">
      <section className="card space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-xl font-bold">Advisory · {sections.map((s) => s.name).join(', ')}</h1>
          <p className="text-sm text-muted">{data.learners.length} learners</p>
        </div>
        <WeekNav path="/teacher/advisory" week={week} />
        <p className="text-xs text-muted">Strike = unexcused late or cut class. {data.threshold} strikes in one week (Mon–Fri) count as one absence.</p>
      </section>

      <Banner searchParams={searchParams} />

      <div className="space-y-4 xl:grid xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:items-start xl:gap-6 xl:space-y-0">
        <section className="card overflow-x-auto p-0">
          <table className="w-full min-w-[40rem] text-sm">
            <thead className="bg-lavender/60">
              <tr className="[&>th]:px-3 [&>th]:py-2.5 [&>th]:text-left [&>th]:font-semibold [&>th]:text-muted">
                <th>Learner</th><th title="Present">P</th><th title="Late">L</th><th title="Absent">A</th><th title="Cut class">Cut</th><th title="Excused">Exc</th><th>Flags</th>
              </tr>
            </thead>
            <tbody>
              {data.learners.map((l) => {
                const mine = data.records.filter((r) => r.learner_id === l.user_id);
                const n = (s: string) => mine.filter((r) => r.status === s).length;
                return (
                  <tr key={l.user_id} className="border-t border-line [&>td]:px-3 [&>td]:py-2.5 [&>td]:align-top">
                    <td><span className="font-semibold">{l.last_name}, {l.first_name}</span><span className="block text-xs text-muted">LRN {l.lrn}</span></td>
                    <td>{n('present')}</td><td>{n('late')}</td><td>{n('absent')}</td><td>{n('cut_class')}</td><td>{n('excused')}</td>
                    <td><FlagChips f={data.flags.get(l.user_id)} threshold={data.threshold} names={names} /></td>
                  </tr>
                );
              })}
              {data.learners.length === 0 && <tr><td colSpan={7} className="p-4 text-muted">No learners enrolled this term.</td></tr>}
            </tbody>
          </table>
        </section>

        <section className="card space-y-3">
          <h2 className="text-lg font-bold">Records you can excuse</h2>
          <p className="text-xs text-muted">As adviser you can excuse an absence, a late arrival or an early dismissal. Other changes are made by the subject teacher.</p>
          {(() => {
            const excusable = data.records
              .filter((r) => excuseTarget(r.status, r.is_excused))
              .sort((a, b) => (sessionOf.get(a.session_id)?.starts_at ?? '').localeCompare(sessionOf.get(b.session_id)?.starts_at ?? ''));
            if (excusable.length === 0) return <p className="text-sm text-muted">Nothing to excuse this week.</p>;
            return (
              <ul className="divide-y divide-line">
                {excusable.map((r) => {
                  const s = sessionOf.get(r.session_id)!;
                  return (
                    <li key={r.id} className="space-y-2 py-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold">{names.get(r.learner_id) ?? 'Learner'}</p>
                          <p className="text-xs text-muted">{s.subjects?.name} · {fmtDate(s.session_date)}, {fmtTime(s.starts_at)}</p>
                        </div>
                        <span className={`badge shrink-0 px-3 py-1 ${STATUS_STYLES[r.status]}`}>{STATUS_LABELS[r.status]}</span>
                      </div>
                      <CorrectionForm recordId={r.id} status={r.status} isExcused={r.is_excused} sessionDate={s.session_date} back={back} mode="adviser" />
                    </li>
                  );
                })}
              </ul>
            );
          })()}
        </section>
      </div>
    </div>
  );
}

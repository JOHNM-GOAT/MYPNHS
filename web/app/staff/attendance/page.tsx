import Link from 'next/link';
import { requireRole } from '@/lib/auth/require-user';
import { createClient } from '@/lib/supabase/server';
import { WeekNav } from '@/components/week-nav';
import { FlagChips } from '@/components/flag-chips';
import { attendedCount, loadSectionWeek } from '@/lib/attendance/weekly';
import { MONITOR_ROLES, monitoredSections } from '@/lib/attendance/scope';
import { fmtDate, fmtTime, manilaToday, parseWeek } from '@/lib/time/manila';

type Search = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Fig 30: attendance monitoring with flags and the SF2-aid export. School Head: all sections; program head: own programs. */
export default async function AttendanceMonitoring({ searchParams }: { searchParams: Search }) {
  const user = await requireRole([...MONITOR_ROLES]);
  const sp = await searchParams;
  const week = parseWeek(sp.week);
  const supabase = await createClient();
  const { term, sections } = await monitoredSections(supabase, user);
  const sectionFilter = one(sp.section);
  const shown = sectionFilter ? sections.filter((s) => s.id === sectionFilter) : sections;
  const data = term ? await loadSectionWeek(supabase, shown.map((s) => s.id), term.id, week) : null;

  const names = new Map((data?.learners ?? []).map((l) => [l.user_id, `${l.first_name} ${l.last_name}`]));
  const sectionName = new Map(sections.map((s) => [s.id, s.name]));
  const flagged = (data?.learners ?? []).filter((l) => data!.flags.get(l.user_id)?.flagged);
  const pending = (data?.sessions ?? []).filter((s) => s.status === 'closed' && s.auto_closed && !s.notices_confirmed);
  const allRecords = data?.records ?? [];
  const overall = allRecords.length ? Math.round((attendedCount(allRecords) / allRecords.length) * 100) : null;
  const month = manilaToday().slice(0, 7);

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="page-eyebrow">{user.roles.includes('school_head') ? 'All sections' : 'Your programs'} · per-subject attendance</p>
          <h1 className="page-title">Attendance monitoring</h1>
        </div>
        <form action="/staff/attendance/export" method="get" className="flex flex-wrap items-end gap-2">
          <label className="field">SF2 aid (CSV)
            <select name="section" defaultValue={shown[0]?.id} className="input min-w-44" required>
              {sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <label className="field">Month<input type="month" name="month" defaultValue={month} required className="input" /></label>
          <button type="submit" className="btn border border-line bg-white text-ink hover:border-brand hover:bg-lavender">Download</button>
        </form>
      </header>

      <div className="card flex flex-wrap items-center justify-between gap-3">
        <WeekNav path="/staff/attendance" week={week} params={sectionFilter ? { section: sectionFilter } : {}} />
        <form className="flex items-center gap-2" method="get">
          <input type="hidden" name="week" value={week} />
          <select name="section" defaultValue={sectionFilter ?? ''} className="input min-w-44" aria-label="Section">
            <option value="">All sections</option>
            {sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <button type="submit" className="btn border border-line bg-white text-ink hover:border-brand hover:bg-lavender">Show</button>
        </form>
      </div>
      <p className="text-xs text-muted">The SF2 aid is a helper for filling in the official SF2. It does not replace it.</p>

      {!term && <p className="card text-muted">No current term is set.</p>}

      {data && (
        <>
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="card"><p className="text-sm text-muted">Attended (per subject)</p><p className="mt-2 text-4xl font-bold">{overall == null ? '—' : `${overall}%`}</p><p className="text-sm text-muted">{attendedCount(allRecords)} of {allRecords.length} records</p></div>
            <div className="card"><p className="text-sm text-muted">Classes held</p><p className="mt-2 text-4xl font-bold">{data.sessions.filter((s) => s.status === 'closed').length}</p><p className="text-sm text-muted">{data.sessions.filter((s) => s.status === 'not_held').length} not held</p></div>
            <div className="card"><p className="text-sm text-muted">Learners flagged</p><p className={`mt-2 text-4xl font-bold ${flagged.length ? 'text-red-700' : ''}`}>{flagged.length}</p><p className="text-sm text-muted">{data.threshold} strikes = 1 absence</p></div>
            <div className={`rounded-2xl border p-6 ${pending.length ? 'border-accent/60 bg-accent-soft' : 'border-line bg-white'}`}><p className="text-sm text-muted">Auto-closed, not confirmed</p><p className="mt-2 text-4xl font-bold">{pending.length}</p><p className="text-sm text-muted">teacher must review</p></div>
          </section>

          <div className="space-y-6 xl:grid xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] xl:items-start xl:gap-6 xl:space-y-0">
            <section className="card space-y-3">
              <h2 className="text-lg font-bold">By section</h2>
              {shown.length === 0 && <p className="text-sm text-muted">No sections to show.</p>}
              <ul className="space-y-3">
                {shown.map((s) => {
                  const ids = new Set(data.sessions.filter((x) => x.section_id === s.id).map((x) => x.id));
                  const recs = data.records.filter((r) => ids.has(r.session_id));
                  const rate = recs.length ? Math.round((attendedCount(recs) / recs.length) * 100) : null;
                  const below = rate != null && rate < 90;
                  return (
                    <li key={s.id}>
                      <Link href={`/staff/attendance?week=${week}&section=${s.id}`} className="block rounded-xl p-2 transition-colors hover:bg-lavender/50">
                        <div className="flex items-baseline justify-between text-sm"><span className="font-semibold">{s.name}</span><span className={`font-bold ${below ? 'text-[#a87b00]' : ''}`}>{rate == null ? 'no records' : `${rate}%`}</span></div>
                        <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-lavender">
                          <div className={`h-full rounded-full ${below ? 'bg-accent' : 'bg-brand'}`} style={{ width: `${rate ?? 0}%` }} />
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
              <p className="text-xs text-muted">Gold bar = below 90%.</p>
            </section>

            <section className="card space-y-3">
              <h2 className="text-lg font-bold">Needs attention</h2>
              {flagged.length === 0 && pending.length === 0 && <p className="text-sm text-muted">Nothing flagged this week.</p>}
              <ul className="divide-y divide-line">
                {flagged.map((l) => (
                  <li key={l.user_id} className="space-y-1.5 py-3">
                    <p className="font-semibold">{l.last_name}, {l.first_name} <span className="font-normal text-muted">· {sectionName.get(l.section_id)}</span></p>
                    <FlagChips f={data.flags.get(l.user_id)} threshold={data.threshold} names={names} />
                  </li>
                ))}
                {pending.map((s) => (
                  <li key={s.id} className="py-3 text-sm">
                    <span className="badge mr-2 bg-accent px-2.5 py-1 text-brand-900">Auto-closed</span>
                    {s.subjects?.name} · {sectionName.get(s.section_id)} · {fmtDate(s.session_date)} {fmtTime(s.starts_at)} — {s.teachers?.profiles?.full_name ?? 'teacher'} has not confirmed the records.
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </>
      )}
    </section>
  );
}

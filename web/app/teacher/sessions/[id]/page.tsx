import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireRole } from '@/lib/auth/require-user';
import { createClient } from '@/lib/supabase/server';
import { Banner, type SearchParams } from '@/components/banner';
import { SubmitButton } from '@/components/submit-button';
import { AutoRefresh } from '@/components/auto-refresh';
import { initials } from '@/components/brand';
import { SESSION_SELECT, phaseOf, type SessionRow } from '@/lib/attendance/sessions';
import { loadSettings } from '@/lib/attendance/server';
import { STATUS_LABELS, STATUS_STYLES, type AttendanceStatus } from '@/lib/attendance/messages';
import { fmtTime } from '@/lib/time/manila';
import { closeSession, confirmAutoClosed, openSession, recordManual, setEngagement } from '../../actions';
import { CorrectionForm } from '../../correction-form';
import { createAdminClient } from '@/lib/supabase/admin';
import { LiveQr } from './live-qr';

type Rec = {
  id: string; learner_id: string; status: AttendanceStatus; is_excused: boolean; time_in: string | null; time_out: string | null;
  entry_method: 'qr' | 'manual' | 'system'; engagement: number | null; reason: string | null; device_hash: string | null; scan_distance_m: number | null;
};
type Learner = { user_id: string; first_name: string; last_name: string; lrn: string };

const MANUAL_OPTIONS: { value: string; label: string }[] = [
  { value: 'present', label: 'Present' },
  { value: 'late', label: 'Late' },
  { value: 'excused', label: 'Excused' },
  { value: 'absent', label: 'Absent' },
  { value: 'early_dismissal', label: 'Early dismissal' },
];

const nowHHMM = () =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Manila', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());

export default async function SessionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  const user = await requireRole(['teacher']);
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from('class_sessions').select(SESSION_SELECT).eq('id', id).maybeSingle();
  const s = data as unknown as SessionRow | null;
  if (!s || s.teacher_id !== user.id) notFound();

  const [settings, { data: enrollRows }, { data: recRows }] = await Promise.all([
    loadSettings(),
    supabase.from('enrollments').select('learners(user_id, first_name, last_name, lrn)').eq('section_id', s.section_id).eq('term_id', s.term_id),
    supabase.from('attendance_records')
      .select('id, learner_id, status, is_excused, time_in, time_out, entry_method, engagement, reason, device_hash, scan_distance_m')
      .eq('session_id', s.id),
  ]);
  const learners = ((enrollRows ?? []).map((e) => e.learners).filter(Boolean) as Learner[])
    .sort((a, b) => a.last_name.localeCompare(b.last_name) || a.first_name.localeCompare(b.first_name));
  const records = (recRows ?? []) as Rec[];
  const byLearner = new Map(records.map((r) => [r.learner_id, r]));
  const nameOf = new Map(learners.map((l) => [l.user_id, `${l.first_name} ${l.last_name}`]));

  // One device used for several learners in this session → flag for review (Guide §10.4); never blocks.
  const deviceUsers = new Map<string, string[]>();
  for (const r of records) if (r.device_hash) deviceUsers.set(r.device_hash, [...(deviceUsers.get(r.device_hash) ?? []), r.learner_id]);
  const sameDeviceAs = (r: Rec) => (r.device_hash ? (deviceUsers.get(r.device_hash) ?? []).filter((x) => x !== r.learner_id) : []);

  const phase = phaseOf(s, settings.session_open_early_minutes);
  // D-07: learners present earlier today but without a record here. Suggested only; the teacher confirms.
  // Called with the admin client after the ownership check above (possible_cuts is server-only).
  const possibleCuts = phase === 'open'
    ? (((await createAdminClient().rpc('possible_cuts', { p_session: s.id })).data ?? []) as { learner_id: string; earlier_subject: string; earlier_time_in: string }[])
    : [];
  const pendingConfirm = s.status === 'closed' && s.auto_closed && !s.notices_confirmed;
  const attended = records.filter((r) => ['present', 'late', 'early_dismissal'].includes(r.status)).length;
  const missing = learners.filter((l) => !byLearner.has(l.user_id)).length;
  const pct = learners.length ? Math.round((attended / learners.length) * 100) : 0;
  const title = (
    <>
      <h1 className="text-2xl font-bold">{s.subjects?.name}</h1>
      <p className="text-sm opacity-75">{s.sections?.name} · {s.rooms?.name} · {fmtTime(s.starts_at)}–{fmtTime(s.ends_at)}</p>
    </>
  );

  return (
    <>
      {phase === 'open' && <AutoRefresh seconds={5} />}

      {/* Desktop: QR/status panel stays in view on the left, class list scrolls on the right */}
      <div className="space-y-4 lg:grid lg:grid-cols-[21rem_minmax(0,1fr)] lg:items-start xl:grid-cols-[26rem_minmax(0,1fr)] lg:gap-6 lg:space-y-0">
      <div className="lg:sticky lg:top-6">
      {phase === 'open' ? (
        <section className="on-dark space-y-5 rounded-3xl bg-brand-900 p-5 text-center text-white">
          <div className="flex items-center justify-between">
            <Link href="/teacher" aria-label="Back to today" className="grid size-10 place-items-center rounded-full bg-white/10 text-xl transition-colors hover:bg-white/20 active:bg-white/30">‹</Link>
            <span className="badge bg-accent px-4 py-1.5 text-sm text-brand-900">SESSION OPEN</span>
            <span className="size-10" />
          </div>
          {title}
          <LiveQr sessionId={s.id} windowSeconds={settings.qr_window_seconds} showTestLink={process.env.NODE_ENV !== 'production'} />
          <p className="text-sm text-white/75">Learners scan with the myPNHS app or the phone camera. A photo of this code stops working after it refreshes.</p>
          <div className="rounded-2xl bg-white/10 p-4 text-left">
            <div className="flex items-baseline justify-between">
              <p className="text-white/80">Checked in</p>
              <p><span className="text-3xl font-bold">{attended}</span> <span className="text-white/70">of {learners.length}</span></p>
            </div>
            <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/15">
              <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${pct}%` }} />
            </div>
          </div>
        </section>
      ) : (
        <section className="card space-y-3">
          <Link href="/teacher" className="-ml-2 inline-flex min-h-10 items-center rounded-xl px-2 text-sm font-semibold text-brand transition-colors hover:bg-lavender">‹ Today</Link>
          {title}
          {phase === 'openable' && (
            <form action={openSession} className="[&>button]:w-full">
              <input type="hidden" name="sessionId" value={s.id} />
              <SubmitButton>Open attendance session</SubmitButton>
            </form>
          )}
          {phase === 'later' && <p className="rounded-xl bg-lavender p-3 text-sm text-muted">Opens {settings.session_open_early_minutes} minutes before {fmtTime(s.starts_at)}.</p>}
          {phase === 'missed' && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">This class was not opened and its time has passed.</p>}
          {phase === 'closed' && !pendingConfirm && (
            <p className="rounded-xl bg-green-50 p-3 text-sm text-green-800">
              Closed. {attended} of {learners.length} attended.{s.auto_closed ? ' Closed automatically, records confirmed.' : ''}
            </p>
          )}
          {pendingConfirm && (
            <div className="space-y-3 rounded-xl bg-accent-soft p-4 text-sm text-[#3d2f06]">
              <p><b>Closed automatically</b> because the class was not ended on time. Learners without a record were marked Absent.
                Check the list, correct anything wrong, then confirm.</p>
              <form action={confirmAutoClosed} className="[&>button]:w-full">
                <input type="hidden" name="sessionId" value={s.id} />
                <SubmitButton>Records are correct, confirm</SubmitButton>
              </form>
            </div>
          )}
          {phase === 'closed' && <p className="text-xs text-muted">To fix a record, use <b>Correct</b> under the learner. Every change is logged.</p>}
        </section>
      )}
      </div>

      <div className="min-w-0 space-y-4">
      <Banner searchParams={searchParams} />

      <section className="card space-y-4 p-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-bold">Class list</h2>
          <p className="text-sm text-muted">{learners.length} learners</p>
        </div>
        {learners.length === 0 && <p className="text-sm text-muted">No learners are enrolled in this section for the term.</p>}
        <ul className="divide-y divide-line">
          {learners.map((l) => {
            const r = byLearner.get(l.user_id);
            const shared = r ? sameDeviceAs(r) : [];
            return (
              <li key={l.user_id} className="py-3">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-lavender text-sm font-bold text-brand">
                    {initials(`${l.first_name} ${l.last_name}`)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{l.last_name}, {l.first_name}</p>
                    <p className="truncate text-xs text-muted">
                      {r?.time_in ? `In ${fmtTime(r.time_in)}` : 'No record yet'}
                      {r?.time_out ? ` · Out ${fmtTime(r.time_out)}` : ''}
                      {r ? ` · ${r.entry_method === 'qr' ? 'QR scan' : r.entry_method === 'manual' ? 'Manual' : 'System'}` : ''}
                      {r?.scan_distance_m != null ? ` · ${Math.round(Number(r.scan_distance_m))} m` : ''}
                    </p>
                  </div>
                  {r ? (
                    <span className={`badge px-3 py-1 ${STATUS_STYLES[r.status]}`}>
                      {STATUS_LABELS[r.status]}{r.is_excused ? ' (excused)' : ''}
                    </span>
                  ) : (
                    <span className="badge bg-canvas px-3 py-1 text-muted ring-1 ring-line">Not yet</span>
                  )}
                </div>

                {shared.length > 0 && (
                  <p className="mt-2 rounded-lg bg-accent-soft px-3 py-1.5 text-xs text-[#6b5310]">
                    Same device as {shared.map((x) => nameOf.get(x) ?? 'another learner').join(', ')}. Please check.
                  </p>
                )}
                {r?.reason && r.entry_method === 'manual' && <p className="mt-1 text-xs text-muted">Reason: {r.reason}</p>}
                {phase === 'closed' && r && (
                  <div className="mt-2">
                    <CorrectionForm recordId={r.id} status={r.status} isExcused={r.is_excused} sessionDate={s.session_date} back={`/teacher/sessions/${s.id}`} mode="teacher" />
                  </div>
                )}

                {phase === 'open' && r && ['present', 'late', 'early_dismissal'].includes(r.status) && (
                  <div className="mt-2 flex items-center gap-2 text-xs text-muted">
                    Engagement:
                    {[1, 2, 3].map((v) => (
                      <form key={v} action={setEngagement}>
                        <input type="hidden" name="sessionId" value={s.id} />
                        <input type="hidden" name="recordId" value={r.id} />
                        <input type="hidden" name="value" value={v} />
                        <button aria-pressed={r.engagement === v} aria-label={`Engagement ${v}`} className={`size-10 rounded-xl border text-sm font-semibold transition-colors ${r.engagement === v ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink hover:border-brand hover:bg-lavender'}`}>{v}</button>
                      </form>
                    ))}
                  </div>
                )}

                {phase === 'open' && !r && (
                  <details className="group mt-2">
                    <summary className="inline-flex min-h-10 list-none items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-sm font-semibold text-brand transition-colors hover:border-brand hover:bg-lavender group-open:border-brand group-open:bg-lavender [&::-webkit-details-marker]:hidden">✎ Record manually</summary>
                    <form action={recordManual} className="mt-3 space-y-3 rounded-2xl border border-line bg-canvas p-4">
                      <input type="hidden" name="sessionId" value={s.id} />
                      <input type="hidden" name="learnerId" value={l.user_id} />
                      <fieldset>
                        <legend className="mb-2 text-sm font-semibold">Status</legend>
                        <div className="grid grid-cols-3 gap-2">
                          {MANUAL_OPTIONS.map((o, i) => (
                            <label key={o.value} className="cursor-pointer">
                              <input type="radio" name="status" value={o.value} defaultChecked={i === 0} className="peer sr-only" />
                              <span className="flex min-h-11 items-center justify-center rounded-xl border border-line bg-white px-2 text-center text-sm font-semibold text-muted peer-checked:border-green-700 peer-checked:bg-green-50 peer-checked:text-green-800 peer-focus-visible:ring-2 peer-focus-visible:ring-brand">
                                {o.label}
                              </span>
                            </label>
                          ))}
                        </div>
                      </fieldset>
                      <label className="field">Why manual?<input name="reason" required maxLength={200} placeholder="No phone" className="input" /></label>
                      <div className="grid grid-cols-2 gap-3">
                        <label className="field">Time in<input type="time" name="timeIn" defaultValue={nowHHMM()} className="input" /></label>
                        <label className="field">
                          Engagement
                          <select name="engagement" defaultValue="1" className="input">
                            <option value="1">1 · Present</option>
                            <option value="2">2 · Participates</option>
                            <option value="3">3 · Active</option>
                          </select>
                        </label>
                      </div>
                      <div className="grid grid-cols-2 items-end gap-3">
                        <label className="field">Time out (early dismissal)<input type="time" name="timeOut" className="input" /></label>
                        <label className="flex min-h-12 items-center gap-2 text-sm font-semibold">
                          <input type="checkbox" name="excused" className="size-5 accent-[var(--color-brand)]" /> Excused / authorized
                        </label>
                      </div>
                      <p className="rounded-xl bg-lavender p-3 text-xs text-muted">Saved under your name with the time and reason, so the adviser can verify it.</p>
                      <div className="[&>button]:w-full"><SubmitButton>Save entry</SubmitButton></div>
                    </form>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {phase === 'open' && (
        <details className="card">
          <summary className="btn w-full list-none border border-line bg-white text-ink hover:border-red-300 hover:bg-red-50 hover:text-red-700 [&::-webkit-details-marker]:hidden">End session</summary>
          <form action={closeSession} className="mt-4 space-y-3">
            <input type="hidden" name="sessionId" value={s.id} />
            {possibleCuts.length > 0 && (
              <fieldset className="space-y-2 rounded-xl border border-accent/60 bg-accent-soft p-3">
                <legend className="px-1 text-sm font-bold text-[#3d2f06]">Possible cut class</legend>
                <p className="text-xs text-[#6b5310]">Present earlier today but not in this class. Tick only those you confirm cut the class; the rest are marked Absent.</p>
                {possibleCuts.map((c) => (
                  <label key={c.learner_id} className="flex items-start gap-3 rounded-lg bg-white p-2.5 text-sm">
                    <input type="checkbox" name="cut" value={c.learner_id} className="mt-0.5 size-5 accent-[var(--color-brand)]" />
                    <span>
                      <b>{nameOf.get(c.learner_id) ?? 'Learner'}</b>
                      <span className="block text-xs text-muted">present in {c.earlier_subject}{c.earlier_time_in ? ` at ${fmtTime(c.earlier_time_in)}` : ''}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
            )}
            <p className="text-sm">
              <b>{missing}</b> learner{missing === 1 ? '' : 's'} without a record will be marked <b>Absent</b> (or Cut class if ticked above).
              Everyone checked in gets a time-out now, and unrated learners get engagement 1.
            </p>
            <p className="text-xs text-muted">Three unexcused lates or cut classes in a week count as one absence. Parent SMS comes in the next release.</p>
            <div className="[&>button]:w-full"><SubmitButton variant="danger">Close class now</SubmitButton></div>
          </form>
        </details>
      )}
      </div>
      </div>
    </>
  );
}

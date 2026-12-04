import { SubmitButton } from '@/components/submit-button';
import { STATUS_LABELS, type AttendanceStatus } from '@/lib/attendance/messages';
import { correctAttendance } from './actions';

type Props = {
  recordId: string;
  status: AttendanceStatus;
  isExcused: boolean;
  sessionDate: string;
  back: string; // path to return to
  mode: 'teacher' | 'adviser';
};

/** What an adviser's "Excuse" turns a record into (D-12), or null if it cannot be excused. */
export function excuseTarget(status: AttendanceStatus, isExcused: boolean): { status: AttendanceStatus; excused: boolean; label: string } | null {
  if (status === 'absent') return { status: 'excused', excused: false, label: 'Excuse absence' };
  if (status === 'late' && !isExcused) return { status: 'late', excused: true, label: 'Excuse late arrival' };
  if (status === 'early_dismissal' && !isExcused) return { status: 'early_dismissal', excused: true, label: 'Mark early dismissal authorized' };
  return null;
}

const summaryCls =
  'inline-flex min-h-10 list-none items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-sm font-semibold text-brand transition-colors hover:border-brand hover:bg-lavender group-open:border-brand group-open:bg-lavender [&::-webkit-details-marker]:hidden';

/** Guide §10.7 / Fig 35. Corrections keep the original entry in the audit log, with who changed it and why. */
export function CorrectionForm({ recordId, status, isExcused, sessionDate, back, mode }: Props) {
  const common = (
    <>
      <input type="hidden" name="recordId" value={recordId} />
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="sessionDate" value={sessionDate} />
    </>
  );

  if (mode === 'adviser') {
    const target = excuseTarget(status, isExcused);
    if (!target) return null;
    return (
      <details className="group">
        <summary className={summaryCls}>{target.label}</summary>
        <form action={correctAttendance} className="mt-3 space-y-3 rounded-2xl border border-line bg-canvas p-4">
          {common}
          <input type="hidden" name="status" value={target.status} />
          {target.excused && <input type="hidden" name="excused" value="on" />}
          <label className="field">Reason<input name="reason" required maxLength={200} placeholder="Medical certificate, parent letter…" className="input" /></label>
          <p className="rounded-xl bg-lavender p-3 text-xs text-muted">The original entry, your name and this reason are kept in the audit log.</p>
          <SubmitButton>Save</SubmitButton>
        </form>
      </details>
    );
  }

  return (
    <details className="group">
      <summary className={summaryCls}>✎ Correct</summary>
      <form action={correctAttendance} className="mt-3 space-y-3 rounded-2xl border border-line bg-canvas p-4">
        {common}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="field">
            New status
            <select name="status" defaultValue={status} className="input">
              {(Object.keys(STATUS_LABELS) as AttendanceStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
            </select>
          </label>
          <label className="field">
            Engagement (if attended)
            <select name="engagement" defaultValue="" className="input">
              <option value="">Keep</option>
              <option value="1">1 · Present</option>
              <option value="2">2 · Participates</option>
              <option value="3">3 · Active</option>
            </select>
          </label>
          <label className="field">Time out (early dismissal)<input type="time" name="timeOut" className="input" /></label>
          <label className="flex min-h-12 items-center gap-2 self-end text-sm font-semibold">
            <input type="checkbox" name="excused" defaultChecked={isExcused} className="size-5 accent-[var(--color-brand)]" /> Excused / authorized
          </label>
        </div>
        <label className="field">Reason for the change<input name="reason" required maxLength={200} placeholder="Scanned late because of the network" className="input" /></label>
        <p className="rounded-xl bg-lavender p-3 text-xs text-muted">Corrections keep the original entry, who changed it, and why.</p>
        <SubmitButton>Save correction</SubmitButton>
      </form>
    </details>
  );
}

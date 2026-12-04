'use client';

import { useActionState } from 'react';
import { importLearners, importTeachers, type ImportState } from './actions';

const EMPTY: ImportState = { results: [], errors: [] };

function Results({ state }: { state: ImportState }) {
  if (state.errors.length) {
    return (
      <div role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">
        <p className="font-semibold">Nothing was imported. Fix these rows and upload again:</p>
        <ul className="list-disc pl-5">{state.errors.map((e, i) => <li key={i}>{e.line > 0 ? `Line ${e.line}: ` : ''}{e.message}</li>)}</ul>
      </div>
    );
  }
  if (!state.results.length) return null;
  const created = state.results.filter((r) => r.tempPassword);
  const failed = state.results.filter((r) => r.error);
  return (
    <div className="space-y-3">
      <p className="no-print text-sm">Created {created.length}, failed {failed.length}. Passwords are shown once. Print the slips now.</p>
      {failed.length > 0 && (
        <ul className="no-print list-disc pl-5 text-sm text-red-700">{failed.map((r) => <li key={r.line}>Line {r.line} ({r.name}): {r.error}</li>)}</ul>
      )}
      <button type="button" onClick={() => window.print()} className="no-print btn bg-brand text-white">Print credential slips</button>
      <div className="grid gap-3 sm:grid-cols-2 print:grid-cols-2">
        {created.map((r) => (
          <div key={r.line} className="break-inside-avoid rounded border border-dashed border-muted/40 p-3 text-sm">
            <p className="font-semibold">myPNHS account: {r.name}</p>
            <p>Login ID: <code>{r.username}</code></p>
            <p>Temporary password: <code className="font-bold">{r.tempPassword}</code></p>
            <p className="text-xs text-muted">Sign in at the school&apos;s MyPNHS address and set your own password. Keep this slip private.</p>
            {r.warning && <p className="no-print text-xs text-amber-800">{r.warning}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ImportForms({ terms }: { terms: { id: string; label: string; isCurrent: boolean }[] }) {
  const [learnerState, learnerAction, learnerPending] = useActionState(importLearners, EMPTY);
  const [teacherState, teacherAction, teacherPending] = useActionState(importTeachers, EMPTY);
  return (
    <div className="space-y-8">
      <form action={learnerAction} className="card no-print space-y-3">
        <h2 className="font-semibold">Learners</h2>
        <p className="text-sm text-muted">
          Columns: lrn, last_name, first_name, section_name, guardian_full_name, guardian_mobile, guardian_relationship.{' '}
          <a href="/templates/learners.csv" className="text-brand underline">Download template</a>. In Excel, format the LRN column as Text so the digits are kept.
        </p>
        <label className="field">
          Term
          <select name="termId" defaultValue={terms.find((t) => t.isCurrent)?.id} className="input">
            {terms.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </label>
        <input type="file" name="file" accept=".csv,text/csv" required className="block text-sm" />
        <button type="submit" disabled={learnerPending} className="btn bg-brand text-white">{learnerPending ? 'Importing… (keep this tab open)' : 'Import learners'}</button>
      </form>
      <Results state={learnerState} />

      <form action={teacherAction} className="card no-print space-y-3">
        <h2 className="font-semibold">Teachers</h2>
        <p className="text-sm text-muted">
          Columns: employee_id, full_name, position, specialization, is_cross_level (yes/no), email (optional).{' '}
          <a href="/templates/teachers.csv" className="text-brand underline">Download template</a>.
        </p>
        <input type="file" name="file" accept=".csv,text/csv" required className="block text-sm" />
        <button type="submit" disabled={teacherPending} className="btn bg-brand text-white">{teacherPending ? 'Importing…' : 'Import teachers'}</button>
      </form>
      <Results state={teacherState} />
    </div>
  );
}

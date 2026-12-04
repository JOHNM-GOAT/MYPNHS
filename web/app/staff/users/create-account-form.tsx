'use client';

import { useActionState } from 'react';
import { ROLE_LABELS, STAFF_ASSIGNABLE, type StaffAssignableRole } from '@/lib/auth/roles';
import { TempPassword } from '@/components/temp-password';
import { createAccount, type CreateAccountState } from './actions';

export function CreateAccountForm({ programs, assignable }: { programs: { id: string; code: string }[]; assignable: StaffAssignableRole[] }) {
  const [state, action, pending] = useActionState<CreateAccountState, FormData>(createAccount, {});
  return (
    <form action={action} className="card space-y-4">
      <h2 className="font-semibold">Create a staff or teacher account</h2>
      <div className="grid gap-3 md:grid-cols-3">
        <label className="field">Full name<input name="fullName" required className="input" /></label>
        <label className="field">Employee ID (login ID)<input name="username" required className="input" placeholder="T-2019-0147" /></label>
        <label className="field">Email (optional, real DepEd email)<input name="email" type="email" className="input" /></label>
      </div>
      <fieldset className="flex flex-wrap gap-4 text-sm">
        <legend className="mb-1 text-sm font-medium text-ink">Roles</legend>
        {STAFF_ASSIGNABLE.map((r) => (
          <label key={r} className="flex items-center gap-2">
            <input type="checkbox" name="roles" value={r} disabled={!assignable.includes(r)} />
            {ROLE_LABELS[r]}
          </label>
        ))}
      </fieldset>
      <div className="grid gap-3 md:grid-cols-3">
        <label className="field">Position (teachers)<input name="position" className="input" placeholder="Teacher III" /></label>
        <label className="field">Specialization (teachers)<input name="specialization" className="input" placeholder="General Chemistry" /></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isCrossLevel" />Also teaches JHS (cross-level)</label>
      </div>
      {programs.length > 0 && assignable.includes('program_head') && (
        <fieldset className="flex flex-wrap gap-4 text-sm">
          <legend className="mb-1 text-sm font-medium text-ink">Programs (for Program Heads)</legend>
          {programs.map((p) => (
            <label key={p.id} className="flex items-center gap-2"><input type="checkbox" name="programIds" value={p.id} />{p.code}</label>
          ))}
        </fieldset>
      )}
      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      {state.warning && <p className="text-sm text-amber-800">{state.warning}</p>}
      {state.tempPassword && state.username && state.name && (
        <TempPassword name={state.name} username={state.username} password={state.tempPassword} />
      )}
      <button type="submit" disabled={pending} className="btn bg-brand text-white hover:bg-brand-600">
        {pending ? 'Creating…' : 'Create account'}
      </button>
    </form>
  );
}

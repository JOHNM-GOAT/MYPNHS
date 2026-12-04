'use client';

import { useActionState } from 'react';
import { changePassword, type ChangePasswordState } from './actions';

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState<ChangePasswordState, FormData>(changePassword, {});
  return (
    <form action={action} className="space-y-4">
      <label className="field">
        New password
        <input name="password" type="password" autoComplete="new-password" minLength={8} required className="input" />
      </label>
      <label className="field">
        Confirm new password
        <input name="confirm" type="password" autoComplete="new-password" minLength={8} required className="input" />
      </label>
      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      <button type="submit" disabled={pending} className="btn w-full bg-brand text-white hover:bg-brand-600">
        {pending ? 'Saving…' : 'Save new password'}
      </button>
    </form>
  );
}

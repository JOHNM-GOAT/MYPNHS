'use client';

import { useActionState, useState } from 'react';
import { login, type LoginState } from './actions';

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  const [showHelp, setShowHelp] = useState(false);
  return (
    <form action={action} className="space-y-5">
      <label className="field">
        Employee ID, LRN, or mobile number
        <input name="loginId" autoComplete="username" placeholder="e.g. T-2019-0147" required className="input" />
      </label>
      <label className="field">
        Password
        <input name="password" type="password" autoComplete="current-password" required className="input" />
      </label>
      <div className="flex justify-end">
        <button type="button" onClick={() => setShowHelp((v) => !v)} className="text-sm font-semibold text-brand underline underline-offset-2">
          Forgot password?
        </button>
      </div>
      {showHelp && (
        <p className="rounded-xl bg-lavender p-3 text-sm text-muted">Ask your class adviser or the registrar to reset your password.</p>
      )}
      {state.error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{state.error}</p>}
      <button type="submit" disabled={pending} className="btn min-h-14 w-full bg-brand text-base text-white hover:bg-brand-600">
        {pending ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  );
}

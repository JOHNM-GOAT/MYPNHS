'use client';

import { useActionState } from 'react';
import { resetPassword, type ResetState } from './actions';

export function ResetPasswordButton({ userId }: { userId: string }) {
  const [state, action, pending] = useActionState<ResetState, FormData>(resetPassword, {});
  return (
    <form action={action} className="space-y-1">
      <input type="hidden" name="userId" value={userId} />
      <button type="submit" disabled={pending} className="btn border border-line bg-white text-ink hover:bg-lavender">
        {pending ? 'Resetting…' : 'Reset password'}
      </button>
      {state.error && <p className="text-xs text-red-700">{state.error}</p>}
      {state.tempPassword && (
        <p className="text-xs">New temporary password: <code className="text-sm font-bold">{state.tempPassword}</code> (shown once)</p>
      )}
    </form>
  );
}

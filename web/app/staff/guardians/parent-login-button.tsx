'use client';

import { useActionState } from 'react';
import { TempPassword } from '@/components/temp-password';
import { createParentLogin, type ParentLoginState } from './actions';

export function ParentLoginButton({ guardianId }: { guardianId: string }) {
  const [state, action, pending] = useActionState<ParentLoginState, FormData>(createParentLogin, {});
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="guardianId" value={guardianId} />
      {!state.tempPassword && (
        <button type="submit" disabled={pending} className="btn border border-line bg-white text-ink hover:bg-lavender">
          {pending ? 'Creating…' : 'Create parent login'}
        </button>
      )}
      {state.error && <p className="text-xs text-red-700">{state.error}</p>}
      {state.tempPassword && state.username && state.name && <TempPassword name={state.name} username={state.username} password={state.tempPassword} />}
    </form>
  );
}

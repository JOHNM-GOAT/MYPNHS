import type { Metadata } from 'next';
import { ChangePasswordForm } from './change-password-form';
import { SignOutButton } from '@/components/sign-out-button';
import { Seal } from '@/components/brand';

export const metadata: Metadata = { title: 'Change password · MyPNHS' };

export default function ChangePasswordPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-brand-900 p-6">
      <div className="w-full max-w-md space-y-6 rounded-3xl bg-white p-8 shadow-xl">
        <div className="flex items-center gap-3">
          <Seal size={48} />
          <div>
            <p className="font-bold">myPNHS</p>
            <p className="text-sm text-muted">First sign-in</p>
          </div>
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Set your own password</h1>
          <p className="mt-1 text-sm text-muted">Replace the temporary password the school gave you. Use at least 8 characters.</p>
        </div>
        <ChangePasswordForm />
        <SignOutButton />
      </div>
    </main>
  );
}

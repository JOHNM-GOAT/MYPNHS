import { SignOutButton } from '@/components/sign-out-button';
import { Seal } from '@/components/brand';

export default function NoAccessPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="card max-w-sm space-y-4 text-center">
        <Seal size={64} className="mx-auto" />
        <h1 className="text-xl font-bold">No role assigned</h1>
        <p className="text-sm text-muted">Your account has no role yet. Please contact the registrar.</p>
        <SignOutButton className="mx-auto" />
      </div>
    </main>
  );
}

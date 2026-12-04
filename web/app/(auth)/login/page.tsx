import type { Metadata } from 'next';
import { Seal } from '@/components/brand';
import { IconShield } from '@/components/icons';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Sign in · MyPNHS' };

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      {/* Desktop: brand panel (Fig 24a) */}
      <section className="hidden flex-col bg-brand-900 px-16 py-14 text-white lg:flex">
        <p className="flex items-center gap-3 text-2xl font-bold">
          myPNHS <span className="badge bg-accent px-3 py-1 text-sm text-brand-900">Senior High School</span>
        </p>
        <div className="my-auto max-w-xl space-y-6">
          <Seal size={180} />
          <h1 className="text-5xl font-bold leading-[1.1] tracking-tight">
            Schedules and attendance for Paoay National High School, in one place.
          </h1>
          <p className="text-lg leading-relaxed text-white/80">
            CP-SAT class scheduling for the School Head and head teachers, per-subject QR attendance, and SMS alerts to parents.
          </p>
        </div>
        <p className="text-sm text-white/60">Schools Division of Ilocos Norte</p>
      </section>

      <section className="flex flex-col">
        {/* Phone: header card (Fig 24b) */}
        <div className="rounded-b-[2rem] bg-brand-900 px-6 pb-10 pt-12 text-center text-white lg:hidden">
          <Seal size={112} className="mx-auto" />
          <p className="mt-5 text-3xl font-bold">myPNHS</p>
          <p className="mt-2 text-sm text-white/80">QR attendance for Paoay National High School</p>
        </div>

        <div className="flex flex-1 items-start justify-center px-6 py-10 lg:items-center">
          <div className="w-full max-w-md space-y-7">
            <div className="hidden lg:block">
              <h2 className="text-4xl font-bold tracking-tight">Sign in</h2>
              <p className="mt-1 text-muted">Use the account issued by the school.</p>
            </div>
            <LoginForm />
            <div className="hidden gap-3 rounded-2xl bg-lavender/70 p-5 text-sm leading-relaxed text-muted lg:flex">
              <IconShield className="mt-0.5 size-5 shrink-0 text-brand" />
              <p>
                What you see depends on your role. Advisers see their own section; subject teachers see their own subjects.
                Learner data is protected under the Data Privacy Act of 2012.
              </p>
            </div>
            <p className="text-center text-sm text-muted lg:hidden">
              No phone or mobile data? Your subject teacher can still record your attendance manually.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}

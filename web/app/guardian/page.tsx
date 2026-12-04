import { requireRole } from '@/lib/auth/require-user';
import { createClient } from '@/lib/supabase/server';
import { initials } from '@/components/brand';

export default async function GuardianHome() {
  await requireRole(['guardian']);
  const supabase = await createClient();
  const { data: links } = await supabase.from('learner_guardians').select('relationship, learners(user_id, first_name, last_name, lrn)');
  const children = (links ?? []).filter((l) => l.learners);
  return (
    <div className="space-y-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 lg:space-y-0">
      <section className="card space-y-4">
        <h1 className="text-lg font-bold">My children</h1>
        {children.length === 0 && <p className="text-sm text-muted">No learner is linked to your account yet. Please contact the registrar.</p>}
        <ul className="space-y-3">
          {children.map((l) => (
            <li key={l.learners!.user_id} className="flex items-center gap-3 rounded-2xl bg-lavender/70 p-3">
              <span className="grid size-11 place-items-center rounded-full bg-brand text-sm font-bold text-white">
                {initials(`${l.learners!.first_name} ${l.learners!.last_name}`)}
              </span>
              <div>
                <p className="font-semibold">{l.learners!.first_name} {l.learners!.last_name}</p>
                <p className="text-sm text-muted">{l.relationship} · LRN {l.learners!.lrn}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
      <div className="space-y-4">
      <section className="rounded-3xl bg-brand-900 p-6 text-white">
        <p className="text-sm text-white/70">Attendance this week</p>
        <p className="mt-1 text-2xl font-bold">Coming soon</p>
        <p className="mt-2 text-sm text-white/75">You will get an SMS only when your child is absent, late, cuts a class, or is sent home early.</p>
      </section>
      <p className="px-2 text-xs text-muted">You can see only your own child&apos;s attendance. Grades and other records are not shown here.</p>
      </div>
    </div>
  );
}

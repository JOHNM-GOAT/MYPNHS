import { requireRole } from '@/lib/auth/require-user';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { createClient } from '@/lib/supabase/server';
import { Banner, type SearchParams } from '@/components/banner';
import { SubmitButton } from '@/components/submit-button';
import { createProgram, deleteProgram } from './actions';

export default async function ProgramsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireRole(ADMIN_ROLES);
  const supabase = await createClient();
  const { data: programs } = await supabase.from('programs').select('id, code, name').order('code');
  return (
    <section className="max-w-3xl space-y-6">
      <h1 className="page-title">Programs / strands</h1>
      <Banner searchParams={searchParams} />
      <form action={createProgram} className="card grid gap-3 sm:grid-cols-[8rem_1fr_auto] sm:items-end">
        <label className="field">Code<input name="code" required maxLength={20} placeholder="STEM" className="input" /></label>
        <label className="field">Name<input name="name" required maxLength={120} className="input" /></label>
        <SubmitButton>Add</SubmitButton>
      </form>
      <ul className="card divide-y p-0">
        {(programs ?? []).map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-3 p-3">
            <span><b>{p.code}</b> — {p.name}</span>
            <form action={deleteProgram}>
              <input type="hidden" name="id" value={p.id} />
              <SubmitButton variant="danger">Delete</SubmitButton>
            </form>
          </li>
        ))}
      </ul>
    </section>
  );
}

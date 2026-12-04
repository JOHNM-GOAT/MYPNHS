import { requireRole } from '@/lib/auth/require-user';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { createClient } from '@/lib/supabase/server';
import { Banner, type SearchParams } from '@/components/banner';
import { SubmitButton } from '@/components/submit-button';
import { createTerm, setCurrentTerm } from './actions';

export default async function TermsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireRole(ADMIN_ROLES);
  const supabase = await createClient();
  const { data: terms } = await supabase
    .from('terms')
    .select('id, school_year, semester, start_date, end_date, is_current')
    .order('school_year', { ascending: false })
    .order('semester', { ascending: false });
  return (
    <section className="max-w-3xl space-y-6">
      <h1 className="page-title">Terms</h1>
      <Banner searchParams={searchParams} />
      <form action={createTerm} className="card grid gap-3 sm:grid-cols-5 sm:items-end">
        <label className="field">School year<input name="school_year" required placeholder="2026-2027" className="input" /></label>
        <label className="field">
          Semester
          <select name="semester" className="input"><option value="1">1st</option><option value="2">2nd</option></select>
        </label>
        <label className="field">Start<input name="start_date" type="date" required className="input" /></label>
        <label className="field">End<input name="end_date" type="date" required className="input" /></label>
        <SubmitButton>Add term</SubmitButton>
      </form>
      <ul className="card divide-y p-0">
        {(terms ?? []).map((t) => (
          <li key={t.id} className="flex items-center justify-between gap-3 p-3">
            <span>
              S.Y. {t.school_year}, semester {t.semester} · {t.start_date} to {t.end_date}
              {t.is_current && <span className="ml-2 rounded bg-accent px-2 py-0.5 text-xs font-semibold text-brand">Current</span>}
            </span>
            {!t.is_current && (
              <form action={setCurrentTerm}>
                <input type="hidden" name="id" value={t.id} />
                <SubmitButton variant="secondary">Make current</SubmitButton>
              </form>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

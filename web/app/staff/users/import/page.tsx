import { requireRole } from '@/lib/auth/require-user';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { createClient } from '@/lib/supabase/server';
import { ImportForms } from './import-forms';

// Imports create many accounts in one action; allow up to 5 minutes.
export const maxDuration = 300;

export default async function ImportPage() {
  await requireRole(ADMIN_ROLES);
  const supabase = await createClient();
  const { data: terms } = await supabase
    .from('terms')
    .select('id, school_year, semester, is_current')
    .order('school_year', { ascending: false })
    .order('semester', { ascending: false });
  return (
    <section className="max-w-4xl space-y-6">
      <h1 className="no-print text-2xl font-semibold">Import accounts from CSV</h1>
      <p className="no-print text-sm text-muted">
        The whole file is checked first. If any row has an error, nothing is imported. Guardians are created as
        <b> not verified</b> and <b>without SMS consent</b>. Verify them on the Guardian contacts screen.
      </p>
      <ImportForms
        terms={(terms ?? []).map((t) => ({ id: t.id, label: `S.Y. ${t.school_year} · semester ${t.semester}`, isCurrent: t.is_current }))}
      />
    </section>
  );
}

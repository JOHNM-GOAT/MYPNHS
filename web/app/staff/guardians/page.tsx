import { requireRole } from '@/lib/auth/require-user';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { maskMobile } from '@/lib/format';
import { createClient } from '@/lib/supabase/server';
import { Banner, type SearchParams } from '@/components/banner';
import { SubmitButton } from '@/components/submit-button';
import { addGuardian, unlinkLearner, updateMobile } from './actions';
import { ParentLoginButton } from './parent-login-button';

export default async function GuardiansPage({ searchParams }: { searchParams: SearchParams }) {
  await requireRole(ADMIN_ROLES);
  const supabase = await createClient();
  const { data: guardians } = await supabase
    .from('guardians')
    .select('id, full_name, mobile_e164, is_verified, sms_consent, user_id, learner_guardians(relationship, learners(user_id, lrn, first_name, last_name))')
    .order('full_name');
  const list = guardians ?? [];
  const verified = list.filter((g) => g.is_verified).length;
  const noNumber = list.filter((g) => !g.mobile_e164).length;
  return (
    <section className="space-y-6">
      <h1 className="page-title">Guardian contacts</h1>
      <p className="text-sm text-muted">Only verified numbers with SMS consent will receive attendance SMS. Teachers and learners never see these numbers (Data Privacy Act of 2012).</p>
      <Banner searchParams={searchParams} />
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card"><p className="text-sm text-muted">Guardians</p><p className="text-3xl font-bold">{list.length}</p></div>
        <div className="card"><p className="text-sm text-muted">Verified</p><p className="text-3xl font-bold text-green-700">{verified}</p></div>
        <div className="card"><p className="text-sm text-muted">No number</p><p className="text-3xl font-bold text-red-700">{noNumber}</p></div>
      </div>
      <form action={addGuardian} className="card grid gap-3 md:grid-cols-5 md:items-end">
        <label className="field">Guardian full name<input name="fullName" required className="input" /></label>
        <label className="field">Mobile<input name="mobile" required className="input" placeholder="09171234567" /></label>
        <label className="field">Learner LRN<input name="lrn" required className="input" inputMode="numeric" /></label>
        <label className="field">Relationship<input name="relationship" className="input" placeholder="Mother" /></label>
        <SubmitButton>Add and link</SubmitButton>
      </form>
      <div className="card overflow-x-auto p-0">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="bg-lavender text-xs uppercase text-muted">
            <tr><th className="p-3">Guardian</th><th className="p-3">Mobile</th><th className="p-3">Status</th><th className="p-3">Learners</th><th className="p-3">Login</th></tr>
          </thead>
          <tbody>
            {list.map((g) => (
              <tr key={g.id} className="border-t align-top">
                <td className="p-3 font-medium">{g.full_name}</td>
                <td className="p-3">
                  <p>{maskMobile(g.mobile_e164)}</p>
                  <details className="mt-1 text-xs">
                    <summary className="cursor-pointer text-brand underline">Change number</summary>
                    <form action={updateMobile} className="mt-2 flex gap-2">
                      <input type="hidden" name="guardianId" value={g.id} />
                      <input name="mobile" required className="input w-40" placeholder="09171234567" />
                      <SubmitButton variant="secondary">Save</SubmitButton>
                    </form>
                  </details>
                </td>
                <td className="p-3 text-xs">
                  <p className={g.is_verified ? 'text-green-700' : 'text-amber-700'}>{g.is_verified ? 'Verified' : 'Not verified'}</p>
                  <p className={g.sms_consent ? 'text-green-700' : 'text-muted'}>{g.sms_consent ? 'SMS consent on file' : 'No SMS consent'}</p>
                </td>
                <td className="p-3">
                  <ul className="space-y-1">
                    {g.learner_guardians.map((lg) =>
                      lg.learners ? (
                        <li key={lg.learners.user_id} className="flex items-center gap-2 text-xs">
                          {lg.learners.first_name} {lg.learners.last_name} ({lg.relationship})
                          <form action={unlinkLearner}>
                            <input type="hidden" name="guardianId" value={g.id} />
                            <input type="hidden" name="learnerId" value={lg.learners.user_id} />
                            <button type="submit" className="text-red-700 underline">unlink</button>
                          </form>
                        </li>
                      ) : null,
                    )}
                  </ul>
                </td>
                <td className="p-3">{g.user_id ? <span className="text-xs text-green-700">Has login</span> : <ParentLoginButton guardianId={g.id} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

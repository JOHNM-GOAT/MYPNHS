import Link from 'next/link';
import { requireRole } from '@/lib/auth/require-user';
import { ADMIN_ROLES, APP_ROLES, ROLE_LABELS, STAFF_ASSIGNABLE, type AppRole } from '@/lib/auth/roles';
import { canAssignRole, canManageAccount } from '@/lib/auth/role-rules';
import { createClient } from '@/lib/supabase/server';
import { Banner, type SearchParams } from '@/components/banner';
import { SubmitButton } from '@/components/submit-button';
import { CreateAccountForm } from './create-account-form';
import { ResetPasswordButton } from './reset-password-button';
import { setActive, setProgramScope, setRoles } from './actions';

export default async function UsersPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requireRole(ADMIN_ROLES);
  const sp = await searchParams;
  const roleFilter = typeof sp.role === 'string' && (APP_ROLES as readonly string[]).includes(sp.role) ? (sp.role as AppRole) : null;
  const q = typeof sp.q === 'string' ? sp.q.trim().toLowerCase() : '';
  const supabase = await createClient();
  const [{ data: users }, { data: programs }, { data: scopes }] = await Promise.all([
    supabase.from('profiles').select('id, username, full_name, is_active, user_roles(role)').order('full_name'),
    supabase.from('programs').select('id, code').order('code'),
    supabase.from('program_heads').select('user_id, program_id'),
  ]);
  const rows = (users ?? [])
    .map((u) => ({ ...u, roles: u.user_roles.map((r) => r.role) as AppRole[] }))
    .filter((u) => !roleFilter || u.roles.includes(roleFilter))
    .filter((u) => !q || u.full_name.toLowerCase().includes(q) || u.username.includes(q));
  const assignable = STAFF_ASSIGNABLE.filter((r) => canAssignRole(actor.roles, r));

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">Users and access</h1>
        <Link href="/staff/users/import" className="btn bg-brand text-white hover:bg-brand-600">Import learners / teachers (CSV)</Link>
      </div>
      <Banner searchParams={searchParams} />
      <CreateAccountForm programs={programs ?? []} assignable={[...assignable]} />

      <form className="flex flex-wrap items-end gap-3" method="get">
        <label className="field">Search<input name="q" defaultValue={q} className="input" placeholder="name or login ID" /></label>
        <label className="field">
          Role
          <select name="role" defaultValue={roleFilter ?? ''} className="input">
            <option value="">All roles</option>
            {APP_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
          </select>
        </label>
        <button type="submit" className="btn border border-line bg-white">Filter</button>
      </form>

      <p className="text-sm text-muted">Showing {Math.min(rows.length, 200)} of {rows.length} accounts.</p>
      <div className="card overflow-x-auto p-0">
        <table className="w-full min-w-[52rem] text-left text-sm">
          <thead className="bg-lavender text-xs uppercase text-muted">
            <tr><th className="p-3">Person</th><th className="p-3">Roles</th><th className="p-3">Account</th></tr>
          </thead>
          <tbody>
            {rows.slice(0, 200).map((u) => (
              <tr key={u.id} className="border-t align-top">
                <td className="p-3">
                  <p className="font-medium">{u.full_name}</p>
                  <p className="text-xs text-muted">{u.username}</p>
                  {!u.is_active && <p className="text-xs font-semibold text-red-700">Inactive</p>}
                </td>
                <td className="p-3">
                  <form action={setRoles} className="flex flex-wrap items-center gap-3">
                    <input type="hidden" name="userId" value={u.id} />
                    {STAFF_ASSIGNABLE.map((role) => {
                      const checked = u.roles.includes(role);
                      const allowed = canAssignRole(actor.roles, role);
                      return (
                        <label key={role} className="flex items-center gap-1 text-xs">
                          <input type="checkbox" name="roles" value={role} defaultChecked={checked} disabled={!allowed} />
                          {ROLE_LABELS[role]}
                          {!allowed && checked && <input type="hidden" name="roles" value={role} />}
                        </label>
                      );
                    })}
                    {u.roles
                      .filter((r) => r === 'learner' || r === 'guardian')
                      .map((r) => <span key={r} className="rounded bg-lavender px-2 py-0.5 text-xs">{ROLE_LABELS[r]}</span>)}
                    <SubmitButton variant="secondary">Save roles</SubmitButton>
                  </form>
                  {u.roles.includes('program_head') && actor.roles.includes('school_head') && (
                    <form action={setProgramScope} className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                      <input type="hidden" name="userId" value={u.id} />
                      <span>Programs:</span>
                      {(programs ?? []).map((p) => (
                        <label key={p.id} className="flex items-center gap-1">
                          <input
                            type="checkbox"
                            name="programIds"
                            value={p.id}
                            defaultChecked={(scopes ?? []).some((s) => s.user_id === u.id && s.program_id === p.id)}
                          />
                          {p.code}
                        </label>
                      ))}
                      <SubmitButton variant="secondary">Save programs</SubmitButton>
                    </form>
                  )}
                </td>
                <td className="p-3">
                  {u.id !== actor.id && canManageAccount(actor.roles, u.roles) && (
                    <div className="flex flex-col gap-2">
                      <ResetPasswordButton userId={u.id} />
                      <form action={setActive}>
                        <input type="hidden" name="userId" value={u.id} />
                        <input type="hidden" name="active" value={u.is_active ? 'false' : 'true'} />
                        <SubmitButton variant={u.is_active ? 'danger' : 'secondary'}>{u.is_active ? 'Deactivate' : 'Reactivate'}</SubmitButton>
                      </form>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

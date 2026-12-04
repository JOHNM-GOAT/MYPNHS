import { requireRole } from '@/lib/auth/require-user';
import { GUARDIAN_TABS, RoleShell } from '@/components/role-shell';

export default async function GuardianLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole(['guardian']);
  return <RoleShell title="Parent" name={user.fullName} tabs={GUARDIAN_TABS}>{children}</RoleShell>;
}

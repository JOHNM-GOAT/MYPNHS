import { requireRole } from '@/lib/auth/require-user';
import { LEARNER_TABS, RoleShell } from '@/components/role-shell';

export default async function LearnerLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole(['learner']);
  return <RoleShell title="Learner" name={user.fullName} tabs={LEARNER_TABS}>{children}</RoleShell>;
}

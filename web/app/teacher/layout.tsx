import { requireRole } from '@/lib/auth/require-user';
import { RoleShell, TEACHER_TABS } from '@/components/role-shell';

export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole(['teacher']);
  return <RoleShell title="Teacher" name={user.fullName} tabs={TEACHER_TABS}>{children}</RoleShell>;
}

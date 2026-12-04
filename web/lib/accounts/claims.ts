import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';

/** Mirrors user_roles into app_metadata.roles (routing only) and merges optional extra flags. */
export async function syncRoleClaims(userId: string, extra: Record<string, unknown> = {}): Promise<void> {
  const admin = createAdminClient();
  const [{ data: roles }, { data: user, error: getErr }] = await Promise.all([
    admin.from('user_roles').select('role').eq('user_id', userId),
    admin.auth.admin.getUserById(userId),
  ]);
  if (getErr) throw getErr;
  const app_metadata = {
    ...(user.user?.app_metadata ?? {}),
    roles: (roles ?? []).map((r) => r.role),
    ...extra,
  };
  const { error } = await admin.auth.admin.updateUserById(userId, { app_metadata });
  if (error) throw error;
}

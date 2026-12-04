import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { normalizeLoginId } from './username';

/** Maps an Employee ID / LRN / mobile / email to the auth email. Returns null if unknown. */
export async function resolveLoginEmail(raw: string): Promise<string | null> {
  const id = normalizeLoginId(raw);
  if (id.includes('@')) return id;
  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('id').eq('username', id).maybeSingle();
  if (!profile) return null;
  const { data } = await admin.auth.admin.getUserById(profile.id);
  return data.user?.email ?? null;
}

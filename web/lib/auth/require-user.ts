import 'server-only';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { homeFor } from './route-guard';
import type { AppRole } from './roles';

export type CurrentUser = { id: string; fullName: string; roles: AppRole[]; mustChangePassword: boolean };

/** Identity from verified JWT claims; roles from the database (source of truth). */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  if (error || !sub) return null;
  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, user_roles(role)')
    .eq('id', sub)
    .maybeSingle();
  return {
    id: sub,
    fullName: profile?.full_name ?? '',
    roles: (profile?.user_roles ?? []).map((r) => r.role),
    // API routes are outside proxy.ts, so they check this themselves.
    mustChangePassword: data.claims.app_metadata?.must_change_password === true,
  };
}

export async function requireRole(allowed: AppRole[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (!user.roles.some((r) => allowed.includes(r))) redirect(homeFor(user.roles));
  return user;
}

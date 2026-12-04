import 'server-only';
import type { createClient } from '@/lib/supabase/server';
import type { CurrentUser } from '@/lib/auth/require-user';

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Roles that may monitor attendance (Table 5: registrar may NOT read attendance). */
export const MONITOR_ROLES = ['school_head', 'program_head'] as const;

/** Sections of the current school year this user monitors: all for the School Head, own programs for a program head. */
export async function monitoredSections(supabase: Supabase, user: CurrentUser) {
  const { data: term } = await supabase.from('terms').select('id, school_year').eq('is_current', true).maybeSingle();
  if (!term) return { term: null, sections: [] as { id: string; name: string; grade_level: number }[] };
  let q = supabase.from('sections').select('id, name, grade_level, program_id').eq('school_year', term.school_year).order('grade_level').order('name');
  if (!user.roles.includes('school_head')) {
    const { data: ph } = await supabase.from('program_heads').select('program_id').eq('user_id', user.id);
    q = q.in('program_id', (ph ?? []).map((p) => p.program_id));
  }
  const { data } = await q;
  return { term, sections: (data ?? []).map(({ id, name, grade_level }) => ({ id, name, grade_level })) };
}

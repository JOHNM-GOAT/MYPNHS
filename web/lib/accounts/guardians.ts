import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/database.types';

/** Reuses a guardian with the same mobile (siblings) or creates one (unverified, no consent), then links the learner. */
export async function linkGuardian(
  supabase: SupabaseClient<Database>,
  learnerId: string,
  fullName: string,
  mobileE164: string,
  relationship: string,
): Promise<string | null> {
  const { data: existing } = await supabase.from('guardians').select('id').eq('mobile_e164', mobileE164).limit(1).maybeSingle();
  let guardianId = existing?.id;
  if (!guardianId) {
    const { data, error } = await supabase.from('guardians').insert({ full_name: fullName, mobile_e164: mobileE164 }).select('id').single();
    if (error) return `Guardian not saved: ${error.message}`;
    guardianId = data.id;
  }
  const { error } = await supabase.from('learner_guardians').insert({ learner_id: learnerId, guardian_id: guardianId, relationship });
  if (error && error.code !== '23505') return `Guardian link failed: ${error.message}`;
  return null;
}

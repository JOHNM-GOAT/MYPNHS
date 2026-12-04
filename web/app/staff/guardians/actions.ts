'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { requireRole } from '@/lib/auth/require-user';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { e164ToLocal, isLrn, normalizePhMobile, toE164 } from '@/lib/auth/username';
import { createClient } from '@/lib/supabase/server';
import { linkGuardian } from '@/lib/accounts/guardians';
import { provisionAccount } from '@/lib/accounts/provision';
import { done, fail } from '@/lib/actions/result';

const PATH = '/staff/guardians';
const str = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();

export async function addGuardian(formData: FormData) {
  await requireRole(ADMIN_ROLES);
  const fullName = str(formData, 'fullName');
  const relationship = str(formData, 'relationship') || 'Guardian';
  const lrn = str(formData, 'lrn');
  const mobile9 = normalizePhMobile(str(formData, 'mobile'));
  if (fullName.length < 2) fail(PATH, 'Enter the guardian\'s full name.');
  if (!mobile9) fail(PATH, 'Enter a PH mobile number like 09171234567.');
  if (!isLrn(lrn)) fail(PATH, 'Enter the learner\'s 12-digit LRN.');
  const supabase = await createClient();
  const { data: learner } = await supabase.from('learners').select('user_id').eq('lrn', lrn).maybeSingle();
  if (!learner) fail(PATH, 'No learner with that LRN.');
  const err = await linkGuardian(supabase, learner.user_id, fullName, toE164(mobile9), relationship);
  if (err) fail(PATH, err);
  done(PATH, 'Guardian saved and linked.');
}

export async function updateMobile(formData: FormData) {
  await requireRole(ADMIN_ROLES);
  const id = z.guid().safeParse(formData.get('guardianId'));
  const mobile9 = normalizePhMobile(str(formData, 'mobile'));
  if (!id.success) fail(PATH, 'Invalid guardian.');
  if (!mobile9) fail(PATH, 'Enter a PH mobile number like 09171234567.');
  const supabase = await createClient();
  const { error } = await supabase
    .from('guardians')
    .update({ mobile_e164: toE164(mobile9), is_verified: false, verified_at: null, verified_by: null })
    .eq('id', id.data);
  if (error) fail(PATH, error.message);
  done(PATH, 'Mobile number updated. It must be verified again before SMS is sent.');
}

export async function unlinkLearner(formData: FormData) {
  await requireRole(ADMIN_ROLES);
  const guardianId = z.guid().safeParse(formData.get('guardianId'));
  const learnerId = z.guid().safeParse(formData.get('learnerId'));
  if (!guardianId.success || !learnerId.success) fail(PATH, 'Invalid link.');
  const supabase = await createClient();
  const { error } = await supabase.from('learner_guardians').delete().eq('guardian_id', guardianId.data).eq('learner_id', learnerId.data);
  if (error) fail(PATH, error.message);
  done(PATH, 'Learner unlinked.');
}

export type ParentLoginState = { error?: string; name?: string; username?: string; tempPassword?: string };

export async function createParentLogin(_prev: ParentLoginState, formData: FormData): Promise<ParentLoginState> {
  const actor = await requireRole(ADMIN_ROLES);
  const id = z.guid().safeParse(formData.get('guardianId'));
  if (!id.success) return { error: 'Invalid guardian.' };
  const supabase = await createClient();
  const { data: g } = await supabase.from('guardians').select('id, full_name, mobile_e164, user_id').eq('id', id.data).maybeSingle();
  if (!g) return { error: 'Guardian not found.' };
  if (g.user_id) return { error: 'This guardian already has a login.' };
  if (!g.mobile_e164) return { error: 'Add a mobile number first. It becomes the login ID.' };
  const res = await provisionAccount({
    actorId: actor.id, username: e164ToLocal(g.mobile_e164), fullName: g.full_name, roles: ['guardian'], guardianId: g.id,
  });
  if (!res.ok) return { error: res.error };
  revalidatePath(PATH);
  return { name: g.full_name, username: res.username, tempPassword: res.tempPassword };
}

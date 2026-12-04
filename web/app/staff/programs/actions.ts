'use server';

import { z } from 'zod';
import { requireRole } from '@/lib/auth/require-user';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { createClient } from '@/lib/supabase/server';
import { done, fail } from '@/lib/actions/result';

const PATH = '/staff/programs';
const Schema = z.object({
  code: z.string().trim().min(1).max(20).transform((s) => s.toUpperCase()),
  name: z.string().trim().min(1).max(120),
});

export async function createProgram(formData: FormData) {
  await requireRole(ADMIN_ROLES);
  const parsed = Schema.safeParse({ code: formData.get('code'), name: formData.get('name') });
  if (!parsed.success) fail(PATH, 'Enter a code and a name.');
  const supabase = await createClient();
  const { error } = await supabase.from('programs').insert(parsed.data);
  if (error) fail(PATH, error.code === '23505' ? 'That code already exists.' : error.message);
  done(PATH, 'Program added.');
}

export async function deleteProgram(formData: FormData) {
  await requireRole(ADMIN_ROLES);
  const id = z.guid().safeParse(formData.get('id'));
  if (!id.success) fail(PATH, 'Invalid program.');
  const supabase = await createClient();
  const { error } = await supabase.from('programs').delete().eq('id', id.data);
  if (error) fail(PATH, error.code === '23503' ? 'Cannot delete: sections or subjects use this program.' : error.message);
  done(PATH, 'Program deleted.');
}

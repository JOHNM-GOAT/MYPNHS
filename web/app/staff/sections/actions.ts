'use server';

import { z } from 'zod';
import { requireRole } from '@/lib/auth/require-user';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { createClient } from '@/lib/supabase/server';
import { done, fail } from '@/lib/actions/result';

const PATH = '/staff/sections';
const optionalId = z.preprocess((v) => (v === '' || v == null ? null : v), z.guid().nullable());
const Schema = z.object({
  school_year: z.string().regex(/^\d{4}-\d{4}$/),
  grade_level: z.coerce.number().int().refine((n) => n === 11 || n === 12, 'Grade must be 11 or 12.'),
  program_id: z.guid(),
  name: z.string().trim().min(1).max(60),
  adviser_id: optionalId,
  home_room_id: optionalId,
});

export async function createSection(formData: FormData) {
  await requireRole(ADMIN_ROLES);
  const parsed = Schema.safeParse({
    school_year: formData.get('school_year'),
    grade_level: formData.get('grade_level'),
    program_id: formData.get('program_id'),
    name: formData.get('name'),
    adviser_id: formData.get('adviser_id'),
    home_room_id: formData.get('home_room_id'),
  });
  if (!parsed.success) fail(PATH, parsed.error.issues[0]?.message ?? 'Check the section details.');
  const supabase = await createClient();
  const { error } = await supabase.from('sections').insert(parsed.data);
  if (error) fail(PATH, error.code === '23505' ? 'A section with that name already exists for that school year.' : error.message);
  done(PATH, 'Section added.');
}

export async function deleteSection(formData: FormData) {
  await requireRole(ADMIN_ROLES);
  const id = z.guid().safeParse(formData.get('id'));
  if (!id.success) fail(PATH, 'Invalid section.');
  const supabase = await createClient();
  const { error } = await supabase.from('sections').delete().eq('id', id.data);
  if (error) fail(PATH, error.code === '23503' ? 'Cannot delete: learners or loads use this section.' : error.message);
  done(PATH, 'Section deleted.');
}

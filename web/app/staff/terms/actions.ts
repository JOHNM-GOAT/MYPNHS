'use server';

import { z } from 'zod';
import { requireRole } from '@/lib/auth/require-user';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { createClient } from '@/lib/supabase/server';
import { done, fail } from '@/lib/actions/result';

const PATH = '/staff/terms';
const Schema = z
  .object({
    school_year: z.string().regex(/^\d{4}-\d{4}$/, 'School year must look like 2026-2027.'),
    semester: z.coerce.number().int().min(1).max(2),
    start_date: z.iso.date(),
    end_date: z.iso.date(),
  })
  .refine((v) => Number(v.school_year.slice(5)) === Number(v.school_year.slice(0, 4)) + 1, {
    message: 'School year must be two consecutive years, e.g. 2026-2027.',
  })
  .refine((v) => v.end_date > v.start_date, { message: 'End date must be after the start date.' });

export async function createTerm(formData: FormData) {
  await requireRole(ADMIN_ROLES);
  const parsed = Schema.safeParse({
    school_year: formData.get('school_year'),
    semester: formData.get('semester'),
    start_date: formData.get('start_date'),
    end_date: formData.get('end_date'),
  });
  if (!parsed.success) fail(PATH, parsed.error.issues[0]?.message ?? 'Check the term details.');
  const supabase = await createClient();
  const { error } = await supabase.from('terms').insert(parsed.data);
  if (error) fail(PATH, error.code === '23505' ? 'That term already exists.' : error.message);
  done(PATH, 'Term added.');
}

export async function setCurrentTerm(formData: FormData) {
  await requireRole(ADMIN_ROLES);
  const id = z.guid().safeParse(formData.get('id'));
  if (!id.success) fail(PATH, 'Invalid term.');
  const supabase = await createClient();
  const { error: clearErr } = await supabase.from('terms').update({ is_current: false }).eq('is_current', true);
  if (clearErr) fail(PATH, clearErr.message);
  const { error } = await supabase.from('terms').update({ is_current: true }).eq('id', id.data);
  if (error) fail(PATH, error.message);
  done(PATH, 'Current term updated.');
}

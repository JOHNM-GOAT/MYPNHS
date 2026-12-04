'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { requireRole } from '@/lib/auth/require-user';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { toE164 } from '@/lib/auth/username';
import { createClient } from '@/lib/supabase/server';
import { provisionAccount } from '@/lib/accounts/provision';
import { linkGuardian } from '@/lib/accounts/guardians';
import { parseLearnerCsv, parseTeacherCsv, type CsvError } from '@/lib/accounts/csv';

export type ImportResult = { line: number; name: string; username?: string; tempPassword?: string; error?: string; warning?: string };
export type ImportState = { results: ImportResult[]; errors: CsvError[] };

const MAX_BYTES = 1_000_000;

async function readCsv(formData: FormData): Promise<string | CsvError[]> {
  const file = formData.get('file');
  if (!(file instanceof File) || file.size === 0) return [{ line: 0, message: 'Choose a CSV file.' }];
  if (file.size > MAX_BYTES) return [{ line: 0, message: 'File is larger than 1 MB. Split it by section.' }];
  return file.text();
}

export async function importLearners(_prev: ImportState, formData: FormData): Promise<ImportState> {
  const actor = await requireRole(ADMIN_ROLES);
  const termId = z.guid().safeParse(formData.get('termId'));
  if (!termId.success) return { results: [], errors: [{ line: 0, message: 'Choose a term.' }] };
  const text = await readCsv(formData);
  if (typeof text !== 'string') return { results: [], errors: text };
  const { rows, errors } = parseLearnerCsv(text);
  if (errors.length) return { results: [], errors };

  const supabase = await createClient();
  const { data: term } = await supabase.from('terms').select('id, school_year').eq('id', termId.data).maybeSingle();
  if (!term) return { results: [], errors: [{ line: 0, message: 'Term not found.' }] };
  const { data: sections } = await supabase.from('sections').select('id, name').eq('school_year', term.school_year);
  const byName = new Map((sections ?? []).map((s) => [s.name.trim().toLowerCase(), s.id]));
  const unknown = rows.filter((r) => !byName.has(r.sectionName.toLowerCase()));
  if (unknown.length) {
    return { results: [], errors: unknown.map((r) => ({ line: r.line, message: `Unknown section "${r.sectionName}" for S.Y. ${term.school_year}` })) };
  }

  const results: ImportResult[] = [];
  for (const r of rows) {
    const name = `${r.firstName} ${r.lastName}`;
    const { data: existing } = await supabase.from('learners').select('user_id').eq('lrn', r.lrn).maybeSingle();
    if (existing) { results.push({ line: r.line, name, error: 'This LRN already has an account.' }); continue; }
    const acc = await provisionAccount({
      actorId: actor.id, username: r.lrn, fullName: name, roles: ['learner'],
      learner: { lrn: r.lrn, firstName: r.firstName, lastName: r.lastName },
    });
    if (!acc.ok) { results.push({ line: r.line, name, error: acc.error }); continue; }
    const warnings: string[] = [];
    const { error: enrollErr } = await supabase
      .from('enrollments')
      .insert({ term_id: term.id, learner_id: acc.userId, section_id: byName.get(r.sectionName.toLowerCase())! });
    if (enrollErr) warnings.push(`Enrollment failed: ${enrollErr.message}`);
    if (r.guardianFullName && r.guardianMobile9) {
      const gErr = await linkGuardian(supabase, acc.userId, r.guardianFullName, toE164(r.guardianMobile9), r.guardianRelationship ?? 'Guardian');
      if (gErr) warnings.push(gErr);
    }
    results.push({ line: r.line, name, username: acc.username, tempPassword: acc.tempPassword, warning: warnings.join(' ') || undefined });
  }
  revalidatePath('/staff/users');
  return { results, errors: [] };
}

export async function importTeachers(_prev: ImportState, formData: FormData): Promise<ImportState> {
  const actor = await requireRole(ADMIN_ROLES);
  const text = await readCsv(formData);
  if (typeof text !== 'string') return { results: [], errors: text };
  const { rows, errors } = parseTeacherCsv(text);
  if (errors.length) return { results: [], errors };
  const results: ImportResult[] = [];
  for (const r of rows) {
    const acc = await provisionAccount({
      actorId: actor.id, username: r.employeeId, fullName: r.fullName, roles: ['teacher'], email: r.email,
      teacher: { employeeId: r.employeeId, position: r.position, specialization: r.specialization, isCrossLevel: r.isCrossLevel },
    });
    results.push(acc.ok
      ? { line: r.line, name: r.fullName, username: acc.username, tempPassword: acc.tempPassword }
      : { line: r.line, name: r.fullName, error: acc.error });
  }
  revalidatePath('/staff/users');
  return { results, errors: [] };
}

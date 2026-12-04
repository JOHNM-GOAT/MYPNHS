'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { requireRole } from '@/lib/auth/require-user';
import { ADMIN_ROLES, ROLE_LABELS, STAFF_ASSIGNABLE, type AppRole } from '@/lib/auth/roles';
import { canAssignRole, canChangeRoles, canManageAccount } from '@/lib/auth/role-rules';
import { isLrn, normalizePhMobile } from '@/lib/auth/username';
import { generateTempPassword } from '@/lib/auth/password';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { provisionAccount } from '@/lib/accounts/provision';
import { syncRoleClaims } from '@/lib/accounts/claims';
import { rpcMessage } from '@/lib/accounts/messages';
import { done, fail } from '@/lib/actions/result';

const PATH = '/staff/users';
const str = (fd: FormData, k: string) => String(fd.get(k) ?? '');

export type CreateAccountState = { error?: string; name?: string; username?: string; tempPassword?: string; warning?: string };

const CreateSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter the full name.').max(100),
  username: z
    .string()
    .trim()
    .min(3, 'Employee ID is too short.')
    .max(50)
    .regex(/^[A-Za-z0-9._-]+$/, 'Employee ID may use letters, numbers, dot, dash and underscore only.')
    .refine((v) => !isLrn(v) && !normalizePhMobile(v), 'Employee ID must not look like an LRN or a mobile number.'),
  email: z.union([z.literal(''), z.email('Enter a valid email or leave it blank.')]),
  roles: z.array(z.enum(STAFF_ASSIGNABLE)).min(1, 'Choose at least one role.'),
  position: z.string().trim().max(60),
  specialization: z.string().trim().max(120),
  isCrossLevel: z.boolean(),
  programIds: z.array(z.guid()),
});

export async function createAccount(_prev: CreateAccountState, formData: FormData): Promise<CreateAccountState> {
  const actor = await requireRole(ADMIN_ROLES);
  const parsed = CreateSchema.safeParse({
    fullName: str(formData, 'fullName'),
    username: str(formData, 'username'),
    email: str(formData, 'email'),
    roles: formData.getAll('roles'),
    position: str(formData, 'position'),
    specialization: str(formData, 'specialization'),
    isCrossLevel: formData.get('isCrossLevel') === 'on',
    programIds: formData.getAll('programIds'),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Check the form.' };
  const d = parsed.data;
  const forbidden = d.roles.filter((r) => !canAssignRole(actor.roles, r));
  if (forbidden.length) return { error: `You cannot assign: ${forbidden.map((r) => ROLE_LABELS[r]).join(', ')}.` };

  const res = await provisionAccount({
    actorId: actor.id,
    username: d.username,
    fullName: d.fullName,
    roles: d.roles,
    email: d.email || null,
    teacher: d.roles.includes('teacher')
      ? { employeeId: d.username, position: d.position || 'Teacher I', specialization: d.specialization || null, isCrossLevel: d.isCrossLevel }
      : undefined,
  });
  if (!res.ok) return { error: res.error };

  let warning: string | undefined;
  if (d.roles.includes('program_head') && d.programIds.length > 0) {
    const supabase = await createClient();
    const { error } = await supabase
      .from('program_heads')
      .insert(d.programIds.map((programId) => ({ user_id: res.userId, program_id: programId })));
    if (error) warning = `Account created, but programs were not saved: ${error.message}`;
  }
  revalidatePath(PATH);
  return { name: d.fullName, username: res.username, tempPassword: res.tempPassword, warning };
}

export async function setRoles(formData: FormData) {
  const actor = await requireRole(ADMIN_ROLES);
  const userId = z.guid().safeParse(formData.get('userId'));
  const requested = z.array(z.enum(STAFF_ASSIGNABLE)).safeParse(formData.getAll('roles'));
  if (!userId.success || !requested.success) fail(PATH, 'Invalid role change.');
  const admin = createAdminClient();
  const { data: current } = await admin.from('user_roles').select('role').eq('user_id', userId.data);
  const before: AppRole[] = (current ?? []).map((r) => r.role);
  const fixed = before.filter((r) => r === 'learner' || r === 'guardian');
  const after: AppRole[] = [...new Set<AppRole>([...fixed, ...requested.data])];
  if (!canChangeRoles(actor.roles, before, after)) fail(PATH, rpcMessage('NOT_ALLOWED'));
  const { data: profile } = await admin.from('profiles').select('username').eq('id', userId.data).single();
  const { data, error } = await admin.rpc('set_user_roles', {
    p_actor: actor.id,
    p_user: userId.data,
    p_roles: after,
    p_employee_id: profile?.username,
  });
  const result = (data as { result?: string } | null)?.result;
  if (error || result !== 'OK') fail(PATH, error ? error.message : rpcMessage(result));
  await syncRoleClaims(userId.data);
  done(PATH, 'Roles updated.');
}

export async function setProgramScope(formData: FormData) {
  await requireRole(['school_head']);
  const userId = z.guid().safeParse(formData.get('userId'));
  const programIds = z.array(z.guid()).safeParse(formData.getAll('programIds'));
  if (!userId.success || !programIds.success) fail(PATH, 'Invalid program selection.');
  const supabase = await createClient();
  const { error: delErr } = await supabase.from('program_heads').delete().eq('user_id', userId.data);
  if (delErr) fail(PATH, delErr.message);
  if (programIds.data.length > 0) {
    const { error } = await supabase
      .from('program_heads')
      .insert(programIds.data.map((programId) => ({ user_id: userId.data, program_id: programId })));
    if (error) fail(PATH, error.message);
  }
  done(PATH, 'Program scope updated.');
}

export type ResetState = { error?: string; tempPassword?: string };

export async function resetPassword(_prev: ResetState, formData: FormData): Promise<ResetState> {
  const actor = await requireRole(ADMIN_ROLES);
  const id = z.guid().safeParse(formData.get('userId'));
  if (!id.success) return { error: 'Invalid user.' };
  if (id.data === actor.id) return { error: 'Use "Change password" for your own account.' };
  const admin = createAdminClient();
  const { data: roles } = await admin.from('user_roles').select('role').eq('user_id', id.data);
  if (!canManageAccount(actor.roles, (roles ?? []).map((r) => r.role))) return { error: 'You cannot reset this account.' };
  const tempPassword = generateTempPassword();
  const { error } = await admin.auth.admin.updateUserById(id.data, { password: tempPassword });
  if (error) return { error: error.message };
  await syncRoleClaims(id.data, { must_change_password: true });
  return { tempPassword };
}

export async function setActive(formData: FormData) {
  const actor = await requireRole(ADMIN_ROLES);
  const id = z.guid().safeParse(formData.get('userId'));
  const active = formData.get('active') === 'true';
  if (!id.success) fail(PATH, 'Invalid user.');
  if (id.data === actor.id) fail(PATH, 'You cannot deactivate your own account.');
  const admin = createAdminClient();
  const { data: roles } = await admin.from('user_roles').select('role').eq('user_id', id.data);
  if (!canManageAccount(actor.roles, (roles ?? []).map((r) => r.role))) fail(PATH, rpcMessage('NOT_ALLOWED'));
  const { error } = await admin.auth.admin.updateUserById(id.data, { ban_duration: active ? 'none' : '876000h' });
  if (error) fail(PATH, error.message);
  const { error: profErr } = await admin.from('profiles').update({ is_active: active }).eq('id', id.data);
  if (profErr) fail(PATH, profErr.message);
  done(PATH, active ? 'Account reactivated.' : 'Account deactivated. The user is signed out within one hour.');
}

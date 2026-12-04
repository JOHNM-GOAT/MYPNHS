import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { serverEnv } from '@/lib/env';
import { loginEmail, normalizeLoginId } from '@/lib/auth/username';
import { generateTempPassword } from '@/lib/auth/password';
import type { AppRole } from '@/lib/auth/roles';
import { rpcMessage } from './messages';

export type ProvisionInput = {
  actorId: string;
  username: string;
  fullName: string;
  roles: AppRole[];
  email?: string | null;
  teacher?: { employeeId: string; position: string; specialization: string | null; isCrossLevel: boolean };
  learner?: { lrn: string; firstName: string; lastName: string };
  guardianId?: string;
};

export type ProvisionResult =
  | { ok: true; userId: string; username: string; tempPassword: string }
  | { ok: false; error: string };

/** Creates the auth user, then the profile/roles/role rows. Undoes the auth user if the RPC fails. */
export async function provisionAccount(input: ProvisionInput): Promise<ProvisionResult> {
  const admin = createAdminClient();
  const username = normalizeLoginId(input.username);
  const email = input.email?.trim() ? input.email.trim().toLowerCase() : loginEmail(username, serverEnv().AUTH_EMAIL_DOMAIN);
  const tempPassword = generateTempPassword();

  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password: tempPassword,
    email_confirm: true,
    app_metadata: { roles: input.roles, must_change_password: true },
  });
  if (createErr || !created.user) {
    return { ok: false, error: createErr?.message.includes('already') ? rpcMessage('USERNAME_TAKEN') : (createErr?.message ?? 'Could not create the account.') };
  }

  const { data, error } = await admin.rpc('provision_profile', {
    p_actor: input.actorId,
    p_user_id: created.user.id,
    p_username: username,
    p_full_name: input.fullName,
    p_roles: input.roles,
    p_employee_id: input.teacher?.employeeId,
    p_position: input.teacher?.position,
    p_specialization: input.teacher?.specialization ?? undefined,
    p_is_cross_level: input.teacher?.isCrossLevel ?? false,
    p_lrn: input.learner?.lrn,
    p_first_name: input.learner?.firstName,
    p_last_name: input.learner?.lastName,
    p_guardian_id: input.guardianId,
  });
  const result = (data as { result?: string } | null)?.result;
  if (error || result !== 'OK') {
    await admin.auth.admin.deleteUser(created.user.id);
    return { ok: false, error: error ? error.message : rpcMessage(result) };
  }
  return { ok: true, userId: created.user.id, username, tempPassword };
}

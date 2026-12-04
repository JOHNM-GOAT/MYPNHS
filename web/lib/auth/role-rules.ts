import type { AppRole } from './roles';

const REGISTRAR_ASSIGNABLE: AppRole[] = ['teacher', 'learner', 'guardian'];

export function canAssignRole(actorRoles: AppRole[], role: AppRole): boolean {
  if (actorRoles.includes('school_head')) return true;
  return actorRoles.includes('registrar') && REGISTRAR_ASSIGNABLE.includes(role);
}

export function canChangeRoles(actorRoles: AppRole[], before: AppRole[], after: AppRole[]): boolean {
  const changed = [...before.filter((r) => !after.includes(r)), ...after.filter((r) => !before.includes(r))];
  return changed.every((r) => canAssignRole(actorRoles, r));
}

/** Reset password / deactivate: allowed only if the actor could assign every role the target holds. */
export function canManageAccount(actorRoles: AppRole[], targetRoles: AppRole[]): boolean {
  return targetRoles.every((r) => canAssignRole(actorRoles, r));
}

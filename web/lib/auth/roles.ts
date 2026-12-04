export const APP_ROLES = ['school_head', 'registrar', 'program_head', 'teacher', 'learner', 'guardian'] as const;
export type AppRole = (typeof APP_ROLES)[number];

export const ADMIN_ROLES: AppRole[] = ['school_head', 'registrar'];
export const STAFF_ROLES: AppRole[] = ['school_head', 'registrar', 'program_head'];

/** Roles that can be ticked on the Users screen. Learner/guardian accounts are created elsewhere. */
export const STAFF_ASSIGNABLE = ['school_head', 'registrar', 'program_head', 'teacher'] as const;
export type StaffAssignableRole = (typeof STAFF_ASSIGNABLE)[number];

export const ROLE_LABELS: Record<AppRole, string> = {
  school_head: 'School Head',
  registrar: 'Registrar / Staff',
  program_head: 'Program Head',
  teacher: 'Teacher',
  learner: 'Learner',
  guardian: 'Parent / Guardian',
};

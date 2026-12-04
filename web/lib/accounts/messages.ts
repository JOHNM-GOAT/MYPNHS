const MESSAGES: Record<string, string> = {
  OK: 'Done.',
  NOT_ALLOWED: 'You are not allowed to make that change.',
  NO_ROLES: 'Choose at least one role.',
  INVALID_PROFILE: 'Name and login ID are required.',
  USERNAME_TAKEN: 'That login ID is already used by another account.',
  MISSING_EMPLOYEE_ID: 'An employee ID is required for teachers.',
  INVALID_LEARNER: 'Learner needs a 12-digit LRN, first name and last name.',
  INVALID_GUARDIAN: 'Guardian not found or already has a login.',
  NOT_SUPPORTED: 'Learner and parent roles are managed from their own screens.',
  LAST_SCHOOL_HEAD: 'At least one School Head must remain.',
  ALREADY_BOOTSTRAPPED: 'A School Head already exists.',
};

export function rpcMessage(code: string | undefined): string {
  return (code && MESSAGES[code]) || `Unexpected error${code ? ` (${code})` : ''}.`;
}

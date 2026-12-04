import { describe, expect, it } from 'vitest';
import { canAssignRole, canChangeRoles, canManageAccount } from '@/lib/auth/role-rules';

describe('role rules (Guide §9.4)', () => {
  it('School Head may assign any role', () => {
    for (const r of ['school_head', 'registrar', 'program_head', 'teacher', 'learner', 'guardian'] as const) {
      expect(canAssignRole(['school_head'], r)).toBe(true);
    }
  });
  it('Registrar may assign only teacher, learner, guardian', () => {
    expect(canAssignRole(['registrar'], 'teacher')).toBe(true);
    expect(canAssignRole(['registrar'], 'learner')).toBe(true);
    expect(canAssignRole(['registrar'], 'guardian')).toBe(true);
    expect(canAssignRole(['registrar'], 'school_head')).toBe(false);
    expect(canAssignRole(['registrar'], 'registrar')).toBe(false);
    expect(canAssignRole(['registrar'], 'program_head')).toBe(false);
    expect(canAssignRole(['teacher'], 'teacher')).toBe(false);
  });
  it('checks only the roles that change', () => {
    expect(canChangeRoles(['registrar'], ['program_head'], ['program_head', 'teacher'])).toBe(true);
    expect(canChangeRoles(['registrar'], ['program_head', 'teacher'], ['teacher'])).toBe(false);
  });
  it('limits password reset / deactivation to manageable accounts', () => {
    expect(canManageAccount(['registrar'], ['teacher'])).toBe(true);
    expect(canManageAccount(['registrar'], ['learner'])).toBe(true);
    expect(canManageAccount(['registrar'], ['registrar'])).toBe(false);
    expect(canManageAccount(['registrar'], ['teacher', 'program_head'])).toBe(false);
    expect(canManageAccount(['school_head'], ['registrar'])).toBe(true);
  });
});

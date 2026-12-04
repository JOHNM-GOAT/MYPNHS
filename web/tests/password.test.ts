import { describe, expect, it } from 'vitest';
import { generateTempPassword } from '@/lib/auth/password';

describe('generateTempPassword', () => {
  it('makes 10-character passwords from an unambiguous alphabet with a letter and a digit', () => {
    for (let i = 0; i < 500; i++) {
      const p = generateTempPassword();
      expect(p).toHaveLength(10);
      expect(p).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789]+$/);
      expect(p).toMatch(/[0-9]/);
      expect(p).toMatch(/[A-Za-z]/);
    }
  });
  it('honours a custom length', () => {
    expect(generateTempPassword(14)).toHaveLength(14);
  });
});

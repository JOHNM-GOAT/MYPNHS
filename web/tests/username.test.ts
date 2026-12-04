import { describe, expect, it } from 'vitest';
import { e164ToLocal, isLrn, loginEmail, normalizeLoginId, normalizePhMobile, toE164 } from '@/lib/auth/username';

describe('username helpers', () => {
  it('recognizes 12-digit LRNs only', () => {
    expect(isLrn('136512120001')).toBe(true);
    expect(isLrn('13651212000')).toBe(false);
    expect(isLrn('13651212000a')).toBe(false);
  });
  it('normalizes PH mobile numbers to 9XXXXXXXXX', () => {
    expect(normalizePhMobile('09171234567')).toBe('9171234567');
    expect(normalizePhMobile('+63 917 123 4567')).toBe('9171234567');
    expect(normalizePhMobile('639171234567')).toBe('9171234567');
    expect(normalizePhMobile('0917-123-4567')).toBe('9171234567');
    expect(normalizePhMobile('08171234567')).toBeNull();
    expect(normalizePhMobile('0917123456')).toBeNull();
  });
  it('converts between E.164 and local format', () => {
    expect(toE164('9171234567')).toBe('+639171234567');
    expect(e164ToLocal('+639171234567')).toBe('09171234567');
  });
  it('normalizes login identifiers', () => {
    expect(normalizeLoginId(' 136512120001 ')).toBe('136512120001');
    expect(normalizeLoginId('+63 917 123 4567')).toBe('09171234567');
    expect(normalizeLoginId('T-2019-0147')).toBe('t-2019-0147');
    expect(normalizeLoginId('Head@DepEd.gov.ph')).toBe('head@deped.gov.ph');
  });
  it('builds synthetic login emails', () => {
    expect(loginEmail('T-2019-0147', 'accounts.mypnhs.example')).toBe('t-2019-0147@accounts.mypnhs.example');
    expect(loginEmail('head@deped.gov.ph', 'accounts.mypnhs.example')).toBe('head@deped.gov.ph');
  });
});

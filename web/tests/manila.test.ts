import { describe, expect, it } from 'vitest';
import { addDays, fmtTime, fmtWeek, manilaAt, manilaToday, parseWeek, weekStart } from '@/lib/time/manila';

describe('Manila time (Guide §10.9)', () => {
  it('uses the Manila calendar day, not UTC', () => {
    // 2026-12-04 17:30 UTC = 2026-12-05 01:30 in Manila
    expect(manilaToday(new Date('2026-12-04T17:30:00Z'))).toBe('2026-12-05');
    expect(manilaToday(new Date('2026-12-04T15:59:00Z'))).toBe('2026-12-04');
  });

  it('finds the Monday of the week', () => {
    expect(weekStart('2026-12-04')).toBe('2026-11-30'); // Friday → Monday
    expect(weekStart('2026-11-30')).toBe('2026-11-30'); // Monday
    expect(weekStart('2026-12-06')).toBe('2026-11-30'); // Sunday belongs to the same ISO week
  });

  it('builds an instant from a Manila date and wall-clock time', () => {
    expect(manilaAt('2026-12-04', '07:30').toISOString()).toBe('2026-12-03T23:30:00.000Z');
    expect(manilaAt('2026-12-04', '13:00:00').toISOString()).toBe('2026-12-04T05:00:00.000Z');
  });

  it('formats times in Manila', () => {
    expect(fmtTime('2026-12-03T23:30:00Z').replace(/\s/g, ' ')).toMatch(/^7:30 AM$/i);
  });
});

describe('week helpers', () => {
  it('adds days across months and years', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });
  it('normalizes ?week= to a Monday and falls back to this week', () => {
    expect(parseWeek('2027-03-04', '2026-12-04')).toBe('2027-03-01');
    expect(parseWeek('nonsense', '2026-12-04')).toBe('2026-11-30');
    expect(parseWeek(undefined, '2026-12-04')).toBe('2026-11-30');
  });
  it('formats a school week', () => {
    expect(fmtWeek('2027-03-01')).toBe('Mar 1 – 5, 2027');
    expect(fmtWeek('2027-03-29')).toBe('Mar 29 – Apr 2, 2027');
  });
});

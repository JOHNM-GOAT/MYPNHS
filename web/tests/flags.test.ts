import { describe, expect, it } from 'vitest';
import { computeFlags, type FlagRecord } from '@/lib/attendance/flags';
import { buildSf2Aid, sf2Csv } from '@/lib/attendance/sf2';

const r = (learner: string, session: string, date: string, status: FlagRecord['status'], extra: Partial<FlagRecord> = {}): FlagRecord => ({
  learner_id: learner, session_id: session, session_date: date, status, is_excused: false, entry_method: 'qr', device_hash: null, ...extra,
});

describe('weekly flags (Guide §11.3)', () => {
  it('counts strikes and marks "watch" one strike before a conversion', () => {
    const f = computeFlags([r('a', 's1', '2027-03-01', 'late'), r('a', 's2', '2027-03-01', 'cut_class'), r('a', 's3', '2027-03-02', 'late', { is_excused: true })], [], 3);
    expect(f.get('a')).toMatchObject({ strikes: 2, watch: true, conversions: 0, flagged: true });
  });

  it('reports active conversions', () => {
    const f = computeFlags([r('a', 's1', '2027-03-01', 'late')], [{ learner_id: 'a' }, { learner_id: 'a' }], 3);
    expect(f.get('a')).toMatchObject({ conversions: 2, flagged: true });
  });

  it('counts days absent from every class that day (2+ absences flag)', () => {
    const recs = [
      r('a', 's1', '2027-03-01', 'absent'), r('a', 's2', '2027-03-01', 'absent'),
      r('a', 's3', '2027-03-02', 'absent'), r('a', 's4', '2027-03-02', 'present'),
      r('a', 's5', '2027-03-03', 'absent'),
    ];
    const f = computeFlags(recs, [], 3).get('a')!;
    expect(f.absentDays).toBe(2);
    expect(f.flagged).toBe(true);
  });

  it('flags manual entries and the same device used by two learners in one session', () => {
    const f = computeFlags([
      r('a', 's1', '2027-03-01', 'present', { device_hash: 'X' }),
      r('b', 's1', '2027-03-01', 'present', { device_hash: 'X' }),
      r('c', 's1', '2027-03-01', 'present', { entry_method: 'manual' }),
      r('d', 's2', '2027-03-01', 'present', { device_hash: 'X' }),
    ], [], 3);
    expect(f.get('a')!.sameDeviceWith).toEqual(['b']);
    expect(f.get('b')!.sameDeviceWith).toEqual(['a']);
    expect(f.get('d')!.sameDeviceWith).toEqual([]); // same device but a different session
    expect(f.get('c')!.manualEntries).toBe(1);
  });

  it('does not flag a learner with clean attendance', () => {
    expect(computeFlags([r('a', 's1', '2027-03-01', 'present')], [], 3).get('a')!.flagged).toBe(false);
  });
});

describe('SF2 aid (Guide §11.1, Fig 30)', () => {
  const learners = [
    { user_id: 'a', lrn: '100000000001', first_name: 'Juan', last_name: 'Dela Cruz' },
    { user_id: 'b', lrn: '100000000002', first_name: 'Ana, Jr.', last_name: 'Reyes' },
  ];
  const recs = [
    r('a', 's1', '2027-03-01', 'present'), r('a', 's2', '2027-03-01', 'absent'),
    r('a', 's3', '2027-03-02', 'absent'), r('a', 's4', '2027-03-02', 'excused'),
    r('a', 's5', '2027-03-03', 'late'), r('a', 's6', '2027-03-03', 'cut_class'),
    r('b', 's1', '2027-03-01', 'absent'),
  ];

  it('marks a day P if the learner attended any class (a cut means they were in school), A if absent from all', () => {
    const aid = buildSf2Aid(learners, recs, ['2027-03-01', '2027-03-02', '2027-03-03'], new Map([['a', 1]]));
    const a = aid.rows.find((x) => x.lrn === '100000000001')!;
    expect(a.days).toEqual(['P', 'A', 'P']);
    expect(a).toMatchObject({ daysPresent: 2, daysAbsent: 1, lates: 1, cuts: 1, excused: 1, converted: 1 });
    const b = aid.rows.find((x) => x.lrn === '100000000002')!;
    expect(b.days).toEqual(['A', '', '']);
  });

  it('writes CSV with a header per day and escapes commas/quotes', () => {
    const csv = sf2Csv(buildSf2Aid(learners, recs, ['2027-03-01'], new Map()));
    const lines = csv.trim().split('\r\n');
    expect(lines[0]).toBe('LRN,Last name,First name,03-01,Days present,Days absent,Lates,Cut classes,Excused records,Converted absences');
    expect(lines).toContain('100000000002,Reyes,"Ana, Jr.",A,0,1,0,0,0,0');
  });
});

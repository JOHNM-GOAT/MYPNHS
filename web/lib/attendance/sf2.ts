// "SF2 summary" CSV export as an AID (Guide §0 scope, §11.1, Fig 30). It does not replace the official SF2.
// Day mark: P = attended at least one class that day (a cut class means the learner was in school),
//           A = absent or excused in every class that day, blank = no class records that day.
import type { FlagRecord } from './flags';

export type Sf2Learner = { user_id: string; lrn: string; first_name: string; last_name: string };
export type Sf2Row = {
  lrn: string; last_name: string; first_name: string; days: ('P' | 'A' | '')[];
  daysPresent: number; daysAbsent: number; lates: number; cuts: number; excused: number; converted: number;
};
export type Sf2Aid = { dates: string[]; rows: Sf2Row[] };

const ATTENDED = new Set(['present', 'late', 'early_dismissal', 'cut_class']);

export function buildSf2Aid(
  learners: Sf2Learner[],
  records: Pick<FlagRecord, 'learner_id' | 'session_date' | 'status'>[],
  dates: string[],
  convertedByLearner: Map<string, number>,
): Sf2Aid {
  const rows = [...learners]
    .sort((a, b) => a.last_name.localeCompare(b.last_name) || a.first_name.localeCompare(b.first_name))
    .map((l) => {
      const mine = records.filter((r) => r.learner_id === l.user_id);
      const days = dates.map((date) => {
        const that = mine.filter((r) => r.session_date === date);
        if (that.length === 0) return '' as const;
        return that.some((r) => ATTENDED.has(r.status)) ? ('P' as const) : ('A' as const);
      });
      return {
        lrn: l.lrn, last_name: l.last_name, first_name: l.first_name, days,
        daysPresent: days.filter((d) => d === 'P').length,
        daysAbsent: days.filter((d) => d === 'A').length,
        lates: mine.filter((r) => r.status === 'late').length,
        cuts: mine.filter((r) => r.status === 'cut_class').length,
        excused: mine.filter((r) => r.status === 'excused').length,
        converted: convertedByLearner.get(l.user_id) ?? 0,
      };
    });
  return { dates, rows };
}

const cell = (v: string | number) => {
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function sf2Csv(aid: Sf2Aid): string {
  const header = ['LRN', 'Last name', 'First name', ...aid.dates.map((d) => d.slice(5)),
    'Days present', 'Days absent', 'Lates', 'Cut classes', 'Excused records', 'Converted absences'];
  const lines = [header, ...aid.rows.map((r) => [r.lrn, r.last_name, r.first_name, ...r.days, r.daysPresent, r.daysAbsent, r.lates, r.cuts, r.excused, r.converted])];
  return lines.map((l) => l.map(cell).join(',')).join('\r\n') + '\r\n';
}

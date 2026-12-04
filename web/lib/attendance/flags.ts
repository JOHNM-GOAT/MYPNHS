// Guide §11.3 flags shown to advisers, program heads and the School Head (Figs 24, 30). Pure; one week of records.

export type FlagRecord = {
  learner_id: string;
  session_id: string;
  session_date: string;
  status: 'present' | 'late' | 'absent' | 'excused' | 'cut_class' | 'early_dismissal';
  is_excused: boolean;
  entry_method: 'qr' | 'manual' | 'system';
  device_hash: string | null;
};

export type LearnerFlags = {
  strikes: number;          // unexcused lates + cut classes (D-09)
  conversions: number;      // active weekly conversions
  watch: boolean;           // one more strike converts
  absentDays: number;       // days absent from every class of that day
  manualEntries: number;    // adviser verifies these (Fig 33 note)
  sameDeviceWith: string[]; // other learners who scanned with the same device in the same session
  flagged: boolean;
};

export const isStrike = (r: Pick<FlagRecord, 'status' | 'is_excused'>) =>
  (r.status === 'late' && !r.is_excused) || r.status === 'cut_class';

export function computeFlags(records: FlagRecord[], activeConversions: { learner_id: string }[], threshold: number): Map<string, LearnerFlags> {
  const out = new Map<string, LearnerFlags>();
  const get = (id: string) => {
    let f = out.get(id);
    if (!f) { f = { strikes: 0, conversions: 0, watch: false, absentDays: 0, manualEntries: 0, sameDeviceWith: [], flagged: false }; out.set(id, f); }
    return f;
  };

  const days = new Map<string, Map<string, boolean>>(); // learner → date → absent from all so far
  const devices = new Map<string, Set<string>>();       // session|device → learners
  for (const rec of records) {
    const f = get(rec.learner_id);
    if (isStrike(rec)) f.strikes++;
    if (rec.entry_method === 'manual') f.manualEntries++;
    const d = days.get(rec.learner_id) ?? new Map<string, boolean>();
    d.set(rec.session_date, (d.get(rec.session_date) ?? true) && rec.status === 'absent');
    days.set(rec.learner_id, d);
    if (rec.device_hash) {
      const key = `${rec.session_id}|${rec.device_hash}`;
      devices.set(key, (devices.get(key) ?? new Set()).add(rec.learner_id));
    }
  }
  for (const c of activeConversions) get(c.learner_id).conversions++;
  for (const [learner, d] of days) get(learner).absentDays = [...d.values()].filter(Boolean).length;
  for (const learners of devices.values()) {
    if (learners.size < 2) continue;
    for (const l of learners) {
      const f = get(l);
      for (const other of learners) if (other !== l && !f.sameDeviceWith.includes(other)) f.sameDeviceWith.push(other);
    }
  }
  for (const f of out.values()) {
    f.watch = threshold > 1 && f.strikes % threshold === threshold - 1;
    f.flagged = f.conversions > 0 || f.watch || f.absentDays >= 2 || f.manualEntries > 0 || f.sameDeviceWith.length > 0;
  }
  return out;
}

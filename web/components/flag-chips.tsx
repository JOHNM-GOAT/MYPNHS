import type { LearnerFlags } from '@/lib/attendance/flags';

/** Guide §11.3 flags as small chips. `names` resolves learner ids for the "same device" flag. */
export function FlagChips({ f, threshold, names }: { f: LearnerFlags | undefined; threshold: number; names: Map<string, string> }) {
  if (!f || !f.flagged) return <span className="text-xs text-muted">—</span>;
  const chip = 'badge px-2.5 py-1';
  return (
    <span className="flex flex-wrap gap-1.5">
      {f.conversions > 0 && <span className={`${chip} bg-red-100 text-red-800`}>{f.conversions} converted absence{f.conversions > 1 ? 's' : ''}</span>}
      {f.watch && <span className={`${chip} bg-accent-soft text-[#6b5310]`}>Watch: {f.strikes % threshold}/{threshold} strikes</span>}
      {f.absentDays >= 2 && <span className={`${chip} bg-red-50 text-red-700`}>{f.absentDays} days absent</span>}
      {f.manualEntries > 0 && <span className={`${chip} bg-lavender text-brand`}>{f.manualEntries} manual entr{f.manualEntries > 1 ? 'ies' : 'y'}</span>}
      {f.sameDeviceWith.length > 0 && (
        <span className={`${chip} bg-accent-soft text-[#6b5310]`}>Same device as {f.sameDeviceWith.map((id) => names.get(id) ?? 'another learner').join(', ')}</span>
      )}
    </span>
  );
}

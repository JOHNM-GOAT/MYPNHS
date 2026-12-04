import { fmtTime } from '@/lib/time/manila';

/** "10:27" over a small "PM": fixed width, never wraps (class lists). */
export function TimeBlock({ iso, active = false }: { iso: string; active?: boolean }) {
  const [clock, ampm = ''] = fmtTime(iso).replace(/ | /g, ' ').split(' ');
  return (
    <span className={`flex w-14 shrink-0 flex-col items-center leading-tight ${active ? 'text-brand' : 'text-muted'}`}>
      <span className="font-semibold tabular-nums">{clock}</span>
      <span className="text-[11px] font-semibold uppercase tracking-wide opacity-80">{ampm}</span>
    </span>
  );
}

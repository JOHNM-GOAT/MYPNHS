import Link from 'next/link';
import { addDays, fmtWeek, manilaToday, weekStart } from '@/lib/time/manila';

/** Previous / this / next school week links that keep the other query parameters. */
export function WeekNav({ path, week, params = {} }: { path: string; week: string; params?: Record<string, string> }) {
  const href = (w: string) => `${path}?${new URLSearchParams({ ...params, week: w }).toString()}`;
  const thisWeek = weekStart(manilaToday());
  const btn = 'inline-flex min-h-10 items-center rounded-xl border border-line bg-white px-3 text-sm font-semibold text-ink transition-colors hover:border-brand hover:bg-lavender';
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link href={href(addDays(week, -7))} className={btn} aria-label="Previous week">‹ Prev</Link>
      <span className="min-w-36 px-1 text-center text-sm font-bold">{fmtWeek(week)}</span>
      <Link href={href(addDays(week, 7))} className={btn} aria-label="Next week">Next ›</Link>
      {week !== thisWeek && <Link href={href(thisWeek)} className={`${btn} text-brand`}>This week</Link>}
    </div>
  );
}

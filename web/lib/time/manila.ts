// Guide §10.9. Every date shown or compared in the app is a Manila (UTC+8, no DST) calendar date.
export const TZ = 'Asia/Manila';

/** 'YYYY-MM-DD' of the Manila calendar day (en-CA formats as an ISO date). */
export const manilaToday = (d: Date = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

/** Monday of the week containing dateIso; pure calendar math, no time zone involved. */
export function weekStart(dateIso: string) {
  const d = new Date(`${dateIso}T00:00:00Z`);
  const isoDow = d.getUTCDay() === 0 ? 7 : d.getUTCDay();
  d.setUTCDate(d.getUTCDate() - (isoDow - 1));
  return d.toISOString().slice(0, 10);
}

/** The instant of a Manila wall-clock time ('HH:MM' or 'HH:MM:SS') on a Manila date. Manila has no DST. */
export function manilaAt(dateIso: string, time: string): Date {
  const hhmmss = time.length === 5 ? `${time}:00` : time;
  return new Date(`${dateIso}T${hhmmss}+08:00`);
}

export const fmtTime = (iso: string) =>
  new Intl.DateTimeFormat('en-PH', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(new Date(iso));

export const fmtDate = (dateIso: string) =>
  new Intl.DateTimeFormat('en-PH', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' }).format(
    new Date(`${dateIso}T00:00:00Z`),
  );

/** Calendar math on 'YYYY-MM-DD' strings (no time zone involved). */
export function addDays(dateIso: string, n: number) {
  const d = new Date(`${dateIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** A ?week= query value → its Monday, or this Manila week's Monday when missing/invalid. */
export function parseWeek(raw: string | string[] | undefined, today = manilaToday()) {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) ? weekStart(v) : weekStart(today);
}

/** "Mar 1 – 5, 2027" for the Monday–Friday of a week. */
export function fmtWeek(monday: string) {
  const f = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-PH', { timeZone: 'UTC', ...o }).format(new Date(`${d}T00:00:00Z`));
  const fri = addDays(monday, 4);
  const sameMonth = monday.slice(0, 7) === fri.slice(0, 7);
  return `${f(monday, { month: 'short', day: 'numeric' })} – ${f(fri, sameMonth ? { day: 'numeric' } : { month: 'short', day: 'numeric' })}, ${fri.slice(0, 4)}`;
}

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

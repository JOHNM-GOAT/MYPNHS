import 'server-only';

/** Columns + joins used by every session list/detail (read through RLS with the user's client). */
export const SESSION_SELECT =
  'id, status, session_date, starts_at, ends_at, section_id, term_id, teacher_id, auto_closed, notices_confirmed, subjects(name), sections(name), rooms(name)';

export type SessionRow = {
  id: string;
  status: 'scheduled' | 'open' | 'closed' | 'not_held' | 'cancelled';
  session_date: string;
  starts_at: string;
  ends_at: string;
  section_id: string;
  term_id: string;
  teacher_id: string;
  auto_closed: boolean;
  notices_confirmed: boolean;
  subjects: { name: string } | null;
  sections: { name: string } | null;
  rooms: { name: string } | null;
};

export type Phase = 'later' | 'openable' | 'open' | 'closed' | 'missed' | 'cancelled';

/** What the teacher can do with a session right now (Guide §10.1 window: starts − early … ends). */
export function phaseOf(s: Pick<SessionRow, 'status' | 'starts_at' | 'ends_at'>, openEarlyMinutes: number, now = Date.now()): Phase {
  if (s.status === 'open') return 'open';
  if (s.status === 'closed') return 'closed';
  if (s.status === 'cancelled') return 'cancelled';
  if (s.status === 'not_held') return 'missed';
  const opensAt = new Date(s.starts_at).getTime() - openEarlyMinutes * 60_000;
  const endsAt = new Date(s.ends_at).getTime();
  if (now < opensAt) return 'later';
  if (now > endsAt) return 'missed';
  return 'openable';
}

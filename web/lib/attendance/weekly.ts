import 'server-only';
import type { createClient } from '@/lib/supabase/server';
import { addDays } from '@/lib/time/manila';
import { computeFlags, type FlagRecord, type LearnerFlags } from './flags';

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type WeekLearner = { user_id: string; first_name: string; last_name: string; lrn: string; section_id: string };
export type WeekSession = {
  id: string; section_id: string; session_date: string; starts_at: string; status: string;
  auto_closed: boolean; notices_confirmed: boolean; subjects: { name: string } | null; teachers: { profiles: { full_name: string } | null } | null;
};
export type WeekRecord = FlagRecord & { id: string; time_in: string | null; time_out: string | null; reason: string | null };

export type SectionWeek = {
  learners: WeekLearner[];
  sessions: WeekSession[];
  records: WeekRecord[];
  flags: Map<string, LearnerFlags>;
  threshold: number;
};

/**
 * One week (Mon–Sun from `week`) of attendance for some sections, read with the signed-in user's client,
 * so RLS limits it to what that user may see (adviser: own section; program head: own program; head: all).
 */
export async function loadSectionWeek(supabase: Supabase, sectionIds: string[], termId: string, week: string): Promise<SectionWeek> {
  if (sectionIds.length === 0) return { learners: [], sessions: [], records: [], flags: new Map(), threshold: 3 };
  const end = addDays(week, 7);
  const [{ data: enr }, { data: ses }, { data: settings }] = await Promise.all([
    supabase.from('enrollments').select('section_id, learners(user_id, first_name, last_name, lrn)').in('section_id', sectionIds).eq('term_id', termId),
    supabase.from('class_sessions')
      .select('id, section_id, session_date, starts_at, status, auto_closed, notices_confirmed, subjects(name), teachers(profiles(full_name))')
      .in('section_id', sectionIds).gte('session_date', week).lt('session_date', end).order('starts_at'),
    supabase.from('school_settings').select('conversion_threshold').eq('id', 1).maybeSingle(),
  ]);
  const learners = (enr ?? []).flatMap((e) => (e.learners ? [{ ...(e.learners as Omit<WeekLearner, 'section_id'>), section_id: e.section_id }] : []))
    .sort((a, b) => a.last_name.localeCompare(b.last_name) || a.first_name.localeCompare(b.first_name));
  const sessions = (ses ?? []) as unknown as WeekSession[];
  const dateOf = new Map(sessions.map((s) => [s.id, s.session_date]));

  let records: WeekRecord[] = [];
  if (sessions.length) {
    const { data: recs } = await supabase.from('attendance_records')
      .select('id, session_id, learner_id, status, is_excused, entry_method, device_hash, time_in, time_out, reason')
      .in('session_id', sessions.map((s) => s.id));
    records = (recs ?? []).map((r) => ({ ...r, session_date: dateOf.get(r.session_id)! })) as WeekRecord[];
  }
  const learnerIds = learners.map((l) => l.user_id);
  const { data: conv } = learnerIds.length
    ? await supabase.from('attendance_conversions').select('learner_id').in('learner_id', learnerIds).eq('week_start', week).eq('status', 'active')
    : { data: [] as { learner_id: string }[] };
  const threshold = settings?.conversion_threshold ?? 3;
  return { learners, sessions, records, flags: computeFlags(records, conv ?? [], threshold), threshold };
}

export function attendedCount(records: Pick<FlagRecord, 'status'>[]) {
  return records.filter((r) => r.status === 'present' || r.status === 'late' || r.status === 'early_dismissal').length;
}

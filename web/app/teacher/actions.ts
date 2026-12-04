'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireRole } from '@/lib/auth/require-user';
import { createAdminClient } from '@/lib/supabase/admin';
import { rpcResult } from '@/lib/attendance/server';
import { teacherMessage } from '@/lib/attendance/messages';
import { manilaAt, manilaToday } from '@/lib/time/manila';
import { rpcArgs } from '@/lib/supabase/rpc-args';

const sessionPath = (id: string) => `/teacher/sessions/${id}`;
// A function declaration (not an arrow) so TypeScript narrows after calls that return `never`.
function back(path: string, kind: 'ok' | 'error', msg: string): never {
  revalidatePath(path);
  redirect(`${path}?${kind}=${encodeURIComponent(msg)}`);
}
const Guid = z.guid();

export async function openSession(formData: FormData) {
  const user = await requireRole(['teacher']);
  const id = Guid.safeParse(formData.get('sessionId'));
  if (!id.success) back('/teacher', 'error', 'Invalid class session.');
  const { data, error } = await createAdminClient().rpc('open_session', { p_actor: user.id, p_session: id.data });
  const r = rpcResult(data);
  if (error || r.result !== 'OK') back('/teacher', 'error', error?.message ?? teacherMessage(r.result));
  revalidatePath('/teacher');
  redirect(sessionPath(id.data));
}

export async function closeSession(formData: FormData) {
  const user = await requireRole(['teacher']);
  const id = Guid.safeParse(formData.get('sessionId'));
  if (!id.success) back('/teacher', 'error', 'Invalid class session.');
  // Checked "possible cut" learners (D-07: system suggests, teacher confirms). The RPC only marks enrolled
  // learners who still have no record, so a forged id cannot overwrite anything.
  const cuts = formData.getAll('cut').map(String).filter((v) => Guid.safeParse(v).success);
  const { data, error } = await createAdminClient().rpc('close_session', {
    p_actor: user.id, p_session: id.data, p_cut_learners: cuts, p_auto: false,
  });
  const r = rpcResult(data);
  if (error || r.result !== 'OK') back(sessionPath(id.data), 'error', error?.message ?? teacherMessage(r.result));
  back(sessionPath(id.data), 'ok', `Class closed.${cuts.length ? ` ${cuts.length} marked as cut class.` : ''} Learners without a record were marked absent.`);
}

/** D-17: after an auto-close the teacher reviews the records, then confirms (Sprint 4 sends the notices then). */
export async function confirmAutoClosed(formData: FormData) {
  const user = await requireRole(['teacher']);
  const id = Guid.safeParse(formData.get('sessionId'));
  if (!id.success) back('/teacher', 'error', 'Invalid class session.');
  const { data, error } = await createAdminClient().rpc('confirm_auto_closed', { p_actor: user.id, p_session: id.data });
  const r = rpcResult(data);
  if (error || r.result !== 'OK') back(sessionPath(id.data), 'error', error?.message ?? teacherMessage(r.result));
  back(sessionPath(id.data), 'ok', 'Records confirmed.');
}

const CORRECT_STATUSES = ['present', 'late', 'absent', 'excused', 'cut_class', 'early_dismissal'] as const;
const Correction = z.object({
  recordId: z.guid(),
  back: z.string().regex(/^\/teacher(\/[\w/-]*)?(\?[\w=&%-]*)?$/), // where to return (session page or advisory)
  status: z.enum(CORRECT_STATUSES),
  excused: z.literal('on').optional(),
  timeOut: z.string().regex(/^\d{2}:\d{2}$/).optional().or(z.literal('')),
  sessionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  engagement: z.enum(['1', '2', '3']).optional().or(z.literal('')),
  reason: z.string().trim().max(200),
});

/**
 * Guide §10.7: subject teacher corrects any status; an adviser may only excuse (D-12).
 * The database decides who may do what and writes the audit row (old values, actor, reason).
 */
export async function correctAttendance(formData: FormData) {
  const user = await requireRole(['teacher']);
  const parsed = Correction.safeParse(Object.fromEntries(formData));
  if (!parsed.success) back('/teacher', 'error', 'Check the correction form.');
  const c = parsed.data;
  const path = c.back.split('?')[0];
  if (!c.reason) back(path, 'error', teacherMessage('REASON_REQUIRED'));
  const { data, error } = await createAdminClient().rpc('correct_attendance', rpcArgs<'correct_attendance'>({
    p_actor: user.id,
    p_record: c.recordId,
    p_status: c.status,
    p_is_excused: c.excused === 'on',
    p_time_out: c.status === 'early_dismissal' && c.timeOut ? manilaAt(c.sessionDate, c.timeOut).toISOString() : null,
    p_engagement: c.engagement ? Number(c.engagement) : null,
    p_reason: c.reason,
  }));
  const r = rpcResult(data);
  if (error || r.result !== 'OK') back(path, 'error', error ? 'The change does not fit this record (check the times).' : teacherMessage(r.result));
  back(path, 'ok', 'Record updated. The original entry is kept in the audit log.');
}

const MANUAL_STATUSES = ['present', 'late', 'excused', 'absent', 'early_dismissal'] as const;
const Manual = z.object({
  sessionId: z.guid(),
  learnerId: z.guid(),
  status: z.enum(MANUAL_STATUSES),
  reason: z.string().trim().max(200),
  timeIn: z.string().regex(/^\d{2}:\d{2}$/).optional().or(z.literal('')),
  timeOut: z.string().regex(/^\d{2}:\d{2}$/).optional().or(z.literal('')),
  excused: z.literal('on').optional(),
  engagement: z.enum(['1', '2', '3']).optional().or(z.literal('')),
});

/** Fig 34: manual entry while the class is open (no phone, no data, location trouble …). */
export async function recordManual(formData: FormData) {
  const user = await requireRole(['teacher']);
  const parsed = Manual.safeParse(Object.fromEntries(formData));
  if (!parsed.success) back('/teacher', 'error', 'Check the manual entry form.');
  const m = parsed.data;
  const path = sessionPath(m.sessionId);
  if (!m.reason) back(path, 'error', teacherMessage('REASON_REQUIRED'));
  if (m.status === 'early_dismissal' && !m.timeOut) back(path, 'error', 'Early dismissal needs the time the learner left.');

  const today = manilaToday();
  const at = (hhmm?: string) => (hhmm ? manilaAt(today, hhmm).toISOString() : null);
  const { data, error } = await createAdminClient().rpc('record_manual', rpcArgs<'record_manual'>({
    p_actor: user.id,
    p_session: m.sessionId,
    p_learner: m.learnerId,
    p_status: m.status,
    p_time_in: at(m.timeIn),
    p_time_out: m.status === 'early_dismissal' ? at(m.timeOut) : null,
    p_is_excused: m.excused === 'on' && (m.status === 'late' || m.status === 'early_dismissal'),
    p_engagement: m.engagement ? Number(m.engagement) : null,
    p_reason: m.reason,
  }));
  const r = rpcResult(data);
  if (error || r.result !== 'OK') back(path, 'error', error?.message ?? teacherMessage(r.result));
  back(path, 'ok', 'Manual entry saved under your name.');
}

const Engagement = z.object({ sessionId: z.guid(), recordId: z.guid(), value: z.enum(['1', '2', '3']) });

export async function setEngagement(formData: FormData) {
  const user = await requireRole(['teacher']);
  const parsed = Engagement.safeParse(Object.fromEntries(formData));
  if (!parsed.success) back('/teacher', 'error', 'Invalid engagement value.');
  const { sessionId, recordId, value } = parsed.data;
  const { data, error } = await createAdminClient().rpc('set_engagement', { p_actor: user.id, p_record: recordId, p_value: Number(value) });
  const r = rpcResult(data);
  if (error || r.result !== 'OK') back(sessionPath(sessionId), 'error', error?.message ?? teacherMessage(r.result));
  revalidatePath(sessionPath(sessionId));
  redirect(sessionPath(sessionId));
}

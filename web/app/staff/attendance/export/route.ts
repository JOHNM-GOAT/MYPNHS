import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth/require-user';
import { createClient } from '@/lib/supabase/server';
import { MONITOR_ROLES, monitoredSections } from '@/lib/attendance/scope';
import { buildSf2Aid, sf2Csv } from '@/lib/attendance/sf2';
import { addDays } from '@/lib/time/manila';

export const dynamic = 'force-dynamic';

const Query = z.object({ section: z.guid(), month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/) });

/** SF2-aid CSV for one section and month (Guide §11.1, Fig 30). Read with the user's client, so RLS applies. */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL('/login', req.url));
  if (user.mustChangePassword || !user.roles.some((r) => (MONITOR_ROLES as readonly string[]).includes(r))) {
    return new NextResponse('Not allowed', { status: 403 });
  }
  const q = Query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!q.success) return new NextResponse('Choose a section and a month.', { status: 400 });
  const { section, month } = q.data;

  const supabase = await createClient();
  const { term, sections } = await monitoredSections(supabase, user);
  const sec = sections.find((s) => s.id === section);
  if (!term || !sec) return new NextResponse('Section not found in your scope.', { status: 404 });

  const from = `${month}-01`;
  const to = `${addDays(from, 31).slice(0, 7)}-01`;
  const [{ data: enr }, { data: ses }] = await Promise.all([
    supabase.from('enrollments').select('learners(user_id, lrn, first_name, last_name)').eq('section_id', section).eq('term_id', term.id),
    supabase.from('class_sessions').select('id, session_date, status').eq('section_id', section).gte('session_date', from).lt('session_date', to),
  ]);
  const learners = (enr ?? []).flatMap((e) => (e.learners ? [e.learners] : []));
  const held = (ses ?? []).filter((s) => s.status === 'closed');
  const dateOf = new Map(held.map((s) => [s.id, s.session_date]));
  const { data: recs } = held.length
    ? await supabase.from('attendance_records').select('learner_id, session_id, status').in('session_id', held.map((s) => s.id))
    : { data: [] as { learner_id: string; session_id: string; status: string }[] };
  // Converted absences: active conversions for weeks that start in this month
  const { data: conv } = learners.length
    ? await supabase.from('attendance_conversions').select('learner_id').in('learner_id', learners.map((l) => l.user_id))
        .eq('status', 'active').gte('week_start', from).lt('week_start', to)
    : { data: [] as { learner_id: string }[] };
  const converted = new Map<string, number>();
  for (const c of conv ?? []) converted.set(c.learner_id, (converted.get(c.learner_id) ?? 0) + 1);

  const dates = [...new Set(held.map((s) => s.session_date))].sort();
  const records = (recs ?? []).map((r) => ({ learner_id: r.learner_id, status: r.status as never, session_date: dateOf.get(r.session_id)! }));
  const csv = sf2Csv(buildSf2Aid(learners, records, dates, converted));
  const file = `SF2-aid_${sec.name.replace(/[^\w-]+/g, '_')}_${month}.csv`;
  return new NextResponse('﻿' + csv, { // BOM so Excel opens UTF-8 names correctly
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${file}"`, 'Cache-Control': 'no-store' },
  });
}

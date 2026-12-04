import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth/require-user';
import { createAdminClient } from '@/lib/supabase/admin';
import { verifyToken } from '@/lib/qr/token';
import { checkGeofence } from '@/lib/geo/distance';
import { loadSettings, qrSecret, rpcResult } from '@/lib/attendance/server';
import { rpcArgs } from '@/lib/supabase/rpc-args';

export const dynamic = 'force-dynamic';

const Body = z.object({
  token: z.string().max(200),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  accuracy: z.number().min(0).max(100_000).optional(),
  deviceHash: z.string().max(64).optional(),
});

const reject = (code: string, status: number, extra: Record<string, unknown> = {}) =>
  NextResponse.json({ result: code, ...extra }, { status });

// Guide §10.4: the first failing step returns its code (Appendix A).
export async function POST(req: Request) {
  // 1. signed-in learner
  const user = await getCurrentUser();
  if (!user) return reject('NOT_SIGNED_IN', 401);
  if (user.mustChangePassword) return reject('PASSWORD_CHANGE_REQUIRED', 403);
  if (!user.roles.includes('learner')) return reject('NOT_A_LEARNER', 403);

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return reject('BAD_REQUEST', 400);
  const body = parsed.data;

  // 2. token
  const settings = await loadSettings();
  const verified = verifyToken(qrSecret(), body.token.trim(), settings.qr_window_seconds);
  if (!verified.ok) return reject(verified.code, 400);

  // 3. session + room
  const admin = createAdminClient();
  const { data: session } = await admin
    .from('class_sessions')
    .select('id, status, section_id, term_id, starts_at, ends_at, subjects(name), sections(name), rooms(name, latitude, longitude, geofence_radius_m), teachers(profiles(full_name))')
    .eq('id', verified.sessionId)
    .maybeSingle();
  // 4. open?
  if (!session || session.status !== 'open') return reject('SESSION_NOT_OPEN', 409, { detail: session?.status ?? 'missing' });

  // 5. on the class list?
  const { data: enrolled } = await admin
    .from('enrollments')
    .select('learner_id')
    .eq('learner_id', user.id)
    .eq('section_id', session.section_id)
    .eq('term_id', session.term_id)
    .maybeSingle();
  if (!enrolled) return reject('NOT_ON_CLASS_LIST', 403);

  // 6. geofence
  let distance: number | null = null;
  if (settings.geofence_enabled) {
    const room = session.rooms;
    const geo = checkGeofence(
      body.lat != null && body.lng != null ? { lat: body.lat, lng: body.lng, accuracy: body.accuracy } : null,
      { lat: room?.latitude ?? null, lng: room?.longitude ?? null, radius: Number(room?.geofence_radius_m ?? settings.geofence_radius_m) },
      settings.geofence_max_accuracy_m,
    );
    if (geo.code !== 'OK') return reject(geo.code, 422, geo.distance != null ? { distance: Math.round(geo.distance) } : {});
    distance = geo.distance ?? null;
  }

  // 7. record (re-checks 4–5 atomically)
  const { data, error } = await admin.rpc('record_scan', rpcArgs<'record_scan'>({
    p_learner: user.id,
    p_session: session.id,
    p_lat: body.lat ?? null,
    p_lng: body.lng ?? null,
    p_accuracy: body.accuracy != null ? Math.round(body.accuracy * 10) / 10 : null,
    p_distance: distance != null ? Math.round(distance * 10) / 10 : null,
    p_device_hash: body.deviceHash ?? null,
  }));
  if (error) return reject('SERVER_ERROR', 500);
  const r = rpcResult(data);
  if (r.result !== 'OK') return reject(r.result ?? 'SERVER_ERROR', r.result === 'ALREADY_RECORDED' ? 409 : 400);

  // 8. Fig 38
  return NextResponse.json({
    result: 'OK',
    status: r.status,
    timeIn: r.time_in,
    subject: session.subjects?.name ?? '',
    section: session.sections?.name ?? '',
    teacher: session.teachers?.profiles?.full_name ?? '',
    startsAt: session.starts_at,
    endsAt: session.ends_at,
  });
}

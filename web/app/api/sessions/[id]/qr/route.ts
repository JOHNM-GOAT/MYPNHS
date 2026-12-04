import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth/require-user';
import { createAdminClient } from '@/lib/supabase/admin';
import { issueToken } from '@/lib/qr/token';
import { loadSettings, qrSecret } from '@/lib/attendance/server';

export const dynamic = 'force-dynamic';

// Guide §10.2: only the session's teacher, only while the session is open.
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!z.guid().safeParse(id).success) return NextResponse.json({ error: 'BAD_REQUEST' }, { status: 400 });

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'NOT_SIGNED_IN' }, { status: 401 });
  if (user.mustChangePassword) return NextResponse.json({ error: 'PASSWORD_CHANGE_REQUIRED' }, { status: 403 });

  const { data: session } = await createAdminClient().from('class_sessions').select('teacher_id, status').eq('id', id).maybeSingle();
  if (!session || session.teacher_id !== user.id) return NextResponse.json({ error: 'NOT_YOUR_CLASS' }, { status: 403 });
  if (session.status !== 'open') return NextResponse.json({ error: 'SESSION_NOT_OPEN', status: session.status }, { status: 409 });

  const settings = await loadSettings();
  const issued = issueToken(qrSecret(), id, settings.qr_window_seconds);
  return NextResponse.json(issued, { headers: { 'Cache-Control': 'no-store' } });
}

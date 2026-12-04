'use server';

import { z } from 'zod';
import { requireRole } from '@/lib/auth/require-user';
import { createClient } from '@/lib/supabase/server';
import { done, fail } from '@/lib/actions/result';

const PATH = '/staff/settings';

const Settings = z.object({
  late_grace_minutes: z.coerce.number().int().min(0).max(60),
  qr_window_seconds: z.coerce.number().int().min(5).max(120),
  session_open_early_minutes: z.coerce.number().int().min(0).max(60),
  geofence_enabled: z.literal('on').optional().transform((v) => v === 'on'),
  geofence_radius_m: z.coerce.number().min(3).max(500),
  geofence_max_accuracy_m: z.coerce.number().min(5).max(1000),
});

/** School Head only (RLS settings_write); every change is audit-logged by the audit_settings trigger. */
export async function saveSettings(formData: FormData) {
  await requireRole(['school_head']);
  const parsed = Settings.safeParse(Object.fromEntries(formData));
  if (!parsed.success) fail(PATH, 'Check the values: each one has an allowed range.');
  const supabase = await createClient();
  const { error } = await supabase
    .from('school_settings')
    .update({ ...parsed.data, updated_at: new Date().toISOString() })
    .eq('id', 1);
  if (error) fail(PATH, error.message);
  done(PATH, 'School settings saved.');
}

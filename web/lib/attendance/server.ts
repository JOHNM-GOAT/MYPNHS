import 'server-only';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';

/** QR_SIGNING_SECRET (base64, ≥ 32 bytes). Read lazily so pages that don't need it never fail. */
export function qrSecret(): string {
  const s = z.string().min(40, 'QR_SIGNING_SECRET is missing or too short (32 random bytes, base64)').parse(process.env.QR_SIGNING_SECRET);
  return s;
}

export type SchoolSettings = {
  late_grace_minutes: number;
  qr_window_seconds: number;
  session_open_early_minutes: number;
  geofence_enabled: boolean;
  geofence_radius_m: number;
  geofence_max_accuracy_m: number;
};

export async function loadSettings(): Promise<SchoolSettings> {
  const { data, error } = await createAdminClient()
    .from('school_settings')
    .select('late_grace_minutes, qr_window_seconds, session_open_early_minutes, geofence_enabled, geofence_radius_m, geofence_max_accuracy_m')
    .eq('id', 1)
    .single();
  if (error || !data) throw new Error(`school_settings missing: ${error?.message}`);
  return { ...data, geofence_radius_m: Number(data.geofence_radius_m), geofence_max_accuracy_m: Number(data.geofence_max_accuracy_m) };
}

/** RPC results are `{ result: CODE, ... }`. */
export function rpcResult(data: unknown): { result?: string } & Record<string, unknown> {
  return (data ?? {}) as { result?: string } & Record<string, unknown>;
}

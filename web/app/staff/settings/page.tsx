import { requireRole } from '@/lib/auth/require-user';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { createClient } from '@/lib/supabase/server';
import { Banner, type SearchParams } from '@/components/banner';
import { SubmitButton } from '@/components/submit-button';
import { saveSettings } from './actions';

export default async function SettingsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireRole(ADMIN_ROLES);
  const canEdit = user.roles.includes('school_head');
  const supabase = await createClient();
  const { data: s } = await supabase.from('school_settings').select('*').eq('id', 1).single();
  if (!s) return <p className="card">School settings are missing. Re-run the database migrations.</p>;

  const num = (name: string, label: string, value: number, min: number, max: number, unit: string, help: string, step = 1) => (
    <label className="field">
      {label}
      <div className="flex items-center gap-2">
        <input name={name} type="number" min={min} max={max} step={step} defaultValue={value} required disabled={!canEdit} className="input w-32" />
        <span className="text-sm font-normal text-muted">{unit}</span>
      </div>
      <span className="text-xs font-normal text-muted">{help}</span>
    </label>
  );

  return (
    <section className="max-w-3xl space-y-6">
      <div>
        <p className="page-eyebrow">{s.school_name}</p>
        <h1 className="page-title">School settings</h1>
        <p className="mt-1 text-muted">{canEdit ? 'Changes apply right away and are recorded in the audit log.' : 'Only the School Head can change these settings.'}</p>
      </div>
      <Banner searchParams={searchParams} />
      <form action={saveSettings} className="space-y-6">
        <fieldset className="card grid gap-6 sm:grid-cols-2" disabled={!canEdit}>
          <legend className="sr-only">Attendance</legend>
          <h2 className="text-lg font-bold sm:col-span-2">Attendance</h2>
          {num('late_grace_minutes', 'Late after', s.late_grace_minutes, 0, 60, 'minutes', 'A scan after the start time plus this grace is Late.')}
          {num('session_open_early_minutes', 'Teachers can open a class', s.session_open_early_minutes, 0, 60, 'minutes early', 'How long before the start time a class can be opened.')}
          {num('qr_window_seconds', 'QR code refreshes every', s.qr_window_seconds, 5, 120, 'seconds', 'A code is accepted for its own window plus the next one.')}
        </fieldset>
        <fieldset className="card grid gap-6 sm:grid-cols-2" disabled={!canEdit}>
          <legend className="sr-only">Location check</legend>
          <h2 className="text-lg font-bold sm:col-span-2">Location check (geofence)</h2>
          <label className="flex items-start gap-3 sm:col-span-2">
            <input type="checkbox" name="geofence_enabled" defaultChecked={s.geofence_enabled} className="mt-1 size-5 accent-[var(--color-brand)]" />
            <span>
              <span className="font-semibold">Require learners to be inside the room when scanning</span>
              <span className="block text-sm text-muted">Turn off only for testing or if a room&apos;s location cannot be set. Scans are then recorded without a distance.</span>
            </span>
          </label>
          {num('geofence_radius_m', 'Default room radius', Number(s.geofence_radius_m), 3, 500, 'metres', 'Rooms can override this on the Rooms page.', 0.5)}
          {num('geofence_max_accuracy_m', 'Reject readings less precise than', Number(s.geofence_max_accuracy_m), 5, 1000, 'metres', 'Phones report how precise their location is.', 0.5)}
        </fieldset>
        {canEdit && <SubmitButton>Save settings</SubmitButton>}
      </form>
    </section>
  );
}

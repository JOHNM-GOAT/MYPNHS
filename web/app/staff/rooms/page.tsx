import { requireRole } from '@/lib/auth/require-user';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { ROOM_TYPES, ROOM_TYPE_LABELS, type RoomType } from '@/lib/constants';
import { createClient } from '@/lib/supabase/server';
import { Banner, type SearchParams } from '@/components/banner';
import { SubmitButton } from '@/components/submit-button';
import { clearRoomLocation, createRoom, deleteRoom, setRoomRadius } from './actions';
import { CaptureLocation } from './capture-location';

export default async function RoomsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireRole(ADMIN_ROLES);
  const supabase = await createClient();
  const [{ data: rooms }, { data: settings }] = await Promise.all([
    supabase.from('rooms').select('id, name, room_type, latitude, longitude, geofence_radius_m').order('name'),
    supabase.from('school_settings').select('geofence_radius_m, geofence_enabled').eq('id', 1).maybeSingle(),
  ]);
  return (
    <section className="max-w-4xl space-y-6">
      <div>
        <h1 className="page-title">Rooms</h1>
        <p className="mt-1 text-muted">
          QR scans are accepted only within the room&apos;s radius (school default {Number(settings?.geofence_radius_m ?? 10)} m
          {settings?.geofence_enabled === false ? ', geofence currently OFF' : ''}). To set a room&apos;s location, stand inside it with a phone or laptop and press <b>Use my current location</b>.
        </p>
      </div>
      <Banner searchParams={searchParams} />
      <form action={createRoom} className="card grid gap-3 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
        <label className="field">Name<input name="name" required maxLength={60} placeholder="Room 201" className="input" /></label>
        <label className="field">
          Type
          <select name="room_type" defaultValue="classroom" className="input">
            {ROOM_TYPES.map((t) => <option key={t} value={t}>{ROOM_TYPE_LABELS[t]}</option>)}
          </select>
        </label>
        <SubmitButton>Add</SubmitButton>
      </form>
      <ul className="space-y-3">
        {(rooms ?? []).map((r) => {
          const located = r.latitude != null && r.longitude != null;
          return (
            <li key={r.id} className="card space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-lg font-bold">{r.name}</p>
                  <p className="text-sm text-muted">{ROOM_TYPE_LABELS[r.room_type as RoomType]}</p>
                </div>
                <span className={`badge px-3 py-1 ${located ? 'bg-green-100 text-green-800' : 'bg-accent-soft text-[#6b5310]'}`}>
                  {located ? 'Location set' : 'Location not set'}
                </span>
              </div>
              {located && (
                <p className="text-sm text-muted">
                  {Number(r.latitude).toFixed(6)}, {Number(r.longitude).toFixed(6)} ·{' '}
                  <a className="font-semibold text-brand underline" target="_blank" rel="noreferrer"
                    href={`https://www.openstreetmap.org/?mlat=${r.latitude}&mlon=${r.longitude}#map=19/${r.latitude}/${r.longitude}`}>
                    view on map
                  </a>
                </p>
              )}
              <div className="flex flex-wrap items-end gap-3">
                <CaptureLocation roomId={r.id} roomName={r.name} />
                <form action={setRoomRadius} className="flex items-end gap-2">
                  <input type="hidden" name="id" value={r.id} />
                  <label className="field">
                    Radius (m)
                    <input name="radius" type="number" min={3} max={500} step="0.5" placeholder={`default ${Number(settings?.geofence_radius_m ?? 10)}`}
                      defaultValue={r.geofence_radius_m == null ? '' : Number(r.geofence_radius_m)} className="input w-36" />
                  </label>
                  <SubmitButton variant="secondary">Save</SubmitButton>
                </form>
                {located && (
                  <form action={clearRoomLocation}>
                    <input type="hidden" name="id" value={r.id} />
                    <SubmitButton variant="secondary">Clear location</SubmitButton>
                  </form>
                )}
                <form action={deleteRoom} className="ml-auto">
                  <input type="hidden" name="id" value={r.id} />
                  <SubmitButton variant="danger">Delete</SubmitButton>
                </form>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

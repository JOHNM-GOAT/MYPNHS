'use server';

import { z } from 'zod';
import { requireRole } from '@/lib/auth/require-user';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { ROOM_TYPES } from '@/lib/constants';
import { createClient } from '@/lib/supabase/server';
import { done, fail } from '@/lib/actions/result';

const PATH = '/staff/rooms';
const Schema = z.object({ name: z.string().trim().min(1).max(60), room_type: z.enum(ROOM_TYPES) });

export async function createRoom(formData: FormData) {
  await requireRole(ADMIN_ROLES);
  const parsed = Schema.safeParse({ name: formData.get('name'), room_type: formData.get('room_type') });
  if (!parsed.success) fail(PATH, 'Enter a room name and type.');
  const supabase = await createClient();
  const { error } = await supabase.from('rooms').insert(parsed.data);
  if (error) fail(PATH, error.code === '23505' ? 'A room with that name already exists.' : error.message);
  done(PATH, 'Room added.');
}

export async function deleteRoom(formData: FormData) {
  await requireRole(ADMIN_ROLES);
  const id = z.guid().safeParse(formData.get('id'));
  if (!id.success) fail(PATH, 'Invalid room.');
  const supabase = await createClient();
  const { error } = await supabase.from('rooms').delete().eq('id', id.data);
  if (error) fail(PATH, error.code === '23503' ? 'Cannot delete: this room is used by a schedule.' : error.message);
  done(PATH, 'Room deleted.');
}

const Location = z.object({
  id: z.guid(),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  accuracy: z.coerce.number().min(0).max(20),
});

/** Saves the averaged reading from "Use my current location" (Guide §10.3). */
export async function setRoomLocation(formData: FormData) {
  await requireRole(ADMIN_ROLES);
  const parsed = Location.safeParse(Object.fromEntries(formData));
  if (!parsed.success) fail(PATH, 'The location reading was not precise enough. Try again near a window.');
  const { id, lat, lng, accuracy } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from('rooms').update({ latitude: lat, longitude: lng }).eq('id', id);
  if (error) fail(PATH, error.message);
  done(PATH, `Room location saved (reading accuracy about ${Math.round(accuracy)} m).`);
}

const Radius = z.object({ id: z.guid(), radius: z.union([z.literal(''), z.coerce.number().min(3).max(500)]) });

/** Per-room geofence radius; empty = use the school default. */
export async function setRoomRadius(formData: FormData) {
  await requireRole(ADMIN_ROLES);
  const parsed = Radius.safeParse(Object.fromEntries(formData));
  if (!parsed.success) fail(PATH, 'Radius must be between 3 and 500 metres, or empty for the school default.');
  const { id, radius } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from('rooms').update({ geofence_radius_m: radius === '' ? null : radius }).eq('id', id);
  if (error) fail(PATH, error.message);
  done(PATH, 'Room radius saved.');
}

export async function clearRoomLocation(formData: FormData) {
  await requireRole(ADMIN_ROLES);
  const id = z.guid().safeParse(formData.get('id'));
  if (!id.success) fail(PATH, 'Invalid room.');
  const supabase = await createClient();
  const { error } = await supabase.from('rooms').update({ latitude: null, longitude: null }).eq('id', id.data);
  if (error) fail(PATH, error.message);
  done(PATH, 'Room location cleared.');
}

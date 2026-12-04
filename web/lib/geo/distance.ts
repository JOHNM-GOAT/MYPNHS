// Guide §10.3. Pure functions; used by the scan endpoint (server) and room location capture (browser).

type Point = { lat: number; lng: number };

/** Great-circle distance in metres (haversine, mean Earth radius). */
export function distanceMeters(a: Point, b: Point) {
  const R = 6371008.8;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export type GeoCode = 'OK' | 'LOCATION_UNAVAILABLE' | 'LOCATION_IMPRECISE' | 'TOO_FAR' | 'ROOM_LOCATION_NOT_SET';

export function checkGeofence(
  p: { lat?: number; lng?: number; accuracy?: number } | null,
  room: { lat: number | null; lng: number | null; radius: number },
  maxAccuracy: number,
): { code: GeoCode; distance?: number } {
  if (room.lat == null || room.lng == null) return { code: 'ROOM_LOCATION_NOT_SET' };
  if (!p || p.lat == null || p.lng == null || p.accuracy == null) return { code: 'LOCATION_UNAVAILABLE' };
  if (p.accuracy > maxAccuracy) return { code: 'LOCATION_IMPRECISE' };
  const d = distanceMeters({ lat: p.lat, lng: p.lng }, { lat: room.lat, lng: room.lng });
  return d <= room.radius ? { code: 'OK', distance: d } : { code: 'TOO_FAR', distance: d };
}

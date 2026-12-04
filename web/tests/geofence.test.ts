import { describe, expect, it } from 'vitest';
import { checkGeofence, distanceMeters } from '@/lib/geo/distance';

// Paoay, Ilocos Norte (approx.)
const ROOM = { lat: 18.0614, lng: 120.5219, radius: 10 };
// 1e-5 degrees of latitude ≈ 1.11 m
const north = (m: number) => ({ lat: ROOM.lat + m / 111_195, lng: ROOM.lng });

describe('geofence (Guide §10.3)', () => {
  it('measures short distances to within a few centimetres', () => {
    expect(distanceMeters(ROOM, north(25))).toBeCloseTo(25, 1);
    expect(distanceMeters(ROOM, ROOM)).toBe(0);
  });

  it('TC-QR-01 accepts a precise reading inside the radius', () => {
    const r = checkGeofence({ ...north(4), accuracy: 12 }, ROOM, 30);
    expect(r.code).toBe('OK');
    expect(r.distance).toBeCloseTo(4, 0);
  });

  it('TC-QR-07 no position → LOCATION_UNAVAILABLE', () => {
    expect(checkGeofence(null, ROOM, 30).code).toBe('LOCATION_UNAVAILABLE');
    expect(checkGeofence({ lat: ROOM.lat, lng: ROOM.lng }, ROOM, 30).code).toBe('LOCATION_UNAVAILABLE');
  });

  it('TC-QR-08 accuracy 80 m with max 30 → LOCATION_IMPRECISE', () => {
    expect(checkGeofence({ ...north(1), accuracy: 80 }, ROOM, 30).code).toBe('LOCATION_IMPRECISE');
  });

  it('TC-QR-09 25 m away with radius 10 → TOO_FAR', () => {
    const r = checkGeofence({ ...north(25), accuracy: 10 }, ROOM, 30);
    expect(r.code).toBe('TOO_FAR');
    expect(r.distance).toBeCloseTo(25, 0);
  });

  it('TC-QR-10 room without coordinates → ROOM_LOCATION_NOT_SET', () => {
    expect(checkGeofence({ ...north(1), accuracy: 5 }, { lat: null, lng: null, radius: 10 }, 30).code).toBe('ROOM_LOCATION_NOT_SET');
  });
});

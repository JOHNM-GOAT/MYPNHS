'use client';

import { useRef, useState } from 'react';
import { setRoomLocation } from './actions';

const READINGS = 5;
const MAX_ACCURACY_M = 20;

/** Guide §10.3: 5 readings over ~10 s, keep those with accuracy ≤ 20 m, save their average. */
export function CaptureLocation({ roomId, roomName }: { roomId: string; roomName: string }) {
  const form = useRef<HTMLFormElement>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [values, setValues] = useState({ lat: '', lng: '', accuracy: '' });

  async function capture() {
    if (!window.isSecureContext || !('geolocation' in navigator)) {
      setStatus('Location needs a secure (https) page. Open MyPNHS with https on this device.');
      return;
    }
    setBusy(true);
    const good: GeolocationCoordinates[] = [];
    for (let i = 0; i < READINGS; i++) {
      setStatus(`Reading ${i + 1} of ${READINGS}… stand still inside ${roomName}.`);
      const pos = await new Promise<GeolocationPosition | null>((resolve) =>
        navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }),
      );
      if (pos && pos.coords.accuracy <= MAX_ACCURACY_M) good.push(pos.coords);
      if (i < READINGS - 1) await new Promise((r) => setTimeout(r, 2000));
    }
    setBusy(false);
    if (good.length === 0) {
      setStatus(`No reading was precise enough (≤ ${MAX_ACCURACY_M} m). Move near a window and try again.`);
      return;
    }
    const avg = (f: (c: GeolocationCoordinates) => number) => good.reduce((s, c) => s + f(c), 0) / good.length;
    setValues({ lat: avg((c) => c.latitude).toFixed(7), lng: avg((c) => c.longitude).toFixed(7), accuracy: avg((c) => c.accuracy).toFixed(1) });
    setStatus(`Saving the average of ${good.length} reading${good.length > 1 ? 's' : ''}…`);
    requestAnimationFrame(() => form.current?.requestSubmit());
  }

  return (
    <div className="space-y-1">
      <form ref={form} action={setRoomLocation}>
        <input type="hidden" name="id" value={roomId} />
        <input type="hidden" name="lat" value={values.lat} />
        <input type="hidden" name="lng" value={values.lng} />
        <input type="hidden" name="accuracy" value={values.accuracy} />
      </form>
      <button type="button" onClick={capture} disabled={busy} className="btn border border-line bg-white text-ink hover:bg-lavender">
        {busy ? 'Reading location…' : 'Use my current location'}
      </button>
      {status && <p className="text-xs text-muted" aria-live="polite">{status}</p>}
    </div>
  );
}

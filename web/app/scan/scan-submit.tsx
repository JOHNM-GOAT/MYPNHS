'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { SCAN_FOOTER, SCAN_MESSAGES } from '@/lib/attendance/messages';

type Ok = { result: 'OK'; status: 'present' | 'late'; timeIn: string; subject: string; section: string; teacher: string };
type State =
  | { step: 'locating' }
  | { step: 'sending' }
  | { step: 'ok'; data: Ok }
  | { step: 'error'; code: string; distance?: number };

const fmt = (iso: string) =>
  new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));

/** Random id kept on this device only (never a fingerprint). Lets teachers spot one phone used for several learners. */
function deviceHash(): string | undefined {
  try {
    let id = localStorage.getItem('mypnhs-device');
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem('mypnhs-device', id);
    }
    return id;
  } catch {
    return undefined;
  }
}

function getPosition(): Promise<GeolocationPosition | null> {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator) || !window.isSecureContext) return resolve(null);
    navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
  });
}

export function ScanSubmit({ token }: { token: string }) {
  const [state, setState] = useState<State>({ step: 'locating' });
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // submit once (React dev mode runs effects twice)
    started.current = true;
    window.history.replaceState(null, '', '/scan'); // a refresh must not resubmit an old code
    (async () => {
      const pos = await getPosition();
      setState({ step: 'sending' });
      try {
        const res = await fetch('/api/attendance/scan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            token,
            ...(pos ? { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy } : {}),
            deviceHash: deviceHash(),
          }),
        });
        const data = await res.json().catch(() => ({ result: 'BAD_REQUEST' }));
        if (data.result === 'OK') setState({ step: 'ok', data });
        else setState({ step: 'error', code: data.result ?? 'BAD_REQUEST', distance: data.distance });
      } catch {
        setState({ step: 'error', code: 'NETWORK' });
      }
    })();
  }, [token]);

  if (state.step === 'locating' || state.step === 'sending') {
    return (
      <div className="space-y-4 py-16 text-center" aria-live="polite">
        <span className="mx-auto block size-14 animate-spin rounded-full border-4 border-white/20 border-t-accent" />
        <p className="text-lg font-semibold">{state.step === 'locating' ? 'Checking your location…' : 'Recording your attendance…'}</p>
        <p className="text-sm text-white/70">Allow location if your phone asks.</p>
      </div>
    );
  }

  if (state.step === 'ok') {
    const d = state.data;
    const late = d.status === 'late';
    return (
      <div className="space-y-6 text-center" aria-live="polite">
        <span className={`mx-auto grid size-24 place-items-center rounded-full text-5xl ${late ? 'bg-accent text-brand-900' : 'bg-green-500 text-white'}`}>✓</span>
        <div>
          <p className="text-3xl font-bold">{late ? "You're marked late" : "You're marked present"}</p>
          <p className="mt-2 text-white/75">Time in {fmt(d.timeIn)}</p>
        </div>
        <div className="space-y-1 rounded-2xl bg-white p-5 text-left text-ink">
          <p className="text-lg font-bold">{d.subject}</p>
          <p className="text-sm text-muted">{d.section}</p>
          <p className="text-sm text-muted">Teacher: {d.teacher}</p>
        </div>
        {late && <p className="text-sm text-white/75">You scanned after the grace period. Your adviser can excuse a late arrival with a valid reason.</p>}
        <Link href="/learner" className="btn w-full bg-white/10 text-white hover:bg-white/20">Done</Link>
      </div>
    );
  }

  const message =
    state.code === 'NETWORK' ? 'No connection. Check your mobile data or Wi-Fi, then scan again.' : SCAN_MESSAGES[state.code] ?? `Something went wrong (${state.code}).`;
  const already = state.code === 'ALREADY_RECORDED';
  return (
    <div className="space-y-6 text-center" aria-live="assertive">
      <span className={`mx-auto grid size-24 place-items-center rounded-full text-5xl ${already ? 'bg-white/15' : 'bg-red-500'} text-white`}>{already ? 'i' : '!'}</span>
      <div>
        <p className="text-2xl font-bold">{already ? 'Already recorded' : 'Not recorded'}</p>
        <p className="mt-2 text-white/85">{message}</p>
        {state.code === 'TOO_FAR' && state.distance != null && <p className="mt-1 text-sm text-white/60">About {state.distance} m from the room.</p>}
      </div>
      {!already && <p className="rounded-2xl bg-white/8 p-4 text-sm text-white/75">{SCAN_FOOTER}</p>}
      <div className="grid gap-3">
        {!already && <Link href="/learner/scan" className="btn bg-accent text-brand-900 hover:brightness-95">Scan again</Link>}
        <Link href="/learner" className="btn bg-white/10 text-white hover:bg-white/20">Back to home</Link>
      </div>
    </div>
  );
}

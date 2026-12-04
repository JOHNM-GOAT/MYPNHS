'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import QRCode from 'qrcode';

type Issued = { token: string; windowEndsAt: string; serverNow: string };

/**
 * Guide §10.2 teacher screen: fetch a token, sync to the server clock, refetch 200 ms after the
 * window ends, draw the QR (URL to /scan) and show a countdown.
 */
export function LiveQr({ sessionId, windowSeconds, showTestLink }: { sessionId: string; windowSeconds: number; showTestLink: boolean }) {
  const router = useRouter();
  const [url, setUrl] = useState<string | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const [endsAt, setEndsAt] = useState<number | null>(null); // window end, in local clock ms
  const [left, setLeft] = useState(windowSeconds);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;

    async function load() {
      try {
        const res = await fetch(`/api/sessions/${sessionId}/qr`, { cache: 'no-store' });
        if (res.status === 409) { router.refresh(); return; } // closed elsewhere
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const issued = (await res.json()) as Issued;
        const offset = new Date(issued.serverNow).getTime() - Date.now(); // server − local
        const localEnd = new Date(issued.windowEndsAt).getTime() - offset;
        const scanUrl = `${window.location.origin}/scan?t=${encodeURIComponent(issued.token)}`;
        if (stopped) return;
        setUrl(scanUrl);
        setEndsAt(localEnd);
        setProblem(null);
        // Rendered as an image at 2× so it stays sharp and always fits its card (a canvas keeps a fixed pixel width).
        const png = await QRCode.toDataURL(scanUrl, { errorCorrectionLevel: 'M', margin: 2, width: 640, color: { dark: '#1e1a33', light: '#ffffff' } });
        if (stopped) return;
        setImage(png);
        timer = setTimeout(load, Math.max(500, localEnd - Date.now() + 200));
      } catch {
        if (stopped) return;
        setProblem('Connection problem. Retrying…');
        timer = setTimeout(load, 2000);
      }
    }
    load();
    return () => { stopped = true; if (timer) clearTimeout(timer); };
  }, [sessionId, router]);

  useEffect(() => {
    if (endsAt == null) return;
    const tick = () => setLeft(Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)));
    tick();
    const i = setInterval(tick, 250);
    return () => clearInterval(i);
  }, [endsAt]);

  const fraction = Math.min(1, left / windowSeconds);
  return (
    <div className="space-y-4">
      <div className="mx-auto w-full max-w-[22rem] rounded-[2rem] bg-white p-4 text-ink sm:p-5">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- data URL generated in the browser; next/image adds nothing here
          <img src={image} alt="Class attendance QR code" className="mx-auto aspect-square w-full max-w-[320px] rounded-xl" />
        ) : (
          <div className="mx-auto aspect-square w-full max-w-[320px] animate-pulse rounded-xl bg-lavender" aria-label="Loading QR code" />
        )}
        <div className="mt-3 flex items-center justify-center gap-3">
          <svg viewBox="0 0 36 36" className="size-9 -rotate-90" aria-hidden>
            <circle cx="18" cy="18" r="15" fill="none" stroke="var(--color-lavender)" strokeWidth="4" />
            <circle cx="18" cy="18" r="15" fill="none" stroke="var(--color-brand)" strokeWidth="4" strokeLinecap="round"
              strokeDasharray={`${fraction * 94.2} 94.2`} />
          </svg>
          <p className="text-lg font-semibold" aria-live="polite">
            {problem ?? (url ? <>New code in <span className="text-brand">{left} s</span></> : 'Loading code…')}
          </p>
        </div>
      </div>
      {showTestLink && url && (
        <p className="text-center text-xs text-white/60">
          Testing only (hidden in production):{' '}
          <a href={url} target="_blank" rel="noreferrer" className="font-semibold text-accent underline">open the current scan link</a>
        </p>
      )}
    </div>
  );
}

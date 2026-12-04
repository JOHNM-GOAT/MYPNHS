'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import QrScanner from 'qr-scanner';

/** Pulls the token out of a scanned class QR (a /scan?t=… URL) or a bare token. */
function tokenFrom(text: string): string | null {
  const t = text.trim();
  if (t.startsWith('v1.')) return t;
  try {
    const u = new URL(t);
    return u.pathname === '/scan' ? u.searchParams.get('t') : null;
  } catch {
    return null;
  }
}

export function Scanner() {
  const video = useRef<HTMLVideoElement>(null);
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [wrongCode, setWrongCode] = useState(false);

  useEffect(() => {
    if (!video.current) return;
    let done = false;
    const scanner = new QrScanner(
      video.current,
      (result) => {
        if (done) return;
        const token = tokenFrom(result.data);
        if (!token) { setWrongCode(true); return; }
        done = true;
        scanner.stop();
        router.push(`/scan?t=${encodeURIComponent(token)}`);
      },
      { preferredCamera: 'environment', highlightScanRegion: false, highlightCodeOutline: false, maxScansPerSecond: 8, returnDetailedScanResult: true },
    );
    scanner.start().catch(() =>
      setError(
        window.isSecureContext
          ? 'Camera not available. Allow camera access for this site, then try again.'
          : 'The camera needs a secure (https) connection. Use the phone camera app instead, or ask your teacher.',
      ),
    );
    return () => { done = true; scanner.destroy(); };
  }, [router]);

  return (
    <div className="space-y-6">
      <div className="relative mx-auto aspect-square w-full max-w-xs overflow-hidden rounded-3xl bg-black/40">
        <video ref={video} className="size-full object-cover" muted playsInline />
        {/* corner brackets + scan line (Fig 37) */}
        <span className="pointer-events-none absolute inset-3 rounded-3xl [background:linear-gradient(var(--color-accent),var(--color-accent))_top_left/3rem_4px_no-repeat,linear-gradient(var(--color-accent),var(--color-accent))_top_left/4px_3rem_no-repeat,linear-gradient(var(--color-accent),var(--color-accent))_top_right/3rem_4px_no-repeat,linear-gradient(var(--color-accent),var(--color-accent))_top_right/4px_3rem_no-repeat,linear-gradient(var(--color-accent),var(--color-accent))_bottom_left/3rem_4px_no-repeat,linear-gradient(var(--color-accent),var(--color-accent))_bottom_left/4px_3rem_no-repeat,linear-gradient(var(--color-accent),var(--color-accent))_bottom_right/3rem_4px_no-repeat,linear-gradient(var(--color-accent),var(--color-accent))_bottom_right/4px_3rem_no-repeat]" />
        <span className="pointer-events-none absolute inset-x-10 top-1/2 h-0.5 rounded bg-accent shadow-[0_0_16px_4px_rgba(242,194,48,0.45)]" />
      </div>
      <div className="text-center">
        <p className="text-xl font-bold">Point at your teacher&apos;s screen</p>
        <p className="mt-1 text-sm text-white/70">The code changes every few seconds, so scan it live in class. Photos of the code will not work.</p>
      </div>
      {wrongCode && <p className="rounded-2xl bg-white/10 p-3 text-center text-sm">That is not a MyPNHS class code.</p>}
      {error && <p role="alert" className="rounded-2xl bg-red-500/20 p-3 text-center text-sm">{error}</p>}
    </div>
  );
}

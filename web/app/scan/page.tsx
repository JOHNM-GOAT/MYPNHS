import type { Metadata } from 'next';
import Link from 'next/link';
import { requireRole } from '@/lib/auth/require-user';
import { Seal } from '@/components/brand';
import { ScanSubmit } from './scan-submit';

export const metadata: Metadata = { title: 'Class attendance · MyPNHS' };

/** Target of every class QR (`/scan?t=…`), from the in-app scanner or the phone camera app (Guide §10.2). */
export default async function ScanResultPage({ searchParams }: { searchParams: Promise<{ t?: string | string[] }> }) {
  await requireRole(['learner']);
  const { t } = await searchParams;
  const token = (Array.isArray(t) ? t[0] : t)?.trim() ?? '';
  return (
    <main className="on-dark min-h-dvh bg-brand-900 text-white">
      <div className="mx-auto flex min-h-dvh max-w-md flex-col px-6 py-8">
      <div className="flex items-center gap-2.5">
        <Seal size={36} />
        <p className="font-bold">myPNHS</p>
      </div>
      <div className="my-auto py-8">
        {token ? (
          <ScanSubmit token={token} />
        ) : (
          <div className="space-y-6 text-center">
            <p className="text-2xl font-bold">Scan your class QR</p>
            <p className="text-white/75">Open the scanner and point it at the code on your teacher&apos;s screen.</p>
            <Link href="/learner/scan" className="btn w-full bg-accent text-brand-900">Open scanner</Link>
          </div>
        )}
      </div>
      </div>
    </main>
  );
}

import { requireRole } from '@/lib/auth/require-user';
import { Scanner } from './scanner';

export default async function ScanPage() {
  await requireRole(['learner']);
  return (
    <section className="on-dark mx-auto max-w-lg space-y-6 rounded-3xl bg-[#17132e] p-6 text-white lg:p-8">
      <h1 className="text-center text-lg font-bold">Scan class QR</h1>
      <Scanner />
      <p className="flex gap-3 rounded-2xl bg-white/8 p-4 text-sm text-white/80">
        <span aria-hidden className="text-accent">ⓘ</span>
        Camera not working or no data? Tell your subject teacher. They can record you manually.
      </p>
    </section>
  );
}

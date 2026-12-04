'use client';

import { usePathname } from 'next/navigation';

/** The big date + greeting appears only on each role's home tab, so task screens (QR, scanner) start higher. */
export function HeaderGreeting({ homes, date, greeting, firstName, subtitle }: {
  homes: string[]; date: string; greeting: string; firstName: string; subtitle?: string;
}) {
  const pathname = usePathname();
  if (!homes.includes(pathname)) return null;
  return (
    <div className="mt-5 lg:mt-0">
      <p className="text-sm text-white/70">{date}</p>
      <p className="text-2xl font-bold leading-tight lg:text-3xl">{greeting}, {firstName}</p>
      {subtitle && <p className="mt-1 text-sm text-white/70">{subtitle}</p>}
    </div>
  );
}

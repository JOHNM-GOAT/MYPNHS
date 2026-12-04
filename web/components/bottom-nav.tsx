'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { IconCalendar, IconCheckSquare, IconHome, IconScan, IconUsers } from './icons';

export const ICONS = { home: IconHome, scan: IconScan, attendance: IconCheckSquare, schedule: IconCalendar, users: IconUsers } as const;
export type Tab = { label: string; icon: keyof typeof ICONS; href?: string };

/** Bottom tab bar (Fig 32/37). Tabs without an href belong to later sprints and show as disabled. */
export function BottomNav({ tabs }: { tabs: Tab[] }) {
  const pathname = usePathname();
  const isActive = (href: string) => pathname === href || (href.split('/').length > 2 && pathname.startsWith(`${href}/`));
  return (
    <nav className="sticky bottom-0 z-10 grid border-t border-line bg-white lg:hidden" style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }} aria-label="Sections">
      {tabs.map((t) => {
        const Icon = ICONS[t.icon];
        const cls = 'flex min-h-16 flex-col items-center justify-center gap-1 py-2 text-xs font-semibold';
        if (!t.href) {
          return (
            <span key={t.label} title="Available in a later release" aria-disabled="true" className={`${cls} cursor-not-allowed text-muted/40`}>
              <Icon className="size-6" />
              {t.label}
            </span>
          );
        }
        const active = isActive(t.href);
        return (
          <Link key={t.label} href={t.href} aria-current={active ? 'page' : undefined} className={`${cls} transition-colors ${active ? 'text-brand' : 'text-muted hover:bg-lavender/60 hover:text-ink'}`}>
            <Icon className="size-6" />
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ICONS, type Tab } from './bottom-nav';

/** Desktop (lg+) version of the bottom tab bar, shown in the left sidebar of the teacher/learner/parent areas. */
export function SideNav({ tabs }: { tabs: Tab[] }) {
  const pathname = usePathname();
  const home = tabs[0]?.href;
  const isActive = (href: string) => (href === home ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));
  // Pages under the home tab (e.g. /teacher/sessions/…) still belong to it.
  const activeHref = tabs.filter((t) => t.href && isActive(t.href)).map((t) => t.href!)[0]
    ?? (home && pathname.startsWith(`${home}/`) && !tabs.some((t) => t.href && t.href !== home && pathname.startsWith(t.href)) ? home : undefined);

  return (
    <nav className="flex flex-col gap-1" aria-label="Main">
      {tabs.map((t) => {
        const Icon = ICONS[t.icon];
        if (!t.href) {
          return (
            <span key={t.label} aria-disabled="true" title="Available in a later release"
              className="flex cursor-not-allowed items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] text-white/40">
              <Icon />
              {t.label}
              <span className="badge ml-auto bg-white/10 text-[10px] text-white/60">Soon</span>
            </span>
          );
        }
        const active = t.href === activeHref;
        return (
          <Link key={t.label} href={t.href} aria-current={active ? 'page' : undefined}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] transition-colors ${
              active ? 'bg-white/12 font-semibold text-white' : 'text-white/85 hover:bg-white/8 hover:text-white'
            }`}>
            <Icon className={`size-5 ${active ? 'text-accent' : ''}`} />
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

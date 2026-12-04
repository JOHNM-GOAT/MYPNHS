'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  IconBook, IconCalendar, IconCheckSquare, IconDoor, IconGrid, IconLayers, IconLines,
  IconMessage, IconSections, IconShield, IconSpark, IconUsers,
} from './icons';

type Item = { label: string; href?: string; icon: React.ComponentType<{ className?: string }>; adminOnly?: boolean; monitorOnly?: boolean };
type Group = { heading?: string; items: Item[] };

// Items without an href belong to later sprints and render as "Soon".
const GROUPS: Group[] = [
  { items: [{ label: 'Dashboard', href: '/staff', icon: IconGrid }] },
  {
    heading: 'Scheduling (CP-SAT)',
    items: [
      { label: 'Scheduling inputs', icon: IconLines },
      { label: 'Generate draft', icon: IconSpark },
      { label: 'Review and approve', icon: IconCalendar },
    ],
  },
  {
    heading: 'Attendance',
    items: [
      { label: 'Attendance monitoring', href: '/staff/attendance', icon: IconCheckSquare, monitorOnly: true },
      { label: 'Parent notifications', icon: IconMessage },
      { label: 'Guardian contacts', href: '/staff/guardians', icon: IconUsers, adminOnly: true },
    ],
  },
  {
    heading: 'Administration',
    items: [
      { label: 'Users and access', href: '/staff/users', icon: IconShield, adminOnly: true },
      { label: 'Sections', href: '/staff/sections', icon: IconSections, adminOnly: true },
      { label: 'Programs', href: '/staff/programs', icon: IconLayers, adminOnly: true },
      { label: 'Rooms', href: '/staff/rooms', icon: IconDoor, adminOnly: true },
      { label: 'Terms', href: '/staff/terms', icon: IconBook, adminOnly: true },
      { label: 'School settings', href: '/staff/settings', icon: IconLines, adminOnly: true },
    ],
  },
];

export function StaffNav({ isAdmin, canMonitor }: { isAdmin: boolean; canMonitor: boolean }) {
  const pathname = usePathname();
  const isActive = (href: string) => (href === '/staff' ? pathname === '/staff' : pathname.startsWith(href));

  return (
    <nav className="flex flex-col gap-5" aria-label="Main">
      {GROUPS.map((group, gi) => {
        // Registrar may not read attendance (Table 5), so monitoring shows only for the School Head / program heads.
        const items = group.items.filter((i) => (isAdmin || !i.adminOnly) && (canMonitor || !i.monitorOnly));
        if (items.length === 0) return null;
        return (
          <div key={gi} className="flex flex-col gap-1">
            {group.heading && (
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-white/50">{group.heading}</p>
            )}
            {items.map((item) => {
              const Icon = item.icon;
              if (!item.href) {
                return (
                  <span key={item.label} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] text-white/40" title="Available in a later release">
                    <Icon />
                    {item.label}
                    <span className="badge ml-auto bg-white/10 text-[10px] text-white/60">Soon</span>
                  </span>
                );
              }
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] transition-colors ${
                    active ? 'bg-white/12 font-semibold text-white' : 'text-white/85 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  <Icon className={`size-5 ${active ? 'text-accent' : ''}`} />
                  {item.label}
                </Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}

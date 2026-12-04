import Link from 'next/link';
import { SignOutButton } from './sign-out-button';
import { Seal, initials } from './brand';
import { BottomNav, type Tab } from './bottom-nav';
import { SideNav } from './side-nav';
import { HeaderGreeting } from './header-greeting';
import { fmtDate, manilaToday } from '@/lib/time/manila';

export const LEARNER_TABS: Tab[] = [
  { label: 'Home', icon: 'home', href: '/learner' },
  { label: 'Scan', icon: 'scan', href: '/learner/scan' },
  { label: 'Attendance', icon: 'attendance', href: '/learner/attendance' },
  { label: 'Schedule', icon: 'schedule' },
];
export const TEACHER_TABS: Tab[] = [
  { label: 'Today', icon: 'home', href: '/teacher' },
  { label: 'Records', icon: 'attendance', href: '/teacher/records' },
  { label: 'Advisory', icon: 'users', href: '/teacher/advisory' },
  { label: 'Schedule', icon: 'schedule' },
];
export const GUARDIAN_TABS: Tab[] = [
  { label: 'Home', icon: 'home', href: '/guardian' },
  { label: 'Attendance', icon: 'attendance' },
];

function greeting(now = new Date()) {
  const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Manila', hour: 'numeric', hour12: false }).format(now));
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}

/**
 * Shell for the teacher, learner and parent areas (Fig 32, 37–40).
 * Phone/tablet: top bar + bottom tabs in a single column. Desktop (lg+): left sidebar like the staff area,
 * wide content column; pages add their own lg: grid layouts.
 */
export function RoleShell({
  title, name, subtitle, tabs, children,
}: { title: string; name: string; subtitle?: string; tabs: Tab[]; children: React.ReactNode }) {
  const firstName = name.trim().split(/\s+/)[0] ?? name;
  const home = tabs[0]?.href ?? '/';

  return (
    <div className="min-h-dvh bg-canvas lg:flex">
      {/* Desktop sidebar */}
      <aside className="on-dark no-print sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-8 overflow-y-auto bg-brand-900 px-5 py-6 text-white lg:flex">
        <Link href={home} className="-m-1 flex items-center gap-3 rounded-xl p-1 transition-colors hover:bg-white/10">
          <Seal size={44} />
          <span className="leading-tight">
            <span className="block text-lg font-bold">myPNHS</span>
            <span className="block text-xs text-white/70">{title} · Paoay National HS</span>
          </span>
        </Link>
        <SideNav tabs={tabs} />
        <div className="mt-auto flex items-center gap-3 rounded-2xl bg-white/8 p-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-sm font-bold text-brand-900">{initials(name)}</span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate font-semibold">{name}</span>
            <span className="block truncate text-xs text-white/65">{title}</span>
          </span>
          <SignOutButton variant="icon" />
        </div>
      </aside>

      {/* Content column: phone-width on small screens, wide on desktop */}
      <div className="mx-auto flex min-h-dvh w-full max-w-md min-w-0 flex-col shadow-[0_0_0_1px_var(--color-line)] md:max-w-2xl lg:max-w-none lg:flex-1 lg:shadow-none">
        <header className="on-dark no-print bg-brand-900 px-5 pb-14 pt-5 text-white lg:px-10 lg:pb-16 lg:pt-8">
          <div className="lg:mx-auto lg:max-w-6xl">
            {/* Brand bar (phones/tablets only; the sidebar has it on desktop) */}
            <div className="flex items-center justify-between gap-3 lg:hidden">
              <Link href={home} className="-ml-1 flex items-center gap-2.5 rounded-xl p-1 transition-colors hover:bg-white/10">
                <Seal size={36} />
                <span className="font-bold">myPNHS <span className="font-normal text-white/60">· {title}</span></span>
              </Link>
              <SignOutButton variant="pill" />
            </div>
            <HeaderGreeting homes={[home]} date={fmtDate(manilaToday())} greeting={greeting()} firstName={firstName} subtitle={subtitle} />
          </div>
        </header>

        <main className="-mt-9 w-full flex-1 space-y-4 px-4 pb-6 lg:mx-auto lg:max-w-6xl lg:px-10 lg:pb-10">{children}</main>

        <BottomNav tabs={tabs} />
      </div>
    </div>
  );
}

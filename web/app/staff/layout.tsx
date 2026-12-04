import { requireRole } from '@/lib/auth/require-user';
import { ROLE_LABELS, STAFF_ROLES } from '@/lib/auth/roles';
import { SignOutButton } from '@/components/sign-out-button';
import { BrandLockup, initials } from '@/components/brand';
import { StaffNav } from '@/components/staff-nav';

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole(STAFF_ROLES);
  const isAdmin = user.roles.includes('school_head') || user.roles.includes('registrar');
  const canMonitor = user.roles.includes('school_head') || user.roles.includes('program_head');
  const roleLabel = user.roles.map((r) => ROLE_LABELS[r]).join(', ');

  const userCard = (
    <div className="flex items-center gap-3 rounded-2xl bg-white/8 p-3">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-sm font-bold text-brand-900">
        {initials(user.fullName)}
      </span>
      <div className="min-w-0 flex-1 leading-tight">
        <p className="truncate font-semibold">{user.fullName}</p>
        <p className="truncate text-xs text-white/65">{roleLabel}</p>
      </div>
      <SignOutButton variant="icon" />
    </div>
  );

  return (
    <div className="min-h-dvh lg:flex">
      {/* Desktop sidebar */}
      <aside className="on-dark no-print sticky top-0 hidden h-dvh w-72 shrink-0 flex-col gap-8 overflow-y-auto bg-brand-900 px-5 py-6 text-white lg:flex">
        <BrandLockup />
        <StaffNav isAdmin={isAdmin} canMonitor={canMonitor} />
        <div className="mt-auto">{userCard}</div>
      </aside>

      {/* Phone / tablet: top bar with a collapsible menu */}
      <details className="on-dark no-print group bg-brand-900 text-white lg:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3">
          <BrandLockup />
          <span className="rounded-lg border border-white/20 px-3 py-1.5 text-sm font-semibold group-open:bg-white/10">Menu</span>
        </summary>
        <div className="space-y-6 px-4 pb-5">
          <StaffNav isAdmin={isAdmin} canMonitor={canMonitor} />
          {userCard}
        </div>
      </details>

      <main className="min-w-0 flex-1 space-y-6 px-4 py-6 sm:px-8 lg:px-12 lg:py-10">{children}</main>
    </div>
  );
}

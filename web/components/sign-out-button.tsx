import { signOut } from '@/lib/auth/actions';
import { IconLogout } from './icons';

type Variant = 'pill' | 'icon' | 'link';

const STYLES: Record<Variant, string> = {
  // On the dark purple headers of the teacher/learner/parent pages
  pill: 'inline-flex min-h-10 items-center gap-2 rounded-full border border-white/25 px-4 text-sm font-semibold text-white/90 transition-colors hover:border-white/50 hover:bg-white/15 hover:text-white active:bg-white/25',
  // Compact square button in the staff sidebar user card
  icon: 'grid size-10 place-items-center rounded-xl text-white/80 transition-colors hover:bg-white/15 hover:text-white active:bg-white/25',
  // On light backgrounds (change password, no access)
  link: 'inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-brand transition-colors hover:bg-lavender active:bg-line',
};

export function SignOutButton({ variant = 'link', className = '' }: { variant?: Variant; className?: string }) {
  return (
    <form action={signOut}>
      <button type="submit" aria-label="Sign out" title="Sign out" className={`${STYLES[variant]} ${className}`}>
        <IconLogout className="size-5" />
        {variant !== 'icon' && <span>Sign out</span>}
      </button>
    </form>
  );
}

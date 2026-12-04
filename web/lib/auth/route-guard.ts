import type { AppRole } from './roles';

export type SessionInfo = { roles: AppRole[]; mustChangePassword: boolean };
export type Decision = { type: 'next' } | { type: 'redirect'; to: string };

const AREA_ROLES: Record<string, AppRole[]> = {
  '/staff': ['school_head', 'registrar', 'program_head'],
  '/teacher': ['teacher'],
  '/learner': ['learner'],
  '/guardian': ['guardian'],
};

const next: Decision = { type: 'next' };
const to = (path: string): Decision => ({ type: 'redirect', to: path });

export function homeFor(roles: AppRole[]): string {
  if (roles.some((r) => r === 'school_head' || r === 'registrar' || r === 'program_head')) return '/staff';
  if (roles.includes('teacher')) return '/teacher';
  if (roles.includes('learner')) return '/learner';
  if (roles.includes('guardian')) return '/guardian';
  return '/no-access';
}

function areaOf(path: string): string | undefined {
  return Object.keys(AREA_ROLES).find((a) => path === a || path.startsWith(`${a}/`));
}

/** UX-only routing. Every page and action still checks roles on the server. */
export function decideRoute(path: string, s: SessionInfo | null): Decision {
  if (path === '/login') {
    if (!s) return next;
    return s.mustChangePassword ? to('/change-password') : to(homeFor(s.roles));
  }
  if (!s) return to('/login');
  if (s.mustChangePassword) return path === '/change-password' ? next : to('/change-password');
  if (path === '/') return to(homeFor(s.roles));
  const area = areaOf(path);
  if (area && !AREA_ROLES[area].some((r) => s.roles.includes(r))) return to(homeFor(s.roles));
  return next;
}

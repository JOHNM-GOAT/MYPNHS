import { describe, expect, it } from 'vitest';
import { decideRoute, homeFor } from '@/lib/auth/route-guard';

const head = { roles: ['school_head' as const], mustChangePassword: false };
const teacher = { roles: ['teacher' as const], mustChangePassword: false };

describe('homeFor', () => {
  it('picks the role home', () => {
    expect(homeFor(['school_head'])).toBe('/staff');
    expect(homeFor(['program_head', 'teacher'])).toBe('/staff');
    expect(homeFor(['teacher'])).toBe('/teacher');
    expect(homeFor(['learner'])).toBe('/learner');
    expect(homeFor(['guardian'])).toBe('/guardian');
    expect(homeFor([])).toBe('/no-access');
  });
});

describe('decideRoute', () => {
  it('sends anonymous users to /login, but lets them see /login', () => {
    expect(decideRoute('/staff', null)).toEqual({ type: 'redirect', to: '/login' });
    expect(decideRoute('/', null)).toEqual({ type: 'redirect', to: '/login' });
    expect(decideRoute('/login', null)).toEqual({ type: 'next' });
  });
  it('forces a password change before anything else', () => {
    const s = { roles: ['teacher' as const], mustChangePassword: true };
    expect(decideRoute('/teacher', s)).toEqual({ type: 'redirect', to: '/change-password' });
    expect(decideRoute('/login', s)).toEqual({ type: 'redirect', to: '/change-password' });
    expect(decideRoute('/change-password', s)).toEqual({ type: 'next' });
  });
  it('redirects signed-in users away from /login and / to their home', () => {
    expect(decideRoute('/login', head)).toEqual({ type: 'redirect', to: '/staff' });
    expect(decideRoute('/', teacher)).toEqual({ type: 'redirect', to: '/teacher' });
  });
  it('blocks areas the role may not use', () => {
    expect(decideRoute('/staff/users', teacher)).toEqual({ type: 'redirect', to: '/teacher' });
    expect(decideRoute('/teacher', head)).toEqual({ type: 'redirect', to: '/staff' });
    expect(decideRoute('/staff/users', head)).toEqual({ type: 'next' });
    expect(decideRoute('/teacher/records', teacher)).toEqual({ type: 'next' });
  });
  it('does not treat /staffroom as /staff', () => {
    expect(decideRoute('/staffroom', teacher)).toEqual({ type: 'next' });
  });
});

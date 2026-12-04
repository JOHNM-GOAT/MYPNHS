import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { decideRoute, type SessionInfo } from '@/lib/auth/route-guard';
import type { AppRole } from '@/lib/auth/roles';

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  // Refreshes the session cookie when needed and verifies the JWT.
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const session: SessionInfo | null = claims
    ? {
        roles: (Array.isArray(claims.app_metadata?.roles) ? claims.app_metadata.roles : []) as AppRole[],
        mustChangePassword: claims.app_metadata?.must_change_password === true,
      }
    : null;

  const decision = decideRoute(request.nextUrl.pathname, session);
  if (decision.type === 'redirect') {
    const url = request.nextUrl.clone();
    url.pathname = decision.to;
    url.search = '';
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|api/|templates/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|csv)$).*)'],
};

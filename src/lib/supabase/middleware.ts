import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { sanitizeNextPath } from '@/lib/auth/safe-next';
import type { Database } from './database.types';
import { createResilientFetch, getSupabaseEnv } from './env';

const PUBLIC_EXACT_PATHS = new Set([
  '/login',
  '/privacidade',
  '/manifest.webmanifest',
  '/favicon.ico',
  '/robots.txt',
]);

const PUBLIC_PREFIXES = ['/auth/', '/api/auth/dev-login', '/convite/', '/icon', '/apple-icon'];

function isPublicPath(pathname: string): boolean {
  if (PUBLIC_EXACT_PATHS.has(pathname)) {
    return true;
  }

  if (
    process.env.NODE_ENV === 'development' &&
    (pathname === '/dev' || pathname.startsWith('/dev/'))
  ) {
    return true;
  }

  return PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function redirectWithCookies(destination: URL, sourceResponse: NextResponse): NextResponse {
  const redirectResponse = NextResponse.redirect(destination);
  for (const cookie of sourceResponse.cookies.getAll()) {
    redirectResponse.cookies.set(cookie);
  }
  return redirectResponse;
}

function buildLoginRedirect(request: NextRequest, sourceResponse: NextResponse): NextResponse {
  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = '/login';
  loginUrl.search = '';

  const requestedPath = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  const safeNext = sanitizeNextPath(requestedPath);
  if (safeNext && safeNext !== '/login') {
    loginUrl.searchParams.set('next', safeNext);
  }

  return redirectWithCookies(loginUrl, sourceResponse);
}

function buildOnboardingRedirect(request: NextRequest, sourceResponse: NextResponse): NextResponse {
  const onboardingUrl = request.nextUrl.clone();
  onboardingUrl.pathname = '/bem-vindo';
  onboardingUrl.search = '';

  const requestedPath = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  const safeNext = sanitizeNextPath(requestedPath);
  if (safeNext && safeNext !== '/' && safeNext !== '/bem-vindo') {
    onboardingUrl.searchParams.set('next', safeNext);
  }

  return redirectWithCookies(onboardingUrl, sourceResponse);
}

export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;
  const publicRoute = isPublicPath(pathname);

  let response = NextResponse.next({ request });
  const env = getSupabaseEnv();

  if (!env) {
    if (!publicRoute) {
      return buildLoginRedirect(request, response);
    }
    return response;
  }

  const supabase = createServerClient<Database>(env.url, env.anonKey, {
    global: {
      fetch: createResilientFetch(),
    },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }

        response = NextResponse.next({ request });

        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  let user = null;

  try {
    const { data, error } = await supabase.auth.getUser();
    if (!error) {
      user = data.user;
    }
  } catch {
    // Treat unreachable Supabase as logged out so the app never crashes on network errors.
    user = null;
  }

  if (!user && !publicRoute) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }
    return buildLoginRedirect(request, response);
  }

  if (user && pathname === '/login') {
    const safeNext = sanitizeNextPath(request.nextUrl.searchParams.get('next'));
    const destination = request.nextUrl.clone();
    const parsed = new URL(safeNext, request.nextUrl.origin);
    destination.pathname = parsed.pathname;
    destination.search = parsed.search;
    return redirectWithCookies(destination, response);
  }

  if (user && (!publicRoute || pathname.startsWith('/convite/'))) {
    try {
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('username')
        .eq('id', user.id)
        .maybeSingle();

      if (!error && profile) {
        const hasUsername = Boolean(profile.username?.trim());

        if (!hasUsername && pathname !== '/bem-vindo') {
          return buildOnboardingRedirect(request, response);
        }

        if (hasUsername && pathname === '/bem-vindo') {
          const safeNext = sanitizeNextPath(request.nextUrl.searchParams.get('next'));
          const destination = request.nextUrl.clone();
          const parsed = new URL(safeNext, request.nextUrl.origin);
          destination.pathname = parsed.pathname;
          destination.search = parsed.search;
          return redirectWithCookies(destination, response);
        }
      }
    } catch {
      // Let page-level checks handle transient network errors gracefully.
    }
  }

  return response;
}

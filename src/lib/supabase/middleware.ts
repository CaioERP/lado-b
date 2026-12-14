import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { isAdminUser } from '@/lib/admin/access';
import {
  PROXY_CURRENT_PATH_HEADER,
  PROXY_PATHNAME_HEADER,
  PROXY_PATHNAME_SIG_HEADER,
  signProxyPathname,
} from '@/lib/auth/proxy-headers';
import { isPublicProfilePath } from '@/lib/auth/public-routes';
import { sanitizeNextPath } from '@/lib/auth/safe-next';
import { isTourPath, sanitizeTourNextPath } from '@/lib/domain/tour';
import type { Database } from './database.types';
import { createResilientFetch, getSupabaseEnv } from './env';

const PUBLIC_EXACT_PATHS = new Set([
  '/conheca',
  '/login',
  '/privacidade',
  '/manifest.webmanifest',
  '/sw.js',
  '/api/push/dispatch',
  '/favicon.ico',
  '/robots.txt',
  '/sitemap.xml',
]);

const PUBLIC_PREFIXES = ['/auth/', '/api/auth/dev-login', '/convite/', '/icon', '/apple-icon'];

function isPublicPath(pathname: string): boolean {
  if (PUBLIC_EXACT_PATHS.has(pathname) || isPublicProfilePath(pathname)) {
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

function buildForwardedHeaders(request: NextRequest): Headers {
  const { pathname, search } = request.nextUrl;
  const forwarded = new Headers(request.headers);
  // Always overwrite internal headers so clients cannot spoof proxy-verified paths.
  forwarded.set(PROXY_PATHNAME_HEADER, pathname);
  forwarded.set(PROXY_CURRENT_PATH_HEADER, `${pathname}${search}`);
  const sig = signProxyPathname(pathname);
  if (sig) {
    forwarded.set(PROXY_PATHNAME_SIG_HEADER, sig);
  } else {
    forwarded.delete(PROXY_PATHNAME_SIG_HEADER);
  }
  return forwarded;
}

function redirectWithCookies(destination: URL, sourceResponse: NextResponse): NextResponse {
  const redirectResponse = NextResponse.redirect(destination);
  for (const cookie of sourceResponse.cookies.getAll()) {
    redirectResponse.cookies.set(cookie);
  }
  return redirectResponse;
}

function rewriteWithCookies(
  destination: URL,
  sourceResponse: NextResponse,
  init?: { status?: number },
): NextResponse {
  const rewriteResponse = NextResponse.rewrite(destination, init);
  for (const cookie of sourceResponse.cookies.getAll()) {
    rewriteResponse.cookies.set(cookie);
  }
  return rewriteResponse;
}

function buildLandingRewrite(request: NextRequest, sourceResponse: NextResponse): NextResponse {
  const landingUrl = request.nextUrl.clone();
  landingUrl.pathname = '/conheca';
  landingUrl.search = '';
  return rewriteWithCookies(landingUrl, sourceResponse);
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

  const safeNext = isTourPath(request.nextUrl.pathname)
    ? sanitizeTourNextPath(request.nextUrl.searchParams.get('next'))
    : sanitizeNextPath(`${request.nextUrl.pathname}${request.nextUrl.search}`);

  if (safeNext && safeNext !== '/' && safeNext !== '/bem-vindo' && !isTourPath(safeNext)) {
    onboardingUrl.searchParams.set('next', safeNext);
  }

  return redirectWithCookies(onboardingUrl, sourceResponse);
}

export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;
  const publicRoute = isPublicPath(pathname);

  let response = NextResponse.next({
    request: {
      headers: buildForwardedHeaders(request),
    },
  });
  const env = getSupabaseEnv();

  if (!env) {
    if (pathname === '/') {
      return buildLandingRewrite(request, response);
    }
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

        response = NextResponse.next({
          request: {
            headers: buildForwardedHeaders(request),
          },
        });

        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  let user: { id: string } | null = null;

  try {
    // getClaims() verifies the JWT locally against the cached ES256 JWKS (no Auth round-trip,
    // unlike getUser()) and refreshes the session cookies when the access token is near expiry.
    const { data, error } = await supabase.auth.getClaims();
    if (!error && data?.claims?.sub) {
      user = { id: data.claims.sub };
    }
  } catch {
    // Treat unreachable Supabase as logged out so the app never crashes on network errors.
    user = null;
  }

  if (!user && !publicRoute) {
    if (pathname === '/') {
      return buildLandingRewrite(request, response);
    }
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }
    return buildLoginRedirect(request, response);
  }

  if (user && (pathname === '/admin' || pathname.startsWith('/admin/')) && !isAdminUser(user.id)) {
    const notFoundUrl = request.nextUrl.clone();
    notFoundUrl.pathname = '/_not-found';
    notFoundUrl.search = '';
    return rewriteWithCookies(notFoundUrl, response, { status: 404 });
  }

  if (user && pathname === '/login') {
    const safeNext = sanitizeNextPath(request.nextUrl.searchParams.get('next'));
    const destination = request.nextUrl.clone();
    const parsed = new URL(safeNext, request.nextUrl.origin);
    destination.pathname = parsed.pathname;
    destination.search = parsed.search;
    return redirectWithCookies(destination, response);
  }

  // Onboarding (no @username yet) is enforced by the (app) layout and /bem-vindo itself, so the
  // profile lookup only runs here for routes outside the app layout that still require a username
  // (invite links and the first-time tour).
  if (user && (pathname.startsWith('/convite/') || isTourPath(pathname))) {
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

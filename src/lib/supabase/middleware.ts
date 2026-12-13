import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { sanitizeNextPath } from '@/lib/auth/safe-next';
import { createResilientFetch, getSupabaseEnv } from './env';

const PUBLIC_EXACT_PATHS = new Set([
  '/login',
  '/manifest.webmanifest',
  '/favicon.ico',
  '/robots.txt',
]);

const PUBLIC_PREFIXES = ['/auth/', '/api/auth/dev-login', '/icon', '/apple-icon'];

function isPublicPath(pathname: string): boolean {
  if (PUBLIC_EXACT_PATHS.has(pathname)) {
    return true;
  }

  return PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function buildLoginRedirect(request: NextRequest): NextResponse {
  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = '/login';
  loginUrl.search = '';

  const requestedPath = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  const safeNext = sanitizeNextPath(requestedPath);
  if (safeNext && safeNext !== '/login') {
    loginUrl.searchParams.set('next', safeNext);
  }

  return NextResponse.redirect(loginUrl);
}

export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;
  const publicRoute = isPublicPath(pathname);

  let response = NextResponse.next({ request });
  const env = getSupabaseEnv();

  if (!env) {
    if (!publicRoute) {
      return buildLoginRedirect(request);
    }
    return response;
  }

  const supabase = createServerClient(env.url, env.anonKey, {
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
    // Treat unreachable Supabase as logged out so the app never crashes offline.
    user = null;
  }

  if (!user && !publicRoute) {
    return buildLoginRedirect(request);
  }

  if (user && pathname === '/login') {
    const safeNext = sanitizeNextPath(request.nextUrl.searchParams.get('next'));
    const destination = request.nextUrl.clone();
    const parsed = new URL(safeNext, request.nextUrl.origin);
    destination.pathname = parsed.pathname;
    destination.search = parsed.search;
    return NextResponse.redirect(destination);
  }

  return response;
}

import { NextResponse, type NextRequest } from 'next/server';
import { sanitizeNextPath } from '@/lib/auth/safe-next';
import { createClient } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  const oauthError =
    requestUrl.searchParams.get('error_description') ?? requestUrl.searchParams.get('error');
  const next = sanitizeNextPath(requestUrl.searchParams.get('next'));

  function buildLoginErrorUrl(errorKey: string): URL {
    const loginUrl = new URL('/login', requestUrl.origin);
    loginUrl.searchParams.set('error', errorKey);
    if (next !== '/') {
      loginUrl.searchParams.set('next', next);
    }
    return loginUrl;
  }

  if (!code) {
    const errorKey =
      oauthError && /unsupported provider|provider is not enabled/i.test(oauthError)
        ? 'provider_disabled'
        : 'missing_code';
    return NextResponse.redirect(buildLoginErrorUrl(errorKey));
  }

  const supabase = await createClient();
  if (!supabase) {
    return NextResponse.redirect(buildLoginErrorUrl('supabase_unconfigured'));
  }

  try {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      return NextResponse.redirect(buildLoginErrorUrl('auth_callback'));
    }
  } catch {
    return NextResponse.redirect(buildLoginErrorUrl('auth_callback'));
  }

  const forwardedHost = request.headers.get('x-forwarded-host');
  const isLocalEnv = process.env.NODE_ENV === 'development';

  if (!isLocalEnv && forwardedHost) {
    return NextResponse.redirect(`https://${forwardedHost}${next}`);
  }

  return NextResponse.redirect(new URL(next, requestUrl.origin));
}

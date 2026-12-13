import { NextResponse, type NextRequest } from 'next/server';
import { sanitizeNextPath } from '@/lib/auth/safe-next';
import { createClient } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  const oauthError =
    requestUrl.searchParams.get('error_description') ?? requestUrl.searchParams.get('error');
  const next = sanitizeNextPath(requestUrl.searchParams.get('next'));

  if (!code) {
    const errorKey =
      oauthError && /unsupported provider|provider is not enabled/i.test(oauthError)
        ? 'provider_disabled'
        : 'missing_code';
    return NextResponse.redirect(new URL(`/login?error=${errorKey}`, requestUrl.origin));
  }

  const supabase = await createClient();
  if (!supabase) {
    return NextResponse.redirect(new URL('/login?error=supabase_unconfigured', requestUrl.origin));
  }

  try {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      return NextResponse.redirect(new URL('/login?error=auth_callback', requestUrl.origin));
    }
  } catch {
    return NextResponse.redirect(new URL('/login?error=auth_callback', requestUrl.origin));
  }

  const forwardedHost = request.headers.get('x-forwarded-host');
  const isLocalEnv = process.env.NODE_ENV === 'development';

  if (!isLocalEnv && forwardedHost) {
    return NextResponse.redirect(`https://${forwardedHost}${next}`);
  }

  return NextResponse.redirect(new URL(next, requestUrl.origin));
}

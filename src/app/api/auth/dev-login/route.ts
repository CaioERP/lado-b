import { NextResponse, type NextRequest } from 'next/server';
import { DEV_SEED_USERS, isDevLoginEnabled } from '@/lib/auth/dev-login';
import { getDevSeedPassword } from '@/lib/auth/dev-seed-password.mjs';
import { sanitizeNextPath } from '@/lib/auth/safe-next';
import { createClient } from '@/lib/supabase/server';

/**
 * Dev-only endpoint for signing in as one of the 6 seeded accounts so multi-user
 * flows can be tested without creating six Google accounts.
 * Permanently disabled outside development builds.
 */
export async function POST(request: NextRequest) {
  if (!isDevLoginEnabled()) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  let body: { email?: unknown; next?: unknown };
  try {
    body = (await request.json()) as { email?: unknown; next?: unknown };
  } catch {
    return NextResponse.json({ error: 'Requisição inválida.' }, { status: 400 });
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const allowedUser = DEV_SEED_USERS.find((user) => user.email === email);
  if (!allowedUser) {
    return NextResponse.json({ error: 'Usuário de teste inválido.' }, { status: 400 });
  }

  const supabase = await createClient();
  if (!supabase) {
    return NextResponse.json({ error: 'Supabase não configurado no .env.local.' }, { status: 503 });
  }

  try {
    const { error } = await supabase.auth.signInWithPassword({
      email: allowedUser.email,
      password: getDevSeedPassword(),
    });

    if (error) {
      return NextResponse.json(
        { error: 'Não foi possível entrar. Verifique se o seed foi aplicado (pnpm db:seed).' },
        { status: 401 },
      );
    }
  } catch {
    return NextResponse.json(
      { error: 'Não foi possível conectar ao Supabase. Verifique a conexão e o .env.local.' },
      { status: 503 },
    );
  }

  const next = sanitizeNextPath(typeof body.next === 'string' ? body.next : '/');
  return NextResponse.json({ ok: true, redirectTo: next });
}

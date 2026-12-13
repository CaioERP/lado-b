import type { Metadata } from 'next';
import { Wordmark } from '@/components/ui/wordmark';
import { isDevLoginEnabled } from '@/lib/auth/dev-login';
import { sanitizeNextPath } from '@/lib/auth/safe-next';
import { DevLoginPanel } from './dev-login-panel';
import { GoogleLoginButton } from './google-login-button';

export const metadata: Metadata = {
  title: 'Entrar',
};

interface LoginPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const ERROR_MESSAGES: Record<string, string> = {
  missing_code: 'Código de autenticação ausente. Tente entrar novamente.',
  auth_callback: 'Não foi possível concluir o login com Google. Tente novamente.',
  provider_disabled: 'O login com Google ainda não foi ativado neste projeto.',
  supabase_unconfigured: 'Supabase ainda não foi configurado no .env.local.',
};

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextPath = sanitizeNextPath(firstParam(params.next));
  const errorKey = firstParam(params.error);
  const errorMessage = errorKey ? ERROR_MESSAGES[errorKey] : undefined;
  const showDevLogin = isDevLoginEnabled();

  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-4 py-10">
      <div className="w-full max-w-sm rounded-card border border-border bg-surface p-6 sm:p-8">
        <header className="mb-8 text-center">
          <div className="mb-4 flex justify-center">
            <Wordmark size="lg" />
          </div>
          <p className="text-sm leading-relaxed text-text-muted">
            Avalie álbuns com amigos, compare notas e descubra quem tem mais match com seu gosto.
          </p>
        </header>

        {errorMessage ? (
          <div
            role="alert"
            className="mb-4 rounded-button border border-danger/30 bg-surface-2 px-3.5 py-2.5 text-center text-sm text-danger"
          >
            {errorMessage}
          </div>
        ) : null}

        <GoogleLoginButton nextPath={nextPath} />

        {showDevLogin ? <DevLoginPanel nextPath={nextPath} /> : null}
      </div>
    </main>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { PushSignedOutCleanup } from '@/components/app/push-signed-out-cleanup';
import { Surface } from '@/components/ui/surface';
import { Wordmark } from '@/components/ui/wordmark';
import { isDevLoginEnabled } from '@/lib/auth/dev-login';
import { isGoogleLoginEnabled } from '@/lib/auth/google-login';
import { sanitizeNextPath } from '@/lib/auth/safe-next';
import { parseLoginMode } from '@/lib/domain/auth';
import { DevLoginPanel } from './dev-login-panel';
import { EmailAuthForm } from './email-auth-form';
import { GoogleLoginButton } from './google-login-button';

export const metadata: Metadata = {
  title: 'Entrar',
};

interface LoginPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const ERROR_MESSAGES: Record<string, string> = {
  missing_code: 'Faltou o código de autenticação. Tente entrar novamente.',
  auth_callback: 'Não foi possível concluir o login com Google. Tente novamente.',
  provider_disabled: 'O login com Google ainda não está ativado neste projeto.',
  supabase_unconfigured: 'Configure o Supabase no ambiente local antes de entrar.',
};

const NOTICE_MESSAGES: Record<string, string> = {
  conta_excluida: 'Sua conta e seus dados foram excluídos permanentemente.',
};

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextPath = sanitizeNextPath(firstParam(params.next));
  const initialMode = parseLoginMode(firstParam(params.modo));
  const errorKey = firstParam(params.error);
  const errorMessage = errorKey ? ERROR_MESSAGES[errorKey] : undefined;
  const noticeKey = firstParam(params.aviso);
  const noticeMessage = noticeKey ? NOTICE_MESSAGES[noticeKey] : undefined;
  const showDevLogin = isDevLoginEnabled();
  const showGoogleLogin = isGoogleLoginEnabled();

  return (
    <main className="flex min-h-dvh flex-col justify-center bg-vinil px-5 py-10">
      <PushSignedOutCleanup />
      <div className="mx-auto w-full max-w-[440px]">
        <header className="mb-8">
          <Wordmark size="lg" />
          <h1 className="display-condensed mt-6 text-headline text-papel">
            Notas de discos entre amigos
          </h1>
          <p className="mt-2 max-w-[42ch] text-body text-encarte">
            Dê sua nota rápido, revele como o grupo votou e descubra quem ouve como você.
          </p>
        </header>

        <Surface as="section" padding="lg">
          {noticeMessage ? (
            <div
              role="status"
              className="mb-4 rounded-control border border-linha bg-vinil px-4 py-3 text-caption text-papel"
            >
              {noticeMessage}
            </div>
          ) : null}

          {errorMessage ? (
            <div
              role="alert"
              className="mb-4 rounded-control border border-atrito/40 bg-vinil px-4 py-3 text-caption text-atrito"
            >
              {errorMessage}
            </div>
          ) : null}

          {showGoogleLogin ? (
            <>
              <GoogleLoginButton nextPath={nextPath} />

              <div className="my-6 flex items-center gap-3">
                <span aria-hidden="true" className="h-px flex-1 bg-linha" />
                <span className="text-caption text-encarte">ou</span>
                <span aria-hidden="true" className="h-px flex-1 bg-linha" />
              </div>
            </>
          ) : null}

          <EmailAuthForm nextPath={nextPath} initialMode={initialMode} primary={!showGoogleLogin} />

          {showDevLogin ? <DevLoginPanel nextPath={nextPath} /> : null}
        </Surface>

        <footer className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-1 text-center">
          <Link
            href="/conheca"
            className="inline-flex min-h-11 items-center px-2 text-caption text-encarte underline underline-offset-4 transition-colors hover:text-papel"
          >
            Conheça o Lado B
          </Link>
          <Link
            href="/privacidade"
            className="inline-flex min-h-11 items-center px-2 text-caption text-encarte underline underline-offset-4 transition-colors hover:text-papel"
          >
            Privacidade e termos
          </Link>
        </footer>
      </div>
    </main>
  );
}

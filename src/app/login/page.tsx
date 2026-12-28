import type { Metadata } from 'next';
import Link from 'next/link';
import { LanguageSwitchLink } from '@/components/app/language-switch-link';
import { PushSignedOutCleanup } from '@/components/app/push-signed-out-cleanup';
import { ReviewDraftsSignedOutCleanup } from '@/components/reviews/review-drafts-cleanup';
import { RecentSearchesSignedOutCleanup } from '@/components/search/recent-searches-cleanup';
import { Surface } from '@/components/ui/surface';
import { Wordmark } from '@/components/ui/wordmark';
import { isDevLoginEnabled } from '@/lib/auth/dev-login';
import { isGoogleLoginEnabled } from '@/lib/auth/google-login';
import { sanitizeNextPath } from '@/lib/auth/safe-next';
import { parseLoginMode } from '@/lib/domain/auth';
import { getTranslations } from '@/lib/i18n/server';
import { DevLoginPanel } from './dev-login-panel';
import { EmailAuthForm } from './email-auth-form';
import { GoogleLoginButton } from './google-login-button';
import { TranslationsProvider } from '@/lib/i18n/provider';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth');
  return {
    title: t('metadataTitle'),
  };
}

interface LoginPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const [params, t] = await Promise.all([searchParams, getTranslations('auth')]);

  const errorMessages: Record<string, string> = {
    missing_code: t('errorMissingCode'),
    auth_callback: t('errorAuthCallback'),
    provider_disabled: t('errorProviderDisabled'),
    supabase_unconfigured: t('errorSupabaseUnconfigured'),
  };

  const noticeMessages: Record<string, string> = {
    conta_excluida: t('noticeAccountDeleted'),
  };

  const nextPath = sanitizeNextPath(firstParam(params.next));
  const initialMode = parseLoginMode(firstParam(params.modo));
  const errorKey = firstParam(params.error);
  const errorMessage = errorKey ? errorMessages[errorKey] : undefined;
  const noticeKey = firstParam(params.aviso);
  const noticeMessage = noticeKey ? noticeMessages[noticeKey] : undefined;
  const showDevLogin = isDevLoginEnabled();
  const showGoogleLogin = isGoogleLoginEnabled();

  return (
    <TranslationsProvider namespaces={['auth']}>
      <main className="flex min-h-dvh flex-col bg-vinil px-5 pb-14 pt-4">
        <PushSignedOutCleanup />
        <RecentSearchesSignedOutCleanup />
        <ReviewDraftsSignedOutCleanup />
        <div className="flex justify-end">
          <LanguageSwitchLink className="inline-flex min-h-11 items-center px-2 text-caption text-encarte transition-colors hover:text-papel" />
        </div>
        <div className="mx-auto my-auto w-full max-w-[440px] py-4">
          <header className="mb-8">
            <Wordmark size="lg" />
            <h1 className="display-condensed mt-6 text-headline text-papel">{t('heroHeading')}</h1>
            <p className="mt-2 max-w-[42ch] text-body text-encarte">{t('heroSubtitle')}</p>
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
                  <span className="text-caption text-encarte">{t('orDivider')}</span>
                  <span aria-hidden="true" className="h-px flex-1 bg-linha" />
                </div>
              </>
            ) : null}

            <EmailAuthForm
              nextPath={nextPath}
              initialMode={initialMode}
              primary={!showGoogleLogin}
            />

            {showDevLogin ? <DevLoginPanel nextPath={nextPath} /> : null}
          </Surface>

          <footer className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-1 text-center">
            <Link
              href="/conheca"
              className="inline-flex min-h-11 items-center px-2 text-caption text-encarte underline underline-offset-4 transition-colors hover:text-papel"
            >
              {t('footerAbout')}
            </Link>
            <Link
              href="/privacidade"
              className="inline-flex min-h-11 items-center px-2 text-caption text-encarte underline underline-offset-4 transition-colors hover:text-papel"
            >
              {t('footerPrivacy')}
            </Link>
          </footer>
        </div>
      </main>
    </TranslationsProvider>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { SkipLink } from '@/components/app/skip-link';
import { Surface } from '@/components/ui/surface';
import { Wordmark } from '@/components/ui/wordmark';
import { getTranslations } from '@/lib/i18n/server';
import { getServerUser } from '@/lib/supabase/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('privacy');
  return {
    title: t('metadataTitle'),
    description: t('metadataDescription'),
  };
}

export default async function PrivacidadePage() {
  const [user, t] = await Promise.all([getServerUser(), getTranslations('privacy')]);
  const backHref = user ? '/' : '/login';
  const backLabel = user ? t('backToApp') : t('backToSignIn');

  return (
    <div className="min-h-dvh bg-vinil text-papel">
      <SkipLink />

      <header className="border-b border-linha">
        <div className="mx-auto flex max-w-[70ch] items-center justify-between px-5 py-4">
          <Link href={backHref} className="inline-flex min-h-11 items-center" aria-label="Lado B">
            <Wordmark size="sm" />
          </Link>
          <Link
            href={backHref}
            className="inline-flex min-h-11 items-center rounded-control px-3 text-caption font-semibold text-encarte transition-colors hover:bg-capa hover:text-papel"
          >
            {backLabel}
          </Link>
        </div>
      </header>

      <main
        id="conteudo-principal"
        tabIndex={-1}
        className="mx-auto max-w-[70ch] space-y-8 px-5 py-8 focus:outline-none sm:py-10"
      >
        <Surface as="section" padding="sm" aria-label={t('draftNoticeAria')}>
          <p className="text-caption font-semibold text-papel">{t('draftNoticeTitle')}</p>
          <p className="mt-1 max-w-[68ch] text-caption text-encarte">{t('draftNoticeBody')}</p>
        </Surface>

        <header className="space-y-2">
          <h1 className="display-condensed text-headline text-papel">{t('heading')}</h1>
          <p className="max-w-[68ch] text-body text-encarte">{t('intro')}</p>
        </header>

        <article className="space-y-8 border-t border-linha pt-8">
          <section className="space-y-2.5">
            <h2 className="display-condensed text-title text-papel">{t('collectHeading')}</h2>
            <ul className="max-w-[68ch] list-disc space-y-2 pl-5 text-body text-encarte">
              <li>
                <strong className="font-semibold text-papel">{t('collectGoogleLabel')}</strong>{' '}
                {t('collectGoogleBody')}
              </li>
              <li>
                <strong className="font-semibold text-papel">{t('collectProfileLabel')}</strong>{' '}
                {t('collectProfileBody')}
              </li>
              <li>
                <strong className="font-semibold text-papel">{t('collectActivityLabel')}</strong>{' '}
                {t('collectActivityBody')}
              </li>
            </ul>
          </section>

          <section className="space-y-2.5 border-t border-linha pt-6">
            <h2 className="display-condensed text-title text-papel">{t('whyHeading')}</h2>
            <p className="max-w-[68ch] text-body text-encarte">{t('whyBody')}</p>
          </section>

          <section className="space-y-2.5 border-t border-linha pt-6">
            <h2 className="display-condensed text-title text-papel">{t('whereHeading')}</h2>
            <p className="max-w-[68ch] text-body text-encarte">{t('whereIntro')}</p>
            <ul className="max-w-[68ch] list-disc space-y-2 pl-5 text-body text-encarte">
              <li>
                <strong className="font-semibold text-papel">{t('whereSupabaseLabel')}</strong>{' '}
                {t('whereSupabaseBody')}
              </li>
              <li>
                <strong className="font-semibold text-papel">{t('whereVercelLabel')}</strong>{' '}
                {t('whereVercelBody')}
              </li>
            </ul>
          </section>

          <section className="space-y-2.5 border-t border-linha pt-6">
            <h2 className="display-condensed text-title text-papel">{t('noAdsHeading')}</h2>
            <p className="max-w-[68ch] text-body text-encarte">{t('noAdsBody')}</p>
          </section>

          <section className="space-y-2.5 border-t border-linha pt-6">
            <h2 className="display-condensed text-title text-papel">{t('editDeleteHeading')}</h2>
            <p className="max-w-[68ch] text-body text-encarte">{t('editDeleteBody')}</p>
          </section>

          <section className="space-y-2.5 border-t border-linha pt-6">
            <h2 className="display-condensed text-title text-papel">{t('termsHeading')}</h2>
            <p className="max-w-[68ch] text-body text-encarte">{t('termsBody')}</p>
          </section>
        </article>
      </main>
    </div>
  );
}

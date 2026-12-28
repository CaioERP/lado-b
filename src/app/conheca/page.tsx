import type { Metadata } from 'next';
import Link from 'next/link';
import { LanguageSwitchLink } from '@/components/app/language-switch-link';
import { SkipLink } from '@/components/app/skip-link';
import { RevealDemo } from '@/components/marketing/reveal-demo';
import { TourIllustration } from '@/components/marketing/tour-illustrations';
import { Wordmark } from '@/components/ui/wordmark';
import { getCurrentSession } from '@/lib/data/profiles';
import { getTourSteps } from '@/lib/domain/tour';
import { ogLocale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { TranslationsProvider } from '@/lib/i18n/provider';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = getTranslator(locale, 'landing');
  const title = t('metadataTitle');
  const description = t('metadataDescription');

  return {
    title: {
      absolute: title,
    },
    description,
    alternates: {
      canonical: '/',
    },
    robots: {
      index: true,
      follow: true,
    },
    openGraph: {
      type: 'website',
      locale: ogLocale(locale),
      url: '/',
      siteName: 'Lado B',
      title,
      description,
    },
  };
}

const PRIMARY_LINK_CLASS =
  'inline-flex min-h-11 min-w-11 items-center justify-center rounded-control border border-transparent bg-agulha px-5 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90 active:bg-agulha/80';

const SECONDARY_LINK_CLASS =
  'inline-flex min-h-11 min-w-11 items-center justify-center rounded-control border border-borda-controle bg-capa px-5 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha active:bg-linha/80';

export default async function ConhecaPage() {
  const [session, locale] = await Promise.all([getCurrentSession(), getLocale()]);
  const isLoggedIn = Boolean(session);
  const t = getTranslator(locale, 'landing');

  const [rateTourStep, groupsTourStep, blindTourStep, matchTourStep] = getTourSteps(locale);

  const roundFlowSteps = [
    {
      title: t('flowStep1Title'),
      body: groupsTourStep.body,
    },
    {
      title: t('flowStep2Title'),
      body: `${rateTourStep.body} ${blindTourStep.body}`,
    },
    {
      title: t('flowStep3Title'),
      body: t('flowStep3Body'),
    },
    {
      title: t('flowStep4Title'),
      body: t('flowStep4Body'),
    },
  ] as const;

  const beyondRoundsItems = [
    {
      title: t('beyondTracksTitle'),
      body: t('beyondTracksBody'),
    },
    {
      title: t('beyondMatchTitle'),
      body: matchTourStep.body,
    },
    {
      title: t('beyondQueueTitle'),
      body: t('beyondQueueBody'),
    },
    {
      title: t('beyondRetroTitle'),
      body: t('beyondRetroBody'),
    },
    {
      title: t('beyondPwaTitle'),
      body: t('beyondPwaBody'),
    },
  ] as const;

  const faqItems = [
    {
      question: t('faqCostQ'),
      answer: t('faqCostA'),
    },
    {
      question: t('faqSpotifyQ'),
      answer: t('faqSpotifyA'),
    },
    {
      question: t('faqVisibilityQ'),
      answer: t('faqVisibilityA'),
    },
    {
      question: t('faqDeleteQ'),
      answer: t('faqDeleteA'),
    },
  ] as const;

  return (
    <TranslationsProvider namespaces={['landing', 'tour']}>
      <div className="min-h-dvh bg-vinil text-papel">
        <SkipLink />

        <header className="border-b border-linha">
          <div className="mx-auto flex w-full max-w-[1040px] items-center justify-between gap-2 px-5 py-4 sm:gap-4">
            <Link
              href={isLoggedIn ? '/' : '/conheca'}
              aria-label="Lado B"
              className="inline-flex min-h-11 shrink-0 items-center"
            >
              <Wordmark size="lg" />
            </Link>

            <nav
              aria-label={t('quickNavAria')}
              className="flex shrink-0 items-center gap-1 sm:gap-2"
            >
              <LanguageSwitchLink className="inline-flex min-h-11 items-center whitespace-nowrap px-2 text-caption text-encarte transition-colors hover:text-papel" />
              {isLoggedIn ? (
                <Link
                  href="/"
                  className="inline-flex min-h-11 items-center whitespace-nowrap rounded-control px-2 text-caption font-semibold text-papel transition-colors hover:bg-capa sm:px-3 sm:text-body"
                >
                  {t('openApp')}
                </Link>
              ) : (
                <Link
                  href="/login"
                  className="inline-flex min-h-11 items-center whitespace-nowrap rounded-control px-2 text-caption font-semibold text-encarte transition-colors hover:bg-capa hover:text-papel sm:px-3 sm:text-body"
                >
                  {t('signIn')}
                </Link>
              )}
            </nav>
          </div>
        </header>

        <main
          id="conteudo-principal"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1040px] px-5 py-10 focus:outline-none sm:py-14"
        >
          {/* Top section: Hero copy + interactive "virar o disco" demo (2 columns on desktop) */}
          <section
            aria-labelledby="landing-hero-heading"
            className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:items-start lg:gap-12"
          >
            <div className="max-w-[60ch] space-y-6">
              <h1
                id="landing-hero-heading"
                className="display-condensed text-[2.5rem] leading-[1.02] text-papel sm:text-[3.25rem]"
              >
                {t('heroHeading')}
              </h1>

              <p className="max-w-[54ch] text-body text-encarte sm:text-sub sm:leading-relaxed">
                {t('heroSubtitle')}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {isLoggedIn ? (
                  <Link href="/" className={PRIMARY_LINK_CLASS}>
                    {t('openApp')}
                  </Link>
                ) : (
                  <>
                    <Link href="/login?modo=criar" className={PRIMARY_LINK_CLASS}>
                      {t('createAccountCta')}
                    </Link>
                    <Link href="/login" className={SECONDARY_LINK_CLASS}>
                      {t('haveAccountCta')}
                    </Link>
                  </>
                )}
              </div>

              <p className="max-w-[52ch] text-caption text-encarte">{t('freeFootnote')}</p>
            </div>

            <RevealDemo />
          </section>

          {/* Numbered sequence: how a round works */}
          <section
            aria-labelledby="landing-how-heading"
            className="mt-16 max-w-[70ch] space-y-6 border-t border-linha pt-12 sm:mt-20 sm:pt-14"
          >
            <div className="space-y-2">
              <h2 id="landing-how-heading" className="display-condensed text-headline text-papel">
                {t('howHeading')}
              </h2>
              <p className="text-body text-encarte">{t('howSubtitle')}</p>
            </div>

            <ol className="divide-y divide-linha border-y border-linha">
              {roundFlowSteps.map((step, index) => (
                <li key={step.title} className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-4 py-5">
                  <span
                    aria-hidden="true"
                    className="display-condensed pt-0.5 text-title text-contraponto"
                  >
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <div className="space-y-1.5">
                    <h3 className="text-sub font-semibold text-papel">{step.title}</h3>
                    <p className="text-body text-encarte">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {/* Beyond rounds: divided list + reused tour illustration preview */}
          <section
            aria-labelledby="landing-beyond-heading"
            className="mt-16 space-y-8 border-t border-linha pt-12 sm:mt-20 sm:pt-14"
          >
            <div className="max-w-[70ch] space-y-2">
              <h2
                id="landing-beyond-heading"
                className="display-condensed text-headline text-papel"
              >
                {t('beyondHeading')}
              </h2>
              <p className="text-body text-encarte">{t('beyondSubtitle')}</p>
            </div>

            <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start lg:gap-12">
              <ul className="max-w-[70ch] divide-y divide-linha border-y border-linha">
                {beyondRoundsItems.map((item) => (
                  <li key={item.title} className="space-y-1.5 py-5">
                    <h3 className="text-sub font-semibold text-papel">{item.title}</h3>
                    <p className="text-body text-encarte">{item.body}</p>
                  </li>
                ))}
              </ul>

              <div aria-hidden="true" className="space-y-4">
                <div className="rounded-control border border-linha bg-vinil p-4">
                  <TourIllustration stepId="match" />
                </div>
                <div className="rounded-control border border-linha bg-vinil p-4">
                  <TourIllustration stepId="grupos" />
                </div>
              </div>
            </div>
          </section>

          {/* Quick FAQ using native <details>/<summary> */}
          <section
            aria-labelledby="landing-faq-heading"
            className="mt-16 max-w-[70ch] space-y-6 border-t border-linha pt-12 sm:mt-20 sm:pt-14"
          >
            <h2 id="landing-faq-heading" className="display-condensed text-headline text-papel">
              {t('faqHeading')}
            </h2>

            <div className="divide-y divide-linha border-y border-linha">
              {faqItems.map((item) => (
                <details key={item.question} className="group py-1">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 py-3 text-body font-semibold text-papel transition-colors hover:text-agulha [&::-webkit-details-marker]:hidden">
                    <span>{item.question}</span>
                    <span
                      aria-hidden="true"
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center text-sub font-normal text-encarte transition-transform group-open:rotate-45"
                    >
                      +
                    </span>
                  </summary>
                  <p className="pb-4 pr-8 text-body text-encarte">{item.answer}</p>
                </details>
              ))}
            </div>
          </section>

          {/* Final CTA */}
          <section
            aria-labelledby="landing-cta-heading"
            className="mt-16 max-w-[70ch] space-y-5 border-t border-linha pt-12 sm:mt-20 sm:pt-14"
          >
            <h2 id="landing-cta-heading" className="display-condensed text-headline text-papel">
              {isLoggedIn ? t('finalCtaLoggedInHeading') : t('finalCtaLoggedOutHeading')}
            </h2>
            <p className="max-w-[54ch] text-body text-encarte">
              {isLoggedIn ? t('finalCtaLoggedInBody') : t('finalCtaLoggedOutBody')}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {isLoggedIn ? (
                <Link href="/" className={PRIMARY_LINK_CLASS}>
                  {t('openApp')}
                </Link>
              ) : (
                <>
                  <Link href="/login?modo=criar" className={PRIMARY_LINK_CLASS}>
                    {t('createAccountCta')}
                  </Link>
                  <Link href="/login" className={SECONDARY_LINK_CLASS}>
                    {t('haveAccountCta')}
                  </Link>
                </>
              )}
            </div>
          </section>
        </main>

        <footer className="mt-12 border-t border-linha">
          <div className="mx-auto flex w-full max-w-[1040px] flex-wrap items-center justify-between gap-4 px-5 py-6">
            <Wordmark size="sm" />
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
              <Link
                href="/privacidade"
                className="inline-flex min-h-11 items-center px-2 text-caption text-encarte underline underline-offset-4 transition-colors hover:text-papel"
              >
                {t('footerPrivacy')}
              </Link>
              <Link
                href={isLoggedIn ? '/' : '/login'}
                className="inline-flex min-h-11 items-center px-2 text-caption text-encarte underline underline-offset-4 transition-colors hover:text-papel"
              >
                {isLoggedIn ? t('openApp') : t('signIn')}
              </Link>
            </div>
          </div>
        </footer>
      </div>
    </TranslationsProvider>
  );
}

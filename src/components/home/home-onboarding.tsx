import Link from 'next/link';
import { Surface } from '@/components/ui/surface';
import { ONBOARDING_TARGET_REVIEWS } from '@/lib/domain/review';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface HomeOnboardingProps {
  reviewCount: number;
  /** Lime button only when no open round already holds the screen's single lime action. */
  primary: boolean;
  locale: Locale;
}

/** "Avalie 3 discos" block shown to people with fewer than 3 scores. */
export function HomeOnboarding({ reviewCount, primary, locale }: HomeOnboardingProps) {
  const t = getTranslator(locale, 'home');
  const progressPercent = Math.min(
    100,
    Math.round((reviewCount / ONBOARDING_TARGET_REVIEWS) * 100),
  );

  return (
    <Surface as="section" aria-labelledby="onboarding-rate3-heading" className="space-y-4">
      <div className="space-y-1.5">
        <h2 id="onboarding-rate3-heading" className="text-sub font-semibold text-papel">
          {t('onboardingHeading')}
        </h2>
        <p className="max-w-[58ch] text-body text-encarte">{t('onboardingBody')}</p>
      </div>

      <div className="space-y-2">
        <p className="text-caption font-semibold tabular-nums text-papel">
          {t('onboardingProgress', { current: reviewCount, target: ONBOARDING_TARGET_REVIEWS })}
        </p>
        <div
          role="progressbar"
          aria-label={t('onboardingProgressAria')}
          aria-valuenow={reviewCount}
          aria-valuemin={0}
          aria-valuemax={ONBOARDING_TARGET_REVIEWS}
          className="h-2 w-full overflow-hidden rounded-pill bg-linha"
        >
          <div
            className="h-full rounded-pill bg-agulha transition-all"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-3 pt-1">
        <Link
          href="/buscar"
          className={
            primary
              ? 'inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90 active:bg-agulha/80'
              : 'inline-flex min-h-11 items-center justify-center rounded-control border border-borda-controle bg-vinil px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha'
          }
        >
          {t('onboardingSearchCta')}
        </Link>
      </div>
    </Surface>
  );
}

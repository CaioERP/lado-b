import { ScoreDistribution } from '@/components/profile/score-distribution';
import { Score } from '@/components/ui/score';
import type { ProfileReviewStatsData } from '@/lib/data/reviews';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface ProfileNumbersProps {
  stats: ProfileReviewStatsData;
  isOwnProfile: boolean;
  ownerLabel: string;
  locale: Locale;
  headingId: string;
  /** `section` is the main-column block (with a top rule); `rail` is the desktop right rail one. */
  variant?: 'section' | 'rail';
}

/** "Números": albums rated, overall average and the score distribution. */
export function ProfileNumbers({
  stats,
  isOwnProfile,
  ownerLabel,
  locale,
  headingId,
  variant = 'section',
}: ProfileNumbersProps) {
  const t = getTranslator(locale, 'profile');
  const tone = isOwnProfile ? 'mine' : 'other';

  return (
    <section
      aria-labelledby={headingId}
      data-testid="profile-numbers"
      className={variant === 'section' ? 'space-y-5 border-t border-linha pt-6' : 'space-y-4'}
    >
      <h2
        id={headingId}
        className={
          variant === 'section'
            ? 'text-sub font-semibold text-papel'
            : 'text-body font-semibold text-papel'
        }
      >
        {t('sectionNumbers')}
      </h2>

      <div className="flex flex-wrap items-baseline gap-x-10 gap-y-3">
        <div>
          <p className="display-condensed text-headline tabular-nums text-papel">
            {stats.reviewCount}
          </p>
          <p className="text-caption text-encarte">
            {t('albumsRatedLabel', { count: stats.reviewCount })}
          </p>
        </div>

        <div>
          <Score
            value={stats.averageScore !== null ? Math.round(stats.averageScore * 10) / 10 : null}
            size="md"
            tone={tone}
          />
          <p className="text-caption text-encarte">{t('overallAverageLabel')}</p>
        </div>
      </div>

      <ScoreDistribution distribution={stats.distribution} tone={tone} ownerLabel={ownerLabel} />
    </section>
  );
}

import type { MatchGenreItem } from '@/lib/data/match';
import { splitMatchGenres } from '@/lib/domain/match';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface MatchGenresProps {
  commonGenres: readonly MatchGenreItem[];
  divergentGenres: readonly MatchGenreItem[];
  targetName: string;
  locale: Locale;
  headingId: string;
  compact?: boolean;
}

export function MatchGenres({
  commonGenres,
  divergentGenres,
  targetName,
  locale,
  headingId,
  compact = false,
}: MatchGenresProps) {
  const { both, moreYou, moreOther } = splitMatchGenres(commonGenres, divergentGenres);
  if (both.length === 0 && moreYou.length === 0 && moreOther.length === 0) {
    return null;
  }

  const t = getTranslator(locale, 'match');
  const groups = [
    {
      key: 'both',
      label: t('genresBothLabel'),
      items: both,
      pillClass: 'border-borda-controle text-papel',
    },
    {
      key: 'you',
      label: t('genresMoreYouLabel'),
      items: moreYou,
      pillClass: 'border-agulha/50 text-agulha',
    },
    {
      key: 'other',
      label: t('genresMoreOtherLabel', { name: targetName }),
      items: moreOther,
      pillClass: 'border-contraponto/50 text-contraponto',
    },
  ].filter((group) => group.items.length > 0);

  return (
    <section
      aria-labelledby={headingId}
      className={compact ? 'space-y-4' : 'space-y-4 border-t border-linha pt-6'}
    >
      <h2 id={headingId} className="text-sub font-semibold text-papel">
        {t('genresHeading')}
      </h2>

      <div className="space-y-4">
        {groups.map((group) => (
          <div key={group.key} className="space-y-2">
            <h3 className="text-caption text-encarte">{group.label}</h3>
            <ul className="flex flex-wrap gap-2">
              {group.items.map((genre) => (
                <li key={genre.genreId}>
                  <span
                    className={[
                      'inline-flex rounded-pill border px-3 py-1 text-caption font-medium',
                      group.pillClass,
                    ].join(' ')}
                  >
                    {genre.name}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

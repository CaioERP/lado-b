import type { GenreProfileItem } from '@/lib/data/match';
import { formatDecimal } from '@/lib/domain/score';
import { getTranslations } from '@/lib/i18n/server';

export interface GenreProfileProps {
  genres: readonly GenreProfileItem[];
  ownerLabel: string;
  /** Heading id; override when the block is rendered twice on one page (main column and rail). */
  headingId?: string;
}

const MAX_POSITIVE = 6;
const MAX_NEGATIVE = 4;
const PREVIEW_COUNT = 3;

/**
 * Accessible horizontal bar list showing a user's top positive and negative genre affinities
 * ("Gosto por gênero" / "Taste by genre") on their own profile.
 */
export async function GenreProfile({
  genres,
  ownerLabel,
  headingId = 'genre-profile-heading',
}: GenreProfileProps) {
  const t = await getTranslations('profile');

  const positive = genres
    .filter((genre) => genre.affinity > 0.05)
    .sort((a, b) => b.affinity - a.affinity || b.albumCount - a.albumCount)
    .slice(0, MAX_POSITIVE);

  const negative = genres
    .filter((genre) => genre.affinity < -0.05)
    .sort((a, b) => a.affinity - b.affinity || b.albumCount - a.albumCount)
    .slice(0, MAX_NEGATIVE);

  if (positive.length === 0 && negative.length === 0) {
    return (
      <section aria-labelledby={headingId} className="space-y-3 border-t border-linha pt-6">
        <h2 id={headingId} className="text-sub font-semibold text-papel">
          {t('genreProfileHeading')}
        </h2>
        <p className="max-w-[60ch] text-body text-encarte">{t('genreProfileEmpty')}</p>
      </section>
    );
  }

  const maxMagnitude = Math.max(
    ...positive.map((g) => Math.abs(g.affinity)),
    ...negative.map((g) => Math.abs(g.affinity)),
    0.01,
  );

  const summaryParts = [
    ...positive.map((g) =>
      t('genreProfileSrPositive', {
        genre: g.name,
        avg: formatDecimal(g.avgScore),
        count: g.albumCount,
      }),
    ),
    ...negative.map((g) =>
      t('genreProfileSrNegative', {
        genre: g.name,
        avg: formatDecimal(g.avgScore),
        count: g.albumCount,
      }),
    ),
  ];

  const previewNames = positive.slice(0, PREVIEW_COUNT).map((genre) => genre.name);
  const preview =
    previewNames.length > 0
      ? t('genreProfilePreviewMore', { genres: previewNames.join(', ') })
      : t('genreProfilePreviewLess', {
          genres: negative
            .slice(0, PREVIEW_COUNT)
            .map((genre) => genre.name)
            .join(', '),
        });

  // Collapsed by default (zero-JS <details>) so the profile stays short; the summary previews
  // the top genres so the gist is visible without expanding.
  return (
    <section aria-labelledby={headingId} className="border-t border-linha pt-4">
      <details className="group">
        <summary className="grid min-h-11 cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 rounded-control py-2 [&::-webkit-details-marker]:hidden">
          <h2 id={headingId} className="text-sub font-semibold text-papel">
            {t('genreProfileHeading')}
          </h2>
          <span className="col-start-1 row-start-2 block truncate text-caption text-encarte">
            {preview}
          </span>
          <span
            aria-hidden="true"
            className="col-start-2 row-span-2 row-start-1 shrink-0 text-body text-encarte transition-transform motion-reduce:transition-none group-open:rotate-180"
          >
            ▾
          </span>
        </summary>

        <div className="space-y-5 pt-4">
          <p className="text-caption text-encarte">{t('genreProfileFormulaHint')}</p>

          <p className="sr-only">
            {t('genreProfileSrPrefix', { name: ownerLabel, summary: summaryParts.join('; ') })}
          </p>

          {positive.length > 0 ? (
            <div className="space-y-2.5">
              <h3 className="text-caption font-semibold text-papel">
                {t('genreProfileAboveAverage')}
              </h3>
              <ul
                aria-label={t('genreProfileFavoriteListAria', { name: ownerLabel })}
                className="space-y-3"
              >
                {positive.map((genre) => {
                  const widthPercent = Math.max(
                    12,
                    Math.round((Math.abs(genre.affinity) / maxMagnitude) * 100),
                  );

                  return (
                    <li key={genre.genreId} className="space-y-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="truncate text-body font-semibold text-papel">
                          {genre.name}
                        </span>
                        <span className="shrink-0 text-caption tabular-nums text-encarte">
                          {t('genreProfileAvgAlbums', {
                            avg: formatDecimal(genre.avgScore),
                            count: genre.albumCount,
                          })}
                        </span>
                      </div>
                      <div
                        aria-hidden="true"
                        className="h-2 w-full overflow-hidden rounded-pill bg-linha"
                      >
                        <div
                          className="h-full rounded-pill bg-agulha"
                          style={{ width: `${widthPercent}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}

          {negative.length > 0 ? (
            <div className="space-y-2.5">
              <h3 className="text-caption font-semibold text-encarte">
                {t('genreProfileBelowAverage')}
              </h3>
              <ul
                aria-label={t('genreProfileLeastLikedListAria', { name: ownerLabel })}
                className="space-y-3"
              >
                {negative.map((genre) => {
                  const widthPercent = Math.max(
                    12,
                    Math.round((Math.abs(genre.affinity) / maxMagnitude) * 100),
                  );

                  return (
                    <li key={genre.genreId} className="space-y-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="truncate text-body text-papel/90">{genre.name}</span>
                        <span className="shrink-0 text-caption tabular-nums text-encarte">
                          {t('genreProfileAvgAlbums', {
                            avg: formatDecimal(genre.avgScore),
                            count: genre.albumCount,
                          })}
                        </span>
                      </div>
                      <div
                        aria-hidden="true"
                        className="h-2 w-full overflow-hidden rounded-pill bg-linha"
                      >
                        <div
                          className="h-full rounded-pill bg-atrito"
                          style={{ width: `${widthPercent}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
        </div>
      </details>
    </section>
  );
}

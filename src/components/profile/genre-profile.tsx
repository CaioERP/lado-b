import type { GenreProfileItem } from '@/lib/data/match';
import { formatDecimal } from '@/lib/domain/score';

export interface GenreProfileProps {
  genres: readonly GenreProfileItem[];
  ownerLabel: string;
}

const MAX_POSITIVE = 6;
const MAX_NEGATIVE = 4;
const PREVIEW_COUNT = 3;

/**
 * Accessible horizontal bar list showing a user's top positive and negative genre affinities
 * ("Gosto por gênero") on their own profile.
 */
export function GenreProfile({ genres, ownerLabel }: GenreProfileProps) {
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
      <section
        aria-labelledby="genre-profile-heading"
        className="space-y-3 border-t border-linha pt-6"
      >
        <h2 id="genre-profile-heading" className="text-sub font-semibold text-papel">
          Gosto por gênero
        </h2>
        <p className="max-w-[60ch] text-body text-encarte">
          Avalie mais discos com notas variadas para montar seu mapa de gêneros favoritos.
        </p>
      </section>
    );
  }

  const maxMagnitude = Math.max(
    ...positive.map((g) => Math.abs(g.affinity)),
    ...negative.map((g) => Math.abs(g.affinity)),
    0.01,
  );

  const summaryParts = [
    ...positive.map(
      (g) =>
        `${g.name}: tendência positiva, média ${formatDecimal(g.avgScore)} em ${g.albumCount} ${g.albumCount === 1 ? 'disco' : 'discos'}`,
    ),
    ...negative.map(
      (g) =>
        `${g.name}: abaixo da sua média, média ${formatDecimal(g.avgScore)} em ${g.albumCount} ${g.albumCount === 1 ? 'disco' : 'discos'}`,
    ),
  ];

  const previewNames = positive.slice(0, PREVIEW_COUNT).map((genre) => genre.name);
  const preview =
    previewNames.length > 0
      ? `Curte mais: ${previewNames.join(', ')}`
      : `Curte menos: ${negative
          .slice(0, PREVIEW_COUNT)
          .map((genre) => genre.name)
          .join(', ')}`;

  // Collapsed by default (zero-JS <details>) so the profile stays short; the summary previews
  // the top genres so the gist is visible without expanding.
  return (
    <section aria-labelledby="genre-profile-heading" className="border-t border-linha pt-4">
      <details className="group">
        <summary className="grid min-h-11 cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 rounded-control py-2 [&::-webkit-details-marker]:hidden">
          <h2 id="genre-profile-heading" className="text-sub font-semibold text-papel">
            Gosto por gênero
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
          <p className="text-caption text-encarte">
            Calculado a partir das suas notas acima e abaixo da sua média.
          </p>

          <p className="sr-only">
            Perfil de gêneros de {ownerLabel}: {summaryParts.join('; ')}.
          </p>

          {positive.length > 0 ? (
            <div className="space-y-2.5">
              <h3 className="text-caption font-semibold text-papel">Acima da sua média</h3>
              <ul aria-label={`Gêneros favoritos de ${ownerLabel}`} className="space-y-3">
                {positive.map((genre) => {
                  const widthPercent = Math.max(
                    12,
                    Math.round((Math.abs(genre.affinity) / maxMagnitude) * 100),
                  );
                  const albumWord = genre.albumCount === 1 ? 'disco' : 'discos';

                  return (
                    <li key={genre.genreId} className="space-y-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="truncate text-body font-semibold text-papel">
                          {genre.name}
                        </span>
                        <span className="shrink-0 text-caption tabular-nums text-encarte">
                          média {formatDecimal(genre.avgScore)} ({genre.albumCount} {albumWord})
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
              <h3 className="text-caption font-semibold text-encarte">Abaixo da sua média</h3>
              <ul aria-label={`Gêneros menos curtidos por ${ownerLabel}`} className="space-y-3">
                {negative.map((genre) => {
                  const widthPercent = Math.max(
                    12,
                    Math.round((Math.abs(genre.affinity) / maxMagnitude) * 100),
                  );
                  const albumWord = genre.albumCount === 1 ? 'disco' : 'discos';

                  return (
                    <li key={genre.genreId} className="space-y-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="truncate text-body text-papel/90">{genre.name}</span>
                        <span className="shrink-0 text-caption tabular-nums text-encarte">
                          média {formatDecimal(genre.avgScore)} ({genre.albumCount} {albumWord})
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

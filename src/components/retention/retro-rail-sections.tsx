import Link from 'next/link';
import { MatchNumber } from '@/components/match/match-number';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { Score } from '@/components/ui/score';
import type { RetroActiveMember, RetroGenreItem, RetroTopMatch } from '@/lib/data/retention';
import { formatAverageScore, formatDecimal } from '@/lib/domain/score';
import type { PolemicaData } from '@/lib/domain/social';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface RetroTopMatchSectionProps {
  topMatch: RetroTopMatch;
  locale: Locale;
  headingId: string;
  compact?: boolean;
}

export function RetroTopMatchSection({
  topMatch,
  locale,
  headingId,
  compact = false,
}: RetroTopMatchSectionProps) {
  const t = getTranslator(locale, 'retrospective');
  const matchHref = `/match/${topMatch.username}`;

  return (
    <section
      aria-labelledby={headingId}
      className={compact ? 'space-y-3' : 'space-y-3 border-t border-linha pt-6'}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2
          id={headingId}
          className={
            compact ? 'text-body font-semibold text-papel' : 'text-sub font-semibold text-papel'
          }
        >
          {t('topMatchHeadingWall')}
        </h2>

        <Link
          href={matchHref}
          className="inline-flex min-h-11 shrink-0 items-center text-caption font-semibold text-papel underline decoration-borda-controle underline-offset-4 transition-colors hover:text-agulha"
        >
          {t('topMatchSeeLink')}
        </Link>
      </div>

      <Link
        href={matchHref}
        className="group -mx-2 flex min-h-11 items-center justify-between gap-3 rounded-control px-2 py-2 transition-colors hover:bg-capa/70"
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Avatar
            name={topMatch.displayName}
            src={topMatch.avatarUrl}
            color={topMatch.avatarColor}
            size="md"
            decorative
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-body font-semibold text-papel transition-colors group-hover:text-agulha">
              {topMatch.displayName}
            </p>
            <p className="truncate text-caption tabular-nums text-encarte">
              {t('topMatchCommonAlbums', { count: topMatch.commonCount })}
            </p>
          </div>
        </div>

        <MatchNumber value={topMatch.finalMatch} size="md" />
      </Link>
    </section>
  );
}

interface RetroGenresSectionProps {
  genres: readonly RetroGenreItem[];
  locale: Locale;
  headingId: string;
  compact?: boolean;
}

export function RetroGenresSection({
  genres,
  locale,
  headingId,
  compact = false,
}: RetroGenresSectionProps) {
  if (genres.length === 0) {
    return null;
  }

  const t = getTranslator(locale, 'retrospective');

  return (
    <section
      aria-labelledby={headingId}
      className={compact ? 'space-y-3' : 'space-y-3 border-t border-linha pt-6'}
    >
      <h2
        id={headingId}
        className={
          compact ? 'text-body font-semibold text-papel' : 'text-sub font-semibold text-papel'
        }
      >
        {t('genresHeadingWall')}
      </h2>

      <ul aria-label={t('genresListAriaWall')} className="flex flex-wrap gap-2">
        {genres.map((genre) => (
          <li key={genre.genreId}>
            <span className="inline-flex items-baseline gap-1.5 rounded-pill border border-borda-controle px-3 py-1 text-caption text-papel">
              <span>{genre.name}</span>
              <span className="tabular-nums text-encarte">{genre.albumCount}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

interface RetroPolemicaSectionProps {
  polemica: PolemicaData;
  groupId: string;
  locale: Locale;
  headingId: string;
  compact?: boolean;
}

export function RetroPolemicaSection({
  polemica,
  groupId,
  locale,
  headingId,
  compact = false,
}: RetroPolemicaSectionProps) {
  const t = getTranslator(locale, 'retrospective');
  const albumHref = `/album/${polemica.albumId}?grupo=${groupId}`;
  const diffFormatted = Number.isInteger(polemica.spread)
    ? String(polemica.spread)
    : formatDecimal(polemica.spread);
  const diffCount = polemica.spread === 1 ? 1 : 2;

  return (
    <section
      aria-labelledby={headingId}
      className={compact ? 'space-y-3' : 'space-y-3 border-t border-linha pt-6'}
    >
      <h2
        id={headingId}
        className={
          compact ? 'text-body font-semibold text-papel' : 'text-sub font-semibold text-papel'
        }
      >
        {t('polemicaHeadingWall')}
      </h2>

      <div className="flex items-start gap-4">
        <Link
          href={albumHref}
          tabIndex={-1}
          aria-hidden="true"
          className="block w-24 shrink-0 rounded-cover transition-opacity hover:opacity-90"
        >
          <Cover
            src={polemica.albumCoverUrl}
            alt=""
            size="full"
            sizes="96px"
            seed={`${polemica.albumArtist}-${polemica.albumTitle}`}
          />
        </Link>

        <div className="min-w-0 flex-1 space-y-2">
          <p className="display-condensed line-clamp-2 text-title text-papel">
            <Link href={albumHref} className="rounded-control transition-colors hover:text-agulha">
              {polemica.albumTitle}
            </Link>
          </p>

          <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
            <div className="min-w-0">
              <Score value={polemica.minScore} size="md" tone="conflict" />
              <Link
                href={`/u/${polemica.minRater.username}`}
                className="block max-w-[7rem] truncate text-caption text-encarte transition-colors hover:text-papel"
              >
                {polemica.minRater.displayName}
              </Link>
            </div>

            <div className="min-w-0">
              <Score value={polemica.maxScore} size="md" tone="conflict" />
              <Link
                href={`/u/${polemica.maxRater.username}`}
                className="block max-w-[7rem] truncate text-caption text-encarte transition-colors hover:text-papel"
              >
                {polemica.maxRater.displayName}
              </Link>
            </div>
          </div>

          <p className="text-caption tabular-nums text-encarte">
            {t('polemicaSpreadBetweenTwo', { count: diffCount, diff: diffFormatted })}
          </p>
        </div>
      </div>
    </section>
  );
}

interface RetroMostActiveSectionProps {
  groupId: string;
  member: RetroActiveMember;
  locale: Locale;
  headingId: string;
  compact?: boolean;
}

export function RetroMostActiveSection({
  groupId,
  member,
  locale,
  headingId,
  compact = false,
}: RetroMostActiveSectionProps) {
  const t = getTranslator(locale, 'retrospective');

  return (
    <section
      aria-labelledby={headingId}
      className={compact ? 'space-y-3' : 'space-y-3 border-t border-linha pt-6'}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2
          id={headingId}
          className={
            compact ? 'text-body font-semibold text-papel' : 'text-sub font-semibold text-papel'
          }
        >
          {t('mostActiveHeading')}
        </h2>

        <Link
          href={`/grupos/${groupId}?aba=ranking`}
          className="inline-flex min-h-11 shrink-0 items-center text-caption font-semibold text-papel underline decoration-borda-controle underline-offset-4 transition-colors hover:text-agulha"
        >
          {t('mostActiveSeeRanking')}
        </Link>
      </div>

      <Link
        href={`/u/${member.username}`}
        className="group -mx-2 flex min-h-11 items-center gap-3 rounded-control px-2 py-2 transition-colors hover:bg-capa/70"
      >
        <Avatar
          name={member.displayName}
          src={member.avatarUrl}
          color={member.avatarColor}
          size="md"
          decorative
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-body font-semibold text-papel transition-colors group-hover:text-agulha">
            {member.displayName}
          </p>
          <p className="truncate text-caption tabular-nums text-encarte">
            {t('mostActiveSummary', {
              count: member.reviewCount,
              score: formatAverageScore(member.avgScore),
            })}
          </p>
        </div>
      </Link>
    </section>
  );
}

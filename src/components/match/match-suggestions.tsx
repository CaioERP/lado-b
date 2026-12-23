import Link from 'next/link';
import { TrendingQueueButton } from '@/components/trending/trending-queue-button';
import { Cover } from '@/components/ui/cover';
import { List, ListRow } from '@/components/ui/list-row';
import type { SuggestedCommonAlbum } from '@/lib/data/match';
import { getSuggestionTone } from '@/lib/domain/match';
import { formatScore } from '@/lib/domain/score';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface MatchSuggestionsProps {
  albums: readonly SuggestedCommonAlbum[];
  targetName: string;
  locale: Locale;
  headingId: string;
  compact?: boolean;
}

export function MatchSuggestions({
  albums,
  targetName,
  locale,
  headingId,
  compact = false,
}: MatchSuggestionsProps) {
  if (albums.length === 0) {
    return null;
  }

  const t = getTranslator(locale, 'match');
  const tone = getSuggestionTone(albums.map((album) => album.otherScore));
  const heading =
    tone === 'loved'
      ? t('suggestionsLovedHeading', { name: targetName })
      : t('suggestionsLikedHeading', { name: targetName });

  return (
    <section
      aria-labelledby={headingId}
      className={compact ? 'space-y-3' : 'space-y-3 border-t border-linha pt-6'}
    >
      <h2 id={headingId} className="text-sub font-semibold text-papel">
        {heading}
      </h2>

      <List aria-labelledby={headingId}>
        {albums.map((album) => (
          <ListRow
            key={album.albumId}
            trailing={
              <TrendingQueueButton
                albumId={album.albumId}
                albumTitle={album.title}
                initialInQueue={album.inQueue}
                variant="row"
              />
            }
          >
            <Link
              href={`/album/${album.albumId}`}
              className="group flex min-w-0 items-center gap-3 rounded-control"
            >
              <Cover
                src={album.coverUrl}
                alt=""
                size="sm"
                seed={`${album.artist}-${album.title}`}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body font-semibold text-papel transition-colors group-hover:text-agulha">
                  {album.title}
                </span>
                <span className="block truncate text-caption text-encarte">
                  {t('otherRatedPrefix', { name: targetName })}{' '}
                  <span className="font-semibold tabular-nums text-contraponto">
                    {formatScore(album.otherScore)}
                  </span>
                </span>
              </span>
            </Link>
          </ListRow>
        ))}
      </List>
    </section>
  );
}

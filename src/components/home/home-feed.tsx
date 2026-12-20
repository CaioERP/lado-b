import Link from 'next/link';
import { ReviewMentionText } from '@/components/reviews/review-mention-text';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { List } from '@/components/ui/list-row';
import { Score } from '@/components/ui/score';
import type { HomeFeedReviewItem, HomeFeedTracksItem } from '@/lib/data/match';
import type { HomeFeedEntry } from '@/lib/domain/match';
import type { ResolvedReviewMentions } from '@/lib/domain/mentions';
import { formatReviewDatePtBr, formatReviewTag } from '@/lib/domain/review';
import { formatScore } from '@/lib/domain/score';
import { formatTrackDisplayTitle } from '@/lib/domain/track-rating';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface HomeFeedProps {
  entries: readonly HomeFeedEntry<HomeFeedReviewItem, HomeFeedTracksItem>[];
  listLabel: string;
  viewerId: string;
  locale: Locale;
  resolvedMentions?: ResolvedReviewMentions;
}

/**
 * Home feed list in its three shapes: a single review, several scores on the same album + group +
 * day (each score with the avatar of who gave it), and track ratings.
 */
export function HomeFeed({
  entries: feedEntries,
  listLabel,
  viewerId,
  locale,
  resolvedMentions,
}: HomeFeedProps) {
  const t = getTranslator(locale, 'home');
  const now = new Date();

  return (
    <List aria-label={listLabel}>
      {feedEntries.map((entry) => {
        if (entry.kind === 'tracks') {
          const item = entry.item;
          const topTrackTitle = formatTrackDisplayTitle(item.topTrack.title);
          const topTrackScore = formatScore(item.topTrack.score);
          return (
            <li key={entry.key} data-testid="feed-tracks-item" className="space-y-2.5 py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <Link
                    href={`/u/${item.author.username}`}
                    className="-ml-2 -mt-1.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-pill"
                    aria-label={t('profileAria', { name: item.author.displayName })}
                  >
                    <Avatar
                      name={item.author.displayName}
                      src={item.author.avatarUrl}
                      color={item.author.avatarColor}
                      size="sm"
                      decorative
                    />
                  </Link>

                  <div className="min-w-0 flex-1 space-y-1">
                    {item.trackCount === 1 ? (
                      <p className="text-body text-papel">
                        <Link
                          href={`/u/${item.author.username}`}
                          className="font-semibold hover:text-agulha"
                        >
                          {item.author.displayName}
                        </Link>{' '}
                        <span className="text-encarte">
                          {t('tracksSingleVerb', {
                            score: topTrackScore,
                            track: topTrackTitle,
                          })}
                        </span>{' '}
                        <Link
                          href={`/album/${item.album.id}`}
                          className="font-semibold hover:text-agulha"
                        >
                          {item.album.title}
                        </Link>
                      </p>
                    ) : (
                      <p className="text-body text-papel">
                        <Link
                          href={`/u/${item.author.username}`}
                          className="font-semibold hover:text-agulha"
                        >
                          {item.author.displayName}
                        </Link>{' '}
                        <span className="text-encarte">
                          {t('tracksManyVerb', { count: item.trackCount })}
                        </span>{' '}
                        <Link
                          href={`/album/${item.album.id}`}
                          className="font-semibold hover:text-agulha"
                        >
                          {item.album.title}
                        </Link>{' '}
                        <span className="text-encarte">
                          {t('tracksManyHighlight', {
                            track: topTrackTitle,
                            score: topTrackScore,
                          })}
                        </span>
                      </p>
                    )}

                    <div className="flex items-center gap-2.5">
                      <Link href={`/album/${item.album.id}`} className="shrink-0">
                        <Cover
                          src={item.album.coverUrl}
                          alt={t('coverAlt', { title: item.album.title })}
                          size="sm"
                          seed={`${item.album.artist}-${item.album.title}`}
                        />
                      </Link>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-caption text-encarte">{item.album.artist}</p>
                        <p className="text-caption tabular-nums text-encarte/80">
                          {formatReviewDatePtBr(item.createdAt, now, locale)}
                        </p>
                        {item.group ? (
                          <Link
                            href={`/grupos/${item.group.id}`}
                            className="mt-0.5 inline-flex min-h-7 items-center py-0.5 text-caption font-semibold text-contraponto hover:text-contraponto/80"
                          >
                            {item.group.name}
                          </Link>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </div>

                <Score value={item.topTrack.score} size="md" tone="other" className="shrink-0" />
              </div>
            </li>
          );
        }

        if (entry.kind === 'single') {
          const item = entry.item;
          const isOwn = item.author.id === viewerId;
          return (
            <li key={entry.key} className="space-y-2.5 py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <Link
                    href={`/u/${item.author.username}`}
                    className="-ml-2 -mt-1.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-pill"
                    aria-label={t('profileAria', { name: item.author.displayName })}
                  >
                    <Avatar
                      name={item.author.displayName}
                      src={item.author.avatarUrl}
                      color={item.author.avatarColor}
                      size="sm"
                      decorative
                    />
                  </Link>

                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-body text-papel">
                      <Link
                        href={`/u/${item.author.username}`}
                        className="font-semibold hover:text-agulha"
                      >
                        {item.author.displayName}
                      </Link>{' '}
                      <span className="text-encarte">{t('ratedVerb')}</span>{' '}
                      <Link
                        href={`/album/${item.album.id}`}
                        className="font-semibold hover:text-agulha"
                      >
                        {item.album.title}
                      </Link>
                    </p>

                    <div className="flex items-center gap-2.5">
                      <Link href={`/album/${item.album.id}`} className="shrink-0">
                        <Cover
                          src={item.album.coverUrl}
                          alt={t('coverAlt', { title: item.album.title })}
                          size="sm"
                          seed={`${item.album.artist}-${item.album.title}`}
                        />
                      </Link>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-caption text-encarte">{item.album.artist}</p>
                        <p className="text-caption tabular-nums text-encarte/80">
                          {formatReviewDatePtBr(item.createdAt, now, locale)}
                        </p>
                        {item.group ? (
                          <Link
                            href={`/grupos/${item.group.id}`}
                            className="mt-0.5 inline-flex min-h-7 items-center py-0.5 text-caption font-semibold text-contraponto hover:text-contraponto/80"
                          >
                            {item.group.name}
                          </Link>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </div>

                <Score
                  value={item.score}
                  size="md"
                  tone={isOwn ? 'mine' : 'other'}
                  className="shrink-0"
                />
              </div>

              {item.tags.length > 0 ? (
                <ul aria-label={t('reviewTagsAria')} className="flex flex-wrap gap-1.5 pl-10">
                  {item.tags.map((tag) => (
                    <li
                      key={tag}
                      className="rounded-pill border border-linha px-2.5 py-0.5 text-caption text-encarte"
                    >
                      {formatReviewTag(tag, locale)}
                    </li>
                  ))}
                </ul>
              ) : null}

              {item.body ? (
                <p className="line-clamp-2 max-w-[60ch] pl-10 text-caption text-papel/85">
                  <ReviewMentionText text={item.body} resolved={resolvedMentions} />
                </p>
              ) : null}
            </li>
          );
        }

        const first = entry.items[0]!;
        const { album, group } = first;

        return (
          <li key={entry.key} data-testid="feed-group-item" className="space-y-2.5 py-4">
            <div className="flex items-start gap-3">
              <Link href={`/album/${album.id}`} className="shrink-0">
                <Cover
                  src={album.coverUrl}
                  alt={t('coverAlt', { title: album.title })}
                  size="sm"
                  seed={`${album.artist}-${album.title}`}
                />
              </Link>

              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-body text-papel">
                  <strong className="font-semibold tabular-nums">
                    {t('groupedScoresCount', { count: entry.items.length })}
                  </strong>{' '}
                  <span className="text-encarte">{t('groupedScoresPreposition')}</span>{' '}
                  <Link href={`/album/${album.id}`} className="font-semibold hover:text-agulha">
                    {album.title}
                  </Link>
                </p>

                <p className="truncate text-caption text-encarte">{album.artist}</p>

                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                  <span className="text-caption tabular-nums text-encarte/80">
                    {formatReviewDatePtBr(entry.latestCreatedAt, now, locale)}
                  </span>
                  {group ? (
                    <Link
                      href={`/grupos/${group.id}`}
                      className="inline-flex min-h-7 items-center py-0.5 text-caption font-semibold text-contraponto hover:text-contraponto/80"
                    >
                      {group.name}
                    </Link>
                  ) : null}
                </div>

                <ul
                  aria-label={t('groupedScoresAria', { title: album.title })}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1"
                >
                  {entry.items.map((item) => {
                    const isOwn = item.author.id === viewerId;
                    return (
                      <li key={item.reviewId} className="inline-flex items-center gap-1.5">
                        <Avatar
                          name={item.author.displayName}
                          src={item.author.avatarUrl}
                          color={item.author.avatarColor}
                          size="sm"
                          decorative
                        />
                        <span className="sr-only">{item.author.displayName}: </span>
                        <Score value={item.score} size="sm" tone={isOwn ? 'mine' : 'other'} />
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>

            <details className="group pl-[3.75rem]">
              <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-caption font-semibold text-encarte transition-colors hover:text-papel [&::-webkit-details-marker]:hidden">
                <span className="group-open:hidden">
                  {t('showGroupedReviews', { count: entry.items.length })}
                </span>
                <span className="hidden group-open:inline">{t('hideGroupedReviews')}</span>
                <span
                  aria-hidden="true"
                  className="inline-block transition-transform motion-reduce:transition-none group-open:rotate-180"
                >
                  ▾
                </span>
              </summary>

              <ul
                aria-label={t('groupedReviewsAria', { title: album.title })}
                className="mt-2 divide-y divide-linha border-l-2 border-linha pl-4"
              >
                {entry.items.map((item) => {
                  const isOwn = item.author.id === viewerId;
                  return (
                    <li key={item.reviewId} className="space-y-2 py-3">
                      <div className="flex items-center justify-between gap-3">
                        <Link
                          href={`/u/${item.author.username}`}
                          className="group/author flex min-h-11 min-w-0 items-center gap-2.5 rounded-control"
                        >
                          <Avatar
                            name={item.author.displayName}
                            src={item.author.avatarUrl}
                            color={item.author.avatarColor}
                            size="sm"
                            decorative
                          />
                          <div className="min-w-0">
                            <p className="truncate text-caption font-semibold text-papel group-hover/author:text-agulha">
                              {item.author.displayName}
                            </p>
                            <p className="text-[0.75rem] tabular-nums text-encarte/80">
                              {formatReviewDatePtBr(item.createdAt, now, locale)}
                            </p>
                          </div>
                        </Link>

                        <Score
                          value={item.score}
                          size="sm"
                          tone={isOwn ? 'mine' : 'other'}
                          className="shrink-0"
                        />
                      </div>

                      {item.tags.length > 0 ? (
                        <ul
                          aria-label={t('reviewTagsAria')}
                          className="flex flex-wrap gap-1.5 pl-9"
                        >
                          {item.tags.map((tag) => (
                            <li
                              key={tag}
                              className="rounded-pill border border-linha px-2 py-0.5 text-[0.75rem] text-encarte"
                            >
                              {formatReviewTag(tag, locale)}
                            </li>
                          ))}
                        </ul>
                      ) : null}

                      {item.body ? (
                        <p className="max-w-[58ch] pl-9 text-caption text-papel/85">
                          <ReviewMentionText text={item.body} resolved={resolvedMentions} />
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </details>
          </li>
        );
      })}
    </List>
  );
}

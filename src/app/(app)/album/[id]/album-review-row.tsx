import Link from 'next/link';
import { ReviewMentionText } from '@/components/reviews/review-mention-text';
import { ReviewSocialBar } from '@/components/social/review-social-bar';
import { Avatar } from '@/components/ui/avatar';
import { Score } from '@/components/ui/score';
import type { AlbumReviewRowData } from '@/lib/domain/album-view';
import type { ResolvedReviewMentions } from '@/lib/domain/mentions';
import { formatReviewDatePtBr, formatReviewTag } from '@/lib/domain/review';
import { formatTrackDisplayTitle } from '@/lib/domain/track-rating';
import type { Locale } from '@/lib/i18n/config';

export interface AlbumReviewRowProps {
  row: AlbumReviewRowData;
  locale: Locale;
  now: Date;
  resolvedMentions: ResolvedReviewMentions;
  youSuffix: string;
  favoriteTrackLabel: string;
  tagsAria: string;
  social?: {
    groupId: string;
    viewerId: string;
    canModerate: boolean;
    albumId: string;
  };
}

export function AlbumReviewRow({
  row,
  locale,
  now,
  resolvedMentions,
  youSuffix,
  favoriteTrackLabel,
  tagsAria,
  social,
}: AlbumReviewRowProps) {
  return (
    <li id={`review-${row.reviewId}`} className="space-y-2.5 py-4">
      <div className="flex items-center justify-between gap-3">
        <Link
          href={`/u/${row.username}`}
          className="group flex min-h-11 min-w-0 items-center gap-3 rounded-control"
        >
          <Avatar
            name={row.displayName}
            src={row.avatarUrl}
            color={row.avatarColor}
            size="sm"
            decorative
          />
          <div className="min-w-0">
            <p className="truncate text-body font-semibold text-papel group-hover:text-agulha">
              {row.displayName}
              {row.isViewer ? (
                <span className="ml-1.5 text-caption font-normal text-agulha">{youSuffix}</span>
              ) : null}
            </p>
            <p className="truncate text-caption text-encarte">@{row.username}</p>
            <p className="text-caption text-encarte/80">
              {formatReviewDatePtBr(row.createdAt, now, locale)}
            </p>
          </div>
        </Link>

        <Score value={row.score} size="md" tone={row.tone} className="shrink-0" />
      </div>

      {row.favoriteTrackTitle ? (
        <p className="text-caption text-encarte">
          {favoriteTrackLabel}{' '}
          <span className="text-papel">{formatTrackDisplayTitle(row.favoriteTrackTitle)}</span>
        </p>
      ) : null}

      {row.tags.length > 0 ? (
        <ul aria-label={tagsAria} className="flex flex-wrap gap-1.5">
          {row.tags.map((tag) => (
            <li
              key={tag}
              className="rounded-pill border border-linha px-2.5 py-0.5 text-caption text-encarte"
            >
              {formatReviewTag(tag, locale)}
            </li>
          ))}
        </ul>
      ) : null}

      {row.body ? (
        <p className="max-w-[65ch] whitespace-pre-line text-body text-papel/90">
          <ReviewMentionText text={row.body} resolved={resolvedMentions} />
        </p>
      ) : null}

      {social && row.social ? (
        <ReviewSocialBar
          key={`${social.groupId}-${row.reviewId}`}
          groupId={social.groupId}
          reviewId={row.reviewId}
          viewerId={social.viewerId}
          canModerate={social.canModerate}
          albumId={social.albumId}
          initialSocial={row.social}
        />
      ) : null}
    </li>
  );
}

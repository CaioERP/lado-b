import Link from 'next/link';
import { PinReviewButton } from '@/components/profile/pin-review-button';
import { ReviewMentionText } from '@/components/reviews/review-mention-text';
import { Cover } from '@/components/ui/cover';
import { Score } from '@/components/ui/score';
import { buildLoginHref } from '@/lib/auth/public-routes';
import type { ProfilePinnedReview } from '@/lib/data/profile-page';
import type { ResolvedReviewMentions } from '@/lib/data/mentions';
import { formatPinnedReviewDate } from '@/lib/domain/profile-appearance';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface PinnedReviewSectionProps {
  /** Null only for the owner with no pinned review: a discreet line with a link to fix it. */
  review: ProfilePinnedReview | null;
  isOwnProfile: boolean;
  isVisitor: boolean;
  locale: Locale;
  resolvedMentions: ResolvedReviewMentions;
}

function PinIcon() {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0 text-encarte"
    >
      <path d="M12 17v5M8 3h8l-1 7 3 3H6l3-3z" />
    </svg>
  );
}

/**
 * "Review fixada": cover, album, big score and the review text. The review was read through the
 * viewer's own RLS client, so a review the viewer may not see (blind round) never gets here.
 */
export function PinnedReviewSection({
  review,
  isOwnProfile,
  isVisitor,
  locale,
  resolvedMentions,
}: PinnedReviewSectionProps) {
  const t = getTranslator(locale, 'profile');
  const scoreTone = isOwnProfile ? 'mine' : 'other';

  if (!review) {
    return (
      <section
        aria-labelledby="profile-pinned-heading"
        className="space-y-2 border-t border-linha pt-6"
      >
        <h2
          id="profile-pinned-heading"
          className="flex items-center gap-2 text-sub font-semibold text-papel"
        >
          <PinIcon />
          {t('pinnedHeading')}
        </h2>
        <p className="text-body text-encarte">
          {t('pinnedEmptyOwn')}{' '}
          <Link
            href="/perfil/personalizar"
            className="inline-flex min-h-11 items-center font-semibold text-papel underline underline-offset-4 transition-colors hover:text-agulha"
          >
            {t('pinnedEmptyOwnCta')}
          </Link>
        </p>
      </section>
    );
  }

  const albumHref = isVisitor
    ? buildLoginHref(`/album/${review.album.id}`)
    : `/album/${review.album.id}`;
  const byline =
    review.album.year !== null
      ? t('pinnedByline', { artist: review.album.artist, year: review.album.year })
      : t('pinnedBylineNoYear', { artist: review.album.artist });

  return (
    <section
      aria-labelledby="profile-pinned-heading"
      data-testid="pinned-review"
      className="space-y-4 border-t border-linha pt-6"
    >
      <h2
        id="profile-pinned-heading"
        className="flex items-center gap-2 text-sub font-semibold text-papel"
      >
        <PinIcon />
        {t('pinnedHeading')}
      </h2>

      <div className="flex items-start gap-4">
        <Link href={albumHref} className="shrink-0 rounded-cover" tabIndex={-1} aria-hidden="true">
          <Cover
            src={review.album.coverUrl}
            alt=""
            size="lg"
            seed={`${review.album.artist}-${review.album.title}`}
          />
        </Link>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <Link
                href={albumHref}
                className="display-condensed block text-title text-papel transition-colors hover:text-agulha sm:text-headline"
              >
                {review.album.title}
              </Link>
              <p className="text-caption text-encarte">{byline}</p>
            </div>
            <div className="shrink-0 sm:hidden">
              <Score value={review.score} size="md" tone={scoreTone} />
            </div>
            <div className="hidden shrink-0 sm:block">
              <Score value={review.score} size="lg" tone={scoreTone} />
            </div>
          </div>
        </div>
      </div>

      {review.body ? (
        <p className="max-w-[60ch] whitespace-pre-line text-body text-papel/90">
          <ReviewMentionText text={review.body} resolved={resolvedMentions} isVisitor={isVisitor} />
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-caption text-encarte">
          {t('pinnedWrittenOn', { date: formatPinnedReviewDate(review.createdAt, locale) })}
        </p>
        {isOwnProfile ? (
          <PinReviewButton reviewId={review.id} albumTitle={review.album.title} pinned />
        ) : null}
      </div>
    </section>
  );
}

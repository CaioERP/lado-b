import type { SupabaseClient } from '@supabase/supabase-js';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { MatchNumber } from '@/components/match/match-number';
import { GenreProfile } from '@/components/profile/genre-profile';
import { ScoreDistribution } from '@/components/profile/score-distribution';
import { ReviewMentionText } from '@/components/reviews/review-mention-text';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { List } from '@/components/ui/list-row';
import { Score } from '@/components/ui/score';
import { buildLoginHref } from '@/lib/auth/public-routes';
import { getMatchSummary, getUserGenreProfile } from '@/lib/data/match';
import { resolveReviewMentionsForBodies } from '@/lib/data/mentions';
import {
  getProfileAutoTopAlbums,
  getProfileByUsername,
  getProfileFollowCounts,
  isFollowingUser,
} from '@/lib/data/profiles';
import { getProfileReviews, getProfileReviewStats, getProfileTopAlbums } from '@/lib/data/reviews';
import { getProfileAutoTopTracks, getProfileManualTopTracks } from '@/lib/data/top-tracks';
import {
  formatCommonAlbumsCount,
  formatConfidenceLabel,
  formatMeanAbsDiff,
} from '@/lib/domain/match';
import { formatReviewDatePtBr, formatReviewTag } from '@/lib/domain/review';
import { resolveTopAlbumsMode, resolveTopAlbumsSize } from '@/lib/domain/top-albums';
import { resolveTopTracksMode } from '@/lib/domain/top-tracks';
import { ogLocale, type Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getLocale } from '@/lib/i18n/server';
import type { Database } from '@/lib/supabase/database.types';
import { getReadContext } from '@/lib/supabase/server';
import { FollowButton } from '@/components/profile/follow-button';
import { TopAlbumsSection } from './top-albums-section';
import { TopTracksSection } from './top-tracks-section';

export const dynamic = 'force-dynamic';

interface ProfilePageProps {
  params: Promise<{ username: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** Reviews shown before the "Ver mais" collapse; the rest of the loaded page sits inside it. */
const VISIBLE_REVIEW_COUNT = 8;
const DEFAULT_REVIEW_LIMIT = 20;

function parseReviewLimit(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const parsed = Number.parseInt(value ?? '', 10);
  if (!Number.isInteger(parsed) || parsed < DEFAULT_REVIEW_LIMIT) {
    return DEFAULT_REVIEW_LIMIT;
  }
  return Math.min(100, parsed);
}

function buildPublicProfileDescription(
  displayName: string,
  username: string,
  bio: string | null,
  locale: Locale,
): string {
  const t = getTranslator(locale, 'profile');
  const cleanBio = bio?.replace(/\s+/g, ' ').trim();
  if (cleanBio) {
    const truncated = cleanBio.length > 120 ? `${cleanBio.slice(0, 117).trimEnd()}…` : cleanBio;
    return t('metadataPublicDescriptionWithBio', { bio: truncated, name: displayName });
  }

  return t('metadataPublicDescriptionDefault', { name: displayName, username });
}

const getCachedProfileByUsername = cache((supabase: SupabaseClient<Database>, username: string) =>
  getProfileByUsername(supabase, username),
);

export async function generateMetadata({ params }: ProfilePageProps): Promise<Metadata> {
  const [{ username }, ctx, locale] = await Promise.all([params, getReadContext(), getLocale()]);
  const t = getTranslator(locale, 'profile');

  if (!ctx) {
    return {
      title: t('metadataTitleFallback'),
      robots: { index: false, follow: false },
    };
  }

  const profile = await getCachedProfileByUsername(ctx.supabase, username);
  if (!profile || !profile.username) {
    return {
      title: t('metadataNotFoundTitle'),
      robots: { index: false, follow: false },
    };
  }

  const profileTitle = `${profile.display_name} (@${profile.username})`;

  if (!profile.is_public) {
    return {
      title: profileTitle,
      robots: { index: false, follow: false },
    };
  }

  const canonicalPath = `/u/${encodeURIComponent(profile.username)}`;
  const description = buildPublicProfileDescription(
    profile.display_name,
    profile.username,
    profile.bio,
    locale,
  );
  const ogImages = profile.avatar_url
    ? [{ url: profile.avatar_url, alt: t('metadataAvatarAlt', { name: profile.display_name }) }]
    : undefined;

  return {
    title: profileTitle,
    description,
    alternates: {
      canonical: canonicalPath,
    },
    robots: {
      index: true,
      follow: true,
    },
    openGraph: {
      type: 'profile',
      username: profile.username,
      title: `${profileTitle} · Lado B`,
      description,
      url: canonicalPath,
      siteName: 'Lado B',
      locale: ogLocale(locale),
      ...(ogImages ? { images: ogImages } : {}),
    },
    twitter: {
      card: 'summary',
      title: `${profileTitle} · Lado B`,
      description,
      ...(profile.avatar_url ? { images: [profile.avatar_url] } : {}),
    },
  };
}

export default async function UserProfilePage({ params, searchParams }: ProfilePageProps) {
  const [ctx, { username }, queryParams, locale] = await Promise.all([
    getReadContext(),
    params,
    searchParams,
    getLocale(),
  ]);
  if (!ctx) {
    notFound();
  }

  const profile = await getCachedProfileByUsername(ctx.supabase, username);
  if (!profile || !profile.username) {
    notFound();
  }

  const t = getTranslator(locale, 'profile');
  const now = new Date();
  const viewer = ctx.user;
  const isVisitor = viewer === null;
  const isOwnProfile = Boolean(viewer && profile.id === viewer.id);
  const reviewLimit = parseReviewLimit(queryParams.limite);
  const topAlbumsMode = resolveTopAlbumsMode(profile.top_albums_mode);
  const topAlbumsSize = resolveTopAlbumsSize(profile.top_albums_size);
  const topTracksMode = resolveTopTracksMode(profile.top_tracks_mode);

  const [
    counts,
    following,
    reviewStats,
    topAlbums,
    topTracks,
    reviewsPage,
    matchSummary,
    genreProfile,
  ] = await Promise.all([
    getProfileFollowCounts(ctx.supabase, profile.id),
    isOwnProfile || !viewer
      ? Promise.resolve(false)
      : isFollowingUser(ctx.supabase, viewer.id, profile.id),
    getProfileReviewStats(ctx.supabase, profile.id),
    topAlbumsMode === 'auto'
      ? getProfileAutoTopAlbums(ctx.supabase, profile.id, topAlbumsSize)
      : getProfileTopAlbums(ctx.supabase, profile.id),
    topTracksMode === 'auto'
      ? getProfileAutoTopTracks(ctx.supabase, profile.id)
      : getProfileManualTopTracks(ctx.supabase, profile.id),
    getProfileReviews(ctx.supabase, profile.id, reviewLimit),
    isOwnProfile || !viewer
      ? Promise.resolve(null)
      : getMatchSummary(ctx.supabase, viewer.id, profile.id),
    isOwnProfile ? getUserGenreProfile(ctx.supabase, profile.id) : Promise.resolve([]),
  ]);

  const followersLabel = t('followersWord', { count: counts.followersCount });
  const scoreTone = isOwnProfile ? 'mine' : 'other';
  const matchMeanDiffLabel = matchSummary
    ? formatMeanAbsDiff(matchSummary.meanAbsDiff, locale)
    : null;

  const visibleReviews = reviewsPage.reviews.slice(0, VISIBLE_REVIEW_COUNT);
  const hiddenReviews = reviewsPage.reviews.slice(VISIBLE_REVIEW_COUNT);
  const collapsedReviewCount = Math.max(0, reviewStats.reviewCount - VISIBLE_REVIEW_COUNT);
  const resolvedMentions = await resolveReviewMentionsForBodies(
    ctx.supabase,
    reviewsPage.reviews.map((review) => review.body),
  );

  const renderReviewRow = (review: (typeof reviewsPage.reviews)[number]) => {
    const albumHref = isVisitor
      ? buildLoginHref(`/album/${review.album.id}`)
      : `/album/${review.album.id}`;
    return (
      <li key={review.id} className="space-y-2 py-3">
        <Link
          href={albumHref}
          className="group -mx-2 flex min-h-11 items-center gap-3 rounded-control px-2 py-1 transition-colors hover:bg-capa/70 active:bg-capa"
        >
          <div className="shrink-0">
            <Cover
              src={review.album.coverUrl}
              alt=""
              size="sm"
              seed={`${review.album.artist}-${review.album.title}`}
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-body font-semibold text-papel group-hover:text-agulha">
              {review.album.title}
            </p>
            <p className="truncate text-caption text-encarte">{review.album.artist}</p>
            <p className="text-caption tabular-nums text-encarte/80">
              {formatReviewDatePtBr(review.createdAt, now, locale)}
            </p>
          </div>
          <div className="shrink-0">
            <Score value={review.score} size="md" tone={scoreTone} />
          </div>
        </Link>

        {review.tags.length > 0 ? (
          <div className="flex flex-wrap gap-1.5 pl-[3.75rem]">
            {review.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-pill border border-linha px-2 py-0.5 text-[0.75rem] text-encarte"
              >
                {formatReviewTag(tag, locale)}
              </span>
            ))}
          </div>
        ) : null}

        {review.body ? (
          <p className="line-clamp-2 max-w-[60ch] pl-[3.75rem] text-caption text-papel/85">
            <ReviewMentionText
              text={review.body}
              resolved={resolvedMentions}
              isVisitor={isVisitor}
            />
          </p>
        ) : null}
      </li>
    );
  };

  return (
    <TranslationsProvider namespaces={['profile']}>
      <div className="space-y-8">
        <header className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 items-center gap-4">
              <Avatar
                name={profile.display_name}
                src={profile.avatar_url}
                color={profile.avatar_color}
                size="lg"
              />
              <div className="min-w-0">
                <h1 className="display-condensed truncate text-headline text-papel">
                  {profile.display_name}
                </h1>
                <p className="mt-0.5 truncate text-caption text-encarte">@{profile.username}</p>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {isOwnProfile ? (
                <>
                  <Link
                    href="/retrospectiva"
                    className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha active:bg-linha/80"
                  >
                    {t('actionRecap')}
                  </Link>
                  <Link
                    href="/perfil/editar"
                    className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha active:bg-linha/80"
                  >
                    {t('actionEditProfile')}
                  </Link>
                </>
              ) : isVisitor ? (
                <Link
                  href={buildLoginHref(`/u/${profile.username}`)}
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha active:bg-linha/80"
                >
                  {t('actionSignInToFollow')}
                </Link>
              ) : (
                <FollowButton
                  targetUserId={profile.id}
                  targetUsername={profile.username}
                  targetDisplayName={profile.display_name}
                  initialFollowing={following}
                />
              )}
            </div>
          </div>

          {profile.bio ? (
            <p className="max-w-[65ch] whitespace-pre-line text-body text-papel/90">
              {profile.bio}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
            <Link
              href={`/u/${profile.username}/seguidores`}
              className="inline-flex min-h-11 items-center gap-1.5 text-body text-encarte transition-colors hover:text-papel"
            >
              <strong className="font-semibold tabular-nums text-papel">
                {counts.followersCount}
              </strong>
              <span>{followersLabel}</span>
            </Link>

            <Link
              href={`/u/${profile.username}/seguindo`}
              className="inline-flex min-h-11 items-center gap-1.5 text-body text-encarte transition-colors hover:text-papel"
            >
              <strong className="font-semibold tabular-nums text-papel">
                {counts.followingCount}
              </strong>
              <span>{t('followingWord')}</span>
            </Link>
          </div>
        </header>

        {/* Top albums grid first: the profile's calling card (needs at least one review to have content) */}
        {reviewStats.reviewCount > 0 ? (
          <TopAlbumsSection
            albums={topAlbums}
            mode={topAlbumsMode}
            size={topAlbumsSize}
            isOwnProfile={isOwnProfile}
            isVisitor={isVisitor}
          />
        ) : null}

        {/* Top 5 songs (auto or hand-picked) */}
        <TopTracksSection
          tracks={topTracks}
          mode={topTracksMode}
          isOwnProfile={isOwnProfile}
          isVisitor={isVisitor}
        />

        {/* Compact match block on someone else's profile (signed-in viewers only) */}
        {!isOwnProfile && !isVisitor && matchSummary ? (
          <section
            aria-labelledby="profile-match-heading"
            className="flex flex-wrap items-center justify-between gap-4 border-t border-linha pt-6"
          >
            <div className="flex min-w-0 items-baseline gap-4">
              <MatchNumber
                value={
                  matchSummary.finalMatch !== null
                    ? matchSummary.finalMatch
                    : matchSummary.genreAffinityOnly
                      ? matchSummary.sGenero
                      : null
                }
                size="lg"
                mode={matchSummary.finalMatch !== null ? 'match' : 'genre'}
              />
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 id="profile-match-heading" className="text-body font-semibold text-papel">
                    {matchSummary.finalMatch !== null
                      ? t('matchWithYouHeading')
                      : matchSummary.genreAffinityOnly
                        ? t('genreAffinityHeading')
                        : t('matchWithYouHeading')}
                  </h2>
                  {matchSummary.confidence ? (
                    <span className="rounded-pill border border-contraponto/40 px-2 py-0.5 text-[0.75rem] font-semibold text-contraponto">
                      {formatConfidenceLabel(matchSummary.confidence, locale)}
                    </span>
                  ) : null}
                </div>

                <p className="text-caption tabular-nums text-encarte">
                  {matchSummary.finalMatch !== null && matchMeanDiffLabel
                    ? `${formatCommonAlbumsCount(matchSummary.commonCount, locale)} — ${matchMeanDiffLabel}`
                    : formatCommonAlbumsCount(matchSummary.commonCount, locale)}
                </p>
              </div>
            </div>

            <Link
              href={`/match/${profile.username}`}
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-caption font-semibold text-papel transition-colors hover:bg-linha"
            >
              {t('viewComparisonCta')}
            </Link>
          </section>
        ) : null}

        {reviewStats.reviewCount === 0 ? (
          <section className="space-y-4 border-t border-linha pt-6">
            <h2 className="text-sub font-semibold text-papel">{t('emptyReviewsHeading')}</h2>
            <p className="max-w-[60ch] text-body text-encarte">
              {isOwnProfile
                ? t('emptyReviewsBodyOwn')
                : t('emptyReviewsBodyOther', { name: profile.display_name })}
            </p>
            {isOwnProfile ? (
              <Link
                href="/buscar"
                className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90"
              >
                {t('searchAlbumsCta')}
              </Link>
            ) : null}
          </section>
        ) : (
          <>
            {/* Stats & score distribution */}
            <section
              aria-labelledby="profile-stats-heading"
              className="space-y-5 border-t border-linha pt-6"
            >
              <h2 id="profile-stats-heading" className="text-sub font-semibold text-papel">
                {t('statsHeading')}
              </h2>

              <div className="flex flex-wrap items-baseline gap-x-10 gap-y-3">
                <div>
                  <p className="display-condensed text-headline tabular-nums text-papel">
                    {reviewStats.reviewCount}
                  </p>
                  <p className="text-caption text-encarte">
                    {t('albumsRatedLabel', { count: reviewStats.reviewCount })}
                  </p>
                </div>

                <div>
                  <Score
                    value={
                      reviewStats.averageScore !== null
                        ? Math.round(reviewStats.averageScore * 10) / 10
                        : null
                    }
                    size="md"
                    tone={scoreTone}
                  />
                  <p className="text-caption text-encarte">{t('overallAverageLabel')}</p>
                </div>
              </div>

              <ScoreDistribution
                distribution={reviewStats.distribution}
                tone={scoreTone}
                ownerLabel={profile.display_name}
              />
            </section>

            {/* Genre taste profile on own profile */}
            {isOwnProfile ? (
              <GenreProfile genres={genreProfile} ownerLabel={profile.display_name} />
            ) : null}

            {/* Reviews list */}
            <section
              aria-labelledby="profile-reviews-heading"
              className="space-y-3 border-t border-linha pt-6"
            >
              <h2 id="profile-reviews-heading" className="text-sub font-semibold text-papel">
                {t('reviewsHeading')}
              </h2>

              <List aria-label={t('reviewsListAria', { name: profile.display_name })}>
                {visibleReviews.map(renderReviewRow)}
              </List>

              {collapsedReviewCount > 0 ? (
                <details className="group" open={reviewLimit > DEFAULT_REVIEW_LIMIT}>
                  <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-control border border-linha bg-capa px-4 py-2.5 text-caption font-semibold text-papel transition-colors hover:bg-linha [&::-webkit-details-marker]:hidden">
                    <span className="group-open:hidden">
                      {t('showMoreReviews', { count: collapsedReviewCount })}
                    </span>
                    <span className="hidden group-open:inline">{t('showLessReviews')}</span>
                    <span
                      aria-hidden="true"
                      className="transition-transform motion-reduce:transition-none group-open:rotate-180"
                    >
                      ▾
                    </span>
                  </summary>

                  <div className="space-y-3 pt-3">
                    <List aria-label={t('moreReviewsListAria', { name: profile.display_name })}>
                      {hiddenReviews.map(renderReviewRow)}
                    </List>

                    {reviewsPage.hasMore && reviewLimit < 100 ? (
                      <div className="pt-2">
                        <Link
                          href={`/u/${profile.username}?limite=${Math.min(100, reviewLimit + 20)}`}
                          className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-caption font-semibold text-papel transition-colors hover:bg-linha"
                        >
                          {t('loadMoreReviews')}
                        </Link>
                      </div>
                    ) : null}
                  </div>
                </details>
              ) : null}
            </section>
          </>
        )}
      </div>
    </TranslationsProvider>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AppFooter } from '@/components/app/app-footer';
import { LanguageSwitchLink } from '@/components/app/language-switch-link';
import { FollowButton } from '@/components/profile/follow-button';
import { GenreProfile } from '@/components/profile/genre-profile';
import { BannerOverlayActions, ShareProfileButton } from '@/components/profile/banner-actions';
import { NowPlayingCard } from '@/components/profile/now-playing-card';
import { PinReviewButton } from '@/components/profile/pin-review-button';
import { PinnedReviewSection } from '@/components/profile/pinned-review-section';
import { ProfileBanner } from '@/components/profile/profile-banner';
import { ProfileMatchCard } from '@/components/profile/profile-match-card';
import { ProfileNumbers } from '@/components/profile/profile-numbers';
import { ProfileSectionChips } from '@/components/profile/profile-section-nav';
import { buildSectionNavItems } from '@/components/profile/section-nav-items';
import { ReviewMentionText } from '@/components/reviews/review-mention-text';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { List } from '@/components/ui/list-row';
import { Score } from '@/components/ui/score';
import { isAdminUser } from '@/lib/admin/access';
import { buildLoginHref } from '@/lib/auth/public-routes';
import { resolveReviewMentionsForBodies } from '@/lib/data/mentions';
import { getCachedProfileByUsername, getProfilePageCore } from '@/lib/data/profile-page';
import { getProfileReviews } from '@/lib/data/reviews';
import { profileSectionDomId, type ProfileSectionKey } from '@/lib/domain/profile-appearance';
import { formatReviewDatePtBr, formatReviewTag } from '@/lib/domain/review';
import { formatDecimal } from '@/lib/domain/score';
import { ogLocale, type Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getLocale } from '@/lib/i18n/server';
import { getReadContext } from '@/lib/supabase/server';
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

const neutralButtonClass =
  'inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha active:bg-linha/80';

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

  const core = await getProfilePageCore(ctx.supabase, username, ctx.user?.id ?? null);
  if (!core) {
    notFound();
  }

  const { profile, isOwnProfile, isVisitor } = core;
  const isAdmin = isOwnProfile && isAdminUser(ctx.user?.id);
  const t = getTranslator(locale, 'profile');
  const tShell = getTranslator(locale, 'shell');
  const now = new Date();
  const reviewLimit = parseReviewLimit(queryParams.limite);
  const reviewStats = core.reviewStats;
  const scoreTone = isOwnProfile ? 'mine' : 'other';
  const profilePath = `/u/${profile.username}`;
  // Visitors have no right rail, so Números and Gêneros always stay in the main column for them.
  const railHideClass = isVisitor ? '' : 'xl:hidden';

  const reviewsPage = await getProfileReviews(ctx.supabase, profile.id, reviewLimit);
  const visibleReviews = reviewsPage.reviews.slice(0, VISIBLE_REVIEW_COUNT);
  const hiddenReviews = reviewsPage.reviews.slice(VISIBLE_REVIEW_COUNT);
  const collapsedReviewCount = Math.max(0, reviewStats.reviewCount - VISIBLE_REVIEW_COUNT);
  const resolvedMentions = await resolveReviewMentionsForBodies(ctx.supabase, [
    ...reviewsPage.reviews.map((review) => review.body),
    core.pinnedReview?.body ?? null,
  ]);

  const followersLabel = t('followersWord', { count: core.followersCount });
  const averageLabel =
    reviewStats.averageScore !== null ? formatDecimal(reviewStats.averageScore) : '—';
  const plannedKeys = new Set(core.sections.map((section) => section.key));
  const chipItems = buildSectionNavItems(core.sections, (key) => t(key));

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

        {isOwnProfile && review.id !== core.pinnedReview?.id ? (
          <div className="pl-[3.75rem]">
            <PinReviewButton reviewId={review.id} albumTitle={review.album.title} pinned={false} />
          </div>
        ) : null}
      </li>
    );
  };

  const matchCard =
    !isOwnProfile && !isVisitor && core.matchSummary ? (
      <ProfileMatchCard
        matchSummary={core.matchSummary}
        username={profile.username}
        locale={locale}
        headingId="profile-match-heading"
      />
    ) : null;

  const renderSection = (key: ProfileSectionKey) => {
    switch (key) {
      case 'review':
        return (
          <PinnedReviewSection
            review={core.pinnedReview}
            isOwnProfile={isOwnProfile}
            isVisitor={isVisitor}
            locale={locale}
            resolvedMentions={resolvedMentions}
          />
        );
      case 'top_discos':
        return (
          <TopAlbumsSection
            albums={core.topAlbums}
            mode={core.topAlbumsMode}
            size={core.topAlbumsSize}
            isOwnProfile={isOwnProfile}
            isVisitor={isVisitor}
          />
        );
      case 'musicas':
        return (
          <TopTracksSection
            tracks={core.topTracks}
            mode={core.topTracksMode}
            isOwnProfile={isOwnProfile}
            isVisitor={isVisitor}
          />
        );
      case 'notas':
        return (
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
                        href={`${profilePath}?limite=${Math.min(100, reviewLimit + 20)}`}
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
        );
      case 'numeros':
        return (
          <div className={`space-y-8 ${railHideClass}`.trim()}>
            <ProfileNumbers
              stats={reviewStats}
              isOwnProfile={isOwnProfile}
              ownerLabel={profile.display_name}
              locale={locale}
              headingId="profile-numbers-heading"
            />
            {matchCard}
          </div>
        );
      case 'generos':
        return isOwnProfile ? (
          <div className={railHideClass}>
            <GenreProfile
              genres={core.genreProfile}
              ownerLabel={profile.display_name}
              headingId="profile-genres-heading"
            />
          </div>
        ) : null;
    }
  };

  return (
    <TranslationsProvider namespaces={['profile']}>
      <div className="space-y-8">
        <div>
          {isOwnProfile ? (
            <div
              data-testid="profile-account-bar"
              className="-mt-4 mb-1 flex items-center justify-end gap-4 lg:hidden"
            >
              <LanguageSwitchLink className="inline-flex min-h-11 items-center text-caption text-encarte transition-colors hover:text-papel" />
              <form action="/auth/signout" method="post">
                <button
                  type="submit"
                  className="inline-flex min-h-11 cursor-pointer items-center text-caption text-encarte transition-colors hover:text-papel"
                >
                  {tShell('signOut')}
                </button>
              </form>
            </div>
          ) : null}
          <ProfileBanner
            banner={core.banner}
            className="relative h-[170px] overflow-hidden lg:h-[220px] lg:rounded-[12px]"
          >
            <BannerOverlayActions
              path={profilePath}
              name={profile.display_name}
              username={profile.username}
            />
          </ProfileBanner>

          <header className="-mt-12 space-y-4 lg:-mt-[3.875rem] lg:px-6">
            <div className="flex flex-col items-center gap-4 text-center lg:flex-row lg:flex-wrap lg:items-end lg:gap-x-6 lg:gap-y-4 lg:text-left">
              <Avatar
                name={profile.display_name}
                src={profile.avatar_url}
                color={profile.avatar_color}
                size="hero"
                className="relative shrink-0 border-4 border-vinil"
              />
              <div className="min-w-0 max-w-full lg:min-w-[12rem] lg:flex-1 lg:pb-2">
                <h1 className="display-condensed truncate text-headline text-papel">
                  {profile.display_name}
                </h1>
                <p className="mt-0.5 truncate text-caption text-encarte">@{profile.username}</p>
              </div>

              <div className="flex shrink-0 flex-wrap items-center justify-center gap-2 lg:justify-start lg:pb-2">
                {isOwnProfile ? (
                  <>
                    <Link href="/perfil/personalizar" className={neutralButtonClass}>
                      {t('actionCustomize')}
                    </Link>
                    <Link href="/perfil/editar" className={neutralButtonClass}>
                      {t('actionEditProfile')}
                    </Link>
                    <Link href="/retrospectiva" className={neutralButtonClass}>
                      {t('actionRecap')}
                    </Link>
                  </>
                ) : isVisitor ? (
                  <Link href={buildLoginHref(profilePath)} className={neutralButtonClass}>
                    {t('actionSignInToFollow')}
                  </Link>
                ) : (
                  <>
                    <FollowButton
                      targetUserId={profile.id}
                      targetUsername={profile.username}
                      targetDisplayName={profile.display_name}
                      initialFollowing={core.following}
                    />
                    <Link href={`/match/${profile.username}`} className={neutralButtonClass}>
                      {t('actionCompare')}
                    </Link>
                  </>
                )}
                <ShareProfileButton
                  path={profilePath}
                  name={profile.display_name}
                  username={profile.username}
                  variant="control"
                  className="hidden lg:inline-flex"
                />
              </div>
            </div>

            {/* Phone: the three numbers under the name */}
            <div
              data-testid="profile-numbers-strip"
              className="grid grid-cols-3 divide-x divide-linha rounded-control border border-linha text-center lg:hidden"
            >
              <div className="px-2 py-3">
                <p className="display-condensed text-title tabular-nums text-papel">
                  {reviewStats.reviewCount}
                </p>
                <p className="text-caption text-encarte">{t('statAlbumsShort')}</p>
              </div>
              <div className="px-2 py-3">
                <p className="display-condensed text-title tabular-nums text-papel">
                  {averageLabel}
                </p>
                <p className="text-caption text-encarte">{t('statAverageShort')}</p>
              </div>
              <Link
                href={`${profilePath}/seguidores`}
                className="block px-2 py-3 transition-colors hover:bg-capa/70"
              >
                <p className="display-condensed text-title tabular-nums text-papel">
                  {core.followersCount}
                </p>
                <p className="text-caption text-encarte">{followersLabel}</p>
              </Link>
            </div>

            {profile.bio ? (
              <p className="max-w-[65ch] whitespace-pre-line text-center text-body text-papel/90 lg:text-left">
                {profile.bio}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-1 lg:justify-start">
              <Link
                href={`${profilePath}/seguidores`}
                className="hidden min-h-11 items-center gap-1.5 text-body text-encarte transition-colors hover:text-papel lg:inline-flex"
              >
                <strong className="font-semibold tabular-nums text-papel">
                  {core.followersCount}
                </strong>
                <span>{followersLabel}</span>
              </Link>

              <Link
                href={`${profilePath}/seguindo`}
                className="inline-flex min-h-11 items-center gap-1.5 text-body text-encarte transition-colors hover:text-papel"
              >
                <strong className="font-semibold tabular-nums text-papel">
                  {core.followingCount}
                </strong>
                <span>{t('followingWord')}</span>
              </Link>
            </div>
          </header>
        </div>

        {core.nowPlaying ? (
          <NowPlayingCard
            nowPlaying={core.nowPlaying}
            isVisitor={isVisitor}
            locale={locale}
            className={railHideClass}
          />
        ) : null}

        <ProfileSectionChips
          items={chipItems}
          ariaLabel={t('jumpToAria')}
          alwaysVisible={isVisitor}
        />

        {core.sections.map((section) => {
          const content = renderSection(section.key);
          if (!content) {
            return null;
          }
          return (
            <div key={section.key} id={profileSectionDomId(section.key)} className="scroll-mt-32">
              {content}
            </div>
          );
        })}

        {/* Match card when the Números section is hidden or empty */}
        {!plannedKeys.has('numeros') && matchCard ? (
          <div className={railHideClass}>{matchCard}</div>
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
              <Link href="/buscar" className={neutralButtonClass}>
                {t('searchAlbumsCta')}
              </Link>
            ) : null}
          </section>
        ) : null}
      </div>
      {isOwnProfile ? <AppFooter isAdmin={isAdmin} /> : null}
    </TranslationsProvider>
  );
}

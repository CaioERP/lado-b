import type { SupabaseClient } from '@supabase/supabase-js';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { MatchNumber } from '@/components/match/match-number';
import { GenreProfile } from '@/components/profile/genre-profile';
import { ScoreDistribution } from '@/components/profile/score-distribution';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { List, ListRow } from '@/components/ui/list-row';
import { Score } from '@/components/ui/score';
import { buildLoginHref } from '@/lib/auth/public-routes';
import { getMatchSummary, getUserGenreProfile } from '@/lib/data/match';
import {
  getProfileAutoTopAlbums,
  getProfileByUsername,
  getProfileFollowCounts,
  isFollowingUser,
} from '@/lib/data/profiles';
import { getProfileReviews, getProfileReviewStats, getProfileTopAlbums } from '@/lib/data/reviews';
import {
  formatCommonAlbumsCount,
  formatConfidenceLabel,
  formatMeanAbsDiff,
} from '@/lib/domain/match';
import { formatReviewDatePtBr } from '@/lib/domain/review';
import { resolveTopAlbumsMode } from '@/lib/domain/top-albums';
import type { Database } from '@/lib/supabase/database.types';
import { getReadContext } from '@/lib/supabase/server';
import { FollowButton } from './follow-button';
import { TopAlbumsSection } from './top-albums-section';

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
): string {
  const cleanBio = bio?.replace(/\s+/g, ' ').trim();
  if (cleanBio) {
    const truncated = cleanBio.length > 120 ? `${cleanBio.slice(0, 117).trimEnd()}…` : cleanBio;
    return `${truncated} — Avaliações de discos de ${displayName} no Lado B.`;
  }

  return `Veja as avaliações de discos, notas e Top 4 de ${displayName} (@${username}) no Lado B.`;
}

const getCachedProfileByUsername = cache((supabase: SupabaseClient<Database>, username: string) =>
  getProfileByUsername(supabase, username),
);

export async function generateMetadata({ params }: ProfilePageProps): Promise<Metadata> {
  const [{ username }, ctx] = await Promise.all([params, getReadContext()]);
  if (!ctx) {
    return {
      title: 'Perfil',
      robots: { index: false, follow: false },
    };
  }

  const profile = await getCachedProfileByUsername(ctx.supabase, username);
  if (!profile || !profile.username) {
    return {
      title: 'Perfil não encontrado',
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
  );
  const ogImages = profile.avatar_url
    ? [{ url: profile.avatar_url, alt: `Avatar de ${profile.display_name}` }]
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
      locale: 'pt_BR',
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
  const [ctx, { username }, queryParams] = await Promise.all([
    getReadContext(),
    params,
    searchParams,
  ]);
  if (!ctx) {
    notFound();
  }

  const profile = await getCachedProfileByUsername(ctx.supabase, username);
  if (!profile || !profile.username) {
    notFound();
  }

  const viewer = ctx.user;
  const isVisitor = viewer === null;
  const isOwnProfile = Boolean(viewer && profile.id === viewer.id);
  const reviewLimit = parseReviewLimit(queryParams.limite);
  const topAlbumsMode = resolveTopAlbumsMode(profile.top_albums_mode);

  const [counts, following, reviewStats, topAlbums, reviewsPage, matchSummary, genreProfile] =
    await Promise.all([
      getProfileFollowCounts(ctx.supabase, profile.id),
      isOwnProfile || !viewer
        ? Promise.resolve(false)
        : isFollowingUser(ctx.supabase, viewer.id, profile.id),
      getProfileReviewStats(ctx.supabase, profile.id),
      topAlbumsMode === 'auto'
        ? getProfileAutoTopAlbums(ctx.supabase, profile.id)
        : getProfileTopAlbums(ctx.supabase, profile.id),
      getProfileReviews(ctx.supabase, profile.id, reviewLimit),
      isOwnProfile || !viewer
        ? Promise.resolve(null)
        : getMatchSummary(ctx.supabase, viewer.id, profile.id),
      isOwnProfile ? getUserGenreProfile(ctx.supabase, profile.id) : Promise.resolve([]),
    ]);

  const followersLabel = counts.followersCount === 1 ? 'seguidor' : 'seguidores';
  const scoreTone = isOwnProfile ? 'mine' : 'other';
  const matchMeanDiffLabel = matchSummary ? formatMeanAbsDiff(matchSummary.meanAbsDiff) : null;

  const visibleReviews = reviewsPage.reviews.slice(0, VISIBLE_REVIEW_COUNT);
  const hiddenReviews = reviewsPage.reviews.slice(VISIBLE_REVIEW_COUNT);
  const collapsedReviewCount = Math.max(0, reviewStats.reviewCount - VISIBLE_REVIEW_COUNT);

  const renderReviewRow = (review: (typeof reviewsPage.reviews)[number]) => (
    <ListRow
      key={review.id}
      href={isVisitor ? buildLoginHref(`/album/${review.album.id}`) : `/album/${review.album.id}`}
      leading={
        <Cover
          src={review.album.coverUrl}
          alt=""
          size="sm"
          seed={`${review.album.artist}-${review.album.title}`}
        />
      }
      trailing={<Score value={review.score} size="md" tone={scoreTone} />}
    >
      <p className="truncate text-body font-semibold text-papel">{review.album.title}</p>
      <p className="truncate text-caption text-encarte">{review.album.artist}</p>
      <p className="text-caption tabular-nums text-encarte/80">
        {formatReviewDatePtBr(review.createdAt)}
      </p>

      {review.tags.length > 0 ? (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {review.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-pill border border-linha px-2 py-0.5 text-[0.75rem] text-encarte"
            >
              {tag}
            </span>
          ))}
        </div>
      ) : null}

      {review.body ? (
        <p className="mt-1.5 line-clamp-2 max-w-[60ch] text-caption text-papel/85">{review.body}</p>
      ) : null}
    </ListRow>
  );

  return (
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
                  Retrospectiva
                </Link>
                <Link
                  href="/perfil/editar"
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha active:bg-linha/80"
                >
                  Editar perfil
                </Link>
              </>
            ) : isVisitor ? (
              <Link
                href={buildLoginHref(`/u/${profile.username}`)}
                className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha active:bg-linha/80"
              >
                Entrar para seguir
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
          <p className="max-w-[65ch] whitespace-pre-line text-body text-papel/90">{profile.bio}</p>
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
            <span>seguindo</span>
          </Link>
        </div>
      </header>

      {/* Top 4 first: the profile's calling card (needs at least one review to have content) */}
      {reviewStats.reviewCount > 0 ? (
        <TopAlbumsSection
          albums={topAlbums}
          mode={topAlbumsMode}
          isOwnProfile={isOwnProfile}
          isVisitor={isVisitor}
        />
      ) : null}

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
                    ? 'Match com você'
                    : matchSummary.genreAffinityOnly
                      ? 'Afinidade de gênero'
                      : 'Match com você'}
                </h2>
                {matchSummary.confidence ? (
                  <span className="rounded-pill border border-contraponto/40 px-2 py-0.5 text-[0.75rem] font-semibold text-contraponto">
                    {formatConfidenceLabel(matchSummary.confidence)}
                  </span>
                ) : null}
              </div>

              <p className="text-caption tabular-nums text-encarte">
                {matchSummary.finalMatch !== null && matchMeanDiffLabel
                  ? `${formatCommonAlbumsCount(matchSummary.commonCount)} — ${matchMeanDiffLabel}`
                  : formatCommonAlbumsCount(matchSummary.commonCount)}
              </p>
            </div>
          </div>

          <Link
            href={`/match/${profile.username}`}
            className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-caption font-semibold text-papel transition-colors hover:bg-linha"
          >
            Ver comparação
          </Link>
        </section>
      ) : null}

      {reviewStats.reviewCount === 0 ? (
        <section className="space-y-4 border-t border-linha pt-6">
          <h2 className="text-sub font-semibold text-papel">Ainda sem avaliações</h2>
          <p className="max-w-[60ch] text-body text-encarte">
            {isOwnProfile
              ? 'Quando você avaliar seus primeiros discos, suas notas, estatísticas e Top 4 vão aparecer aqui.'
              : `Quando ${profile.display_name} avaliar discos, as notas e estatísticas vão aparecer aqui.`}
          </p>
          {isOwnProfile ? (
            <Link
              href="/buscar"
              className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90"
            >
              Buscar discos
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
              Estatísticas
            </h2>

            <div className="flex flex-wrap items-baseline gap-x-10 gap-y-3">
              <div>
                <p className="display-condensed text-headline tabular-nums text-papel">
                  {reviewStats.reviewCount}
                </p>
                <p className="text-caption text-encarte">
                  {reviewStats.reviewCount === 1 ? 'disco avaliado' : 'discos avaliados'}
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
                <p className="text-caption text-encarte">média geral</p>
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
              Avaliações
            </h2>

            <List aria-label={`Avaliações de ${profile.display_name}`}>
              {visibleReviews.map(renderReviewRow)}
            </List>

            {collapsedReviewCount > 0 ? (
              <details className="group" open={reviewLimit > DEFAULT_REVIEW_LIMIT}>
                <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-control border border-linha bg-capa px-4 py-2.5 text-caption font-semibold text-papel transition-colors hover:bg-linha [&::-webkit-details-marker]:hidden">
                  <span className="group-open:hidden">
                    Ver mais {collapsedReviewCount}{' '}
                    {collapsedReviewCount === 1 ? 'avaliação' : 'avaliações'}
                  </span>
                  <span className="hidden group-open:inline">Mostrar menos</span>
                  <span
                    aria-hidden="true"
                    className="transition-transform motion-reduce:transition-none group-open:rotate-180"
                  >
                    ▾
                  </span>
                </summary>

                <div className="space-y-3 pt-3">
                  <List aria-label={`Mais avaliações de ${profile.display_name}`}>
                    {hiddenReviews.map(renderReviewRow)}
                  </List>

                  {reviewsPage.hasMore && reviewLimit < 100 ? (
                    <div className="pt-2">
                      <Link
                        href={`/u/${profile.username}?limite=${Math.min(100, reviewLimit + 20)}`}
                        className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-caption font-semibold text-papel transition-colors hover:bg-linha"
                      >
                        Carregar mais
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
  );
}

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { MatchNumber } from '@/components/match/match-number';
import { GenreProfile } from '@/components/profile/genre-profile';
import { ScoreDistribution } from '@/components/profile/score-distribution';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { List, ListRow } from '@/components/ui/list-row';
import { Score } from '@/components/ui/score';
import { getMatchSummary, getUserGenreProfile } from '@/lib/data/match';
import {
  getProfileByUsername,
  getProfileFollowCounts,
  isFollowingUser,
} from '@/lib/data/profiles';
import {
  getProfileReviews,
  getProfileReviewStats,
  getProfileTopAlbums,
} from '@/lib/data/reviews';
import {
  formatCommonAlbumsCount,
  formatConfidenceLabel,
  formatMeanAbsDiff,
} from '@/lib/domain/match';
import { formatReviewDatePtBr } from '@/lib/domain/review';
import type { Database } from '@/lib/supabase/database.types';
import { getSessionIdentity } from '@/lib/supabase/server';
import { FollowButton } from './follow-button';
import { TopAlbumsSection } from './top-albums-section';

export const dynamic = 'force-dynamic';

interface ProfilePageProps {
  params: Promise<{ username: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function parseReviewLimit(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const parsed = Number.parseInt(value ?? '', 10);
  if (!Number.isInteger(parsed) || parsed < 20) {
    return 20;
  }
  return Math.min(100, parsed);
}

const getCachedProfileByUsername = cache(
  (supabase: SupabaseClient<Database>, username: string) =>
    getProfileByUsername(supabase, username),
);

export async function generateMetadata({ params }: ProfilePageProps): Promise<Metadata> {
  const [{ username }, session] = await Promise.all([params, getSessionIdentity()]);
  if (!session) {
    return { title: 'Perfil' };
  }

  const profile = await getCachedProfileByUsername(session.supabase, username);
  if (!profile || !profile.username) {
    return { title: 'Perfil não encontrado' };
  }

  return {
    title: `${profile.display_name} (@${profile.username})`,
  };
}

export default async function UserProfilePage({ params, searchParams }: ProfilePageProps) {
  const [session, { username }, queryParams] = await Promise.all([
    getSessionIdentity(),
    params,
    searchParams,
  ]);
  if (!session) {
    redirect('/login');
  }

  const profile = await getCachedProfileByUsername(session.supabase, username);
  if (!profile || !profile.username) {
    notFound();
  }

  const isOwnProfile = profile.id === session.user.id;
  const reviewLimit = parseReviewLimit(queryParams.limite);

  const [counts, following, reviewStats, topAlbums, reviewsPage, matchSummary, genreProfile] =
    await Promise.all([
      getProfileFollowCounts(session.supabase, profile.id),
      isOwnProfile
        ? Promise.resolve(false)
        : isFollowingUser(session.supabase, session.user.id, profile.id),
      getProfileReviewStats(session.supabase, profile.id),
      getProfileTopAlbums(session.supabase, profile.id),
      getProfileReviews(session.supabase, profile.id, reviewLimit),
      isOwnProfile
        ? Promise.resolve(null)
        : getMatchSummary(session.supabase, session.user.id, profile.id),
      isOwnProfile ? getUserGenreProfile(session.supabase, profile.id) : Promise.resolve([]),
    ]);

  const followersLabel = counts.followersCount === 1 ? 'seguidor' : 'seguidores';
  const scoreTone = isOwnProfile ? 'mine' : 'other';
  const matchMeanDiffLabel = matchSummary ? formatMeanAbsDiff(matchSummary.meanAbsDiff) : null;

  return (
    <div className="space-y-8">
      <header className="space-y-5">
        <div className="flex items-start justify-between gap-4">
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

      {/* Compact match block on someone else's profile */}
      {!isOwnProfile && matchSummary ? (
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

          {/* Top 4 */}
          <TopAlbumsSection albums={topAlbums} isOwnProfile={isOwnProfile} />

          {/* Reviews list */}
          <section
            aria-labelledby="profile-reviews-heading"
            className="space-y-3 border-t border-linha pt-6"
          >
            <h2 id="profile-reviews-heading" className="text-sub font-semibold text-papel">
              Avaliações
            </h2>

            <List aria-label={`Avaliações de ${profile.display_name}`}>
              {reviewsPage.reviews.map((review) => (
                <ListRow
                  key={review.id}
                  href={`/album/${review.album.id}`}
                  leading={
                    <Cover
                      src={review.album.coverUrl}
                      alt={`Capa de ${review.album.title}`}
                      size="sm"
                      seed={`${review.album.artist}-${review.album.title}`}
                    />
                  }
                  trailing={<Score value={review.score} size="md" tone={scoreTone} />}
                >
                  <p className="truncate text-body font-semibold text-papel">
                    {review.album.title}
                  </p>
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
                    <p className="mt-1.5 line-clamp-2 max-w-[60ch] text-caption text-papel/85">
                      {review.body}
                    </p>
                  ) : null}
                </ListRow>
              ))}
            </List>

            {reviewsPage.hasMore && reviewLimit < 100 ? (
              <div className="pt-2">
                <Link
                  href={`/u/${profile.username}?limite=${Math.min(100, reviewLimit + 20)}`}
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-caption font-semibold text-papel transition-colors hover:bg-linha"
                >
                  Ver mais
                </Link>
              </div>
            ) : null}
          </section>
        </>
      )}
    </div>
  );
}

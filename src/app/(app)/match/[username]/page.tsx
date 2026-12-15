import type { SupabaseClient } from '@supabase/supabase-js';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { ShareCardButton } from '@/components/cards/share-card-button';
import { MatchNumber } from '@/components/match/match-number';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { List, ListRow } from '@/components/ui/list-row';
import { Score } from '@/components/ui/score';
import { Surface } from '@/components/ui/surface';
import { getMatchDetails, getMatchSummary, getSuggestedCommonAlbums } from '@/lib/data/match';
import {
  getCurrentSession,
  getProfileByUsername,
  resolveFallbackDisplayName,
} from '@/lib/data/profiles';
import {
  formatCommonAlbumsCount,
  formatConfidenceLabel,
  formatMeanAbsDiff,
  MATCH_MIN_COMMON_ALBUMS,
} from '@/lib/domain/match';
import { buildCardDownloadFilename } from '@/lib/domain/retention';
import { formatDecimal } from '@/lib/domain/score';
import { getTranslator } from '@/lib/i18n/messages';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getLocale } from '@/lib/i18n/server';
import type { Database } from '@/lib/supabase/database.types';
import { getSessionIdentity } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

interface MatchPageProps {
  params: Promise<{ username: string }>;
}

const getCachedProfileByUsername = cache((supabase: SupabaseClient<Database>, username: string) =>
  getProfileByUsername(supabase, username),
);

export async function generateMetadata({ params }: MatchPageProps): Promise<Metadata> {
  const [{ username }, identity, locale] = await Promise.all([
    params,
    getSessionIdentity(),
    getLocale(),
  ]);
  const t = getTranslator(locale, 'match');

  if (!identity) {
    return { title: t('metadataTitleFallback') };
  }

  const target = await getCachedProfileByUsername(identity.supabase, username);
  if (!target || !target.username) {
    return { title: t('metadataNotFoundTitle') };
  }

  return {
    title: t('metadataTitleWithUser', { name: target.display_name, username: target.username }),
  };
}

export default async function MatchPage({ params }: MatchPageProps) {
  const [identity, { username }, locale] = await Promise.all([
    getSessionIdentity(),
    params,
    getLocale(),
  ]);
  if (!identity) {
    redirect('/login');
  }

  // Wave 1: viewer's profile (memoized with layout) and target profile run concurrently.
  const [session, target] = await Promise.all([
    getCurrentSession(),
    getCachedProfileByUsername(identity.supabase, username),
  ]);
  if (!session) {
    redirect('/login');
  }

  if (!target || !target.username) {
    notFound();
  }

  if (target.id === session.user.id) {
    redirect(`/u/${target.username}`);
  }

  const t = getTranslator(locale, 'match');
  const viewerName = resolveFallbackDisplayName(session.user, session.profile);
  const viewerAvatarUrl = session.profile?.avatar_url?.trim() || null;
  const viewerAvatarColor = session.profile?.avatar_color?.trim() || null;

  // Wave 2: match summary, details, and low-overlap suggestions run concurrently; suggestions
  // are cheap read-only queries and discarded if the match is already unlocked.
  const [summary, details, suggestedCandidate] = await Promise.all([
    getMatchSummary(session.supabase, session.user.id, target.id),
    getMatchDetails(session.supabase, session.user.id, target.id),
    getSuggestedCommonAlbums(session.supabase, session.user.id, target.id, 3),
  ]);

  const missingToUnlock = Math.max(0, MATCH_MIN_COMMON_ALBUMS - summary.commonCount);
  const suggestedAlbums = missingToUnlock > 0 ? suggestedCandidate : [];

  const meanDiffLabel = formatMeanAbsDiff(summary.meanAbsDiff, locale);
  const hasFullMatch = summary.finalMatch !== null && summary.confidence !== null;
  const hasGenreAffinityOnly =
    !hasFullMatch && summary.genreAffinityOnly && summary.sGenero !== null;

  return (
    <TranslationsProvider namespaces={['cards']}>
      <div className="space-y-8">
        <div className="space-y-4">
          <Link
            href={`/u/${target.username}`}
            className="inline-flex min-h-11 items-center text-caption text-encarte transition-colors hover:text-papel"
          >
            {t('backToUsername', { username: target.username })}
          </Link>

          <header className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3.5">
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="flex items-center -space-x-2.5" aria-hidden="true">
                  <Avatar
                    name={viewerName}
                    src={viewerAvatarUrl}
                    color={viewerAvatarColor}
                    size="md"
                    decorative
                    className="ring-2 ring-vinil"
                  />
                  <Avatar
                    name={target.display_name}
                    src={target.avatar_url}
                    color={target.avatar_color}
                    size="md"
                    decorative
                    className="ring-2 ring-vinil"
                  />
                </div>

                <div className="min-w-0">
                  <h1 className="display-condensed truncate text-headline text-papel">
                    {t('youAndUser', { name: target.display_name })}
                  </h1>
                  <p className="truncate text-caption text-encarte">@{target.username}</p>
                </div>
              </div>

              {hasFullMatch || hasGenreAffinityOnly ? (
                <ShareCardButton
                  cardUrl={`/api/cards/match/${target.username}`}
                  filename={buildCardDownloadFilename('match', target.username)}
                  shareTitle={t('shareTitle', { name: target.display_name })}
                  shareText={t('shareText', { name: target.display_name })}
                />
              ) : null}
            </div>

            {/* Hero match readout */}
            <div className="space-y-3">
              {hasFullMatch ? (
                <>
                  <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
                    <MatchNumber value={summary.finalMatch} size="xl" mode="match" />
                    <div className="space-y-1">
                      <span className="inline-flex rounded-pill border border-contraponto/40 px-2.5 py-0.5 text-caption font-semibold text-contraponto">
                        {formatConfidenceLabel(summary.confidence!, locale)}
                      </span>
                      <p className="text-caption tabular-nums text-encarte">
                        {formatCommonAlbumsCount(summary.commonCount, locale)}
                      </p>
                    </div>
                  </div>

                  {meanDiffLabel ? (
                    <p className="text-body text-papel/90">
                      {t('meanDiffSentencePrefix')}{' '}
                      <strong className="font-semibold text-papel">{meanDiffLabel}</strong>{' '}
                      {t('meanDiffSentenceSuffix')}
                    </p>
                  ) : null}
                </>
              ) : hasGenreAffinityOnly ? (
                <>
                  <p className="text-caption font-semibold text-contraponto">
                    {t('genreAffinityLabel')}
                  </p>
                  <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
                    <MatchNumber value={summary.sGenero} size="xl" mode="genre" />
                    <p className="text-caption tabular-nums text-encarte">
                      {formatCommonAlbumsCount(summary.commonCount, locale)}
                    </p>
                  </div>
                  <p className="max-w-[60ch] text-body text-encarte">
                    {t('missingCommonAlbumsPrefix')}{' '}
                    <strong className="font-semibold text-papel">
                      {t('missingCommonAlbumsHighlight', { count: missingToUnlock })}
                    </strong>{' '}
                    {t('missingCommonAlbumsSuffix')}
                  </p>
                </>
              ) : (
                <>
                  <MatchNumber value={null} size="lg" mode="match" />
                  <p className="max-w-[60ch] text-body text-encarte">
                    {t('needMinCommonAlbums', {
                      min: MATCH_MIN_COMMON_ALBUMS,
                      current: formatCommonAlbumsCount(summary.commonCount, locale),
                    })}
                  </p>
                </>
              )}

              {/* Expandable explanation (zero JS) */}
              <details className="group pt-1">
                <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 text-caption font-semibold text-encarte transition-colors hover:text-papel">
                  <span>{t('howItWorksSummary')}</span>
                  <span
                    aria-hidden="true"
                    className="text-caption transition-transform group-open:rotate-180"
                  >
                    ▾
                  </span>
                </summary>
                <p className="mt-2 max-w-[65ch] text-caption text-encarte">{t('howItWorksBody')}</p>
              </details>
            </div>
          </header>
        </div>

        {/* Low-data nudge to rate common albums */}
        {missingToUnlock > 0 ? (
          <Surface as="section" aria-labelledby="unlock-match-heading" className="space-y-4">
            <div className="space-y-1">
              <h2 id="unlock-match-heading" className="text-sub font-semibold text-papel">
                {t('unlockHeading')}
              </h2>
              <p className="max-w-[60ch] text-body text-encarte">
                {suggestedAlbums.length > 0
                  ? t('unlockSubtitleSuggested', { name: target.display_name })
                  : t('unlockSubtitleEmpty', { name: target.display_name })}
              </p>
            </div>

            {suggestedAlbums.length > 0 ? (
              <List aria-label={t('suggestedListAria', { name: target.display_name })}>
                {suggestedAlbums.map((album) => (
                  <ListRow
                    key={album.albumId}
                    href={`/album/${album.albumId}`}
                    leading={
                      <Cover
                        src={album.coverUrl}
                        alt=""
                        size="sm"
                        seed={`${album.artist}-${album.title}`}
                      />
                    }
                    trailing={
                      <div className="text-right">
                        <Score value={album.otherScore} size="sm" tone="contraponto" />
                        <p className="text-[0.75rem] text-encarte">{target.display_name}</p>
                      </div>
                    }
                  >
                    <p className="truncate text-body font-semibold text-papel">{album.title}</p>
                    <p className="truncate text-caption text-encarte">{album.artist}</p>
                  </ListRow>
                ))}
              </List>
            ) : (
              <Link
                href="/buscar"
                className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90"
              >
                {t('searchAlbumsCta')}
              </Link>
            )}
          </Surface>
        ) : null}

        {/* Where you agree */}
        {summary.commonCount > 0 ? (
          <section
            aria-labelledby="match-agree-heading"
            className="space-y-3 border-t border-linha pt-6"
          >
            <h2 id="match-agree-heading" className="text-sub font-semibold text-papel">
              {t('agreeHeading')}
            </h2>

            {details.agreements.length === 0 ? (
              <p className="max-w-[60ch] text-body text-encarte">{t('agreeEmpty')}</p>
            ) : (
              <List aria-label={t('agreeListAria')}>
                {details.agreements.map((item) => (
                  <ListRow
                    key={item.albumId}
                    href={`/album/${item.albumId}`}
                    leading={
                      <Cover
                        src={item.coverUrl}
                        alt=""
                        size="sm"
                        seed={`${item.artist}-${item.title}`}
                      />
                    }
                    trailing={
                      <div className="flex items-baseline gap-4 text-right">
                        <div>
                          <Score value={item.scoreU} size="sm" tone="mine" />
                          <p className="text-[0.75rem] text-encarte">{t('youLabel')}</p>
                        </div>
                        <div>
                          <Score value={item.scoreV} size="sm" tone="contraponto" />
                          <p className="max-w-[5.5rem] truncate text-[0.75rem] text-encarte">
                            {target.display_name}
                          </p>
                        </div>
                      </div>
                    }
                  >
                    <p className="truncate text-body font-semibold text-papel">{item.title}</p>
                    <p className="truncate text-caption text-encarte">{item.artist}</p>
                  </ListRow>
                ))}
              </List>
            )}
          </section>
        ) : null}

        {/* Where you clash */}
        {summary.commonCount > 0 ? (
          <section
            aria-labelledby="match-clash-heading"
            className="space-y-3 border-t border-linha pt-6"
          >
            <h2 id="match-clash-heading" className="text-sub font-semibold text-papel">
              {t('clashHeading')}
            </h2>

            {details.clashes.length === 0 ? (
              <p className="max-w-[60ch] text-body text-encarte">{t('clashEmpty')}</p>
            ) : (
              <List aria-label={t('clashListAria')}>
                {details.clashes.map((item) => {
                  const formattedDiff = formatDecimal(item.absDiff);
                  const isSingularDiff = locale === 'en' ? item.absDiff === 1 : item.absDiff < 2;
                  const clashDiffText = isSingularDiff
                    ? t('clashDiffSingular', { diff: formattedDiff })
                    : t('clashDiffPlural', { diff: formattedDiff });

                  return (
                    <ListRow
                      key={item.albumId}
                      href={`/album/${item.albumId}`}
                      leading={
                        <Cover
                          src={item.coverUrl}
                          alt=""
                          size="sm"
                          seed={`${item.artist}-${item.title}`}
                        />
                      }
                      trailing={
                        <div className="flex items-baseline gap-4 text-right">
                          <div>
                            <Score value={item.scoreU} size="sm" tone="mine" />
                            <p className="text-[0.75rem] text-encarte">{t('youLabel')}</p>
                          </div>
                          <div>
                            <Score value={item.scoreV} size="sm" tone="contraponto" />
                            <p className="max-w-[5.5rem] truncate text-[0.75rem] text-encarte">
                              {target.display_name}
                            </p>
                          </div>
                        </div>
                      }
                    >
                      <p className="truncate text-body font-semibold text-papel">{item.title}</p>
                      <p className="truncate text-caption text-encarte">{item.artist}</p>
                      <p className="text-caption tabular-nums text-atrito">{clashDiffText}</p>
                    </ListRow>
                  );
                })}
              </List>
            )}
          </section>
        ) : null}

        {/* Common genres */}
        {details.commonGenres.length > 0 || summary.sGenero !== null ? (
          <section
            aria-labelledby="match-common-genres-heading"
            className="space-y-3 border-t border-linha pt-6"
          >
            <h2 id="match-common-genres-heading" className="text-sub font-semibold text-papel">
              {t('commonGenresHeading')}
            </h2>

            {details.commonGenres.length === 0 ? (
              <p className="max-w-[60ch] text-body text-encarte">{t('commonGenresEmpty')}</p>
            ) : (
              <List aria-label={t('commonGenresListAria')}>
                {details.commonGenres.map((genre) => (
                  <ListRow key={genre.genreId}>
                    <p className="text-body font-semibold text-papel">{genre.name}</p>
                    <p className="text-caption text-encarte">{t('commonGenresItemNote')}</p>
                  </ListRow>
                ))}
              </List>
            )}
          </section>
        ) : null}

        {/* Divergent genres */}
        {details.divergentGenres.length > 0 || summary.sGenero !== null ? (
          <section
            aria-labelledby="match-divergent-genres-heading"
            className="space-y-3 border-t border-linha pt-6"
          >
            <h2 id="match-divergent-genres-heading" className="text-sub font-semibold text-papel">
              {t('divergentGenresHeading')}
            </h2>

            {details.divergentGenres.length === 0 ? (
              <p className="max-w-[60ch] text-body text-encarte">{t('divergentGenresEmpty')}</p>
            ) : (
              <List aria-label={t('divergentGenresListAria')}>
                {details.divergentGenres.map((genre) => {
                  const viewerLikesMore = genre.affinityU > genre.affinityV;
                  return (
                    <ListRow
                      key={genre.genreId}
                      trailing={
                        <span
                          className={[
                            'rounded-pill border px-2.5 py-0.5 text-caption font-semibold',
                            viewerLikesMore
                              ? 'border-agulha/40 text-agulha'
                              : 'border-contraponto/40 text-contraponto',
                          ].join(' ')}
                        >
                          {viewerLikesMore
                            ? t('divergentMoreYou')
                            : t('divergentMoreOther', { name: target.display_name })}
                        </span>
                      }
                    >
                      <p className="text-body font-semibold text-papel">{genre.name}</p>
                      <p className="text-caption text-encarte">
                        {viewerLikesMore
                          ? t('divergentYouRateHigher', { name: target.display_name })
                          : t('divergentOtherRatesHigher', { name: target.display_name })}
                      </p>
                    </ListRow>
                  );
                })}
              </List>
            )}
          </section>
        ) : null}
      </div>
    </TranslationsProvider>
  );
}

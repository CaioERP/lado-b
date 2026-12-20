import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Cover } from '@/components/ui/cover';
import { List, ListRow } from '@/components/ui/list-row';
import { searchDeezerAlbums, searchDeezerArtists, searchDeezerTracks } from '@/lib/catalog/deezer';
import type {
  DeezerAlbumSearchItem,
  DeezerArtistSearchItem,
  DeezerTrackSearchItem,
} from '@/lib/catalog/deezer-types';
import { getViewerMatchesByDeezerIds, isUuid, type ViewerSearchMatch } from '@/lib/data/albums';
import {
  getGroupExistingDeezerIds,
  getGroupMemberOptions,
  getGroupRow,
  type GroupSearchContext,
} from '@/lib/data/groups';
import { getFollowingIdSet } from '@/lib/data/profiles';
import {
  getMembersWhoRatedByDeezerIds,
  getRoundPickContext,
  type RoundPickContext,
} from '@/lib/data/rounds';
import { resolveAlbumYear } from '@/lib/domain/album';
import { formatTrackDuration } from '@/lib/domain/review';
import { formatMembersAlreadyRatedLabel, formatTimeLeftPtBr } from '@/lib/domain/round';
import { formatScore } from '@/lib/domain/score';
import { normalizeSearchQuery, pickSearchArtistMatches } from '@/lib/domain/search';
import { buildSongSearchAlbumHref } from '@/lib/domain/track-match';
import { formatTrackDisplayTitle } from '@/lib/domain/track-rating';
import { getTranslator } from '@/lib/i18n/messages';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getLocale, getTranslations } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';
import { GroupAddAlbumButton } from './group-add-album-button';
import { RoundPickAlbumButton } from './round-pick-album-button';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('search');
  return {
    title: t('metadataTitle'),
  };
}

interface BuscarPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

type SearchTab = 'albuns' | 'musicas' | 'pessoas';

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? '';
  }
  return value ?? '';
}

function normalizeAlbumQuery(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, 80).trim();
}

function buildSearchHref(
  tab: SearchTab,
  query: string,
  groupId?: string | null,
  roundId?: string | null,
): string {
  const params = new URLSearchParams();
  if (tab === 'pessoas') {
    params.set('tipo', 'pessoas');
  } else if (tab === 'musicas') {
    params.set('tipo', 'musicas');
  }
  if (tab === 'albuns' && groupId) {
    params.set('grupo', groupId);
    if (roundId) {
      params.set('rodada', roundId);
    }
  }
  if (query) {
    params.set('q', query);
  }
  const qs = params.toString();
  return qs ? `/buscar?${qs}` : '/buscar';
}

export default async function BuscarPage({ searchParams }: BuscarPageProps) {
  const [session, params, locale] = await Promise.all([
    getSessionIdentity(),
    searchParams,
    getLocale(),
  ]);
  if (!session) {
    redirect('/login?next=/buscar');
  }

  const t = getTranslator(locale, 'search');

  const rawTab = firstParam(params.tipo).trim().toLowerCase();
  const rawGroupId = firstParam(params.grupo).trim();
  const rawRoundId = firstParam(params.rodada).trim();
  const candidateGroupId = isUuid(rawGroupId) ? rawGroupId : null;
  const candidateRoundId = isUuid(rawRoundId) ? rawRoundId : null;
  const activeTab: SearchTab =
    candidateGroupId !== null
      ? 'albuns'
      : rawTab === 'pessoas'
        ? 'pessoas'
        : rawTab === 'musicas'
          ? 'musicas'
          : 'albuns';
  const rawQuery = firstParam(params.q);
  const query =
    activeTab === 'pessoas' ? normalizeSearchQuery(rawQuery) : normalizeAlbumQuery(rawQuery);

  // Artists only surface in a plain search: picking for a round/group is about albums.
  const showArtists = !candidateGroupId && !candidateRoundId;
  let artistMatches: DeezerArtistSearchItem[] = [];
  let albumResults: DeezerAlbumSearchItem[] = [];
  let albumMatches = new Map<number, ViewerSearchMatch>();
  let membersWhoRated = new Map<number, string[]>();
  let albumErrorMessage: string | null = null;
  let groupContext: GroupSearchContext | null = null;
  let roundPickContext: RoundPickContext | null = null;

  let songResults: DeezerTrackSearchItem[] = [];
  let songErrorMessage: string | null = null;

  let peopleResults: {
    id: string;
    username: string;
    display_name: string;
    bio: string | null;
    avatar_url: string | null;
    avatar_color: string;
  }[] = [];
  let followingSet = new Set<string>();
  let peopleError = false;

  if (activeTab === 'albuns') {
    // Wave 1: run Deezer search, group lookup, group member options, and round-pick validation concurrently.
    const [searchRes, groupRow, loadedRoundPickContext, artistSearchRes, groupMemberOptions] =
      await Promise.all([
        query ? searchDeezerAlbums(query, 15) : Promise.resolve(null),
        candidateGroupId ? getGroupRow(session.supabase, candidateGroupId) : Promise.resolve(null),
        candidateGroupId && candidateRoundId
          ? getRoundPickContext(
              session.supabase,
              candidateGroupId,
              candidateRoundId,
              session.user.id,
            )
          : Promise.resolve(null),
        query && showArtists ? searchDeezerArtists(query, 5) : Promise.resolve(null),
        candidateGroupId && !candidateRoundId
          ? getGroupMemberOptions(session.supabase, candidateGroupId, session.user.id)
          : Promise.resolve([]),
      ]);

    roundPickContext = loadedRoundPickContext;

    if (searchRes) {
      if (!searchRes.ok) {
        albumErrorMessage = searchRes.message;
      } else {
        albumResults = searchRes.data;
        if (albumResults.length > 0) {
          const deezerIds = albumResults.map((album) => album.deezerId);
          // Wave 2: viewer's reviews, which search results are already in the group and, when
          // picking a round album, which other members already rated each result.
          const [matches, existingDeezerIds, ratedByMembers] = await Promise.all([
            getViewerMatchesByDeezerIds(session.supabase, session.user.id, deezerIds),
            groupRow
              ? getGroupExistingDeezerIds(session.supabase, groupRow.id, deezerIds)
              : Promise.resolve(new Set<number>()),
            loadedRoundPickContext
              ? getMembersWhoRatedByDeezerIds(
                  session.supabase,
                  loadedRoundPickContext.groupId,
                  session.user.id,
                  deezerIds,
                )
              : Promise.resolve(new Map<number, string[]>()),
          ]);
          albumMatches = matches;
          membersWhoRated = ratedByMembers;
          if (groupRow) {
            groupContext = {
              id: groupRow.id,
              name: groupRow.name,
              existingDeezerIds,
              members: groupMemberOptions,
            };
          }
        }
      }
    }

    // Artist search failures are non-blocking: albums still render.
    if (artistSearchRes?.ok) {
      artistMatches = pickSearchArtistMatches(query, artistSearchRes.data, albumResults);
    }

    if (groupRow && !groupContext) {
      groupContext = {
        id: groupRow.id,
        name: groupRow.name,
        existingDeezerIds: new Set<number>(),
        members: groupMemberOptions,
      };
    }
  } else if (activeTab === 'musicas') {
    if (query) {
      const songRes = await searchDeezerTracks(query, 15);
      if (!songRes.ok) {
        songErrorMessage = songRes.message;
      } else {
        songResults = songRes.data;
      }
    }
  } else if (query) {
    const { data, error } = await session.supabase.rpc('search_profiles', {
      search_query: query,
      max_results: 20,
    });

    if (error) {
      peopleError = true;
    } else if (data) {
      peopleResults = data.filter(
        (person) => person.id !== session.user.id && Boolean(person.username),
      );
      followingSet = await getFollowingIdSet(
        session.supabase,
        session.user.id,
        peopleResults.map((person) => person.id),
      );
    }
  }

  const activeGroupId = groupContext?.id ?? null;
  const activeRoundId = roundPickContext?.roundId ?? null;
  const albumsTabHref = buildSearchHref('albuns', query, activeGroupId, activeRoundId);
  const songsTabHref = buildSearchHref('musicas', query);
  const peopleTabHref = buildSearchHref('pessoas', query);

  return (
    <TranslationsProvider namespaces={['search']}>
      <div className="space-y-6">
        <header className="space-y-2">
          {roundPickContext ? (
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
              <Link
                href={`/grupos/${roundPickContext.groupId}/rodadas/${roundPickContext.roundNumber}`}
                className="inline-flex min-h-11 items-center text-caption text-encarte transition-colors hover:text-papel"
              >
                {t('backToRound', { roundNumber: roundPickContext.roundNumber })}
              </Link>
            </div>
          ) : groupContext ? (
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
              <Link
                href={`/grupos/${groupContext.id}`}
                className="inline-flex min-h-11 items-center text-caption text-encarte transition-colors hover:text-papel"
              >
                {t('backToGroup', { groupName: groupContext.name })}
              </Link>
            </div>
          ) : null}

          <h1 className="display-condensed text-headline text-papel">
            {roundPickContext
              ? t('headingRoundPick', { roundNumber: roundPickContext.roundNumber })
              : groupContext
                ? t('headingGroupAdd', { groupName: groupContext.name })
                : t('headingDefault')}
          </h1>
          <p className="text-body text-encarte">
            {roundPickContext
              ? t('subtitleRoundPick', {
                  groupName: roundPickContext.groupName,
                  time: formatTimeLeftPtBr(roundPickContext.pickerDeadline, undefined, locale),
                })
              : groupContext
                ? t('subtitleGroupAdd')
                : activeTab === 'albuns'
                  ? t('subtitleAlbums')
                  : activeTab === 'musicas'
                    ? t('subtitleSongs')
                    : t('subtitlePeople')}
          </p>
        </header>

        {!groupContext ? (
          <nav
            aria-label={t('tabNavAria')}
            className="flex items-center gap-2 border-b border-linha"
          >
            <Link
              href={albumsTabHref}
              aria-current={activeTab === 'albuns' ? 'page' : undefined}
              className={[
                'inline-flex min-h-11 items-center border-b-2 px-3 text-body font-semibold transition-colors',
                activeTab === 'albuns'
                  ? 'border-agulha text-papel'
                  : 'border-transparent text-encarte hover:text-papel',
              ].join(' ')}
            >
              {t('tabAlbums')}
            </Link>
            <Link
              href={songsTabHref}
              aria-current={activeTab === 'musicas' ? 'page' : undefined}
              className={[
                'inline-flex min-h-11 items-center border-b-2 px-3 text-body font-semibold transition-colors',
                activeTab === 'musicas'
                  ? 'border-agulha text-papel'
                  : 'border-transparent text-encarte hover:text-papel',
              ].join(' ')}
            >
              {t('tabSongs')}
            </Link>
            <Link
              href={peopleTabHref}
              aria-current={activeTab === 'pessoas' ? 'page' : undefined}
              className={[
                'inline-flex min-h-11 items-center border-b-2 px-3 text-body font-semibold transition-colors',
                activeTab === 'pessoas'
                  ? 'border-agulha text-papel'
                  : 'border-transparent text-encarte hover:text-papel',
              ].join(' ')}
            >
              {t('tabPeople')}
            </Link>
          </nav>
        ) : null}

        <form method="get" action="/buscar" role="search" className="flex items-stretch gap-2.5">
          {activeTab === 'pessoas' ? <input type="hidden" name="tipo" value="pessoas" /> : null}
          {activeTab === 'musicas' ? <input type="hidden" name="tipo" value="musicas" /> : null}
          {activeGroupId ? <input type="hidden" name="grupo" value={activeGroupId} /> : null}
          {activeRoundId ? <input type="hidden" name="rodada" value={activeRoundId} /> : null}
          <label htmlFor="search-input" className="sr-only">
            {activeTab === 'albuns'
              ? t('inputLabelAlbums')
              : activeTab === 'musicas'
                ? t('inputLabelSongs')
                : t('inputLabelPeople')}
          </label>
          <input
            id="search-input"
            name="q"
            type="search"
            defaultValue={rawQuery}
            placeholder={
              activeTab === 'albuns'
                ? t('inputPlaceholderAlbums')
                : activeTab === 'musicas'
                  ? t('inputPlaceholderSongs')
                  : t('inputPlaceholderPeople')
            }
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={activeTab === 'pessoas' ? 60 : 80}
            className="min-h-11 min-w-0 flex-1 rounded-control border border-borda-controle bg-capa px-3.5 py-2.5 text-body text-papel placeholder:text-encarte focus:border-agulha"
          />
          <Button type="submit" variant="secondary">
            {t('submitCta')}
          </Button>
        </form>

        {/* Matching artists come first, above the album results. */}
        {activeTab === 'albuns' && artistMatches.length > 0 ? (
          <section className="border-t border-linha pt-2" data-testid="search-artist-results">
            <List aria-label={t('artistResultsAria')}>
              {artistMatches.map((artist) => (
                <ListRow
                  key={artist.id}
                  href={`/artista/${artist.id}`}
                  leading={
                    <Avatar name={artist.name} src={artist.pictureUrl} size="md" decorative />
                  }
                >
                  <p className="truncate text-body font-semibold text-papel">{artist.name}</p>
                  <p className="text-caption text-encarte">{t('artistLabel')}</p>
                </ListRow>
              ))}
            </List>
          </section>
        ) : null}

        {activeTab === 'albuns' ? (
          !query ? (
            <section className="border-t border-linha pt-6">
              <p className="max-w-[55ch] text-body text-encarte">{t('emptyAlbumsPrompt')}</p>
            </section>
          ) : albumErrorMessage ? (
            <section className="space-y-3 border-t border-linha pt-6">
              <p role="alert" className="text-body text-atrito">
                {albumErrorMessage}
              </p>
              <Link
                href={buildSearchHref('albuns', query, activeGroupId, activeRoundId)}
                className="inline-flex min-h-11 items-center text-caption text-papel underline underline-offset-4 hover:text-agulha"
              >
                {t('retryCta')}
              </Link>
            </section>
          ) : albumResults.length === 0 ? (
            <section className="space-y-3 border-t border-linha pt-6">
              <p className="max-w-[55ch] text-body text-encarte">{t('noAlbumsFound', { query })}</p>
              <Link
                href={buildSearchHref('albuns', '', activeGroupId, activeRoundId)}
                className="inline-flex min-h-11 items-center text-caption text-papel underline underline-offset-4 hover:text-agulha"
              >
                {t('clearSearchCta')}
              </Link>
            </section>
          ) : (
            <section className="space-y-2 border-t border-linha pt-4">
              <p className="text-caption tabular-nums text-encarte">
                {t('albumsFoundCount', { count: albumResults.length })}
              </p>

              <List aria-label={t('albumResultsAria')}>
                {albumResults.map((album) => {
                  const match = albumMatches.get(album.deezerId);
                  const displayYear = resolveAlbumYear({
                    originalYear: match?.originalYear,
                    year: album.year,
                  });
                  const href = match?.albumId
                    ? `/album/${match.albumId}`
                    : `/album/deezer/${album.deezerId}`;
                  const alreadyInGroup = Boolean(
                    groupContext?.existingDeezerIds.has(album.deezerId),
                  );
                  const membersRatedLabel = roundPickContext
                    ? formatMembersAlreadyRatedLabel(
                        membersWhoRated.get(album.deezerId) ?? [],
                        locale,
                      )
                    : null;

                  if (groupContext) {
                    return (
                      <li
                        key={album.deezerId}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <Link
                          href={href}
                          className="group flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-control"
                        >
                          <Cover
                            src={album.coverUrl}
                            alt=""
                            size="sm"
                            seed={`${album.artist}-${album.title}`}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-body font-semibold text-papel group-hover:text-agulha">
                              {album.title}
                            </p>
                            <p className="truncate text-caption text-encarte">{album.artist}</p>
                            {displayYear ? (
                              <p className="text-caption tabular-nums text-encarte">
                                {displayYear}
                              </p>
                            ) : null}
                            {match && match.score !== null ? (
                              <p className="mt-0.5 text-caption font-semibold tabular-nums text-agulha">
                                {t('alreadyRated', { score: formatScore(match.score) })}
                              </p>
                            ) : null}
                            {membersRatedLabel ? (
                              <p className="mt-0.5 text-caption text-encarte">
                                {membersRatedLabel}
                              </p>
                            ) : null}
                          </div>
                        </Link>

                        {roundPickContext ? (
                          <RoundPickAlbumButton
                            groupId={roundPickContext.groupId}
                            groupName={roundPickContext.groupName}
                            roundId={roundPickContext.roundId}
                            roundNumber={roundPickContext.roundNumber}
                            deezerId={album.deezerId}
                            albumTitle={album.title}
                            albumArtist={album.artist}
                            membersRatedLabel={membersRatedLabel}
                          />
                        ) : (
                          <GroupAddAlbumButton
                            groupId={groupContext.id}
                            groupName={groupContext.name}
                            deezerId={album.deezerId}
                            albumTitle={album.title}
                            initiallyInGroup={alreadyInGroup}
                            members={groupContext.members}
                          />
                        )}
                      </li>
                    );
                  }

                  return (
                    <ListRow
                      key={album.deezerId}
                      href={href}
                      leading={
                        <Cover
                          src={album.coverUrl}
                          alt=""
                          size="sm"
                          seed={`${album.artist}-${album.title}`}
                        />
                      }
                    >
                      <p className="truncate text-body font-semibold text-papel">{album.title}</p>
                      <p className="truncate text-caption text-encarte">{album.artist}</p>
                      {displayYear ? (
                        <p className="text-caption tabular-nums text-encarte">{displayYear}</p>
                      ) : null}
                      {match && match.score !== null ? (
                        <p className="mt-0.5 text-caption font-semibold tabular-nums text-agulha">
                          {t('alreadyRated', { score: formatScore(match.score) })}
                        </p>
                      ) : null}
                    </ListRow>
                  );
                })}
              </List>
            </section>
          )
        ) : activeTab === 'musicas' ? (
          !query ? (
            <section className="border-t border-linha pt-6">
              <p className="max-w-[55ch] text-body text-encarte">{t('emptySongsPrompt')}</p>
            </section>
          ) : songErrorMessage ? (
            <section className="space-y-3 border-t border-linha pt-6">
              <p role="alert" className="text-body text-atrito">
                {songErrorMessage}
              </p>
              <Link
                href={buildSearchHref('musicas', query)}
                className="inline-flex min-h-11 items-center text-caption text-papel underline underline-offset-4 hover:text-agulha"
              >
                {t('retryCta')}
              </Link>
            </section>
          ) : songResults.length === 0 ? (
            <section className="space-y-3 border-t border-linha pt-6">
              <p className="max-w-[55ch] text-body text-encarte">{t('noSongsFound', { query })}</p>
              <Link
                href="/buscar?tipo=musicas"
                className="inline-flex min-h-11 items-center text-caption text-papel underline underline-offset-4 hover:text-agulha"
              >
                {t('clearSearchCta')}
              </Link>
            </section>
          ) : (
            <section className="space-y-2 border-t border-linha pt-4">
              <p className="text-caption tabular-nums text-encarte">
                {t('songsFoundCount', { count: songResults.length })}
              </p>

              <List aria-label={t('songResultsAria')}>
                {songResults.map((track) => {
                  const durationLabel = formatTrackDuration(track.durationS);
                  return (
                    <ListRow
                      key={track.deezerTrackId}
                      href={buildSongSearchAlbumHref(track)}
                      leading={
                        <Cover
                          src={track.coverUrl}
                          alt=""
                          size="sm"
                          seed={`${track.artist}-${track.albumTitle}`}
                        />
                      }
                      trailing={
                        durationLabel ? (
                          <span className="shrink-0 text-caption tabular-nums text-encarte">
                            {durationLabel}
                          </span>
                        ) : null
                      }
                    >
                      <p className="truncate text-body font-semibold text-papel">
                        {formatTrackDisplayTitle(track.title)}
                      </p>
                      <p className="truncate text-caption text-encarte">
                        {track.artist} · {track.albumTitle}
                      </p>
                    </ListRow>
                  );
                })}
              </List>
            </section>
          )
        ) : !query ? (
          <section className="border-t border-linha pt-6">
            <p className="max-w-[55ch] text-body text-encarte">{t('emptyPeoplePrompt')}</p>
          </section>
        ) : peopleError ? (
          <section className="border-t border-linha pt-6">
            <p role="alert" className="text-body text-atrito">
              {t('peopleError')}
            </p>
          </section>
        ) : peopleResults.length === 0 ? (
          <section className="space-y-3 border-t border-linha pt-6">
            <p className="max-w-[55ch] text-body text-encarte">{t('noPeopleFound', { query })}</p>
            <Link
              href="/buscar?tipo=pessoas"
              className="inline-flex min-h-11 items-center text-caption text-papel underline underline-offset-4 hover:text-agulha"
            >
              {t('clearSearchCta')}
            </Link>
          </section>
        ) : (
          <section className="space-y-2 border-t border-linha pt-4">
            <p className="text-caption tabular-nums text-encarte">
              {t('peopleFoundCount', { count: peopleResults.length })}
            </p>

            <List aria-label={t('peopleResultsAria')}>
              {peopleResults.map((person) => {
                const isFollowing = followingSet.has(person.id);
                return (
                  <ListRow
                    key={person.id}
                    href={`/u/${person.username}`}
                    leading={
                      <Avatar
                        name={person.display_name}
                        src={person.avatar_url}
                        color={person.avatar_color}
                        size="md"
                        decorative
                      />
                    }
                    trailing={
                      isFollowing ? (
                        <span className="rounded-pill border border-linha bg-capa px-2.5 py-1 text-caption text-encarte">
                          {t('followingBadge')}
                        </span>
                      ) : null
                    }
                  >
                    <p className="truncate text-body font-semibold text-papel">
                      {person.display_name}
                    </p>
                    <p className="truncate text-caption text-encarte">@{person.username}</p>
                  </ListRow>
                );
              })}
            </List>
          </section>
        )}
      </div>
    </TranslationsProvider>
  );
}

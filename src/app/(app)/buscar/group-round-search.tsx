import type { SupabaseClient } from '@supabase/supabase-js';
import Link from 'next/link';
import { SearchControls } from '@/components/search/search-controls';
import { SearchPendingProvider } from '@/components/search/search-pending-context';
import { SearchResultsShell } from '@/components/search/search-results-shell';
import { SearchRetryButton } from '@/components/search/search-retry-button';
import { List } from '@/components/ui/list-row';
import { searchDeezerAlbums } from '@/lib/catalog/deezer';
import type { DeezerAlbumSearchItem } from '@/lib/catalog/deezer-types';
import { getViewerMatchesByDeezerIds, type ViewerSearchMatch } from '@/lib/data/albums';
import {
  getGroupExistingDeezerIds,
  getGroupMemberOptions,
  type GroupSearchContext,
} from '@/lib/data/groups';
import { getRoundPickSuggestions } from '@/lib/data/round-suggestions';
import {
  getMembersWhoRatedByDeezerIds,
  getRoundPickContext,
  type RoundPickContext,
} from '@/lib/data/rounds';
import { resolveAlbumYear } from '@/lib/domain/album';
import { formatMembersAlreadyRatedLabel, formatTimeLeftPtBr } from '@/lib/domain/round';
import type { RoundSuggestion } from '@/lib/domain/round-suggestions';
import { buildSearchHref } from '@/lib/domain/search';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';
import { TranslationsProvider } from '@/lib/i18n/provider';
import type { Database } from '@/lib/supabase/database.types';
import { GroupAddAlbumButton } from './group-add-album-button';
import { GroupAlbumRow } from './group-album-row';
import { RoundPickAlbumButton } from './round-pick-album-button';
import { RoundPickSuggestions } from './round-pick-suggestions';

interface GroupRoundSearchViewProps {
  supabase: SupabaseClient<Database>;
  viewerId: string;
  locale: Locale;
  groupRow: { id: string; name: string };
  candidateRoundId: string | null;
  query: string;
}

export async function GroupRoundSearchView({
  supabase,
  viewerId,
  locale,
  groupRow,
  candidateRoundId,
  query,
}: GroupRoundSearchViewProps) {
  const t = getTranslator(locale, 'search');

  const [searchRes, loadedRoundPickContext, groupMemberOptions] = await Promise.all([
    query ? searchDeezerAlbums(query, 15) : Promise.resolve(null),
    candidateRoundId
      ? getRoundPickContext(supabase, groupRow.id, candidateRoundId, viewerId)
      : Promise.resolve(null),
    !candidateRoundId
      ? getGroupMemberOptions(supabase, groupRow.id, viewerId)
      : Promise.resolve([]),
  ]);

  const roundPickContext: RoundPickContext | null = loadedRoundPickContext;
  let albumResults: DeezerAlbumSearchItem[] = [];
  let albumMatches = new Map<number, ViewerSearchMatch>();
  let existingDeezerIds = new Set<number>();
  let membersWhoRated = new Map<number, string[]>();
  let albumErrorMessage: string | null = null;
  let suggestions: { queue: RoundSuggestion[]; indications: RoundSuggestion[] } = {
    queue: [],
    indications: [],
  };

  if (searchRes) {
    if (!searchRes.ok) {
      albumErrorMessage = searchRes.message;
    } else {
      albumResults = searchRes.data;
      if (albumResults.length > 0) {
        const deezerIds = albumResults.map((album) => album.deezerId);
        const [matches, existing, ratedByMembers] = await Promise.all([
          getViewerMatchesByDeezerIds(supabase, viewerId, deezerIds),
          getGroupExistingDeezerIds(supabase, groupRow.id, deezerIds),
          roundPickContext
            ? getMembersWhoRatedByDeezerIds(supabase, roundPickContext.groupId, viewerId, deezerIds)
            : Promise.resolve(new Map<number, string[]>()),
        ]);
        albumMatches = matches;
        existingDeezerIds = existing;
        membersWhoRated = ratedByMembers;
      }
    }
  } else if (!query && roundPickContext) {
    suggestions = await getRoundPickSuggestions(supabase, roundPickContext.groupId, viewerId);
    const suggestedDeezerIds = Array.from(
      new Set([...suggestions.queue, ...suggestions.indications].map((item) => item.deezerId)),
    );
    if (suggestedDeezerIds.length > 0) {
      membersWhoRated = await getMembersWhoRatedByDeezerIds(
        supabase,
        roundPickContext.groupId,
        viewerId,
        suggestedDeezerIds,
      );
    }
  }

  const hasSuggestions = suggestions.queue.length > 0 || suggestions.indications.length > 0;

  const groupContext: GroupSearchContext = {
    id: groupRow.id,
    name: groupRow.name,
    existingDeezerIds,
    members: groupMemberOptions,
  };
  const activeRoundId = roundPickContext?.roundId ?? null;

  const announcement = !query
    ? ''
    : albumErrorMessage
      ? albumErrorMessage
      : albumResults.length > 0
        ? t('albumsFoundCount', { count: albumResults.length })
        : t('liveNothingFound', { query });

  return (
    <TranslationsProvider namespaces={['search']}>
      <SearchPendingProvider>
        <div className="space-y-6">
          <header className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
              {roundPickContext ? (
                <Link
                  href={`/grupos/${roundPickContext.groupId}/rodadas/${roundPickContext.roundNumber}`}
                  className="inline-flex min-h-11 items-center text-caption text-encarte transition-colors hover:text-papel"
                >
                  {t('backToRound', { roundNumber: roundPickContext.roundNumber })}
                </Link>
              ) : (
                <Link
                  href={`/grupos/${groupContext.id}`}
                  className="inline-flex min-h-11 items-center text-caption text-encarte transition-colors hover:text-papel"
                >
                  {t('backToGroup', { groupName: groupContext.name })}
                </Link>
              )}
            </div>

            <h1 className="display-condensed text-headline text-papel">
              {roundPickContext
                ? t('headingRoundPick', { roundNumber: roundPickContext.roundNumber })
                : t('headingGroupAdd', { groupName: groupContext.name })}
            </h1>
            <p className="text-body text-encarte">
              {roundPickContext
                ? t('subtitleRoundPick', {
                    groupName: roundPickContext.groupName,
                    time: formatTimeLeftPtBr(roundPickContext.pickerDeadline, undefined, locale),
                  })
                : t('subtitleGroupAdd')}
            </p>
          </header>

          <SearchControls
            initialQuery={query}
            tab="albuns"
            userId={viewerId}
            groupId={groupContext.id}
            roundId={activeRoundId}
            showFilters={false}
          />

          <SearchResultsShell
            query={query}
            userId={viewerId}
            groupMode={true}
            announcement={announcement}
          >
            {!query ? (
              hasSuggestions && roundPickContext ? (
                <div className="space-y-6">
                  <section className="border-t border-linha pt-6">
                    <p className="max-w-[55ch] text-body text-encarte">{t('emptyAlbumsPrompt')}</p>
                  </section>
                  <RoundPickSuggestions
                    queue={suggestions.queue}
                    indications={suggestions.indications}
                    roundPickContext={roundPickContext}
                    membersWhoRated={membersWhoRated}
                    locale={locale}
                  />
                </div>
              ) : (
                <section className="border-t border-linha pt-6">
                  <p className="max-w-[55ch] text-body text-encarte">{t('emptyAlbumsPrompt')}</p>
                </section>
              )
            ) : albumErrorMessage ? (
              <section className="space-y-3 border-t border-linha pt-6">
                <p role="alert" className="text-body text-atrito">
                  {albumErrorMessage}
                </p>
                <SearchRetryButton />
              </section>
            ) : albumResults.length === 0 ? (
              <section className="space-y-3 border-t border-linha pt-6">
                <p className="max-w-[55ch] text-body text-encarte">
                  {t('noAlbumsFound', { query })}
                </p>
                <Link
                  href={buildSearchHref('albuns', '', groupContext.id, activeRoundId)}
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
                    const alreadyInGroup = groupContext.existingDeezerIds.has(album.deezerId);
                    const membersRatedLabel = roundPickContext
                      ? formatMembersAlreadyRatedLabel(
                          membersWhoRated.get(album.deezerId) ?? [],
                          locale,
                        )
                      : null;

                    return (
                      <GroupAlbumRow
                        key={album.deezerId}
                        albumId={match?.albumId ?? null}
                        deezerId={album.deezerId}
                        title={album.title}
                        artist={album.artist}
                        year={displayYear}
                        coverUrl={album.coverUrl}
                        viewerScore={match?.score ?? null}
                        membersRatedLabel={membersRatedLabel}
                        locale={locale}
                        action={
                          roundPickContext ? (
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
                          )
                        }
                      />
                    );
                  })}
                </List>
              </section>
            )}
          </SearchResultsShell>
        </div>
      </SearchPendingProvider>
    </TranslationsProvider>
  );
}

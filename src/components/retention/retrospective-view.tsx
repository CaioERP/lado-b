import { RetroEmpty } from '@/components/retention/retro-empty';
import { RetroHeader } from '@/components/retention/retro-header';
import { RetroHeroAlbum } from '@/components/retention/retro-hero-album';
import {
  RetroGenresSection,
  RetroMostActiveSection,
  RetroPolemicaSection,
  RetroTopMatchSection,
} from '@/components/retention/retro-rail-sections';
import { RetroRoundsGrid } from '@/components/retention/retro-rounds-grid';
import { RetroSummarySentence } from '@/components/retention/retro-summary-sentence';
import { RetroWall } from '@/components/retention/retro-wall';
import type {
  GroupRetrospectiveData,
  PersonalRetrospectiveData,
  RetroWallItem,
} from '@/lib/data/retention';
import {
  buildRetroHref,
  formatRetroPeriodLabel,
  RETRO_WALL_INITIAL_LIMIT,
  type RetroNeighbors,
  type RetroPeriod,
} from '@/lib/domain/retention';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getLocale } from '@/lib/i18n/server';

type SharedProps = {
  basePath: string;
  period: RetroPeriod;
  refDate: Date;
  emKey: string | null;
  isCurrent: boolean;
  neighbors: RetroNeighbors;
  now?: Date;
};

type RetrospectiveViewProps =
  | (SharedProps & {
      mode: 'personal';
      data: PersonalRetrospectiveData;
      wallItems: readonly RetroWallItem[];
      showAllWall: boolean;
    })
  | (SharedProps & {
      mode: 'group';
      groupId: string;
      groupName: string;
      data: GroupRetrospectiveData;
    });

export async function RetrospectiveView(props: RetrospectiveViewProps) {
  const { mode, basePath, period, refDate, emKey, isCurrent, neighbors, now, data } = props;
  const locale = await getLocale();
  const periodLabel = formatRetroPeriodLabel(period, refDate, locale, { isCurrent, now });

  const bestAlbumId = data.bestAlbum?.albumId ?? null;
  const filteredWall =
    mode === 'personal'
      ? bestAlbumId
        ? props.wallItems.filter((item) => item.albumId !== bestAlbumId)
        : props.wallItems
      : [];
  const hasMoreWall =
    mode === 'personal' && !props.showAllWall && filteredWall.length > RETRO_WALL_INITIAL_LIMIT;
  const visibleWall =
    mode === 'personal' && !props.showAllWall
      ? filteredWall.slice(0, RETRO_WALL_INITIAL_LIMIT)
      : filteredWall;
  const showAllHref = hasMoreWall
    ? buildRetroHref(basePath, {
        period,
        em: isCurrent ? null : emKey,
        todos: true,
      })
    : null;

  return (
    <TranslationsProvider namespaces={['cards']}>
      <div className="space-y-8">
        <RetroHeader
          {...(mode === 'group'
            ? {
                mode: 'group',
                basePath,
                groupId: props.groupId,
                groupName: props.groupName,
              }
            : {
                mode: 'personal',
                basePath,
              })}
          period={period}
          periodLabel={periodLabel}
          emKey={emKey}
          isCurrent={isCurrent}
          neighbors={neighbors}
          showShare={data.reviewCount > 0}
          locale={locale}
        />

        {data.reviewCount === 0 ? (
          <RetroEmpty
            mode={mode}
            basePath={basePath}
            groupId={mode === 'group' ? props.groupId : undefined}
            period={period}
            periodLabel={periodLabel}
            isCurrent={isCurrent}
            locale={locale}
          />
        ) : (
          <>
            <RetroSummarySentence
              mode={mode}
              period={period}
              periodLabel={periodLabel}
              isCurrent={isCurrent}
              reviewCount={data.reviewCount}
              averageScore={data.averageScore}
              locale={locale}
            />

            {data.bestAlbum ? (
              <RetroHeroAlbum
                mode={mode}
                period={period}
                album={data.bestAlbum}
                groupId={mode === 'group' ? props.groupId : undefined}
                locale={locale}
              />
            ) : null}

            {mode === 'personal' ? (
              <>
                <RetroWall
                  period={period}
                  items={visibleWall}
                  showAllHref={showAllHref}
                  locale={locale}
                />

                {data.topMatch || data.topGenres.length > 0 ? (
                  <div className="space-y-8 xl:hidden">
                    {data.topMatch ? (
                      <RetroTopMatchSection
                        topMatch={data.topMatch}
                        locale={locale}
                        headingId="retro-match-heading-main"
                      />
                    ) : null}

                    <RetroGenresSection
                      genres={data.topGenres}
                      locale={locale}
                      headingId="retro-genres-heading-main"
                    />
                  </div>
                ) : null}
              </>
            ) : (
              <>
                {data.polemica ? (
                  <div className="xl:hidden">
                    <RetroPolemicaSection
                      polemica={data.polemica}
                      groupId={props.groupId}
                      locale={locale}
                      headingId="retro-polemica-heading-main"
                    />
                  </div>
                ) : null}

                <RetroRoundsGrid
                  groupId={props.groupId}
                  rounds={data.roundResults}
                  locale={locale}
                />

                {data.mostActiveMember || data.topGenres.length > 0 ? (
                  <div className="space-y-8 xl:hidden">
                    {data.mostActiveMember ? (
                      <RetroMostActiveSection
                        groupId={props.groupId}
                        member={data.mostActiveMember}
                        locale={locale}
                        headingId="retro-active-heading-main"
                      />
                    ) : null}

                    <RetroGenresSection
                      genres={data.topGenres}
                      locale={locale}
                      headingId="retro-genres-heading-main"
                    />
                  </div>
                ) : null}
              </>
            )}
          </>
        )}
      </div>
    </TranslationsProvider>
  );
}

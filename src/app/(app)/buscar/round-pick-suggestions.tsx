import { List } from '@/components/ui/list-row';
import type { RoundPickContext } from '@/lib/data/rounds';
import { formatMembersAlreadyRatedLabel } from '@/lib/domain/round';
import { ROUND_SUGGESTIONS_VISIBLE, type RoundSuggestion } from '@/lib/domain/round-suggestions';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';
import { GroupAlbumRow } from './group-album-row';
import { RoundPickAlbumButton } from './round-pick-album-button';

interface RoundPickSuggestionsProps {
  queue: readonly RoundSuggestion[];
  indications: readonly RoundSuggestion[];
  roundPickContext: RoundPickContext;
  membersWhoRated: ReadonlyMap<number, readonly string[]>;
  locale: Locale;
}

function SuggestionSection({
  heading,
  items,
  roundPickContext,
  membersWhoRated,
  locale,
  t,
}: {
  heading: string;
  items: readonly RoundSuggestion[];
  roundPickContext: RoundPickContext;
  membersWhoRated: ReadonlyMap<number, readonly string[]>;
  locale: Locale;
  t: ReturnType<typeof getTranslator<'search'>>;
}) {
  const visible = items.slice(0, ROUND_SUGGESTIONS_VISIBLE);
  const overflow = items.slice(ROUND_SUGGESTIONS_VISIBLE);

  const renderRow = (item: RoundSuggestion) => {
    const membersRatedLabel = formatMembersAlreadyRatedLabel(
      membersWhoRated.get(item.deezerId) ?? [],
      locale,
    );
    return (
      <GroupAlbumRow
        key={item.albumId}
        albumId={item.albumId}
        deezerId={item.deezerId}
        title={item.title}
        artist={item.artist}
        year={item.year}
        coverUrl={item.coverUrl}
        viewerScore={item.viewerScore}
        membersRatedLabel={membersRatedLabel}
        suggestedBy={item.suggestedBy}
        locale={locale}
        action={
          <RoundPickAlbumButton
            groupId={roundPickContext.groupId}
            groupName={roundPickContext.groupName}
            roundId={roundPickContext.roundId}
            roundNumber={roundPickContext.roundNumber}
            deezerId={item.deezerId}
            albumTitle={item.title}
            albumArtist={item.artist}
            membersRatedLabel={membersRatedLabel}
          />
        }
      />
    );
  };

  return (
    <section className="space-y-2 border-t border-linha pt-4">
      <h2 className="text-sub font-semibold text-papel">{heading}</h2>
      <List aria-label={heading}>{visible.map(renderRow)}</List>
      {overflow.length > 0 ? (
        <details className="group/more">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-caption font-semibold text-encarte transition-colors hover:text-papel [&::-webkit-details-marker]:hidden">
            <span className="group-open/more:hidden">
              {t('suggestionsShowMore', { count: overflow.length })}
            </span>
            <span className="hidden group-open/more:inline">{t('suggestionsShowLess')}</span>
            <span className="sr-only">: {heading}</span>
            <span
              aria-hidden="true"
              className="inline-block transition-transform motion-reduce:transition-none group-open/more:rotate-180"
            >
              ▾
            </span>
          </summary>
          <List aria-label={heading} className="border-t border-linha">
            {overflow.map(renderRow)}
          </List>
        </details>
      ) : null}
    </section>
  );
}

export function RoundPickSuggestions({
  queue,
  indications,
  roundPickContext,
  membersWhoRated,
  locale,
}: RoundPickSuggestionsProps) {
  if (queue.length === 0 && indications.length === 0) {
    return null;
  }

  const t = getTranslator(locale, 'search');
  const sections = [
    { key: 'queue', heading: t('suggestionsQueueHeading'), items: queue },
    { key: 'indications', heading: t('suggestionsIndicationsHeading'), items: indications },
  ].filter((section) => section.items.length > 0);

  return (
    <div data-testid="round-pick-suggestions" className="space-y-6">
      {sections.map((section) => (
        <SuggestionSection
          key={section.key}
          heading={section.heading}
          items={section.items}
          roundPickContext={roundPickContext}
          membersWhoRated={membersWhoRated}
          locale={locale}
          t={t}
        />
      ))}
    </div>
  );
}

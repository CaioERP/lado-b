import Link from 'next/link';
import { Cover } from '@/components/ui/cover';
import { List, ListRow } from '@/components/ui/list-row';
import { Score } from '@/components/ui/score';
import type { MatchAlbumItem } from '@/lib/data/match';
import { formatDecimal } from '@/lib/domain/score';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

function formatClashDiff(absDiff: number, locale: Locale): string {
  const formattedDiff = formatDecimal(absDiff);
  const isSingular = locale === 'en' ? absDiff === 1 : absDiff < 2;
  const t = getTranslator(locale, 'match');
  return isSingular
    ? t('clashDiffHighlightSingular', { diff: formattedDiff })
    : t('clashDiffHighlightPlural', { diff: formattedDiff });
}

interface MatchClashRowsProps {
  clashes: readonly MatchAlbumItem[];
  targetName: string;
  locale: Locale;
  heading: string;
  headingSrOnly?: boolean;
  listAriaLabel: string;
}

export function MatchClashRows({
  clashes,
  targetName,
  locale,
  heading,
  headingSrOnly = false,
  listAriaLabel,
}: MatchClashRowsProps) {
  if (clashes.length === 0) {
    return null;
  }

  const t = getTranslator(locale, 'match');

  return (
    <div className="space-y-2">
      <h3 className={headingSrOnly ? 'sr-only' : 'text-sub font-semibold text-papel'}>{heading}</h3>

      <List aria-label={listAriaLabel}>
        {clashes.map((item) => (
          <ListRow
            key={item.albumId}
            href={`/album/${item.albumId}`}
            leading={
              <Cover src={item.coverUrl} alt="" size="sm" seed={`${item.artist}-${item.title}`} />
            }
            trailing={
              <div className="flex items-baseline gap-3 text-right">
                <span>
                  <span className="sr-only">{t('youLabel')}: </span>
                  <Score value={item.scoreU} size="sm" tone="mine" />
                </span>
                <span>
                  <span className="sr-only">{targetName}: </span>
                  <Score value={item.scoreV} size="sm" tone="contraponto" />
                </span>
              </div>
            }
          >
            <p className="truncate text-body font-semibold text-papel">{item.title}</p>
            <p className="truncate text-caption tabular-nums text-atrito">
              {formatClashDiff(item.absDiff, locale)}
            </p>
          </ListRow>
        ))}
      </List>
    </div>
  );
}

interface MatchHighlightProps {
  kind: 'clash' | 'shared';
  item: MatchAlbumItem;
  otherClashes: readonly MatchAlbumItem[];
  targetName: string;
  locale: Locale;
}

export function MatchHighlight({
  kind,
  item,
  otherClashes,
  targetName,
  locale,
}: MatchHighlightProps) {
  const t = getTranslator(locale, 'match');
  const headingId = kind === 'clash' ? 'match-biggest-clash-heading' : 'match-shared-heading';
  const headingText = kind === 'clash' ? t('biggestClashHeading') : t('sharedFavoriteHeading');
  const visibleClashes = kind === 'clash' ? otherClashes.slice(0, 4) : [];

  return (
    <section aria-labelledby={headingId} className="space-y-4 border-t border-linha pt-6">
      <h2 id={headingId} className="text-sub font-semibold text-papel">
        {headingText}
      </h2>

      <Link
        href={`/album/${item.albumId}`}
        className="group -mx-2 grid grid-cols-[8.5rem_minmax(0,1fr)] items-center gap-4 rounded-control p-2 transition-colors hover:bg-capa/70 sm:grid-cols-[13.5rem_minmax(0,1fr)] sm:gap-6"
      >
        <Cover
          src={item.coverUrl}
          alt=""
          size="full"
          sizes="(min-width: 640px) 216px, 136px"
          seed={`${item.artist}-${item.title}`}
          className="transition-opacity group-hover:opacity-90"
        />

        <div className="min-w-0 space-y-3">
          <div className="min-w-0 space-y-0.5">
            <p className="display-condensed line-clamp-2 text-title text-papel transition-colors group-hover:text-agulha sm:text-headline">
              {item.title}
            </p>
            <p className="truncate text-caption text-encarte sm:text-body">{item.artist}</p>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-5 gap-y-2">
            <div>
              <Score value={item.scoreU} size="md" tone="mine" />
              <p className="text-caption text-encarte">{t('youLabel')}</p>
            </div>
            <div className="min-w-0">
              <Score value={item.scoreV} size="md" tone="contraponto" />
              <p className="max-w-[7rem] truncate text-caption text-encarte">{targetName}</p>
            </div>
          </div>

          {kind === 'clash' ? (
            <p className="text-caption font-semibold tabular-nums text-atrito">
              {formatClashDiff(item.absDiff, locale)}
            </p>
          ) : null}
        </div>
      </Link>

      {visibleClashes.length > 0 ? (
        <div className="border-t border-linha pt-2">
          <MatchClashRows
            clashes={visibleClashes}
            targetName={targetName}
            locale={locale}
            heading={t('otherClashesHeading')}
            headingSrOnly
            listAriaLabel={t('otherClashesListAria')}
          />
        </div>
      ) : null}
    </section>
  );
}

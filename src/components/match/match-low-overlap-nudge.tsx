import Link from 'next/link';
import { Cover } from '@/components/ui/cover';
import { List, ListRow } from '@/components/ui/list-row';
import type { SuggestedCommonAlbum } from '@/lib/data/match';
import { formatScore } from '@/lib/domain/score';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface MatchLowOverlapNudgeProps {
  albums: readonly SuggestedCommonAlbum[];
  targetName: string;
  locale: Locale;
}

export function MatchLowOverlapNudge({ albums, targetName, locale }: MatchLowOverlapNudgeProps) {
  const t = getTranslator(locale, 'match');

  return (
    <section
      aria-labelledby="unlock-match-heading"
      className="space-y-3 border-t border-linha pt-6"
    >
      <h2 id="unlock-match-heading" className="text-sub font-semibold text-papel">
        {t('ratedAlreadyHeading', { name: targetName })}
      </h2>

      {albums.length > 0 ? (
        <List aria-label={t('suggestedListAria', { name: targetName })}>
          {albums.map((album) => (
            <ListRow
              key={album.albumId}
              leading={
                <Cover
                  src={album.coverUrl}
                  alt=""
                  size="sm"
                  seed={`${album.artist}-${album.title}`}
                />
              }
              trailing={
                <Link
                  href={`/album/${album.albumId}`}
                  aria-label={t('rateAlbumAria', { title: album.title })}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-pill border border-borda-controle bg-vinil px-3.5 text-caption font-semibold whitespace-nowrap text-papel transition-colors hover:border-papel hover:bg-capa"
                >
                  {t('rateAlbumCta')}
                </Link>
              }
            >
              <p className="truncate text-body font-semibold text-papel">{album.title}</p>
              <p className="truncate text-caption text-encarte">
                {t('otherRatedPrefix', { name: targetName })}{' '}
                <span className="font-semibold tabular-nums text-contraponto">
                  {formatScore(album.otherScore)}
                </span>
              </p>
            </ListRow>
          ))}
        </List>
      ) : (
        <div className="space-y-4">
          <p className="max-w-[60ch] text-body text-encarte">
            {t('unlockSubtitleEmpty', { name: targetName })}
          </p>
          <Link
            href="/buscar"
            className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90"
          >
            {t('searchAlbumsCta')}
          </Link>
        </div>
      )}
    </section>
  );
}

import Link from 'next/link';
import { Cover } from '@/components/ui/cover';
import { Score } from '@/components/ui/score';
import type { RetroAlbumHighlight } from '@/lib/data/retention';
import type { RetroPeriod } from '@/lib/domain/retention';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface RetroHeroAlbumProps {
  mode: 'personal' | 'group';
  period: RetroPeriod;
  album: RetroAlbumHighlight;
  groupId?: string;
  locale: Locale;
}

function getHeroLabel(
  mode: 'personal' | 'group',
  period: RetroPeriod,
  t: ReturnType<typeof getTranslator<'retrospective'>>,
): string {
  if (mode === 'group') {
    return t('bestAlbumGroup');
  }
  switch (period) {
    case 'semana':
      return t('bestAlbumSemana');
    case 'mes':
      return t('bestAlbumMes');
    case 'ano':
      return t('bestAlbumAno');
    case 'tudo':
      return t('bestAlbumTudo');
  }
}

export function RetroHeroAlbum({ mode, period, album, groupId, locale }: RetroHeroAlbumProps) {
  const t = getTranslator(locale, 'retrospective');
  const label = getHeroLabel(mode, period, t);
  const albumHref =
    mode === 'group' && groupId
      ? `/album/${album.albumId}?grupo=${groupId}`
      : `/album/${album.albumId}`;
  const scoreValue = Math.round(album.score * 10) / 10;
  const scoreTone = mode === 'personal' ? 'mine' : 'other';

  return (
    <section
      aria-labelledby="retro-hero-heading"
      data-testid="retro-hero-album"
      className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] sm:items-center sm:gap-6"
    >
      <Link
        href={albumHref}
        tabIndex={-1}
        aria-hidden="true"
        className="block w-full rounded-cover transition-opacity hover:opacity-90"
      >
        <Cover
          src={album.coverUrl}
          alt=""
          size="full"
          sizes="(min-width: 640px) 288px, calc(100vw - 40px)"
          loading="eager"
          seed={`${album.artist}-${album.title}`}
        />
      </Link>

      <div className="flex min-w-0 items-end justify-between gap-4 sm:block sm:space-y-4">
        <div className="min-w-0 flex-1 space-y-1">
          <h2 id="retro-hero-heading" className="text-caption text-encarte">
            {label}
          </h2>
          <p className="display-condensed text-title text-papel sm:text-headline">
            <Link href={albumHref} className="rounded-control transition-colors hover:text-agulha">
              {album.title}
            </Link>
          </p>
          <p className="truncate text-body text-encarte">
            {album.artist}
            {mode === 'group' && album.ratingCount !== null ? (
              <span className="tabular-nums">
                {' '}
                · {t('ratingCountInline', { count: album.ratingCount })}
              </span>
            ) : null}
          </p>
        </div>

        <div className="shrink-0">
          <Score value={scoreValue} size="lg" tone={scoreTone} />
        </div>
      </div>
    </section>
  );
}

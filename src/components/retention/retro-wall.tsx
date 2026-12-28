import Link from 'next/link';
import { Cover } from '@/components/ui/cover';
import { Score } from '@/components/ui/score';
import type { RetroWallItem } from '@/lib/data/retention';
import type { RetroPeriod } from '@/lib/domain/retention';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface RetroWallProps {
  period: RetroPeriod;
  items: readonly RetroWallItem[];
  showAllHref: string | null;
  locale: Locale;
}

function getWallHeading(
  period: RetroPeriod,
  t: ReturnType<typeof getTranslator<'retrospective'>>,
): string {
  switch (period) {
    case 'semana':
      return t('wallHeadingSemana');
    case 'mes':
      return t('wallHeadingMes');
    case 'ano':
      return t('wallHeadingAno');
    case 'tudo':
      return t('wallHeadingTudo');
  }
}

export function RetroWall({ period, items, showAllHref, locale }: RetroWallProps) {
  if (items.length === 0) {
    return null;
  }

  const t = getTranslator(locale, 'retrospective');
  const heading = getWallHeading(period, t);

  return (
    <section
      aria-labelledby="retro-wall-heading"
      data-testid="retro-wall"
      className="space-y-4 border-t border-linha pt-6"
    >
      <h2 id="retro-wall-heading" className="text-sub font-semibold text-papel">
        {heading}
      </h2>

      <ul
        aria-label={t('wallListAria')}
        className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 sm:gap-x-4"
      >
        {items.map((item) => (
          <li key={item.albumId} className="min-w-0">
            <Link href={`/album/${item.albumId}`} className="group block min-w-0 rounded-control">
              <Cover
                src={item.coverUrl}
                alt=""
                size="full"
                sizes="(min-width: 640px) 160px, calc(33vw - 21px)"
                seed={`${item.artist}-${item.title}`}
                className="transition-opacity group-hover:opacity-90"
              />

              <div className="mt-1.5">
                <Score value={Math.round(item.score * 10) / 10} size="sm" tone="mine" />
              </div>

              <p className="mt-0.5 line-clamp-2 text-caption leading-snug text-papel transition-colors group-hover:text-agulha">
                {item.title}
              </p>
            </Link>
          </li>
        ))}
      </ul>

      {showAllHref ? (
        <div>
          <Link
            href={showAllHref}
            className="inline-flex min-h-11 items-center rounded-control border border-borda-controle bg-capa px-4 py-2 text-caption font-semibold text-papel transition-colors hover:border-papel hover:bg-linha"
          >
            {t('wallShowAll')}
          </Link>
        </div>
      ) : null}
    </section>
  );
}

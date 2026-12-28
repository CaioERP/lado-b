import Link from 'next/link';
import { Cover } from '@/components/ui/cover';
import { Score } from '@/components/ui/score';
import type { MatchAlbumItem } from '@/lib/data/match';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface MatchAgreementsProps {
  agreements: readonly MatchAlbumItem[];
  targetName: string;
  locale: Locale;
}

export function MatchAgreements({ agreements, targetName, locale }: MatchAgreementsProps) {
  const items = agreements.slice(0, 5);
  if (items.length === 0) {
    return null;
  }

  const t = getTranslator(locale, 'match');

  return (
    <section aria-labelledby="match-agree-heading" className="space-y-4 border-t border-linha pt-6">
      <h2 id="match-agree-heading" className="text-sub font-semibold text-papel">
        {t('agreeHeading')}
      </h2>

      <ul
        aria-label={t('agreeListAria')}
        className="grid grid-cols-3 gap-x-3 gap-y-5 md:grid-cols-5 md:gap-x-4"
      >
        {items.map((item) => (
          <li key={item.albumId} className="min-w-0">
            <Link href={`/album/${item.albumId}`} className="group block min-w-0 rounded-control">
              <Cover
                src={item.coverUrl}
                alt=""
                size="full"
                sizes="(min-width: 768px) 125px, calc(33vw - 21px)"
                seed={`${item.artist}-${item.title}`}
                className="transition-opacity group-hover:opacity-90"
              />

              <div className="mt-2 flex flex-wrap items-baseline gap-x-2">
                <span>
                  <span className="sr-only">{t('youLabel')}: </span>
                  <Score value={item.scoreU} size="sm" tone="mine" />
                </span>
                <span>
                  <span className="sr-only">{targetName}: </span>
                  <Score value={item.scoreV} size="sm" tone="contraponto" />
                </span>
              </div>

              <p className="mt-0.5 line-clamp-2 text-caption font-semibold leading-snug text-papel transition-colors group-hover:text-agulha">
                {item.title}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

import Link from 'next/link';
import { Cover } from '@/components/ui/cover';
import { List, ListRow } from '@/components/ui/list-row';
import type { HomeDiscoveryPreview } from '@/lib/data/discovery';
import { formatFriendDiscoveryReason } from '@/lib/domain/discovery';
import { formatScore } from '@/lib/domain/score';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';

interface HomeDiscoverySectionProps {
  preview: HomeDiscoveryPreview;
  needsOnboarding?: boolean;
  /** Lime CTA only when no open round in the right rail already uses the screen's lime slot. */
  primaryCta?: boolean;
}

export async function HomeDiscoverySection({
  preview,
  needsOnboarding = false,
  primaryCta = true,
}: HomeDiscoverySectionProps) {
  const locale = await getLocale();
  const t = getTranslator(locale, 'home');

  if (needsOnboarding) {
    return (
      <section aria-labelledby="home-discovery-heading" className="space-y-3">
        <h2 id="home-discovery-heading" className="text-sub font-semibold text-papel">
          {t('discoverHeading')}
        </h2>
        <div className="space-y-4 border-t border-linha pt-4">
          <p className="max-w-[58ch] text-body text-encarte">{t('discoverOnboardingEmpty')}</p>
          <div>
            <Link
              href="/buscar"
              className={
                primaryCta
                  ? 'inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90 active:bg-agulha/80'
                  : 'inline-flex min-h-11 items-center justify-center rounded-control border border-borda-controle bg-capa px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha'
              }
            >
              {t('discoverOnboardingCta')}
            </Link>
          </div>
        </div>
      </section>
    );
  }

  if (!preview.hasSnapshot || preview.items.length === 0) {
    return (
      <section aria-labelledby="home-discovery-heading" className="space-y-2">
        <h2 id="home-discovery-heading" className="text-sub font-semibold text-papel">
          {t('discoverHeading')}
        </h2>
        <Link
          href="/descobrir"
          className="inline-flex min-h-11 items-center text-caption font-semibold text-encarte underline decoration-linha underline-offset-4 transition-colors hover:text-agulha hover:decoration-agulha"
        >
          {t('discoverNewAlbumsLink')}
        </Link>
      </section>
    );
  }

  return (
    <section aria-labelledby="home-discovery-heading" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="home-discovery-heading" className="text-sub font-semibold text-papel">
          {t('discoverHeading')}
        </h2>
        <Link
          href="/descobrir"
          className="inline-flex min-h-11 items-center text-caption font-semibold text-contraponto transition-colors hover:text-contraponto/80"
        >
          {t('discoverSeeMore')}
        </Link>
      </div>

      <List aria-label={t('discoverHeading')}>
        {preview.items.map((item) => {
          const c = item.candidate;
          return (
            <ListRow
              key={c.deezerAlbumId}
              href={`/album/deezer/${c.deezerAlbumId}`}
              leading={
                <Cover src={c.coverUrl} alt="" size="sm" seed={`${c.artistName}-${c.title}`} />
              }
            >
              <p className="truncate text-body font-semibold text-papel">{c.title}</p>
              <p className="truncate text-caption text-encarte">{c.artistName}</p>
              {c.source === 'graph' ? (
                <p className="mt-0.5 truncate text-caption text-papel/85">
                  {t('discoverReasonPrefix')}{' '}
                  <span className="font-semibold tabular-nums">
                    {formatScore(c.reason.seedScore)}
                  </span>{' '}
                  {t('discoverReasonFor')} <em className="italic">{c.reason.seedAlbumTitle}</em>
                  {c.reason.viaArtistName
                    ? t('discoverReasonVia', { artist: c.reason.viaArtistName })
                    : ''}
                </p>
              ) : (
                <p className="mt-0.5 truncate text-caption font-semibold tabular-nums text-contraponto">
                  {formatFriendDiscoveryReason(c.reason, locale)}
                </p>
              )}
            </ListRow>
          );
        })}
      </List>
    </section>
  );
}

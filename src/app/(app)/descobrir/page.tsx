import type { SupabaseClient } from '@supabase/supabase-js';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import {
  DiscoveryBatchProvider,
  DiscoveryRefreshStatus,
} from '@/components/discovery/discovery-batch-context';
import { DiscoveryBoard } from '@/components/discovery/discovery-board';
import { DiscoveryRefreshButton } from '@/components/discovery/discovery-refresh-button';
import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { loadDiscoveryPageData } from '@/lib/data/discovery';
import {
  DISCOVERY_LEVELS,
  getDiscoveryLevelLabel,
  parseDiscoveryLevel,
  type DiscoveryLevel,
} from '@/lib/domain/discovery';
import { getTranslator } from '@/lib/i18n/messages';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getLocale, getTranslations } from '@/lib/i18n/server';
import type { Database } from '@/lib/supabase/database.types';
import { getSessionIdentity } from '@/lib/supabase/server';
import { filterChipClasses } from '@/lib/ui/filter-chip';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('discover');
  return {
    title: t('metadataTitle'),
  };
}

interface DescobrirPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function buildLevelHref(level: DiscoveryLevel): string {
  return level === 'equilibrado' ? '/descobrir' : `/descobrir?nivel=${level}`;
}

function DiscoveryComputingFallback({ label }: { label: string }) {
  return (
    <SkeletonRegion label={label} className="space-y-6">
      <p role="status" aria-live="polite" className="text-body font-semibold text-papel">
        {label}
      </p>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,16.25rem)_minmax(0,1fr)] md:items-center md:gap-6">
        <Skeleton rounded="cover" className="aspect-square w-full" />
        <div className="space-y-4">
          <div className="space-y-2">
            <Skeleton className="h-7 w-52 max-w-full" />
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-4 w-60 max-w-full" />
          </div>
          <div className="space-y-2.5">
            <Skeleton rounded="control" className="h-11 w-full" />
            <div className="grid grid-cols-2 gap-2.5">
              <Skeleton rounded="control" className="h-11 w-full" />
              <Skeleton rounded="control" className="h-11 w-full" />
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-3 border-t border-linha pt-5">
        <Skeleton className="h-5 w-56 max-w-full" />
        <div className="grid grid-cols-3 gap-x-3 gap-y-5 md:grid-cols-4 md:gap-x-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="space-y-2">
              <Skeleton rounded="cover" className="aspect-square w-full" />
              <Skeleton className="h-3.5 w-4/5" />
              <Skeleton className="h-3 w-3/5" />
            </div>
          ))}
        </div>
      </div>
    </SkeletonRegion>
  );
}

async function DiscoveryResults({
  supabase,
  userId,
  level,
}: {
  supabase: SupabaseClient<Database>;
  userId: string;
  level: DiscoveryLevel;
}) {
  const [data, t] = await Promise.all([
    loadDiscoveryPageData(supabase, userId, level),
    getTranslations('discover'),
  ]);

  if (data.kind === 'insufficient_reviews') {
    return (
      <section className="space-y-4 border-t border-linha pt-6">
        <p className="max-w-[58ch] text-body text-encarte">{t('insufficientReviews')}</p>
        <div>
          <Link
            href="/buscar"
            className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90"
          >
            {t('searchAlbumsCta')}
          </Link>
        </div>
      </section>
    );
  }

  if (data.kind === 'deezer_error') {
    return (
      <section className="space-y-4 border-t border-linha pt-6">
        <p role="alert" className="max-w-[58ch] text-body text-atrito">
          {t('deezerError')}
        </p>
        <div>
          <Link
            href={buildLevelHref(level)}
            className="inline-flex min-h-11 items-center justify-center rounded-control border border-borda-controle bg-capa px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha"
          >
            {t('retryCta')}
          </Link>
        </div>
      </section>
    );
  }

  return (
    <DiscoveryBoard
      items={data.items}
      level={level}
      computedAt={data.computedAt}
      coldMetrics={process.env.NODE_ENV === 'development' ? data.coldMetrics : undefined}
    />
  );
}

export default async function DescobrirPage({ searchParams }: DescobrirPageProps) {
  const [session, query, locale] = await Promise.all([
    getSessionIdentity(),
    searchParams,
    getLocale(),
  ]);
  if (!session) {
    redirect('/login?next=/descobrir');
  }

  const t = getTranslator(locale, 'discover');
  const tShell = getTranslator(locale, 'shell');
  const level = parseDiscoveryLevel(query.nivel);

  return (
    <TranslationsProvider namespaces={['discover']}>
      <DiscoveryBatchProvider>
        <div className="space-y-6">
          <header className="space-y-2">
            <div className="pb-1">
              <Link
                href="/?aba=descobrir"
                className="inline-flex min-h-11 items-center text-caption text-encarte transition-colors hover:text-papel"
              >
                {tShell('backToHome')}
              </Link>
            </div>
            <div className="flex items-center justify-between gap-3">
              <h1 className="display-condensed text-headline text-papel">{t('heading')}</h1>
              <DiscoveryRefreshButton />
            </div>
          </header>

          <nav aria-label={t('levelNavAria')} className="flex flex-wrap gap-2">
            {DISCOVERY_LEVELS.map((itemLevel) => {
              const active = itemLevel === level;
              return (
                <Link
                  key={itemLevel}
                  href={buildLevelHref(itemLevel)}
                  aria-current={active ? 'page' : undefined}
                  className={filterChipClasses(active)}
                >
                  {getDiscoveryLevelLabel(itemLevel, locale)}
                </Link>
              );
            })}
          </nav>

          <DiscoveryRefreshStatus />

          <Suspense
            key={level}
            fallback={<DiscoveryComputingFallback label={t('computingLabel')} />}
          >
            <DiscoveryResults supabase={session.supabase} userId={session.user.id} level={level} />
          </Suspense>
        </div>
      </DiscoveryBatchProvider>
    </TranslationsProvider>
  );
}

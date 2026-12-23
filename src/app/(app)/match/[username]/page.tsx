import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { MatchAgreements } from '@/components/match/match-agreements';
import { MatchGenres } from '@/components/match/match-genres';
import { MatchHeader } from '@/components/match/match-header';
import { MatchClashRows, MatchHighlight } from '@/components/match/match-highlight';
import { MatchLowOverlapNudge } from '@/components/match/match-low-overlap-nudge';
import { MatchSuggestions } from '@/components/match/match-suggestions';
import { getCachedMatchProfile, getMatchPageData } from '@/lib/data/match';
import { getCurrentSession, resolveFallbackDisplayName } from '@/lib/data/profiles';
import { excludeClashes, MATCH_MIN_COMMON_ALBUMS, pickMatchHighlight } from '@/lib/domain/match';
import { getTranslator } from '@/lib/i18n/messages';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getLocale } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

interface MatchPageProps {
  params: Promise<{ username: string }>;
}

export async function generateMetadata({ params }: MatchPageProps): Promise<Metadata> {
  const [{ username }, identity, locale] = await Promise.all([
    params,
    getSessionIdentity(),
    getLocale(),
  ]);
  const t = getTranslator(locale, 'match');

  if (!identity) {
    return { title: t('metadataTitleFallback') };
  }

  const target = await getCachedMatchProfile(identity.supabase, username);
  if (!target || !target.username) {
    return { title: t('metadataNotFoundTitle') };
  }

  return {
    title: t('metadataTitleWithUser', { name: target.display_name, username: target.username }),
  };
}

export default async function MatchPage({ params }: MatchPageProps) {
  const [identity, { username }, locale] = await Promise.all([
    getSessionIdentity(),
    params,
    getLocale(),
  ]);
  if (!identity) {
    redirect('/login');
  }

  // Wave 1: viewer's profile (memoized with layout) and target profile run concurrently.
  const [session, target] = await Promise.all([
    getCurrentSession(),
    getCachedMatchProfile(identity.supabase, username),
  ]);
  if (!session) {
    redirect('/login');
  }

  if (!target || !target.username) {
    notFound();
  }

  if (target.id === session.user.id) {
    redirect(`/u/${target.username}`);
  }

  const data = await getMatchPageData(identity.supabase, session.user.id, username);
  if (!data) {
    notFound();
  }

  const t = getTranslator(locale, 'match');
  const viewer = {
    displayName: resolveFallbackDisplayName(session.user, session.profile),
    avatarUrl: session.profile?.avatar_url?.trim() || null,
    avatarColor: session.profile?.avatar_color?.trim() || null,
  };
  const targetInfo = {
    username: data.target.username,
    displayName: data.target.display_name,
    avatarUrl: data.target.avatar_url,
    avatarColor: data.target.avatar_color,
  };

  const { summary, details, suggestedAlbums } = data;
  const isUnlocked = summary.commonCount >= MATCH_MIN_COMMON_ALBUMS;
  const highlight = isUnlocked
    ? pickMatchHighlight(details.agreements, details.clashes, locale)
    : null;
  const maxClashDiff = isUnlocked ? (details.clashes[0]?.absDiff ?? null) : null;

  return (
    <TranslationsProvider namespaces={['cards', 'trending']}>
      <div className="space-y-8">
        <MatchHeader
          viewer={viewer}
          target={targetInfo}
          summary={summary}
          maxClashDiff={maxClashDiff}
          locale={locale}
        />

        {isUnlocked && highlight ? (
          <>
            {highlight.kind && highlight.item ? (
              <MatchHighlight
                kind={highlight.kind}
                item={highlight.item}
                otherClashes={highlight.clashes}
                targetName={targetInfo.displayName}
                locale={locale}
              />
            ) : null}

            <MatchAgreements
              agreements={highlight.agreements}
              targetName={targetInfo.displayName}
              locale={locale}
            />

            {/* Below xl, suggestions & genres sit in the main column; on xl+ they move to @rail. */}
            <div className="space-y-8 xl:hidden">
              <MatchSuggestions
                albums={suggestedAlbums}
                targetName={targetInfo.displayName}
                locale={locale}
                headingId="match-suggestions-heading-main"
              />
              <MatchGenres
                commonGenres={details.commonGenres}
                divergentGenres={details.divergentGenres}
                targetName={targetInfo.displayName}
                locale={locale}
                headingId="match-genres-heading-main"
              />
            </div>
          </>
        ) : (
          <>
            <MatchLowOverlapNudge
              albums={suggestedAlbums}
              targetName={targetInfo.displayName}
              locale={locale}
            />

            {details.clashes.length > 0 ? (
              <section aria-labelledby="match-clash-heading" className="border-t border-linha pt-6">
                <MatchClashRows
                  clashes={details.clashes}
                  targetName={targetInfo.displayName}
                  locale={locale}
                  heading={t('clashHeading')}
                  listAriaLabel={t('clashListAria')}
                />
              </section>
            ) : null}

            <MatchAgreements
              agreements={excludeClashes(details.agreements, details.clashes)}
              targetName={targetInfo.displayName}
              locale={locale}
            />

            <div className="xl:hidden">
              <MatchGenres
                commonGenres={details.commonGenres}
                divergentGenres={details.divergentGenres}
                targetName={targetInfo.displayName}
                locale={locale}
                headingId="match-genres-heading-main"
              />
            </div>
          </>
        )}
      </div>
    </TranslationsProvider>
  );
}

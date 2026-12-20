import { GenreProfile } from '@/components/profile/genre-profile';
import { NowPlayingCard } from '@/components/profile/now-playing-card';
import { ProfileMatchCard } from '@/components/profile/profile-match-card';
import { ProfileNumbers } from '@/components/profile/profile-numbers';
import { ProfileSectionIndex } from '@/components/profile/profile-section-nav';
import { buildSectionNavItems } from '@/components/profile/section-nav-items';
import type { ProfilePageCore } from '@/lib/data/profile-page';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface ProfileRailProps {
  core: ProfilePageCore;
  locale: Locale;
}

/**
 * Desktop (xl) right rail of a profile: "Nesta página" index, "Ouvindo agora", "Números",
 * match with the viewer and (own profile only) the genre taste. Below xl the same blocks live in
 * the main column.
 */
export async function ProfileRail({ core, locale }: ProfileRailProps) {
  const t = getTranslator(locale, 'profile');
  const { profile, sections } = core;
  const planned = new Set(sections.map((section) => section.key));

  // Numbers and genres live in the rail itself, so the index only lists the main-column sections.
  const indexItems = buildSectionNavItems(sections, (key) => t(key), {
    exclude: ['numeros', 'generos'],
  });

  return (
    <div data-testid="profile-rail" className="space-y-8">
      {indexItems.length > 1 ? (
        <ProfileSectionIndex items={indexItems} heading={t('indexHeading')} />
      ) : null}

      {core.nowPlaying ? (
        <NowPlayingCard nowPlaying={core.nowPlaying} isVisitor={false} locale={locale} />
      ) : null}

      {planned.has('numeros') ? (
        <ProfileNumbers
          stats={core.reviewStats}
          isOwnProfile={core.isOwnProfile}
          ownerLabel={profile.display_name}
          locale={locale}
          headingId="profile-numbers-heading-rail"
          variant="rail"
        />
      ) : null}

      {core.matchSummary ? (
        <ProfileMatchCard
          matchSummary={core.matchSummary}
          username={profile.username}
          locale={locale}
          headingId="profile-match-heading-rail"
        />
      ) : null}

      {planned.has('generos') && core.isOwnProfile ? (
        <GenreProfile
          genres={core.genreProfile}
          ownerLabel={profile.display_name}
          headingId="profile-genres-heading-rail"
        />
      ) : null}
    </div>
  );
}

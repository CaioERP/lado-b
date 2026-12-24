import {
  RetroGenresSection,
  RetroMostActiveSection,
  RetroPolemicaSection,
  RetroTopMatchSection,
} from '@/components/retention/retro-rail-sections';
import type { GroupRetrospectiveData, PersonalRetrospectiveData } from '@/lib/data/retention';
import type { Locale } from '@/lib/i18n/config';

interface PersonalRetroRightRailProps {
  data: PersonalRetrospectiveData;
  locale: Locale;
}

export function PersonalRetroRightRail({ data, locale }: PersonalRetroRightRailProps) {
  if (data.reviewCount === 0 || (!data.topMatch && data.topGenres.length === 0)) {
    return null;
  }

  return (
    <div data-testid="retro-rail-personal" className="space-y-8">
      {data.topMatch ? (
        <RetroTopMatchSection
          topMatch={data.topMatch}
          locale={locale}
          headingId="retro-match-heading-rail"
          compact
        />
      ) : null}

      <RetroGenresSection
        genres={data.topGenres}
        locale={locale}
        headingId="retro-genres-heading-rail"
        compact
      />
    </div>
  );
}

interface GroupRetroRightRailProps {
  groupId: string;
  data: GroupRetrospectiveData;
  locale: Locale;
}

export function GroupRetroRightRail({ groupId, data, locale }: GroupRetroRightRailProps) {
  if (
    data.reviewCount === 0 ||
    (!data.polemica && !data.mostActiveMember && data.topGenres.length === 0)
  ) {
    return null;
  }

  return (
    <div data-testid="retro-rail-group" className="space-y-8">
      {data.polemica ? (
        <RetroPolemicaSection
          polemica={data.polemica}
          groupId={groupId}
          locale={locale}
          headingId="retro-polemica-heading-rail"
          compact
        />
      ) : null}

      {data.mostActiveMember ? (
        <RetroMostActiveSection
          groupId={groupId}
          member={data.mostActiveMember}
          locale={locale}
          headingId="retro-active-heading-rail"
          compact
        />
      ) : null}

      <RetroGenresSection
        genres={data.topGenres}
        locale={locale}
        headingId="retro-genres-heading-rail"
        compact
      />
    </div>
  );
}

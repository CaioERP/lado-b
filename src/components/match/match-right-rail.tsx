import { MatchGenres } from '@/components/match/match-genres';
import { MatchSuggestions } from '@/components/match/match-suggestions';
import type { MatchPageData } from '@/lib/data/match';
import { MATCH_MIN_COMMON_ALBUMS, splitMatchGenres } from '@/lib/domain/match';
import type { Locale } from '@/lib/i18n/config';

interface MatchRightRailProps {
  data: MatchPageData;
  locale: Locale;
}

export function MatchRightRail({ data, locale }: MatchRightRailProps) {
  const { target, summary, details, suggestedAlbums } = data;
  const isUnlocked = summary.commonCount >= MATCH_MIN_COMMON_ALBUMS;
  const visibleSuggestions = isUnlocked ? suggestedAlbums : [];
  const { both, moreYou, moreOther } = splitMatchGenres(
    details.commonGenres,
    details.divergentGenres,
  );
  const hasGenres = both.length > 0 || moreYou.length > 0 || moreOther.length > 0;

  if (visibleSuggestions.length === 0 && !hasGenres) {
    return null;
  }

  return (
    <div data-testid="match-rail" className="space-y-6">
      <MatchSuggestions
        albums={visibleSuggestions}
        targetName={target.display_name}
        locale={locale}
        headingId="match-suggestions-heading-rail"
        compact
      />
      <MatchGenres
        commonGenres={details.commonGenres}
        divergentGenres={details.divergentGenres}
        targetName={target.display_name}
        locale={locale}
        headingId="match-genres-heading-rail"
        compact={visibleSuggestions.length === 0}
      />
    </div>
  );
}

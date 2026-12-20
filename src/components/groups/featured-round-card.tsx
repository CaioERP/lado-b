import Link from 'next/link';
import { GroupScoreBadge } from '@/components/social/group-score-badge';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { Surface } from '@/components/ui/surface';
import type { GroupRoundListItem, RoundProgressMember } from '@/lib/data/rounds';
import { resolveFeaturedRoundView, type FeaturedRoundView } from '@/lib/domain/group-page';
import {
  formatBlindMemberStatus,
  formatRoundClosesLabel,
  formatRoundProgressLabel,
  formatTimeLeftPtBr,
} from '@/lib/domain/round';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';
import { RoundHelpButton } from './round-help-button';

interface FeaturedRoundCardProps {
  groupId: string;
  round: GroupRoundListItem;
  /** Per-member participation (booleans only) for the open round; empty otherwise. */
  progress: RoundProgressMember[];
  viewerId: string;
  viewerHasReviewed: boolean;
  locale: Locale;
}

type GroupsTranslator = ReturnType<typeof getTranslator<'groups'>>;

const PRIMARY_CTA_CLASS =
  'relative z-10 inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90 active:bg-agulha/80';
const NEUTRAL_CTA_CLASS =
  'relative z-10 inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-vinil px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha';

/**
 * Compact round card at the top of the group page. The whole card opens the round (stretched
 * link on the title); the single button and the "?" sit above that link. Blind rounds: only
 * who rated is shown, never a score.
 */
export function FeaturedRoundCard({
  groupId,
  round,
  progress,
  viewerId,
  viewerHasReviewed,
  locale,
}: FeaturedRoundCardProps) {
  const t = getTranslator(locale, 'groups');
  const tHome = getTranslator(locale, 'home');
  const tCommon = getTranslator(locale, 'common');

  const isViewerPicker = round.picker?.id === viewerId;
  const view = resolveFeaturedRoundView({
    state: round.state,
    isViewerPicker,
    viewerHasReviewed,
  });
  const roundHref = `/grupos/${groupId}/rodadas/${round.number}`;
  const pickerName = round.picker?.displayName ?? t('fallbackPicker');
  const headingId = `featured-round-${round.id}`;

  const title = formatStatusTitle(view, round.number, pickerName, t);
  const deadline = formatDeadline(round, locale, t, tCommon('timeLeftNow'));
  const ratedCount = progress.filter((member) => member.hasReviewed).length;

  const ctaHref =
    view.cta === 'rate'
      ? `${roundHref}?avaliar=1`
      : view.cta === 'pick'
        ? `/buscar?grupo=${groupId}&rodada=${round.id}`
        : roundHref;
  const ctaLabel =
    view.cta === 'rate'
      ? t('rateCta')
      : view.cta === 'pick'
        ? t('pickAlbumCta')
        : view.cta === 'view_progress'
          ? t('viewProgressCta')
          : t('viewRevealCta');

  return (
    <Surface
      as="section"
      aria-labelledby={headingId}
      padding="sm"
      data-testid="featured-round-card"
      className="relative space-y-3.5 sm:p-5"
    >
      <div className="flex items-start justify-between gap-2">
        <h2 id={headingId} className="display-condensed pt-2 text-title text-papel">
          <Link
            href={roundHref}
            className="after:absolute after:inset-0 after:rounded-control after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-agulha"
          >
            {title}
          </Link>
        </h2>
        <div className="-mr-2 flex shrink-0 items-center gap-1">
          {deadline ? (
            <span className="pt-0.5 text-caption tabular-nums text-encarte">{deadline}</span>
          ) : null}
          <RoundHelpButton
            label={t('roundHelpAria')}
            title={tHome('roundHowItWorksSummary')}
            body={tHome('roundHowItWorksBody')}
            className="relative z-10"
          />
        </div>
      </div>

      {round.album ? (
        <div className="flex items-center gap-3">
          <Cover
            src={round.album.coverUrl}
            alt=""
            size="sm"
            seed={`${round.album.artist}-${round.album.title}`}
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-body font-semibold text-papel">{round.album.title}</p>
            <p className="truncate text-caption text-encarte">{round.album.artist}</p>
            {round.picker ? (
              <p className="truncate text-caption text-encarte/80">
                {isViewerPicker ? t('pickedByYou') : t('pickedBy', { name: pickerName })}
              </p>
            ) : null}
          </div>
          {round.state === 'closed' && round.groupScore ? (
            <GroupScoreBadge groupScore={round.groupScore} variant="compact" />
          ) : null}
        </div>
      ) : round.picker ? (
        <div className="flex items-center gap-3">
          <Avatar
            name={round.picker.displayName}
            src={round.picker.avatarUrl}
            color={round.picker.avatarColor}
            size="md"
            decorative
          />
          <p className="min-w-0 flex-1 text-caption text-encarte">{t('albumNotPickedYet')}</p>
        </div>
      ) : null}

      {round.state === 'open' && progress.length > 0 ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {/* On desktop the faces sit above the card link so their `title` tooltips show. */}
          <ul
            aria-label={t('roundParticipationAria')}
            className="flex flex-wrap items-center -space-x-1.5 lg:relative lg:z-10"
          >
            {progress.map((member) => {
              const status = formatBlindMemberStatus(
                member.displayName,
                member.hasReviewed,
                locale,
              );
              return (
                <li key={member.userId} title={status} className="relative">
                  <Avatar
                    name={member.displayName}
                    src={member.avatarUrl}
                    color={member.avatarColor}
                    size="sm"
                    decorative
                    className={['ring-2 ring-capa', member.hasReviewed ? '' : 'opacity-40'].join(
                      ' ',
                    )}
                  />
                  {member.hasReviewed ? (
                    <span
                      aria-hidden="true"
                      className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-pill bg-agulha ring-2 ring-capa"
                    />
                  ) : null}
                  <span className="sr-only">{status}</span>
                </li>
              );
            })}
          </ul>
          <p className="text-caption tabular-nums text-encarte">
            <span aria-hidden="true">
              {t('roundProgressShort', { rated: ratedCount, members: progress.length })}
            </span>
            <span className="sr-only">
              {formatRoundProgressLabel(ratedCount, progress.length, locale)}
            </span>
          </p>
        </div>
      ) : null}

      {view.cta ? (
        <div>
          <Link
            href={ctaHref}
            className={view.ctaIsPrimary ? PRIMARY_CTA_CLASS : NEUTRAL_CTA_CLASS}
          >
            {ctaLabel}
          </Link>
        </div>
      ) : null}
    </Surface>
  );
}

function formatStatusTitle(
  view: FeaturedRoundView,
  number: number,
  pickerName: string,
  t: GroupsTranslator,
): string {
  switch (view.status) {
    case 'your_pick':
      return t('roundStatusYourPick', { number });
    case 'other_pick':
      return t('roundStatusOtherPick', { number, name: pickerName });
    case 'your_rating':
      return t('roundStatusYourRating', { number });
    case 'rated':
      return t('roundStatusRated', { number });
    case 'closed':
      return t('roundStatusClosed', { number });
  }
}

function formatDeadline(
  round: GroupRoundListItem,
  locale: Locale,
  t: GroupsTranslator,
  timeLeftNow: string,
): string | null {
  if (round.state === 'awaiting_pick') {
    const timeLeft = formatTimeLeftPtBr(round.pickerDeadline, Date.now(), locale);
    return timeLeft === timeLeftNow
      ? t('pickDeadlineExpired')
      : t('pickDeadline', { time: timeLeft });
  }
  if (round.state === 'open' && round.closesAt) {
    return formatRoundClosesLabel(round.closesAt, undefined, locale);
  }
  return null;
}

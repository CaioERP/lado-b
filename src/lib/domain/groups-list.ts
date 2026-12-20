import type { GroupMemberAvatar } from '@/lib/data/groups';
import type { ViewerActiveRoundActionState } from '@/lib/data/rounds';
import { SAO_PAULO_TIMEZONE } from '@/lib/domain/retention';
import { formatRoundProgressLabel, formatTimeLeftPtBr } from '@/lib/domain/round';
import { DEFAULT_LOCALE, type Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

export interface GroupListGroupInput {
  id: string;
  name: string;
  memberCount: number;
  albumCount: number;
  memberAvatars: readonly GroupMemberAvatar[];
  createdAt: string;
}

export interface GroupListActiveRoundInput {
  roundId: string;
  groupId: string;
  roundNumber: number;
  actionState: ViewerActiveRoundActionState;
  album: {
    id: string;
    title: string;
    artist: string;
    coverUrl: string | null;
  } | null;
  pickerDeadline: string;
  closesAt: string | null;
  ratedCount: number;
  memberCount: number;
}

export interface GroupListAwaitingOtherPickInput {
  roundId: string;
  roundNumber: number;
  pickerName: string | null;
  pickerDeadline: string;
  createdAt: string;
}

export interface GroupListLastRevealedRoundInput {
  roundId: string;
  roundNumber: number;
  albumTitle: string;
  albumArtist: string;
  coverUrl: string | null;
  /** Joint group score formatted string (only when complete on a strictly closed round). */
  groupScoreFormatted: string | null;
  /** Timestamp used for latest-activity sorting. */
  activityAt: string;
}

export interface GroupListExtraContextInput {
  awaitingOtherPick: GroupListAwaitingOtherPickInput | null;
  lastRevealedRound: GroupListLastRevealedRoundInput | null;
  /** Up to 4 non-empty cover URLs from latest group_albums, newest first. */
  mosaicCoverUrls: readonly string[];
  latestIndicationAt: string | null;
}

export interface GroupCoverCandidates {
  activeRoundCoverUrl: string | null;
  lastRevealedCoverUrl: string | null;
  mosaicCoverUrls: string[];
}

export type ResolvedGroupCover =
  | { kind: 'active_round'; url: string; dimmed: false }
  | { kind: 'last_revealed'; url: string; dimmed: true }
  | { kind: 'mosaic'; urls: string[]; dimmed: true }
  | { kind: 'plain'; dimmed: true };

export type ProgressSegmentTone = 'viewer' | 'other' | 'pending';

export interface GroupCardProgressBar {
  ratedCount: number;
  memberCount: number;
  segments: ProgressSegmentTone[];
  ariaLabel: string;
}

export type GroupCardStatus =
  | {
      kind: 'needs_pick';
      roundNumber: number;
      deadlineLabel: string | null;
    }
  | {
      kind: 'needs_rating';
      roundNumber: number;
      albumTitle: string;
    }
  | {
      kind: 'already_rated';
      roundNumber: number;
      ratedCount: number;
      memberCount: number;
    }
  | {
      kind: 'awaiting_other_pick';
      roundNumber: number;
      pickerName: string | null;
    }
  | {
      kind: 'last_revealed';
      albumTitle: string;
      groupScoreFormatted: string | null;
    }
  | {
      kind: 'indications_only';
      albumCount: number;
    }
  | {
      kind: 'no_rounds';
    };

export interface GroupCardAction {
  kind: 'pick' | 'rate';
  href: string;
  /** True only for the first actionable card on the page (at most one lime action per screen). */
  isPrimary: boolean;
}

export interface GroupListCardModel {
  groupId: string;
  name: string;
  href: string;
  memberCount: number;
  memberAvatars: readonly GroupMemberAvatar[];
  coverCandidates: GroupCoverCandidates;
  status: GroupCardStatus;
  progress: GroupCardProgressBar | null;
  action: GroupCardAction | null;
}

export interface BuildGroupListCardsInput {
  groups: readonly GroupListGroupInput[];
  activeRounds: readonly GroupListActiveRoundInput[];
  extraByGroupId: ReadonlyMap<string, GroupListExtraContextInput>;
  nowMs?: number;
  locale?: Locale;
}

const ACTIVE_PRIORITY: Record<ViewerActiveRoundActionState, number> = {
  needs_pick: 0,
  needs_rating: 1,
  already_rated: 2,
};

const MAX_MOSAIC_COVERS = 4;

const saoPauloDayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: SAO_PAULO_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function saoPauloCalendarDayNumber(ms: number): number {
  const parts = saoPauloDayFormatter.formatToParts(new Date(ms));
  let year = 0;
  let month = 1;
  let day = 1;
  for (const part of parts) {
    if (part.type === 'year') {
      year = Number.parseInt(part.value, 10);
    } else if (part.type === 'month') {
      month = Number.parseInt(part.value, 10);
    } else if (part.type === 'day') {
      day = Number.parseInt(part.value, 10);
    }
  }
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

/**
 * Concise deadline phrasing for the `needs_pick` card status line:
 * - under 1 hour: "em 30 min" / "in 30 min"
 * - same calendar day (America/Sao_Paulo): "até hoje" / "by today"
 * - next calendar day: "até amanhã" / "by tomorrow"
 * - further out: "em 3 dias" / "in 3 days"
 * - expired: "prazo encerrado" / "deadline passed"
 */
export function formatPickDeadlineShort(
  pickerDeadlineIso: string,
  nowMs: number = Date.now(),
  locale: Locale = DEFAULT_LOCALE,
): string | null {
  const targetMs = Date.parse(pickerDeadlineIso);
  if (!Number.isFinite(targetMs)) {
    return null;
  }

  const t = getTranslator(locale, 'groups');
  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) {
    return t('listDeadlineExpired');
  }

  if (diffMs < 3_600_000) {
    return t('listDeadlineIn', { time: formatTimeLeftPtBr(pickerDeadlineIso, nowMs, locale) });
  }

  const dayDiff = saoPauloCalendarDayNumber(targetMs) - saoPauloCalendarDayNumber(nowMs);
  if (dayDiff <= 0) {
    return t('listDeadlineToday');
  }
  if (dayDiff === 1) {
    return t('listDeadlineTomorrow');
  }

  return t('listDeadlineIn', { time: formatTimeLeftPtBr(pickerDeadlineIso, nowMs, locale) });
}

function normalizeUrl(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : null;
}

/**
 * Resolves the hero cover for a group card in spec order:
 * 1. Open round album cover (full opacity)
 * 2. Last revealed round album cover (dimmed)
 * 3. 2x2 mosaic of 1..4 distinct latest `group_albums` covers (dimmed)
 * 4. Plain Capa surface without image (dimmed)
 * Any URL present in `failedUrls` is skipped so broken images cascade automatically.
 */
export function resolveGroupCover(
  candidates: GroupCoverCandidates,
  failedUrls: ReadonlySet<string> = new Set(),
): ResolvedGroupCover {
  const activeUrl = normalizeUrl(candidates.activeRoundCoverUrl);
  if (activeUrl && !failedUrls.has(activeUrl)) {
    return { kind: 'active_round', url: activeUrl, dimmed: false };
  }

  const revealedUrl = normalizeUrl(candidates.lastRevealedCoverUrl);
  if (revealedUrl && !failedUrls.has(revealedUrl)) {
    return { kind: 'last_revealed', url: revealedUrl, dimmed: true };
  }

  const mosaicUrls: string[] = [];
  const seen = new Set<string>();
  for (const raw of candidates.mosaicCoverUrls) {
    const url = normalizeUrl(raw);
    if (!url || seen.has(url) || failedUrls.has(url)) {
      continue;
    }
    seen.add(url);
    mosaicUrls.push(url);
    if (mosaicUrls.length >= MAX_MOSAIC_COVERS) {
      break;
    }
  }

  if (mosaicUrls.length > 0) {
    return { kind: 'mosaic', urls: mosaicUrls, dimmed: true };
  }

  return { kind: 'plain', dimmed: true };
}

/**
 * Builds one progress segment per member:
 * viewer first (Agulha) when the viewer already rated, then other rated members (Contraponto),
 * then pending members (Linha).
 */
export function buildProgressSegments(
  ratedCount: number,
  memberCount: number,
  viewerRated: boolean,
): ProgressSegmentTone[] {
  const safeMembers = Math.max(0, Math.trunc(memberCount));
  if (safeMembers === 0) {
    return [];
  }

  const safeRated = Math.max(0, Math.min(safeMembers, Math.trunc(ratedCount)));
  const viewerCount = viewerRated && safeRated > 0 ? 1 : 0;
  const otherCount = Math.max(0, safeRated - viewerCount);
  const pendingCount = Math.max(0, safeMembers - viewerCount - otherCount);

  const segments: ProgressSegmentTone[] = [];
  for (let i = 0; i < viewerCount; i += 1) {
    segments.push('viewer');
  }
  for (let i = 0; i < otherCount; i += 1) {
    segments.push('other');
  }
  for (let i = 0; i < pendingCount; i += 1) {
    segments.push('pending');
  }
  return segments;
}

function parseOptionalTimestamp(iso: string | null | undefined): number | null {
  if (!iso) {
    return null;
  }
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

function compareActiveRoundPriority(
  a: GroupListActiveRoundInput,
  b: GroupListActiveRoundInput,
): number {
  const diff = ACTIVE_PRIORITY[a.actionState] - ACTIVE_PRIORITY[b.actionState];
  if (diff !== 0) {
    return diff;
  }
  const aDeadline = Date.parse(a.closesAt ?? a.pickerDeadline);
  const bDeadline = Date.parse(b.closesAt ?? b.pickerDeadline);
  return (
    (Number.isFinite(aDeadline) ? aDeadline : 0) - (Number.isFinite(bDeadline) ? bDeadline : 0)
  );
}

/**
 * Combines `getViewerGroups`, `getViewerActiveRounds`, and lightweight per-group context
 * into ordered `GroupListCardModel`s ready for `/grupos`.
 */
export function buildGroupListCards(input: BuildGroupListCardsInput): GroupListCardModel[] {
  const nowMs = input.nowMs ?? Date.now();
  const locale = input.locale ?? DEFAULT_LOCALE;

  const activeByGroupId = new Map<string, GroupListActiveRoundInput>();
  for (const round of input.activeRounds) {
    const existing = activeByGroupId.get(round.groupId);
    if (!existing || compareActiveRoundPriority(round, existing) < 0) {
      activeByGroupId.set(round.groupId, round);
    }
  }

  type SortableEntry = {
    card: GroupListCardModel;
    bucket: number;
    deadlineMs: number;
    lastActivityMs: number | null;
    createdAtMs: number;
  };

  const entries: SortableEntry[] = input.groups.map((group) => {
    const activeRound = activeByGroupId.get(group.id) ?? null;
    const extra = input.extraByGroupId.get(group.id) ?? null;

    const mosaicCoverUrls: string[] = [];
    const seenMosaic = new Set<string>();
    for (const raw of extra?.mosaicCoverUrls ?? []) {
      const url = normalizeUrl(raw);
      if (url && !seenMosaic.has(url)) {
        seenMosaic.add(url);
        mosaicCoverUrls.push(url);
        if (mosaicCoverUrls.length >= MAX_MOSAIC_COVERS) {
          break;
        }
      }
    }

    const coverCandidates: GroupCoverCandidates = {
      activeRoundCoverUrl: normalizeUrl(activeRound?.album?.coverUrl),
      lastRevealedCoverUrl: normalizeUrl(extra?.lastRevealedRound?.coverUrl),
      mosaicCoverUrls,
    };

    let status: GroupCardStatus;
    let progress: GroupCardProgressBar | null = null;
    let action: GroupCardAction | null = null;
    let bucket = 3;
    let deadlineMs = 0;

    if (activeRound) {
      bucket = ACTIVE_PRIORITY[activeRound.actionState];
      const parsedDeadline = Date.parse(activeRound.closesAt ?? activeRound.pickerDeadline);
      deadlineMs = Number.isFinite(parsedDeadline) ? parsedDeadline : 0;

      if (activeRound.actionState === 'needs_pick') {
        status = {
          kind: 'needs_pick',
          roundNumber: activeRound.roundNumber,
          deadlineLabel: formatPickDeadlineShort(activeRound.pickerDeadline, nowMs, locale),
        };
        action = {
          kind: 'pick',
          href: `/buscar?grupo=${group.id}&rodada=${activeRound.roundId}`,
          isPrimary: false,
        };
      } else if (activeRound.actionState === 'needs_rating' && activeRound.album) {
        status = {
          kind: 'needs_rating',
          roundNumber: activeRound.roundNumber,
          albumTitle: activeRound.album.title,
        };
        if (activeRound.memberCount > 0) {
          progress = {
            ratedCount: activeRound.ratedCount,
            memberCount: activeRound.memberCount,
            segments: buildProgressSegments(
              activeRound.ratedCount,
              activeRound.memberCount,
              false,
            ),
            ariaLabel: formatRoundProgressLabel(
              activeRound.ratedCount,
              activeRound.memberCount,
              locale,
            ),
          };
        }
        action = {
          kind: 'rate',
          href: `/grupos/${group.id}/rodadas/${activeRound.roundNumber}?avaliar=1`,
          isPrimary: false,
        };
      } else {
        status = {
          kind: 'already_rated',
          roundNumber: activeRound.roundNumber,
          ratedCount: activeRound.ratedCount,
          memberCount: activeRound.memberCount,
        };
        if (activeRound.album && activeRound.memberCount > 0) {
          progress = {
            ratedCount: activeRound.ratedCount,
            memberCount: activeRound.memberCount,
            segments: buildProgressSegments(activeRound.ratedCount, activeRound.memberCount, true),
            ariaLabel: formatRoundProgressLabel(
              activeRound.ratedCount,
              activeRound.memberCount,
              locale,
            ),
          };
        }
      }
    } else if (extra?.awaitingOtherPick) {
      status = {
        kind: 'awaiting_other_pick',
        roundNumber: extra.awaitingOtherPick.roundNumber,
        pickerName: extra.awaitingOtherPick.pickerName?.trim() || null,
      };
    } else if (extra?.lastRevealedRound) {
      status = {
        kind: 'last_revealed',
        albumTitle: extra.lastRevealedRound.albumTitle,
        groupScoreFormatted: extra.lastRevealedRound.groupScoreFormatted,
      };
    } else if (group.albumCount > 0) {
      status = {
        kind: 'indications_only',
        albumCount: group.albumCount,
      };
    } else {
      status = { kind: 'no_rounds' };
    }

    const activityTimestamps = [
      parseOptionalTimestamp(extra?.awaitingOtherPick?.createdAt),
      parseOptionalTimestamp(extra?.lastRevealedRound?.activityAt),
      parseOptionalTimestamp(extra?.latestIndicationAt),
    ].filter((ms): ms is number => ms !== null);

    const lastActivityMs =
      activityTimestamps.length > 0 ? Math.max(...activityTimestamps) : null;
    const createdAtMs = parseOptionalTimestamp(group.createdAt) ?? 0;

    return {
      card: {
        groupId: group.id,
        name: group.name,
        href: `/grupos/${group.id}`,
        memberCount: group.memberCount,
        memberAvatars: group.memberAvatars,
        coverCandidates,
        status,
        progress,
        action,
      },
      bucket,
      deadlineMs,
      lastActivityMs,
      createdAtMs,
    };
  });

  entries.sort((a, b) => {
    if (a.bucket !== b.bucket) {
      return a.bucket - b.bucket;
    }

    if (a.bucket < 3) {
      if (a.deadlineMs !== b.deadlineMs) {
        return a.deadlineMs - b.deadlineMs;
      }
      if (a.createdAtMs !== b.createdAtMs) {
        return b.createdAtMs - a.createdAtMs;
      }
      return a.card.groupId.localeCompare(b.card.groupId);
    }

    const aHasActivity = a.lastActivityMs !== null;
    const bHasActivity = b.lastActivityMs !== null;
    if (aHasActivity !== bHasActivity) {
      return aHasActivity ? -1 : 1;
    }
    if (aHasActivity && bHasActivity && a.lastActivityMs !== b.lastActivityMs) {
      return b.lastActivityMs! - a.lastActivityMs!;
    }
    if (a.createdAtMs !== b.createdAtMs) {
      return b.createdAtMs - a.createdAtMs;
    }
    return a.card.groupId.localeCompare(b.card.groupId);
  });

  let assignedPrimary = false;
  return entries.map(({ card }) => {
    if (!assignedPrimary && card.action) {
      assignedPrimary = true;
      return {
        ...card,
        action: {
          ...card.action,
          isPrimary: true,
        },
      };
    }
    return card;
  });
}

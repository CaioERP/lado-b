import type { ViewerActiveRoundCard } from '@/lib/data/rounds';
import { parseReviewMentions } from '@/lib/domain/mentions';
import { formatTimeLeftPtBr } from '@/lib/domain/round';
import { isPickerDeadlineExpired } from '@/lib/domain/round-status';
import {
  isValidReactionKind,
  type NotificationIconKind,
  type NotificationKind,
  type NotificationPayloadRecord,
  type ReactionKind,
} from '@/lib/domain/social';
import { DEFAULT_LOCALE, intlLocale, type Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

export const NOTIFICATIONS_PAGE_SIZE = 60;
export const TODO_TAG_WINDOW_DAYS = 30;
export const TODO_TAG_MAX_ITEMS = 3;

export const TASK_NOTIFICATION_KINDS = [
  'your_turn_to_pick',
  'pick_deadline_soon',
  'round_closing_soon',
] as const satisfies readonly NotificationKind[];

export type TaskNotificationKind = (typeof TASK_NOTIFICATION_KINDS)[number];

const TASK_NOTIFICATION_KIND_SET = new Set<string>(TASK_NOTIFICATION_KINDS);

export function isTaskNotificationKind(kind: NotificationKind): kind is TaskNotificationKind {
  return TASK_NOTIFICATION_KIND_SET.has(kind);
}

const NOTIFICATIONS_RAIL_PATH_RE = /^\/notificacoes\/?$/i;

export function isNotificationsRailPath(pathname: string | null | undefined): boolean {
  if (!pathname) {
    return false;
  }
  return NOTIFICATIONS_RAIL_PATH_RE.test(pathname);
}

export interface NotificationActorProfile {
  id: string;
  username: string | null;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string | null;
}

export interface NotificationAlbumSummary {
  id: string;
  title: string;
  artist: string;
  coverUrl: string | null;
}

export interface MentionExcerpt {
  before: string;
  highlight: string | null;
  after: string;
}

export interface NotificationCursor {
  createdAt: string;
  id: string;
}

export interface NotificationPayloadMeta {
  actorId: string | null;
  actorUsername: string | null;
  actorDisplayName: string | null;
  albumId: string | null;
  albumTitle: string | null;
  albumArtist: string | null;
  roundId: string | null;
  roundNumber: number | null;
  groupId: string | null;
  groupName: string | null;
  reviewId: string | null;
  isReviewAuthor: boolean;
  reviewAuthorDisplayName: string | null;
  otherActorsCount: number;
  reactionKind: ReactionKind | null;
}

export interface EnrichedNotificationItem {
  id: string;
  kind: NotificationKind;
  text: string;
  href: string;
  iconKind: NotificationIconKind;
  readAt: string | null;
  createdAt: string;
  meta: NotificationPayloadMeta;
  actor: NotificationActorProfile | null;
  secondaryActors: NotificationActorProfile[];
  album: NotificationAlbumSummary | null;
  mentionExcerpt: MentionExcerpt | null;
  viewerFollowsActor: boolean;
}

export type ActivityVisual =
  | {
      kind: 'avatars';
      actors: NotificationActorProfile[];
      fallbackIcon: NotificationIconKind;
    }
  | {
      kind: 'cover';
      coverUrl: string | null;
      seed: string;
    }
  | {
      kind: 'retro';
    };

export interface GroupedActivityItem {
  /** Stable render key for the merged row. */
  key: string;
  /** Primary (most recent) notification ID. */
  id: string;
  /** All underlying notification IDs represented by this row. */
  ids: string[];
  /** Underlying notification IDs that are currently unread. */
  unreadIds: string[];
  unread: boolean;
  kind: NotificationKind;
  text: string;
  subtext: string | null;
  href: string;
  createdAt: string;
  visual: ActivityVisual;
  mentionExcerpt: MentionExcerpt | null;
  followBack: {
    actorId: string;
    actorUsername: string;
    actorName: string;
  } | null;
}

export interface TaggedIndicationInput {
  groupId: string;
  groupName: string;
  albumId: string;
  albumTitle: string;
  albumArtist: string;
  albumCoverUrl: string | null;
  taggedById: string;
  taggedByName: string;
  createdAt: string;
}

export type NotificationTodoItem =
  | {
      id: string;
      kind: 'needs_pick';
      isPrimary: boolean;
      roundId: string;
      groupId: string;
      roundNumber: number;
      text: string;
      rowHref: string;
      ctaHref: string;
      ctaLabel: string;
      coverUrl: string | null;
      coverSeed: string;
    }
  | {
      id: string;
      kind: 'needs_rating';
      isPrimary: boolean;
      roundId: string;
      groupId: string;
      roundNumber: number;
      text: string;
      rowHref: string;
      ctaHref: string;
      ctaLabel: string;
      coverUrl: string | null;
      coverSeed: string;
    }
  | {
      id: string;
      kind: 'indication';
      isPrimary: boolean;
      groupId: string;
      albumId: string;
      albumTitle: string;
      taggedById: string;
      text: string;
      rowHref: string;
      ctaLabel: string;
      coverUrl: string | null;
      coverSeed: string;
    };

function readString(payload: NotificationPayloadRecord, key: string): string | null {
  const value = payload[key];
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  return null;
}

function readPositiveInt(payload: NotificationPayloadRecord, key: string): number | null {
  const value = payload[key];
  if (typeof value === 'number' && Number.isInteger(value) && value >= 1) {
    return value;
  }
  if (typeof value === 'string' && /^\d+$/.test(value)) {
    const parsed = Number.parseInt(value, 10);
    return parsed >= 1 ? parsed : null;
  }
  return null;
}

function readNonNegativeInt(payload: NotificationPayloadRecord, key: string): number {
  const value = payload[key];
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0) {
    return value;
  }
  if (typeof value === 'string' && /^\d+$/.test(value)) {
    return Number.parseInt(value, 10);
  }
  return 0;
}

export function extractNotificationPayloadMeta(rawPayload: unknown): NotificationPayloadMeta {
  const payload: NotificationPayloadRecord =
    typeof rawPayload === 'object' && rawPayload !== null && !Array.isArray(rawPayload)
      ? (rawPayload as NotificationPayloadRecord)
      : {};

  const rawReactionKind = readString(payload, 'reaction_kind');

  return {
    actorId: readString(payload, 'actor_id'),
    actorUsername: readString(payload, 'actor_username'),
    actorDisplayName: readString(payload, 'actor_display_name'),
    albumId: readString(payload, 'album_id'),
    albumTitle: readString(payload, 'album_title'),
    albumArtist: readString(payload, 'album_artist'),
    roundId: readString(payload, 'round_id'),
    roundNumber: readPositiveInt(payload, 'round_number'),
    groupId: readString(payload, 'group_id'),
    groupName: readString(payload, 'group_name'),
    reviewId: readString(payload, 'review_id'),
    isReviewAuthor: payload.is_review_author === true,
    reviewAuthorDisplayName: readString(payload, 'review_author_display_name'),
    otherActorsCount: readNonNegativeInt(payload, 'other_actors_count'),
    reactionKind: rawReactionKind && isValidReactionKind(rawReactionKind) ? rawReactionKind : null,
  };
}

/**
 * Extracts a short (~80 char) blind-safe excerpt around the viewer's @mention in a review body.
 * Strips all mention token markup so raw `@[...](user:...)` or `#[...](album:...)` never leaks.
 */
export function extractMentionExcerpt(
  rawBody: string | null | undefined,
  mentionedUserId: string,
  maxLength = 80,
): MentionExcerpt | null {
  if (!rawBody) {
    return null;
  }

  const targetId = mentionedUserId.trim().toLowerCase();
  const segments = parseReviewMentions(rawBody);
  if (segments.length === 0) {
    return null;
  }

  let plain = '';
  let targetStart = -1;
  let targetEnd = -1;

  for (const segment of segments) {
    if (segment.kind === 'text') {
      const normalized = segment.text.replace(/\s+/g, ' ');
      plain += normalized;
      continue;
    }

    const shown = segment.token.kind === 'user' ? `@${segment.token.label}` : segment.token.label;
    const start = plain.length;
    plain += shown;
    if (
      targetStart === -1 &&
      segment.token.kind === 'user' &&
      segment.token.userId.toLowerCase() === targetId
    ) {
      targetStart = start;
      targetEnd = plain.length;
    }
  }

  const leadingTrim = plain.length - plain.trimStart().length;
  plain = plain.trim();
  if (!plain) {
    return null;
  }

  if (targetStart >= 0) {
    targetStart = Math.max(0, targetStart - leadingTrim);
    targetEnd = Math.max(targetStart, targetEnd - leadingTrim);
  }

  const safeMax = Math.max(24, Math.trunc(maxLength));

  if (targetStart === -1) {
    if (plain.length <= safeMax) {
      return { before: plain, highlight: null, after: '' };
    }
    const cut = snapEndToWordBoundary(plain, safeMax);
    return { before: `${plain.slice(0, cut).trimEnd()}…`, highlight: null, after: '' };
  }

  const highlight = plain.slice(targetStart, targetEnd);
  if (plain.length <= safeMax) {
    return {
      before: plain.slice(0, targetStart),
      highlight,
      after: plain.slice(targetEnd),
    };
  }

  const remainingBudget = Math.max(0, safeMax - highlight.length);
  const desiredBefore = Math.floor(remainingBudget * 0.45);
  const desiredAfter = remainingBudget - desiredBefore;

  let windowStart = Math.max(0, targetStart - desiredBefore);
  let windowEnd = Math.min(plain.length, targetEnd + desiredAfter);

  // Reallocate unused space on one side to the other side.
  const actualBefore = targetStart - windowStart;
  const actualAfter = windowEnd - targetEnd;
  if (actualBefore < desiredBefore) {
    windowEnd = Math.min(plain.length, windowEnd + (desiredBefore - actualBefore));
  }
  if (actualAfter < desiredAfter) {
    windowStart = Math.max(0, windowStart - (desiredAfter - actualAfter));
  }

  if (windowStart > 0) {
    windowStart = snapStartToWordBoundary(plain, windowStart, targetStart);
  }
  if (windowEnd < plain.length) {
    windowEnd = snapEndToWordBoundary(plain, windowEnd, targetEnd);
  }

  const rawBefore = plain.slice(windowStart, targetStart);
  const rawAfter = plain.slice(targetEnd, windowEnd);

  const prefixEllipsis = windowStart > 0 ? '…' : '';
  const suffixEllipsis = windowEnd < plain.length ? '…' : '';

  return {
    before: `${prefixEllipsis}${windowStart > 0 ? rawBefore.trimStart() : rawBefore}`,
    highlight,
    after: `${windowEnd < plain.length ? rawAfter.trimEnd() : rawAfter}${suffixEllipsis}`,
  };
}

function snapStartToWordBoundary(text: string, start: number, hardLimit: number): number {
  if (start <= 0 || text[start - 1] === ' ') {
    return start;
  }
  const nextSpace = text.indexOf(' ', start);
  if (nextSpace !== -1 && nextSpace < hardLimit) {
    return nextSpace + 1;
  }
  return start;
}

function snapEndToWordBoundary(text: string, end: number, hardFloor = 0): number {
  if (end >= text.length || text[end] === ' ') {
    return end;
  }
  const prevSpace = text.lastIndexOf(' ', end);
  if (prevSpace > hardFloor) {
    return prevSpace;
  }
  return end;
}

/**
 * Formats the secondary line for a grouped round ("abriu na seg", "abriu ontem", "opened Mon").
 */
export function formatRoundOpenedSubtext(
  openedAtIso: string,
  now: Date = new Date(),
  locale: Locale = DEFAULT_LOCALE,
): string {
  const t = getTranslator(locale, 'notifications');
  const date = new Date(openedAtIso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((startOfToday.getTime() - startOfDate.getTime()) / 86_400_000);

  if (diffDays <= 0) {
    return t('roundOpenedToday');
  }
  if (diffDays === 1) {
    return t('roundOpenedYesterday');
  }
  if (diffDays < 7) {
    const rawWeekday = new Intl.DateTimeFormat(intlLocale(locale), { weekday: 'short' })
      .format(date)
      .replace(/\.$/, '');
    const dayOfWeek = date.getDay();
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
    if (locale === 'pt-BR') {
      const weekday = rawWeekday.toLowerCase();
      return isWeekend
        ? t('roundOpenedOnWeekdayMasc', { weekday })
        : t('roundOpenedOnWeekdayFem', { weekday });
    }
    return t('roundOpenedOnWeekdayFem', { weekday: rawWeekday });
  }

  const sameYear = date.getFullYear() === now.getFullYear();
  const formattedDate = new Intl.DateTimeFormat(intlLocale(locale), {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  })
    .format(date)
    .replace(/\.$/, '');

  return t('roundOpenedOnDate', { date: formattedDate });
}

function parseMsOrInfinity(iso: string | null | undefined): number {
  if (!iso) {
    return Number.POSITIVE_INFINITY;
  }
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : Number.POSITIVE_INFINITY;
}

/**
 * Builds the "Para fazer" list in strict priority order:
 *   1. needs_pick (earliest picker deadline first)
 *   2. needs_rating (earliest round close first)
 *   3. tagged indications (most recent first, deduplicated by album, max 3)
 * Only the first item in the resulting list receives the primary Agulha (lime) button.
 */
export function buildNotificationTodoItems(input: {
  activeRounds: readonly ViewerActiveRoundCard[];
  taggedIndications: readonly TaggedIndicationInput[];
  groupCoverById?: ReadonlyMap<string, string | null>;
  nowMs?: number;
  locale?: Locale;
}): NotificationTodoItem[] {
  const nowMs = input.nowMs ?? Date.now();
  const locale = input.locale ?? DEFAULT_LOCALE;
  const t = getTranslator(locale, 'notifications');

  const pickRounds = input.activeRounds
    .filter((round) => round.actionState === 'needs_pick')
    .sort((a, b) => parseMsOrInfinity(a.pickerDeadline) - parseMsOrInfinity(b.pickerDeadline));

  const ratingRounds = input.activeRounds
    .filter((round) => round.actionState === 'needs_rating' && round.album !== null)
    .sort((a, b) => parseMsOrInfinity(a.closesAt) - parseMsOrInfinity(b.closesAt));

  const seenIndicationAlbums = new Set<string>();
  const recentIndications = [...input.taggedIndications]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .filter((tag) => {
      if (seenIndicationAlbums.has(tag.albumId)) {
        return false;
      }
      seenIndicationAlbums.add(tag.albumId);
      return true;
    })
    .slice(0, TODO_TAG_MAX_ITEMS);

  const rawItems: NotificationTodoItem[] = [];

  for (const round of pickRounds) {
    const deadlineText = isPickerDeadlineExpired(round.pickerDeadline, nowMs)
      ? t('todoPickDeadlineExpired')
      : t('todoPickDeadlineIn', {
          time: formatTimeLeftPtBr(round.pickerDeadline, nowMs, locale),
        });

    rawItems.push({
      id: `pick:${round.roundId}`,
      kind: 'needs_pick',
      isPrimary: false,
      roundId: round.roundId,
      groupId: round.groupId,
      roundNumber: round.roundNumber,
      text: deadlineText
        ? t('todoPickLine', { group: round.groupName, deadline: deadlineText })
        : t('todoPickLineNoDeadline', { group: round.groupName }),
      rowHref: `/grupos/${round.groupId}/rodadas/${round.roundNumber}`,
      ctaHref: `/buscar?grupo=${round.groupId}&rodada=${round.roundId}`,
      ctaLabel: t('todoPickCta'),
      coverUrl: input.groupCoverById?.get(round.groupId) ?? null,
      coverSeed: round.groupName,
    });
  }

  for (const round of ratingRounds) {
    const album = round.album!;
    const timeLeft = round.closesAt ? formatTimeLeftPtBr(round.closesAt, nowMs, locale) : null;
    const text = timeLeft
      ? t('todoRateLine', { album: album.title, time: timeLeft })
      : t('todoRateLineNoDeadline', { album: album.title });

    rawItems.push({
      id: `rate:${round.roundId}`,
      kind: 'needs_rating',
      isPrimary: false,
      roundId: round.roundId,
      groupId: round.groupId,
      roundNumber: round.roundNumber,
      text,
      rowHref: `/grupos/${round.groupId}/rodadas/${round.roundNumber}`,
      ctaHref: `/grupos/${round.groupId}/rodadas/${round.roundNumber}?avaliar=1`,
      ctaLabel: t('todoRateCta'),
      coverUrl: album.coverUrl,
      coverSeed: `${album.artist}-${album.title}`,
    });
  }

  for (const tag of recentIndications) {
    rawItems.push({
      id: `tag:${tag.groupId}:${tag.albumId}`,
      kind: 'indication',
      isPrimary: false,
      groupId: tag.groupId,
      albumId: tag.albumId,
      albumTitle: tag.albumTitle,
      taggedById: tag.taggedById,
      text: t('todoTagLine', { name: tag.taggedByName, album: tag.albumTitle }),
      rowHref: `/grupos/${tag.groupId}?aba=indicacoes`,
      ctaLabel: t('todoTagCta'),
      coverUrl: tag.albumCoverUrl,
      coverSeed: `${tag.albumArtist}-${tag.albumTitle}`,
    });
  }

  return rawItems.map((item, index) => ({
    ...item,
    isPrimary: index === 0,
  }));
}

function resolveActorProfile(item: EnrichedNotificationItem): NotificationActorProfile | null {
  if (item.actor) {
    return item.actor;
  }
  const fallbackName = item.meta.actorDisplayName;
  if (!fallbackName) {
    return null;
  }
  return {
    id: item.meta.actorId ?? `fallback:${fallbackName}`,
    username: item.meta.actorUsername,
    displayName: fallbackName,
    avatarUrl: null,
    avatarColor: null,
  };
}

function buildRoundMergedItem(
  members: readonly EnrichedNotificationItem[],
  now: Date,
  locale: Locale,
): GroupedActivityItem {
  const newest = members[0]!;
  const ids = members.map((m) => m.id);
  const unreadIds = members.filter((m) => m.readAt === null).map((m) => m.id);
  const revealed = members.find((m) => m.kind === 'round_revealed') ?? null;
  const opened = members.find((m) => m.kind === 'round_opened') ?? null;

  const coverSource =
    members.find((m) => m.album?.coverUrl) ?? members.find((m) => m.album) ?? newest;
  const albumTitle = coverSource.album?.title ?? coverSource.meta.albumTitle;
  const albumArtist = coverSource.album?.artist ?? coverSource.meta.albumArtist;
  const groupName =
    revealed?.meta.groupName ?? opened?.meta.groupName ?? newest.meta.groupName ?? '';
  const roundNumber =
    revealed?.meta.roundNumber ?? opened?.meta.roundNumber ?? newest.meta.roundNumber;

  const visual: ActivityVisual = {
    kind: 'cover',
    coverUrl: coverSource.album?.coverUrl ?? null,
    seed: albumTitle ? `${albumArtist ?? ''}-${albumTitle}` : groupName || newest.id,
  };

  if (members.length === 1 || !revealed || !opened) {
    return {
      key: newest.meta.roundId ? `round:${newest.meta.roundId}` : newest.id,
      id: newest.id,
      ids,
      unreadIds,
      unread: unreadIds.length > 0,
      kind: newest.kind,
      text: newest.text,
      subtext: null,
      href: newest.href,
      createdAt: newest.createdAt,
      visual,
      mentionExcerpt: null,
      followBack: null,
    };
  }

  const tNotif = getTranslator(locale, 'notifications');
  const tPush = getTranslator(locale, 'push');
  const displayGroup = groupName || tPush('fallbackGroupName');

  const text =
    roundNumber !== null
      ? tNotif('roundGroupedRevealedTitle', { number: roundNumber, group: displayGroup })
      : tNotif('roundGroupedRevealedTitleNoNumber', { group: displayGroup });

  const subtext = formatRoundOpenedSubtext(opened.createdAt, now, locale) || null;

  return {
    key: `round:${newest.meta.roundId ?? newest.id}`,
    id: newest.id,
    ids,
    unreadIds,
    unread: unreadIds.length > 0,
    kind: revealed.kind,
    text,
    subtext,
    href: revealed.href,
    createdAt: newest.createdAt,
    visual,
    mentionExcerpt: null,
    followBack: null,
  };
}

function buildCommentMergedItem(
  members: readonly EnrichedNotificationItem[],
  locale: Locale,
): GroupedActivityItem {
  const newest = members[0]!;
  const ids = members.map((m) => m.id);
  const unreadIds = members.filter((m) => m.readAt === null).map((m) => m.id);

  // Deduplicate actors preserving newest-first order.
  const distinctActors: NotificationActorProfile[] = [];
  const seenActorKeys = new Set<string>();
  for (const member of members) {
    const actor = resolveActorProfile(member);
    if (!actor) {
      continue;
    }
    const actorKey = actor.id || actor.displayName.toLowerCase();
    if (seenActorKeys.has(actorKey)) {
      continue;
    }
    seenActorKeys.add(actorKey);
    distinctActors.push(actor);
  }

  const visual: ActivityVisual = {
    kind: 'avatars',
    actors: distinctActors.slice(0, 2),
    fallbackIcon: 'comment',
  };

  if (members.length === 1) {
    return {
      key: newest.meta.reviewId ? `comment:${newest.meta.reviewId}` : newest.id,
      id: newest.id,
      ids,
      unreadIds,
      unread: unreadIds.length > 0,
      kind: 'comment',
      text: newest.text,
      subtext: null,
      href: newest.href,
      createdAt: newest.createdAt,
      visual,
      mentionExcerpt: null,
      followBack: null,
    };
  }

  const tNotif = getTranslator(locale, 'notifications');
  const tPush = getTranslator(locale, 'push');
  const albumTitle = newest.album?.title ?? newest.meta.albumTitle ?? tPush('fallbackAnAlbum');
  const isOwnReview = members.some((m) => m.meta.isReviewAuthor);
  const reviewAuthor =
    members.find((m) => m.meta.reviewAuthorDisplayName)?.meta.reviewAuthorDisplayName ?? null;

  let text: string;
  if (distinctActors.length <= 1) {
    const actorName = distinctActors[0]?.displayName ?? tPush('fallbackSomeone');
    text = isOwnReview
      ? tNotif('commentGroupedSameActorOwn', {
          actor: actorName,
          count: members.length,
          album: albumTitle,
        })
      : reviewAuthor
        ? tNotif('commentGroupedSameActorOtherWithAuthor', {
            actor: actorName,
            count: members.length,
            author: reviewAuthor,
            album: albumTitle,
          })
        : tNotif('commentGroupedSameActorOtherGeneric', {
            actor: actorName,
            count: members.length,
            album: albumTitle,
          });
  } else if (distinctActors.length === 2) {
    const first = distinctActors[0]!.displayName;
    const second = distinctActors[1]!.displayName;
    text = isOwnReview
      ? tNotif('commentGroupedTwoOwn', { first, second, album: albumTitle })
      : reviewAuthor
        ? tNotif('commentGroupedTwoOtherWithAuthor', {
            first,
            second,
            author: reviewAuthor,
            album: albumTitle,
          })
        : tNotif('commentGroupedTwoOtherGeneric', { first, second, album: albumTitle });
  } else {
    const first = distinctActors[0]!.displayName;
    const second = distinctActors[1]!.displayName;
    const othersCount = distinctActors.length - 2;
    text = isOwnReview
      ? tNotif('commentGroupedManyOwn', {
          first,
          second,
          count: othersCount,
          album: albumTitle,
        })
      : reviewAuthor
        ? tNotif('commentGroupedManyOtherWithAuthor', {
            first,
            second,
            count: othersCount,
            author: reviewAuthor,
            album: albumTitle,
          })
        : tNotif('commentGroupedManyOtherGeneric', {
            first,
            second,
            count: othersCount,
            album: albumTitle,
          });
  }

  return {
    key: `comment:${newest.meta.reviewId ?? newest.id}`,
    id: newest.id,
    ids,
    unreadIds,
    unread: unreadIds.length > 0,
    kind: 'comment',
    text,
    subtext: null,
    href: newest.href,
    createdAt: newest.createdAt,
    visual,
    mentionExcerpt: null,
    followBack: null,
  };
}

function buildStandaloneActivityItem(item: EnrichedNotificationItem): GroupedActivityItem {
  const unread = item.readAt === null;

  let visual: ActivityVisual;
  if (item.kind === 'weekly_retro') {
    visual = { kind: 'retro' };
  } else if (item.kind === 'round_opened' || item.kind === 'round_revealed') {
    const seed = item.album?.title ?? item.meta.albumTitle ?? item.meta.groupName ?? item.id;
    visual = {
      kind: 'cover',
      coverUrl: item.album?.coverUrl ?? null,
      seed,
    };
  } else {
    const primaryActor = resolveActorProfile(item);
    const actors: NotificationActorProfile[] = [];
    if (primaryActor) {
      actors.push(primaryActor);
    }
    if (item.kind === 'reaction' && item.meta.otherActorsCount > 0) {
      for (const extra of item.secondaryActors) {
        if (actors.length >= 2) {
          break;
        }
        if (!actors.some((existing) => existing.id === extra.id)) {
          actors.push(extra);
        }
      }
    }
    visual = {
      kind: 'avatars',
      actors,
      fallbackIcon: item.iconKind,
    };
  }

  const actorUsername = item.actor?.username ?? item.meta.actorUsername;
  const actorId = item.actor?.id ?? item.meta.actorId;
  const actorName = item.actor?.displayName ?? item.meta.actorDisplayName ?? '';

  const followBack =
    item.kind === 'new_follower' && !item.viewerFollowsActor && actorId && actorUsername
      ? {
          actorId,
          actorUsername,
          actorName,
        }
      : null;

  return {
    key: item.id,
    id: item.id,
    ids: [item.id],
    unreadIds: unread ? [item.id] : [],
    unread,
    kind: item.kind,
    text: item.text,
    subtext: null,
    href: item.href,
    createdAt: item.createdAt,
    visual,
    mentionExcerpt: item.kind === 'review_mention' ? item.mentionExcerpt : null,
    followBack,
  };
}

export interface GroupActivityOptions {
  /** Album IDs currently shown as indications in "Para fazer" (suppressed from Atividade to avoid duplication). */
  activeTodoTagAlbumIds?: ReadonlySet<string>;
  now?: Date;
  locale?: Locale;
}

/**
 * Pure domain transformation for the Atividade feed:
 * - Filters out task kinds (`your_turn_to_pick`, `pick_deadline_soon`, `round_closing_soon`).
 * - Filters out `group_album_tag` rows whose album is currently active in "Para fazer".
 * - Merges `round_opened` + `round_revealed` sharing the same `round_id` into one row.
 * - Merges `comment` notifications sharing the same `review_id` into one row with joined actors.
 * - Preserves newest-first ordering by each merged group's most recent notification timestamp.
 * - Marks a merged row unread if ANY underlying notification is unread.
 */
export function groupActivityNotifications(
  items: readonly EnrichedNotificationItem[],
  options?: GroupActivityOptions,
): GroupedActivityItem[] {
  const now = options?.now ?? new Date();
  const locale = options?.locale ?? DEFAULT_LOCALE;
  const activeTagAlbumIds = options?.activeTodoTagAlbumIds;

  type Bucket =
    | { kind: 'round'; members: EnrichedNotificationItem[] }
    | { kind: 'comment'; members: EnrichedNotificationItem[] }
    | { kind: 'single'; item: EnrichedNotificationItem };

  const orderedBuckets: Bucket[] = [];
  const roundBuckets = new Map<string, Extract<Bucket, { kind: 'round' }>>();
  const commentBuckets = new Map<string, Extract<Bucket, { kind: 'comment' }>>();

  for (const item of items) {
    if (isTaskNotificationKind(item.kind)) {
      continue;
    }

    if (
      item.kind === 'group_album_tag' &&
      item.meta.albumId &&
      activeTagAlbumIds?.has(item.meta.albumId)
    ) {
      continue;
    }

    if ((item.kind === 'round_opened' || item.kind === 'round_revealed') && item.meta.roundId) {
      const existing = roundBuckets.get(item.meta.roundId);
      if (existing) {
        existing.members.push(item);
      } else {
        const bucket: Extract<Bucket, { kind: 'round' }> = {
          kind: 'round',
          members: [item],
        };
        roundBuckets.set(item.meta.roundId, bucket);
        orderedBuckets.push(bucket);
      }
      continue;
    }

    if (item.kind === 'comment' && item.meta.reviewId) {
      const existing = commentBuckets.get(item.meta.reviewId);
      if (existing) {
        existing.members.push(item);
      } else {
        const bucket: Extract<Bucket, { kind: 'comment' }> = {
          kind: 'comment',
          members: [item],
        };
        commentBuckets.set(item.meta.reviewId, bucket);
        orderedBuckets.push(bucket);
      }
      continue;
    }

    orderedBuckets.push({ kind: 'single', item });
  }

  return orderedBuckets.map((bucket) => {
    switch (bucket.kind) {
      case 'round':
        return buildRoundMergedItem(bucket.members, now, locale);
      case 'comment':
        return buildCommentMergedItem(bucket.members, locale);
      case 'single':
        return buildStandaloneActivityItem(bucket.item);
    }
  });
}

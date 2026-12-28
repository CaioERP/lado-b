import { formatScore } from '@/lib/domain/score';
import { DEFAULT_LOCALE, type Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

export const REACTION_KINDS = [
  'fogo',
  'coracao',
  'risada',
  'concordo',
  'discordo',
  'aplauso',
  'pirei',
  'chorei',
  'duvida',
  'olhos',
  'sono',
  'joia',
] as const;
export type ReactionKind = (typeof REACTION_KINDS)[number];

export interface ReactionDefinition {
  kind: ReactionKind;
  emoji: string;
  label: string;
}

export interface ReactionPerson {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string | null;
}

export interface ReviewReactionSummary {
  kind: ReactionKind;
  count: number;
  reactedByViewer: boolean;
  people: ReactionPerson[];
}

export interface ReviewCommentItem {
  id: string;
  body: string;
  createdAt: string;
  editedAt: string | null;
  author: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
    avatarColor: string;
  };
}

export interface ReviewSocialData {
  reactions: ReviewReactionSummary[];
  comments: ReviewCommentItem[];
  viewer?: ReactionPerson;
}

export interface NotificationListItem {
  id: string;
  kind: NotificationKind;
  text: string;
  href: string;
  iconKind: NotificationIconKind;
  readAt: string | null;
  createdAt: string;
}

export interface PolemicaData {
  albumId: string;
  albumTitle: string;
  albumArtist: string;
  albumYear: number | null;
  albumCoverUrl: string | null;
  ratingCount: number;
  stdDev: number;
  meanScore: number;
  minScore: number;
  maxScore: number;
  spread: number;
  minRater: {
    userId: string;
    username: string;
    displayName: string;
  };
  maxRater: {
    userId: string;
    username: string;
    displayName: string;
  };
}

export const REACTIONS: readonly ReactionDefinition[] = [
  { kind: 'fogo', emoji: '🔥', label: 'Fogo' },
  { kind: 'coracao', emoji: '❤️', label: 'Amei' },
  { kind: 'risada', emoji: '😂', label: 'Risada' },
  { kind: 'concordo', emoji: '🤝', label: 'Concordo' },
  { kind: 'discordo', emoji: '👎', label: 'Discordo' },
  { kind: 'aplauso', emoji: '👏', label: 'Aplausos' },
  { kind: 'pirei', emoji: '🤯', label: 'Pirei' },
  { kind: 'chorei', emoji: '😭', label: 'Chorei' },
  { kind: 'duvida', emoji: '🤔', label: 'Será?' },
  { kind: 'olhos', emoji: '👀', label: 'De olho' },
  { kind: 'sono', emoji: '😴', label: 'Deu sono' },
  { kind: 'joia', emoji: '💎', label: 'Joia rara' },
] as const;

const REACTION_BY_KIND = Object.fromEntries(
  REACTIONS.map((definition) => [definition.kind, definition]),
) as Record<ReactionKind, ReactionDefinition>;

const REACTION_LABEL_KEY_BY_KIND = {
  fogo: 'reactionFogo',
  coracao: 'reactionCoracao',
  risada: 'reactionRisada',
  concordo: 'reactionConcordo',
  discordo: 'reactionDiscordo',
  aplauso: 'reactionAplauso',
  pirei: 'reactionPirei',
  chorei: 'reactionChorei',
  duvida: 'reactionDuvida',
  olhos: 'reactionOlhos',
  sono: 'reactionSono',
  joia: 'reactionJoia',
} as const satisfies Record<ReactionKind, string>;

export function isValidReactionKind(value: string): value is ReactionKind {
  return Object.prototype.hasOwnProperty.call(REACTION_BY_KIND, value);
}

export function getReactionDefinition(kind: ReactionKind): ReactionDefinition {
  return REACTION_BY_KIND[kind];
}

export function getReactionLabel(kind: ReactionKind, locale: Locale = DEFAULT_LOCALE): string {
  const t = getTranslator(locale, 'social');
  return t(REACTION_LABEL_KEY_BY_KIND[kind]);
}

export function emptyReactionSummaries(): ReviewReactionSummary[] {
  return REACTION_KINDS.map((kind) => ({
    kind,
    count: 0,
    reactedByViewer: false,
    people: [],
  }));
}

export function toggleReactionSummary(
  summaries: readonly ReviewReactionSummary[],
  kind: ReactionKind,
  viewer: ReactionPerson,
): ReviewReactionSummary[] {
  return summaries.map((item) => {
    if (item.kind !== kind) {
      return item;
    }

    if (item.reactedByViewer) {
      return {
        ...item,
        reactedByViewer: false,
        count: Math.max(0, item.count - 1),
        people: item.people.filter((person) => person.id !== viewer.id),
      };
    }

    const withoutViewer = item.people.filter((person) => person.id !== viewer.id);
    return {
      ...item,
      reactedByViewer: true,
      count: item.count + 1,
      people: [...withoutViewer, viewer],
    };
  });
}

export function formatReactionPeople(
  people: readonly ReactionPerson[],
  viewerId: string,
  locale: Locale = DEFAULT_LOCALE,
  max = 8,
): string {
  if (people.length === 0) {
    return '';
  }

  const t = getTranslator(locale, 'social');
  const seen = new Set<string>();
  const viewerFirst: ReactionPerson[] = [];
  const others: ReactionPerson[] = [];

  for (const person of people) {
    if (seen.has(person.id)) {
      continue;
    }
    seen.add(person.id);
    if (person.id === viewerId) {
      viewerFirst.push(person);
    } else {
      others.push(person);
    }
  }

  const names = [...viewerFirst, ...others]
    .map((person) =>
      person.id === viewerId
        ? t('reactionViewerSelf')
        : person.displayName.trim() || person.username.trim(),
    )
    .filter((name) => name.length > 0);

  if (names.length === 0) {
    return '';
  }

  if (names.length === 1) {
    return names[0]!;
  }

  const safeMax = Math.max(1, Math.trunc(max));
  if (names.length > safeMax) {
    return t('reactionPeopleMore', {
      list: names.slice(0, safeMax).join(', '),
      count: names.length - safeMax,
    });
  }

  return `${names.slice(0, -1).join(', ')}${t('reactionPeopleConjunction')}${names[names.length - 1]}`;
}

export const COMMENT_BODY_MIN_LENGTH = 1;
export const COMMENT_BODY_MAX_LENGTH = 1000;

export type CommentValidationResult = { ok: true; value: string } | { ok: false; error: string };

export function validateCommentBody(
  raw: string | null | undefined,
  locale: Locale = DEFAULT_LOCALE,
): CommentValidationResult {
  const t = getTranslator(locale, 'social');
  if (typeof raw !== 'string') {
    return { ok: false, error: t('errCommentEmpty') };
  }

  const trimmed = raw.trim();
  if (trimmed.length < COMMENT_BODY_MIN_LENGTH) {
    return { ok: false, error: t('errCommentEmpty') };
  }

  if (trimmed.length > COMMENT_BODY_MAX_LENGTH) {
    return {
      ok: false,
      error: t('errCommentMax', { max: COMMENT_BODY_MAX_LENGTH }),
    };
  }

  return { ok: true, value: trimmed };
}

export function formatCommentCountLabel(count: number, locale: Locale = DEFAULT_LOCALE): string {
  const t = getTranslator(locale, 'social');
  const safe = Math.max(0, Math.trunc(count));
  if (safe === 0) {
    return t('commentCta');
  }
  return t('commentCount', { count: safe });
}

export function formatPolemicaSpread(
  minScore: number,
  maxScore: number,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const t = getTranslator(locale, 'social');
  return t('polemicaSpread', { min: formatScore(minScore), max: formatScore(maxScore) });
}

export const NOTIFICATION_KINDS = [
  'round_opened',
  'your_turn_to_pick',
  'pick_deadline_soon',
  'round_closing_soon',
  'round_revealed',
  'new_follower',
  'reaction',
  'comment',
  'weekly_retro',
  'group_album_tag',
  'review_mention',
] as const;

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export type NotificationIconKind =
  | 'round'
  | 'pick'
  | 'clock'
  | 'reveal'
  | 'follow'
  | 'reaction'
  | 'comment'
  | 'retro'
  | 'tag'
  | 'mention';

export type NotificationPayloadRecord = Record<string, unknown>;

export interface RenderedNotification {
  text: string;
  href: string;
  iconKind: NotificationIconKind;
}

const NOTIFICATION_KIND_SET = new Set<string>(NOTIFICATION_KINDS);

export function isValidNotificationKind(value: string): value is NotificationKind {
  return NOTIFICATION_KIND_SET.has(value);
}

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

function readBoolean(payload: NotificationPayloadRecord, key: string): boolean {
  return payload[key] === true;
}

export function buildReviewConversationAnchor(reviewId: string): string {
  return `conversa-${reviewId}`;
}

function buildReviewGroupHref(
  payload: NotificationPayloadRecord,
  options?: { openConversation?: boolean },
): string {
  const groupId = readString(payload, 'group_id');
  const albumId = readString(payload, 'album_id');
  const reviewId = readString(payload, 'review_id');
  const roundNumber = readPositiveInt(payload, 'round_number');
  const anchor = reviewId
    ? `#${options?.openConversation ? buildReviewConversationAnchor(reviewId) : `review-${reviewId}`}`
    : '';

  if (groupId && roundNumber !== null) {
    return `/grupos/${groupId}/rodadas/${roundNumber}${anchor}`;
  }
  if (albumId && groupId) {
    return `/album/${albumId}?grupo=${groupId}${anchor}`;
  }
  if (groupId) {
    return `/grupos/${groupId}`;
  }
  if (albumId) {
    return `/album/${albumId}`;
  }
  return '/notificacoes';
}

function buildRoundHref(
  payload: NotificationPayloadRecord,
  options?: { openRating?: boolean },
): string {
  const groupId = readString(payload, 'group_id');
  const roundNumber = readPositiveInt(payload, 'round_number');
  if (groupId && roundNumber !== null) {
    const query = options?.openRating ? '?avaliar=1' : '';
    return `/grupos/${groupId}/rodadas/${roundNumber}${query}`;
  }
  if (groupId) {
    return `/grupos/${groupId}`;
  }
  return '/grupos';
}

const ROUND_REMINDER_STAGES = ['mid', '48h', '24h', '3h'] as const;
type RoundReminderStage = (typeof ROUND_REMINDER_STAGES)[number];

/** Rows without a stage (or sent before the stages existed) switch to the hours wording under this. */
const LAST_HOURS_THRESHOLD = 20;

function readReminderStage(payload: NotificationPayloadRecord): RoundReminderStage | null {
  const value = readString(payload, 'reminder_stage');
  return ROUND_REMINDER_STAGES.find((stage) => stage === value) ?? null;
}

/**
 * Friendly "X days left to rate <album> in <group>" copy for round_closing_soon, picked by
 * `reminder_stage` and using the time left until `closes_at`. Returns null when `closes_at` is
 * missing, invalid or already past so callers can fall back to the generic "closes soon" copy.
 */
function buildRoundClosingText(
  payload: NotificationPayloadRecord,
  now: Date,
  locale: Locale,
): string | null {
  const closesAt = readString(payload, 'closes_at');
  if (!closesAt) {
    return null;
  }
  const closesMs = Date.parse(closesAt);
  if (Number.isNaN(closesMs) || closesMs <= now.getTime()) {
    return null;
  }

  const t = getTranslator(locale, 'push');
  const hours = (closesMs - now.getTime()) / (1000 * 60 * 60);
  const days = Math.max(1, Math.round(hours / 24));
  const lastHours = Math.max(1, Math.round(hours));
  const groupName = readString(payload, 'group_name') ?? t('fallbackGroupName');
  const albumTitle = readString(payload, 'album_title') ?? t('fallbackRoundAlbum');
  const stage = readReminderStage(payload);

  if (stage === 'mid') {
    return t('bodyRoundClosingMid', { count: days, albumTitle, groupName });
  }
  if (stage === '3h' || (stage === null && hours < LAST_HOURS_THRESHOLD)) {
    return t('bodyRoundClosingLastHours', { count: lastHours, albumTitle, groupName });
  }
  return t('bodyRoundClosingDays', { count: days, albumTitle, groupName });
}

/**
 * Renders blind-safe notification copy and target URL from a notification
 * kind and its JSON payload in the requested locale (defaults to pt-BR).
 */
export function renderNotification(
  kind: NotificationKind,
  rawPayload: unknown,
  locale: Locale = DEFAULT_LOCALE,
  now: Date = new Date(),
): RenderedNotification {
  const t = getTranslator(locale, 'push');
  const payload: NotificationPayloadRecord =
    typeof rawPayload === 'object' && rawPayload !== null && !Array.isArray(rawPayload)
      ? (rawPayload as NotificationPayloadRecord)
      : {};

  switch (kind) {
    case 'round_opened': {
      const roundNumber = readPositiveInt(payload, 'round_number');
      const groupName = readString(payload, 'group_name') ?? t('fallbackGroupName');
      const albumTitle = readString(payload, 'album_title');
      const roundLabel =
        roundNumber !== null ? t('roundLabelNumber', { number: roundNumber }) : t('roundLabelNew');
      const text = albumTitle
        ? t('bodyRoundOpenedWithAlbum', { roundLabel, groupName, albumTitle })
        : t('bodyRoundOpenedNoAlbum', { roundLabel, groupName });
      return {
        text,
        href: buildRoundHref(payload, { openRating: true }),
        iconKind: 'round',
      };
    }

    case 'your_turn_to_pick': {
      const groupName = readString(payload, 'group_name') ?? t('fallbackGroupName');
      return {
        text: t('bodyYourTurn', { groupName }),
        href: buildRoundHref(payload),
        iconKind: 'pick',
      };
    }

    case 'pick_deadline_soon': {
      const roundNumber = readPositiveInt(payload, 'round_number');
      const groupName = readString(payload, 'group_name') ?? t('fallbackGroupName');
      const roundPart = roundNumber !== null ? t('roundPartOfNumber', { number: roundNumber }) : '';
      return {
        text: t('bodyPickDeadlineSoon', { roundPart, groupName }),
        href: buildRoundHref(payload),
        iconKind: 'clock',
      };
    }

    case 'round_closing_soon': {
      const roundNumber = readPositiveInt(payload, 'round_number');
      const groupName = readString(payload, 'group_name') ?? t('fallbackGroupName');
      const albumTitle = readString(payload, 'album_title');
      const roundLabel =
        roundNumber !== null ? t('roundLabelNumber', { number: roundNumber }) : t('roundLabelThe');
      const text =
        buildRoundClosingText(payload, now, locale) ??
        (albumTitle
          ? t('bodyRoundClosingWithAlbum', { roundLabel, groupName, albumTitle })
          : t('bodyRoundClosingNoAlbum', { roundLabel, groupName }));
      return {
        text,
        href: buildRoundHref(payload, { openRating: true }),
        iconKind: 'clock',
      };
    }

    case 'round_revealed': {
      const roundNumber = readPositiveInt(payload, 'round_number');
      const groupName = readString(payload, 'group_name') ?? t('fallbackGroupName');
      const albumTitle = readString(payload, 'album_title');
      const roundLabel =
        roundNumber !== null
          ? t('roundLabelNumber', { number: roundNumber })
          : t('roundLabelLowerThe');
      const text = albumTitle
        ? t('bodyRoundRevealedWithAlbum', { roundLabel, groupName, albumTitle })
        : t('bodyRoundRevealedNoAlbum', { roundLabel, groupName });
      return {
        text,
        href: buildRoundHref(payload),
        iconKind: 'reveal',
      };
    }

    case 'new_follower': {
      const actorName = readString(payload, 'actor_display_name') ?? t('fallbackSomeone');
      const actorUsername = readString(payload, 'actor_username');
      return {
        text: t('bodyNewFollower', { actorName }),
        href: actorUsername ? `/u/${actorUsername}` : '/perfil',
        iconKind: 'follow',
      };
    }

    case 'reaction': {
      const actorName = readString(payload, 'actor_display_name') ?? t('fallbackSomeone');
      const rawKind = readString(payload, 'reaction_kind');
      const emoji =
        rawKind && isValidReactionKind(rawKind) ? getReactionDefinition(rawKind).emoji : '🔥';
      const otherActorsCount = readNonNegativeInt(payload, 'other_actors_count');
      const albumTitle = readString(payload, 'album_title') ?? t('fallbackAnAlbum');

      const text =
        otherActorsCount > 0
          ? t('bodyReactionMultiple', { count: otherActorsCount, actorName, albumTitle })
          : t('bodyReactionSingle', { actorName, emoji, albumTitle });

      return {
        text,
        href: buildReviewGroupHref(payload),
        iconKind: 'reaction',
      };
    }

    case 'comment': {
      const actorName = readString(payload, 'actor_display_name') ?? t('fallbackSomeone');
      const albumTitle = readString(payload, 'album_title') ?? t('fallbackAnAlbum');
      const isReviewAuthor = readBoolean(payload, 'is_review_author');
      const reviewAuthorName = readString(payload, 'review_author_display_name');

      const text = isReviewAuthor
        ? t('bodyCommentOwnReview', { actorName, albumTitle })
        : reviewAuthorName
          ? t('bodyCommentOtherWithAuthor', { actorName, reviewAuthorName, albumTitle })
          : t('bodyCommentOtherGeneric', { actorName, albumTitle });

      return {
        text,
        href: buildReviewGroupHref(payload, { openConversation: true }),
        iconKind: 'comment',
      };
    }

    case 'weekly_retro': {
      const reviewCount = readPositiveInt(payload, 'review_count');
      const text =
        reviewCount !== null
          ? t('bodyWeeklyRetroCount', { count: reviewCount })
          : t('bodyWeeklyRetroGeneric');

      return {
        text,
        href: '/retrospectiva?periodo=semana',
        iconKind: 'retro',
      };
    }

    case 'group_album_tag': {
      const actorName = readString(payload, 'actor_display_name') ?? t('fallbackSomeone');
      const albumTitle = readString(payload, 'album_title') ?? t('fallbackAnAlbum');
      const groupId = readString(payload, 'group_id');

      return {
        text: t('bodyGroupAlbumTag', { actorName, albumTitle }),
        href: groupId ? `/grupos/${groupId}?aba=indicacoes` : '/grupos',
        iconKind: 'tag',
      };
    }

    case 'review_mention': {
      const actorName = readString(payload, 'actor_display_name') ?? t('fallbackSomeone');
      const albumTitle = readString(payload, 'album_title') ?? t('fallbackAnAlbum');
      const albumId = readString(payload, 'album_id');
      const reviewId = readString(payload, 'review_id');
      const anchor = reviewId ? `#review-${reviewId}` : '';

      return {
        text: t('bodyReviewMention', { actorName, albumTitle }),
        href: albumId ? `/album/${albumId}${anchor}` : '/notificacoes',
        iconKind: 'mention',
      };
    }
  }
}

export type NotificationTimeGroup = 'hoje' | 'esta_semana' | 'antes';

export const NOTIFICATION_TIME_GROUP_LABELS: Record<NotificationTimeGroup, string> = {
  hoje: 'Hoje',
  esta_semana: 'Esta semana',
  antes: 'Antes',
};

const TIME_GROUP_ORDER: readonly NotificationTimeGroup[] = ['hoje', 'esta_semana', 'antes'];

/**
 * Classifies an ISO timestamp into Hoje, Esta semana (past 7 calendar days excluding today),
 * or Antes, relative to `now`.
 */
export function getNotificationTimeGroup(
  createdAtIso: string,
  now: Date = new Date(),
): NotificationTimeGroup {
  const date = new Date(createdAtIso);
  if (Number.isNaN(date.getTime())) {
    return 'antes';
  }

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (date.getTime() >= startOfToday.getTime()) {
    return 'hoje';
  }

  const startOfWeekWindow = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
  if (date.getTime() >= startOfWeekWindow.getTime()) {
    return 'esta_semana';
  }

  return 'antes';
}

export interface NotificationTimeSection<T> {
  key: NotificationTimeGroup;
  label: string;
  items: T[];
}

export function getNotificationTimeGroupLabel(
  group: NotificationTimeGroup,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const t = getTranslator(locale, 'notifications');
  switch (group) {
    case 'hoje':
      return t('timeGroupToday');
    case 'esta_semana':
      return t('timeGroupThisWeek');
    case 'antes':
      return t('timeGroupEarlier');
  }
}

export function groupNotificationsByTime<T extends { createdAt: string }>(
  items: readonly T[],
  now: Date = new Date(),
  locale: Locale = DEFAULT_LOCALE,
): NotificationTimeSection<T>[] {
  const buckets: Record<NotificationTimeGroup, T[]> = {
    hoje: [],
    esta_semana: [],
    antes: [],
  };

  for (const item of items) {
    const group = getNotificationTimeGroup(item.createdAt, now);
    buckets[group].push(item);
  }

  const sections: NotificationTimeSection<T>[] = [];
  for (const key of TIME_GROUP_ORDER) {
    if (buckets[key].length > 0) {
      sections.push({
        key,
        label: getNotificationTimeGroupLabel(key, locale),
        items: buckets[key],
      });
    }
  }

  return sections;
}

/**
 * Picks the rater farthest from the group mean for the compact "Polêmica: {name}" badge.
 * Ties prefer `minRater` (the lowest dissenter).
 */
export function pickPolemicaOutlier(
  polemica: Pick<PolemicaData, 'meanScore' | 'minScore' | 'maxScore' | 'minRater' | 'maxRater'>,
): PolemicaData['minRater'] {
  const minDistance = Math.abs(polemica.meanScore - polemica.minScore);
  const maxDistance = Math.abs(polemica.maxScore - polemica.meanScore);
  return maxDistance > minDistance + 1e-9 ? polemica.maxRater : polemica.minRater;
}

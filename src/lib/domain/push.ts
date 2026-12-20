import {
  isValidNotificationKind,
  renderNotification,
  type NotificationKind,
  type NotificationPayloadRecord,
} from '@/lib/domain/social';
import { DEFAULT_LOCALE, type Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

export const MAX_PUSH_SUBSCRIPTIONS_PER_USER = 10;
export const PUSH_TTL_SECONDS = 86_400; // 24 hours
export const TEST_PUSH_COOLDOWN_MS = 30_000;

export const PUSH_ENDPOINT_MIN_LENGTH = 12;
export const PUSH_ENDPOINT_MAX_LENGTH = 2048;
export const PUSH_P256DH_MIN_LENGTH = 20;
export const PUSH_P256DH_MAX_LENGTH = 512;
export const PUSH_AUTH_MIN_LENGTH = 10;
export const PUSH_AUTH_MAX_LENGTH = 256;
export const PUSH_USER_AGENT_MAX_LENGTH = 512;

export type PushUrgency = 'high' | 'normal';

export interface PushMessage {
  title: string;
  body: string;
  url: string;
  tag: string;
}

export type PushPreferenceGroupId = 'rodadas' | 'social' | 'resumo';

export interface PushKindOption {
  kind: NotificationKind;
  group: PushPreferenceGroupId;
  label: string;
  description: string;
}

export interface PushKindGroup {
  id: PushPreferenceGroupId;
  title: string;
  options: readonly PushKindOption[];
}

export function getPushKindOptions(locale: Locale = DEFAULT_LOCALE): readonly PushKindOption[] {
  const t = getTranslator(locale, 'push');
  return [
    {
      kind: 'round_opened',
      group: 'rodadas',
      label: t('optRoundOpenedLabel'),
      description: t('optRoundOpenedDesc'),
    },
    {
      kind: 'your_turn_to_pick',
      group: 'rodadas',
      label: t('optYourTurnLabel'),
      description: t('optYourTurnDesc'),
    },
    {
      kind: 'pick_deadline_soon',
      group: 'rodadas',
      label: t('optPickDeadlineLabel'),
      description: t('optPickDeadlineDesc'),
    },
    {
      kind: 'round_closing_soon',
      group: 'rodadas',
      label: t('optRoundClosingLabel'),
      description: t('optRoundClosingDesc'),
    },
    {
      kind: 'round_revealed',
      group: 'rodadas',
      label: t('optRoundRevealedLabel'),
      description: t('optRoundRevealedDesc'),
    },
    {
      kind: 'new_follower',
      group: 'social',
      label: t('optNewFollowerLabel'),
      description: t('optNewFollowerDesc'),
    },
    {
      kind: 'reaction',
      group: 'social',
      label: t('optReactionLabel'),
      description: t('optReactionDesc'),
    },
    {
      kind: 'comment',
      group: 'social',
      label: t('optCommentLabel'),
      description: t('optCommentDesc'),
    },
    {
      kind: 'group_album_tag',
      group: 'social',
      label: t('optGroupAlbumTagLabel'),
      description: t('optGroupAlbumTagDesc'),
    },
    {
      kind: 'review_mention',
      group: 'social',
      label: t('optReviewMentionLabel'),
      description: t('optReviewMentionDesc'),
    },
    {
      kind: 'weekly_retro',
      group: 'resumo',
      label: t('optWeeklyRetroLabel'),
      description: t('optWeeklyRetroDesc'),
    },
  ] as const;
}

export function getPushKindGroups(locale: Locale = DEFAULT_LOCALE): readonly PushKindGroup[] {
  const t = getTranslator(locale, 'push');
  const options = getPushKindOptions(locale);
  return [
    {
      id: 'rodadas',
      title: t('groupRounds'),
      options: options.filter((item) => item.group === 'rodadas'),
    },
    {
      id: 'social',
      title: t('groupSocial'),
      options: options.filter((item) => item.group === 'social'),
    },
    {
      id: 'resumo',
      title: t('groupSummary'),
      options: options.filter((item) => item.group === 'resumo'),
    },
  ] as const;
}

export const PUSH_KIND_OPTIONS: readonly PushKindOption[] = getPushKindOptions(DEFAULT_LOCALE);
export const PUSH_KIND_GROUPS: readonly PushKindGroup[] = getPushKindGroups(DEFAULT_LOCALE);

function getPushTitle(kind: NotificationKind, locale: Locale): string {
  const t = getTranslator(locale, 'push');
  switch (kind) {
    case 'round_opened':
      return t('titleRoundOpened');
    case 'your_turn_to_pick':
      return t('titleYourTurn');
    case 'pick_deadline_soon':
      return t('titlePickDeadline');
    case 'round_closing_soon':
      return t('titleRoundClosing');
    case 'round_revealed':
      return t('titleRoundRevealed');
    case 'new_follower':
      return t('titleNewFollower');
    case 'reaction':
      return t('titleReaction');
    case 'comment':
      return t('titleComment');
    case 'group_album_tag':
      return t('titleGroupAlbumTag');
    case 'review_mention':
      return t('titleReviewMention');
    case 'weekly_retro':
      return t('titleWeeklyRetro');
  }
}

const HIGH_URGENCY_KINDS = new Set<NotificationKind>([
  'your_turn_to_pick',
  'round_closing_soon',
  'round_revealed',
]);

const BASE64_KEY_REGEX = /^[A-Za-z0-9+/_=-]+$/;

function normalizePayload(rawPayload: unknown): NotificationPayloadRecord {
  if (typeof rawPayload === 'object' && rawPayload !== null && !Array.isArray(rawPayload)) {
    return rawPayload as NotificationPayloadRecord;
  }
  return {};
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

function formatRemainingHoursPhrase(
  targetIso: string | null,
  now: Date,
  locale: Locale,
): string | null {
  if (!targetIso) {
    return null;
  }
  const targetMs = Date.parse(targetIso);
  if (Number.isNaN(targetMs)) {
    return null;
  }

  const diffMs = targetMs - now.getTime();
  if (diffMs <= 0) {
    return null;
  }

  const t = getTranslator(locale, 'push');
  const hours = diffMs / (1000 * 60 * 60);
  if (hours < 1) {
    return t('remainingUnderOneHour');
  }

  const roundedHours = Math.round(hours);
  return t('remainingHours', { count: roundedHours });
}

/**
 * Ensures push navigation URLs are always safe same-origin relative paths starting with '/'.
 */
export function sanitizePushUrl(rawHref: string | null | undefined): string {
  if (typeof rawHref !== 'string') {
    return '/notificacoes';
  }
  const trimmed = rawHref.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    /[\r\n\0]/.test(trimmed)
  ) {
    return '/notificacoes';
  }
  return trimmed;
}

function buildPushTag(kind: NotificationKind, payload: NotificationPayloadRecord): string {
  switch (kind) {
    case 'round_opened':
    case 'your_turn_to_pick':
    case 'pick_deadline_soon':
    case 'round_closing_soon':
    case 'round_revealed': {
      const roundId = readString(payload, 'round_id');
      return roundId ? `round:${roundId}` : kind;
    }
    case 'reaction': {
      const reviewId = readString(payload, 'review_id');
      return reviewId ? `reaction:${reviewId}` : 'reaction';
    }
    case 'comment': {
      const reviewId = readString(payload, 'review_id');
      return reviewId ? `comment:${reviewId}` : 'comment';
    }
    case 'new_follower': {
      const actorId = readString(payload, 'actor_id');
      return actorId ? `follow:${actorId}` : 'new_follower';
    }
    case 'weekly_retro': {
      const isoWeek = readString(payload, 'iso_week');
      return isoWeek ? `weekly_retro:${isoWeek}` : 'weekly_retro';
    }
    case 'group_album_tag': {
      const groupId = readString(payload, 'group_id');
      const albumId = readString(payload, 'album_id');
      return groupId && albumId ? `group_album_tag:${groupId}:${albumId}` : 'group_album_tag';
    }
    case 'review_mention': {
      const reviewId = readString(payload, 'review_id');
      return reviewId ? `review_mention:${reviewId}` : 'review_mention';
    }
  }
}

/**
 * Builds a blind-safe Web Push payload from a notification kind and JSON payload, reusing
 * `renderNotification()` copy in the recipient's locale and enriching deadline reminders with
 * rounded remaining hours.
 */
export function buildPushMessage(
  kind: NotificationKind,
  rawPayload: unknown,
  now: Date = new Date(),
  locale: Locale = DEFAULT_LOCALE,
): PushMessage {
  const t = getTranslator(locale, 'push');
  const payload = normalizePayload(rawPayload);
  const rendered = renderNotification(kind, payload, locale);
  const url = sanitizePushUrl(rendered.href);
  const tag = buildPushTag(kind, payload);
  const title = getPushTitle(kind, locale) || 'Lado B';

  if (kind === 'round_closing_soon') {
    const remainingPhrase = formatRemainingHoursPhrase(
      readString(payload, 'closes_at'),
      now,
      locale,
    );
    if (remainingPhrase) {
      const roundNumber = readPositiveInt(payload, 'round_number');
      const groupName = readString(payload, 'group_name') ?? t('fallbackGroupName');
      const albumTitle = readString(payload, 'album_title');
      const roundLabel =
        roundNumber !== null
          ? t('roundLabelLowerNumber', { number: roundNumber })
          : t('roundLabelLowerThe');
      return {
        title,
        body: albumTitle
          ? t('bodyRoundClosingHoursWithAlbum', {
              remaining: remainingPhrase,
              roundLabel,
              groupName,
              albumTitle,
            })
          : t('bodyRoundClosingHoursNoAlbum', {
              remaining: remainingPhrase,
              roundLabel,
              groupName,
            }),
        url,
        tag,
      };
    }
  }

  if (kind === 'pick_deadline_soon') {
    const remainingPhrase = formatRemainingHoursPhrase(
      readString(payload, 'picker_deadline'),
      now,
      locale,
    );
    if (remainingPhrase) {
      const roundNumber = readPositiveInt(payload, 'round_number');
      const groupName = readString(payload, 'group_name') ?? t('fallbackGroupName');
      const roundPart = roundNumber !== null ? t('roundPartOfNumber', { number: roundNumber }) : '';
      return {
        title,
        body: t('bodyPickDeadlineHours', { remaining: remainingPhrase, roundPart, groupName }),
        url,
        tag,
      };
    }
  }

  return {
    title,
    body: rendered.text,
    url,
    tag,
  };
}

export function buildTestPushMessage(locale: Locale = DEFAULT_LOCALE): PushMessage {
  const t = getTranslator(locale, 'push');
  return {
    title: t('testPushTitle'),
    body: t('testPushBody'),
    url: '/perfil/editar#notificacoes',
    tag: 'lado-b-test',
  };
}

export function getPushUrgency(kind: NotificationKind): PushUrgency {
  return HIGH_URGENCY_KINDS.has(kind) ? 'high' : 'normal';
}

export function isPushKindEnabled(
  kind: NotificationKind,
  disabledKinds: readonly string[] | null | undefined,
): boolean {
  if (!disabledKinds || disabledKinds.length === 0) {
    return true;
  }
  return !disabledKinds.includes(kind);
}

export interface PushSubscriptionInput {
  endpoint: unknown;
  keys?: {
    p256dh?: unknown;
    auth?: unknown;
  } | null;
  userAgent?: unknown;
}

export interface ValidatedPushSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent: string | null;
}

export type PushValidationResult<T> = { ok: true; value: T } | { ok: false; error: string };

/**
 * The server POSTs to whatever endpoint a browser hands us, so only accept the browser vendors'
 * push services (Chrome/Edge/Opera/Samsung via FCM, Firefox, Safari, legacy Edge/WNS).
 */
const PUSH_SERVICE_HOST_SUFFIXES = [
  'fcm.googleapis.com',
  'push.services.mozilla.com',
  'push.apple.com',
  'notify.windows.com',
] as const;

function isKnownPushServiceHost(url: URL): boolean {
  if (url.port !== '' && url.port !== '443') {
    return false;
  }
  const host = url.hostname.toLowerCase();
  return PUSH_SERVICE_HOST_SUFFIXES.some(
    (suffix) => host === suffix || host.endsWith(`.${suffix}`),
  );
}

export function validatePushEndpoint(
  rawEndpoint: unknown,
  locale: Locale = DEFAULT_LOCALE,
): PushValidationResult<string> {
  const t = getTranslator(locale, 'push');

  if (typeof rawEndpoint !== 'string') {
    return { ok: false, error: t('errValidateDevice') };
  }

  const endpoint = rawEndpoint.trim();
  if (
    endpoint.length < PUSH_ENDPOINT_MIN_LENGTH ||
    endpoint.length > PUSH_ENDPOINT_MAX_LENGTH ||
    /\s/.test(endpoint)
  ) {
    return { ok: false, error: t('errInvalidEndpoint') };
  }

  let parsed: URL;
  try {
    parsed = new URL(endpoint);
  } catch {
    return { ok: false, error: t('errInvalidEndpoint') };
  }

  if (parsed.protocol !== 'https:' || !parsed.hostname || !isKnownPushServiceHost(parsed)) {
    return { ok: false, error: t('errInvalidEndpoint') };
  }

  return { ok: true, value: endpoint };
}

export function validatePushSubscriptionInput(
  input: PushSubscriptionInput | null | undefined,
  locale: Locale = DEFAULT_LOCALE,
): PushValidationResult<ValidatedPushSubscription> {
  const t = getTranslator(locale, 'push');

  if (!input || typeof input !== 'object') {
    return { ok: false, error: t('errInvalidSubscriptionData') };
  }

  const endpointResult = validatePushEndpoint(input.endpoint, locale);
  if (!endpointResult.ok) {
    return endpointResult;
  }

  const rawP256dh = input.keys?.p256dh;
  const rawAuth = input.keys?.auth;

  if (typeof rawP256dh !== 'string' || typeof rawAuth !== 'string') {
    return { ok: false, error: t('errMissingKeys') };
  }

  const p256dh = rawP256dh.trim();
  const auth = rawAuth.trim();

  if (
    p256dh.length < PUSH_P256DH_MIN_LENGTH ||
    p256dh.length > PUSH_P256DH_MAX_LENGTH ||
    !BASE64_KEY_REGEX.test(p256dh)
  ) {
    return { ok: false, error: t('errInvalidKeys') };
  }

  if (
    auth.length < PUSH_AUTH_MIN_LENGTH ||
    auth.length > PUSH_AUTH_MAX_LENGTH ||
    !BASE64_KEY_REGEX.test(auth)
  ) {
    return { ok: false, error: t('errInvalidKeys') };
  }

  let userAgent: string | null = null;
  if (typeof input.userAgent === 'string') {
    const trimmedUa = input.userAgent.trim();
    if (trimmedUa.length > 0) {
      userAgent = trimmedUa.slice(0, PUSH_USER_AGENT_MAX_LENGTH);
    }
  }

  return {
    ok: true,
    value: {
      endpoint: endpointResult.value,
      p256dh,
      auth,
      userAgent,
    },
  };
}

export function validateDisabledKinds(
  rawKinds: unknown,
  locale: Locale = DEFAULT_LOCALE,
): PushValidationResult<NotificationKind[]> {
  const t = getTranslator(locale, 'push');

  if (!Array.isArray(rawKinds)) {
    return { ok: false, error: t('errInvalidPrefs') };
  }

  const unique: NotificationKind[] = [];
  const seen = new Set<string>();

  for (const item of rawKinds) {
    if (typeof item !== 'string' || !isValidNotificationKind(item)) {
      return { ok: false, error: t('errInvalidKind') };
    }
    if (!seen.has(item)) {
      seen.add(item);
      unique.push(item);
    }
  }

  return { ok: true, value: unique };
}

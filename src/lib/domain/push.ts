import {
  isValidNotificationKind,
  renderNotification,
  type NotificationKind,
  type NotificationPayloadRecord,
} from '@/lib/domain/social';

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

export const PUSH_KIND_OPTIONS: readonly PushKindOption[] = [
  {
    kind: 'round_opened',
    group: 'rodadas',
    label: 'Nova rodada aberta',
    description: 'Quando o disco da rodada for escolhido no grupo.',
  },
  {
    kind: 'your_turn_to_pick',
    group: 'rodadas',
    label: 'Sua vez de escolher',
    description: 'Quando chegar a sua vez de escolher o disco da rodada.',
  },
  {
    kind: 'pick_deadline_soon',
    group: 'rodadas',
    label: 'Prazo para escolher acabando',
    description: 'Lembrete antes do fim do prazo para escolher o disco.',
  },
  {
    kind: 'round_closing_soon',
    group: 'rodadas',
    label: 'Rodada fechando',
    description: 'Avisos antes da rodada encerrar quando faltar a sua nota.',
  },
  {
    kind: 'round_revealed',
    group: 'rodadas',
    label: 'Notas reveladas',
    description: 'Quando a rodada encerrar e as notas do grupo forem reveladas.',
  },
  {
    kind: 'new_follower',
    group: 'social',
    label: 'Novos seguidores',
    description: 'Quando alguém começar a seguir o seu perfil.',
  },
  {
    kind: 'reaction',
    group: 'social',
    label: 'Reações nas suas notas',
    description: 'Quando alguém reagir a uma avaliação sua.',
  },
  {
    kind: 'comment',
    group: 'social',
    label: 'Comentários',
    description: 'Quando comentarem em uma avaliação sua ou em uma conversa que você participa.',
  },
  {
    kind: 'weekly_retro',
    group: 'resumo',
    label: 'Retrospectiva da semana',
    description: 'Resumo semanal nas segundas com os discos que você avaliou.',
  },
] as const;

export const PUSH_KIND_GROUPS: readonly PushKindGroup[] = [
  {
    id: 'rodadas',
    title: 'Rodadas',
    options: PUSH_KIND_OPTIONS.filter((item) => item.group === 'rodadas'),
  },
  {
    id: 'social',
    title: 'Social',
    options: PUSH_KIND_OPTIONS.filter((item) => item.group === 'social'),
  },
  {
    id: 'resumo',
    title: 'Resumo semanal',
    options: PUSH_KIND_OPTIONS.filter((item) => item.group === 'resumo'),
  },
] as const;

const PUSH_TITLE_BY_KIND: Record<NotificationKind, string> = {
  round_opened: 'Nova rodada',
  your_turn_to_pick: 'Sua vez de escolher',
  pick_deadline_soon: 'Prazo para escolher',
  round_closing_soon: 'Rodada fechando',
  round_revealed: 'Notas reveladas',
  new_follower: 'Novo seguidor',
  reaction: 'Nova reação',
  comment: 'Novo comentário',
  weekly_retro: 'Retrospectiva da semana',
};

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

function formatRemainingHoursPhrase(targetIso: string | null, now: Date): string | null {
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

  const hours = diffMs / (1000 * 60 * 60);
  if (hours < 1) {
    return 'Falta menos de 1h';
  }

  const roundedHours = Math.round(hours);
  return roundedHours === 1 ? 'Falta 1h' : `Faltam ${roundedHours}h`;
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
  }
}

/**
 * Builds a blind-safe Web Push payload from a notification kind and JSON payload, reusing
 * `renderNotification()` copy and enriching deadline reminders with rounded remaining hours.
 */
export function buildPushMessage(
  kind: NotificationKind,
  rawPayload: unknown,
  now: Date = new Date(),
): PushMessage {
  const payload = normalizePayload(rawPayload);
  const rendered = renderNotification(kind, payload);
  const url = sanitizePushUrl(rendered.href);
  const tag = buildPushTag(kind, payload);
  const title = PUSH_TITLE_BY_KIND[kind] ?? 'Lado B';

  if (kind === 'round_closing_soon') {
    const remainingPhrase = formatRemainingHoursPhrase(readString(payload, 'closes_at'), now);
    if (remainingPhrase) {
      const roundNumber = readPositiveInt(payload, 'round_number');
      const groupName = readString(payload, 'group_name') ?? 'seu grupo';
      const albumTitle = readString(payload, 'album_title');
      const roundLabel = roundNumber !== null ? `a Rodada ${roundNumber}` : 'a rodada';
      const suffix = albumTitle ? `falta sua nota em ${albumTitle}` : 'falta a sua nota';
      return {
        title,
        body: `${remainingPhrase} para fechar ${roundLabel} em ${groupName} — ${suffix}`,
        url,
        tag,
      };
    }
  }

  if (kind === 'pick_deadline_soon') {
    const remainingPhrase = formatRemainingHoursPhrase(readString(payload, 'picker_deadline'), now);
    if (remainingPhrase) {
      const roundNumber = readPositiveInt(payload, 'round_number');
      const groupName = readString(payload, 'group_name') ?? 'seu grupo';
      const roundPart = roundNumber !== null ? ` da Rodada ${roundNumber}` : '';
      return {
        title,
        body: `${remainingPhrase} para escolher o disco${roundPart} em ${groupName}`,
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

export function buildTestPushMessage(): PushMessage {
  return {
    title: 'Lado B',
    body: 'Tudo certo! Você vai receber avisos neste aparelho.',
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

export function validatePushEndpoint(rawEndpoint: unknown): PushValidationResult<string> {
  if (typeof rawEndpoint !== 'string') {
    return { ok: false, error: 'Não foi possível validar este aparelho.' };
  }

  const endpoint = rawEndpoint.trim();
  if (
    endpoint.length < PUSH_ENDPOINT_MIN_LENGTH ||
    endpoint.length > PUSH_ENDPOINT_MAX_LENGTH ||
    /\s/.test(endpoint)
  ) {
    return { ok: false, error: 'Endereço de notificação inválido.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(endpoint);
  } catch {
    return { ok: false, error: 'Endereço de notificação inválido.' };
  }

  if (parsed.protocol !== 'https:' || !parsed.hostname || !isKnownPushServiceHost(parsed)) {
    return { ok: false, error: 'Endereço de notificação inválido.' };
  }

  return { ok: true, value: endpoint };
}

export function validatePushSubscriptionInput(
  input: PushSubscriptionInput | null | undefined,
): PushValidationResult<ValidatedPushSubscription> {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Dados de notificação inválidos.' };
  }

  const endpointResult = validatePushEndpoint(input.endpoint);
  if (!endpointResult.ok) {
    return endpointResult;
  }

  const rawP256dh = input.keys?.p256dh;
  const rawAuth = input.keys?.auth;

  if (typeof rawP256dh !== 'string' || typeof rawAuth !== 'string') {
    return { ok: false, error: 'Chaves de notificação ausentes ou inválidas.' };
  }

  const p256dh = rawP256dh.trim();
  const auth = rawAuth.trim();

  if (
    p256dh.length < PUSH_P256DH_MIN_LENGTH ||
    p256dh.length > PUSH_P256DH_MAX_LENGTH ||
    !BASE64_KEY_REGEX.test(p256dh)
  ) {
    return { ok: false, error: 'Chaves de notificação inválidas.' };
  }

  if (
    auth.length < PUSH_AUTH_MIN_LENGTH ||
    auth.length > PUSH_AUTH_MAX_LENGTH ||
    !BASE64_KEY_REGEX.test(auth)
  ) {
    return { ok: false, error: 'Chaves de notificação inválidas.' };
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

export function validateDisabledKinds(rawKinds: unknown): PushValidationResult<NotificationKind[]> {
  if (!Array.isArray(rawKinds)) {
    return { ok: false, error: 'Preferências inválidas.' };
  }

  const unique: NotificationKind[] = [];
  const seen = new Set<string>();

  for (const item of rawKinds) {
    if (typeof item !== 'string' || !isValidNotificationKind(item)) {
      return { ok: false, error: 'Tipo de notificação inválido.' };
    }
    if (!seen.has(item)) {
      seen.add(item);
      unique.push(item);
    }
  }

  return { ok: true, value: unique };
}

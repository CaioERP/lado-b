import { AVATAR_COLORS, type AvatarColor } from '@/lib/design/tokens';
import { intlLocale, type Locale } from '@/lib/i18n/config';
import { resolveAvatarColor } from '@/lib/ui/avatar';

/**
 * Pure helpers for the profile rework (docs/superpowers/specs/2026-12-20-perfil-rework-design.md):
 * section order/visibility, banner resolution, banner photo rules, "Ouvindo agora" expiry and the
 * validation of what the Personalizar screen saves.
 */

// ---------------------------------------------------------------------------------------------
// Sections
// ---------------------------------------------------------------------------------------------

export const PROFILE_SECTION_KEYS = [
  'review',
  'top_discos',
  'musicas',
  'notas',
  'numeros',
  'generos',
] as const;

export type ProfileSectionKey = (typeof PROFILE_SECTION_KEYS)[number];

export const DEFAULT_SECTION_ORDER: readonly ProfileSectionKey[] = PROFILE_SECTION_KEYS;

/** Sections that show a discreet "fix this" line to the owner when they have no content yet. */
const OWNER_EMPTY_HINT_KEYS: ReadonlySet<ProfileSectionKey> = new Set(['review']);

export function isProfileSectionKey(value: unknown): value is ProfileSectionKey {
  return typeof value === 'string' && (PROFILE_SECTION_KEYS as readonly string[]).includes(value);
}

/**
 * Merges the saved order with the defaults: unknown keys and duplicates are dropped, and every
 * key that is missing goes to the end, in the default order.
 */
export function resolveSectionOrder(
  saved: readonly unknown[] | null | undefined,
): ProfileSectionKey[] {
  const result: ProfileSectionKey[] = [];
  for (const value of saved ?? []) {
    if (isProfileSectionKey(value) && !result.includes(value)) {
      result.push(value);
    }
  }
  for (const key of DEFAULT_SECTION_ORDER) {
    if (!result.includes(key)) {
      result.push(key);
    }
  }
  return result;
}

/** Known, de-duplicated hidden keys (unknown ones are dropped). */
export function resolveHiddenSections(
  saved: readonly unknown[] | null | undefined,
): ProfileSectionKey[] {
  const result: ProfileSectionKey[] = [];
  for (const value of saved ?? []) {
    if (isProfileSectionKey(value) && !result.includes(value)) {
      result.push(value);
    }
  }
  return result;
}

/** The ordered sections the owner left on (hidden ones removed). */
export function resolveVisibleSections(
  order: readonly unknown[] | null | undefined,
  hidden: readonly unknown[] | null | undefined,
): ProfileSectionKey[] {
  const hiddenSet = new Set<string>(resolveHiddenSections(hidden));
  return resolveSectionOrder(order).filter((key) => !hiddenSet.has(key));
}

export interface PlannedSection {
  key: ProfileSectionKey;
  /** False only for the owner's "empty" hint (e.g. no pinned review yet). */
  hasContent: boolean;
}

/**
 * Sections to render, in order. Hidden sections are dropped; sections without content are dropped
 * for visitors, and kept for the owner only where a hint line helps (the pinned review).
 */
export function planSections(input: {
  order: readonly unknown[] | null | undefined;
  hidden: readonly unknown[] | null | undefined;
  hasContent: Readonly<Record<ProfileSectionKey, boolean>>;
  isOwner: boolean;
}): PlannedSection[] {
  const planned: PlannedSection[] = [];
  for (const key of resolveVisibleSections(input.order, input.hidden)) {
    const hasContent = input.hasContent[key];
    if (hasContent || (input.isOwner && OWNER_EMPTY_HINT_KEYS.has(key))) {
      planned.push({ key, hasContent });
    }
  }
  return planned;
}

/**
 * Which sections have something to show, mirroring what each section renders today: Top discos
 * needs reviews (and picks, unless the owner is choosing by hand), Top músicas is always there for
 * the owner (it holds the "pick songs" hint), Gêneros is the owner's alone.
 */
export function resolveSectionContent(input: {
  isOwner: boolean;
  reviewCount: number;
  hasPinnedReview: boolean;
  /** Albums that would show in the Top discos grid for this profile's size/mode. */
  topAlbumsShown: number;
  topAlbumsManual: boolean;
  topTracksCount: number;
}): Record<ProfileSectionKey, boolean> {
  const hasReviews = input.reviewCount > 0;
  return {
    review: input.hasPinnedReview,
    top_discos:
      hasReviews && (input.topAlbumsShown > 0 || (input.isOwner && input.topAlbumsManual)),
    musicas: input.topTracksCount > 0 || input.isOwner,
    notas: hasReviews,
    numeros: hasReviews,
    generos: input.isOwner && hasReviews,
  };
}

export function moveSection(
  order: readonly ProfileSectionKey[],
  key: ProfileSectionKey,
  direction: 'up' | 'down',
): ProfileSectionKey[] {
  const next = [...order];
  const index = next.indexOf(key);
  if (index === -1) {
    return next;
  }
  const target = direction === 'up' ? index - 1 : index + 1;
  if (target < 0 || target >= next.length) {
    return next;
  }
  const swapped = next[target];
  if (swapped === undefined) {
    return next;
  }
  next[target] = key;
  next[index] = swapped;
  return next;
}

export function toggleHiddenSection(
  hidden: readonly ProfileSectionKey[],
  key: ProfileSectionKey,
): ProfileSectionKey[] {
  return hidden.includes(key) ? hidden.filter((item) => item !== key) : [...hidden, key];
}

/** DOM id of a profile section, used by the "Ir para" chips and the "Nesta página" index. */
export function profileSectionDomId(key: ProfileSectionKey): string {
  return `perfil-${key.replace(/_/g, '-')}`;
}

// ---------------------------------------------------------------------------------------------
// Banner
// ---------------------------------------------------------------------------------------------

export const BANNER_MODES = ['capa', 'cor', 'foto'] as const;
export type BannerMode = (typeof BANNER_MODES)[number];
export const DEFAULT_BANNER_MODE: BannerMode = 'cor';

export const BANNER_PATTERNS = ['liso', 'sulcos'] as const;
export type BannerPattern = (typeof BANNER_PATTERNS)[number];
export const DEFAULT_BANNER_PATTERN: BannerPattern = 'sulcos';

export function isBannerMode(value: unknown): value is BannerMode {
  return typeof value === 'string' && (BANNER_MODES as readonly string[]).includes(value);
}

export function isBannerPattern(value: unknown): value is BannerPattern {
  return typeof value === 'string' && (BANNER_PATTERNS as readonly string[]).includes(value);
}

export interface BannerColorFallback {
  color: AvatarColor;
  pattern: BannerPattern;
}

export type ResolvedBanner =
  | ({ kind: 'cor' } & BannerColorFallback)
  | { kind: 'capa'; coverUrl: string; fallback: BannerColorFallback }
  | { kind: 'foto'; url: string; fallback: BannerColorFallback };

export interface BannerInput {
  mode: string | null | undefined;
  color: string | null | undefined;
  pattern: string | null | undefined;
  /** The profile's avatar color: the banner color when none was chosen. */
  avatarColor: string | null | undefined;
  /** Seeds the avatar color fallback (same seed the Avatar uses). */
  seed: string;
  /** Cover of the banner album, only when it is usable (exists, has a cover, readable). */
  albumCoverUrl: string | null | undefined;
  /** Public URL of the uploaded photo, when there is one. */
  photoUrl: string | null | undefined;
}

/** Mode → what to render, falling back to the color banner whenever the chosen one is unusable. */
export function resolveBanner(input: BannerInput): ResolvedBanner {
  const fallback: BannerColorFallback = {
    color: resolveAvatarColor(input.color ?? input.avatarColor, input.seed),
    pattern: isBannerPattern(input.pattern) ? input.pattern : DEFAULT_BANNER_PATTERN,
  };

  if (input.mode === 'capa') {
    const coverUrl = input.albumCoverUrl?.trim();
    if (coverUrl) {
      return { kind: 'capa', coverUrl, fallback };
    }
  }

  if (input.mode === 'foto') {
    const url = input.photoUrl?.trim();
    if (url) {
      return { kind: 'foto', url, fallback };
    }
  }

  return { kind: 'cor', ...fallback };
}

/** CSS `background` for the color banner: a flat color, or vinyl grooves over it. */
export function bannerColorStyle(
  color: string,
  pattern: BannerPattern,
): { backgroundColor: string; backgroundImage?: string } {
  if (pattern === 'liso') {
    return { backgroundColor: color };
  }
  return {
    backgroundColor: color,
    backgroundImage:
      'repeating-radial-gradient(circle at 82% 150%, rgba(15, 15, 14, 0.3) 0 5px, rgba(15, 15, 14, 0) 5px 11px)',
  };
}

// ---------------------------------------------------------------------------------------------
// Banner photo
// ---------------------------------------------------------------------------------------------

export const BANNER_PHOTO_MAX_BYTES = 2 * 1024 * 1024;

const BANNER_PHOTO_EXTENSIONS: Readonly<Record<string, 'jpg' | 'png' | 'webp'>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export const BANNER_PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp';

export type BannerPhotoFileError = 'type' | 'size' | 'empty';

export function validateBannerPhotoFile(file: {
  type: string;
  size: number;
}): { ok: true; extension: 'jpg' | 'png' | 'webp' } | { ok: false; error: BannerPhotoFileError } {
  const extension = BANNER_PHOTO_EXTENSIONS[file.type.trim().toLowerCase()];
  if (!extension) {
    return { ok: false, error: 'type' };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false, error: 'empty' };
  }
  if (file.size > BANNER_PHOTO_MAX_BYTES) {
    return { ok: false, error: 'size' };
  }
  return { ok: true, extension };
}

export function isAllowedBannerPhotoMime(mime: string | null | undefined): boolean {
  return Boolean(mime && BANNER_PHOTO_EXTENSIONS[mime.trim().toLowerCase()]);
}

const BANNER_FILE_NAME_RE = /^banner-\d{1,16}\.(?:jpg|png|webp)$/;

export function isBannerFileName(name: string): boolean {
  return BANNER_FILE_NAME_RE.test(name);
}

export function buildBannerPhotoPath(
  userId: string,
  extension: 'jpg' | 'png' | 'webp',
  nowMs: number,
): string {
  return `${userId}/banner-${Math.trunc(nowMs)}.${extension}`;
}

/** True only for `<userId>/banner-<timestamp>.<jpg|png|webp>`: the user's own folder, one level. */
export function isOwnBannerPhotoPath(path: unknown, userId: string): path is string {
  if (typeof path !== 'string' || !userId) {
    return false;
  }
  const prefix = `${userId}/`;
  if (!path.startsWith(prefix)) {
    return false;
  }
  return BANNER_FILE_NAME_RE.test(path.slice(prefix.length));
}

export function bannerFileNameFromPath(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

/** Public URL of a file in the `avatars` bucket (the bucket is public). */
export function bannerPhotoPublicUrl(supabaseUrl: string, path: string): string {
  const base = supabaseUrl.replace(/\/+$/, '');
  return `${base}/storage/v1/object/public/avatars/${path.split('/').map(encodeURIComponent).join('/')}`;
}

// ---------------------------------------------------------------------------------------------
// "Ouvindo agora"
// ---------------------------------------------------------------------------------------------

export const NOW_PLAYING_TTL_DAYS = 7;
const DAY_MS = 86_400_000;

/** A "Ouvindo agora" pick only shows for 7 days after it was set (checked on read, no job). */
export function isNowPlayingActive(
  setAt: string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!setAt) {
    return false;
  }
  const setMs = Date.parse(setAt);
  if (!Number.isFinite(setMs)) {
    return false;
  }
  const age = now.getTime() - setMs;
  return age >= 0 && age <= NOW_PLAYING_TTL_DAYS * DAY_MS;
}

const SAO_PAULO_TIMEZONE = 'America/Sao_Paulo';

/** "3 de novembro" (plus the year when it is not the current one), in the viewer's language. */
export function formatPinnedReviewDate(
  iso: string,
  locale: Locale,
  now: Date = new Date(),
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const formatYear = (value: Date) =>
    new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone: SAO_PAULO_TIMEZONE }).format(
      value,
    );
  const sameYear = formatYear(date) === formatYear(now);
  return new Intl.DateTimeFormat(intlLocale(locale), {
    day: 'numeric',
    month: 'long',
    ...(sameYear ? {} : { year: 'numeric' }),
    timeZone: SAO_PAULO_TIMEZONE,
  }).format(date);
}

// ---------------------------------------------------------------------------------------------
// What Personalizar saves
// ---------------------------------------------------------------------------------------------

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuidString(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

export type AppearanceField =
  | 'input'
  | 'banner_mode'
  | 'banner_color'
  | 'banner_pattern'
  | 'banner_album_id'
  | 'banner_photo_path'
  | 'pinned_review_id'
  | 'now_playing_album_id'
  | 'section_order'
  | 'hidden_sections';

export interface AppearanceValues {
  bannerMode: BannerMode;
  bannerColor: AvatarColor | null;
  bannerPattern: BannerPattern;
  bannerAlbumId: string | null;
  bannerPhotoPath: string | null;
  pinnedReviewId: string | null;
  nowPlayingAlbumId: string | null;
  sectionOrder: ProfileSectionKey[];
  hiddenSections: ProfileSectionKey[];
}

export type AppearanceValidation =
  { ok: true; value: AppearanceValues } | { ok: false; field: AppearanceField };

function parseKeyList(raw: unknown): ProfileSectionKey[] | null {
  if (!Array.isArray(raw) || raw.length > PROFILE_SECTION_KEYS.length) {
    return null;
  }
  const keys: ProfileSectionKey[] = [];
  for (const value of raw) {
    if (!isProfileSectionKey(value) || keys.includes(value)) {
      return null;
    }
    keys.push(value);
  }
  return keys;
}

function parseNullableUuid(raw: unknown): string | null | undefined {
  if (raw === null || raw === undefined || raw === '') {
    return null;
  }
  return isUuidString(raw) ? raw : undefined;
}

/**
 * Validates the Personalizar payload before it reaches the database: modes, palette, UUIDs, the
 * banner photo path (must be inside the user's own folder), and section keys (known, no dupes).
 * Ownership of the review/albums is checked by the server action and, last, by the DB trigger.
 */
export function validateAppearanceInput(raw: unknown, userId: string): AppearanceValidation {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, field: 'input' };
  }
  const input = raw as Record<string, unknown>;

  if (!isBannerMode(input.bannerMode)) {
    return { ok: false, field: 'banner_mode' };
  }
  if (!isBannerPattern(input.bannerPattern)) {
    return { ok: false, field: 'banner_pattern' };
  }

  let bannerColor: AvatarColor | null = null;
  if (input.bannerColor !== null && input.bannerColor !== undefined) {
    const normalized =
      typeof input.bannerColor === 'string' ? input.bannerColor.trim().toUpperCase() : '';
    const match = AVATAR_COLORS.find((color) => color === normalized);
    if (!match) {
      return { ok: false, field: 'banner_color' };
    }
    bannerColor = match;
  }

  const bannerAlbumId = parseNullableUuid(input.bannerAlbumId);
  if (bannerAlbumId === undefined) {
    return { ok: false, field: 'banner_album_id' };
  }
  if (input.bannerMode === 'capa' && bannerAlbumId === null) {
    return { ok: false, field: 'banner_album_id' };
  }

  let bannerPhotoPath: string | null = null;
  if (
    input.bannerPhotoPath !== null &&
    input.bannerPhotoPath !== undefined &&
    input.bannerPhotoPath !== ''
  ) {
    if (!isOwnBannerPhotoPath(input.bannerPhotoPath, userId)) {
      return { ok: false, field: 'banner_photo_path' };
    }
    bannerPhotoPath = input.bannerPhotoPath;
  }
  if (input.bannerMode === 'foto' && bannerPhotoPath === null) {
    return { ok: false, field: 'banner_photo_path' };
  }

  const pinnedReviewId = parseNullableUuid(input.pinnedReviewId);
  if (pinnedReviewId === undefined) {
    return { ok: false, field: 'pinned_review_id' };
  }
  const nowPlayingAlbumId = parseNullableUuid(input.nowPlayingAlbumId);
  if (nowPlayingAlbumId === undefined) {
    return { ok: false, field: 'now_playing_album_id' };
  }

  const sectionOrder = parseKeyList(input.sectionOrder);
  if (!sectionOrder) {
    return { ok: false, field: 'section_order' };
  }
  const hiddenSections = parseKeyList(input.hiddenSections);
  if (!hiddenSections) {
    return { ok: false, field: 'hidden_sections' };
  }

  return {
    ok: true,
    value: {
      bannerMode: input.bannerMode,
      bannerColor,
      bannerPattern: input.bannerPattern,
      bannerAlbumId,
      bannerPhotoPath,
      pinnedReviewId,
      nowPlayingAlbumId,
      sectionOrder: resolveSectionOrder(sectionOrder),
      hiddenSections,
    },
  };
}

import { AVATAR_COLORS, type AvatarColor } from '@/lib/design/tokens';

export const DISPLAY_NAME_MIN_LENGTH = 1;
export const DISPLAY_NAME_MAX_LENGTH = 50;
export const BIO_MAX_LENGTH = 160;

export const AVATAR_MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB pre-compression limit
export const AVATAR_BUCKET_MAX_BYTES = 307_200; // 300 KB post-compression bucket limit

const AVATAR_COLOR_SET: ReadonlySet<string> = new Set(AVATAR_COLORS);

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; error: string };

export function validateDisplayName(raw: string): ValidationResult<string> {
  const trimmed = raw.trim();

  if (trimmed.length < DISPLAY_NAME_MIN_LENGTH) {
    return { ok: false, error: 'Informe como você quer aparecer no Lado B.' };
  }

  if (trimmed.length > DISPLAY_NAME_MAX_LENGTH) {
    return {
      ok: false,
      error: `O nome pode ter no máximo ${DISPLAY_NAME_MAX_LENGTH} caracteres.`,
    };
  }

  return { ok: true, value: trimmed };
}

export function validateBio(raw: string | null | undefined): ValidationResult<string | null> {
  if (raw == null) {
    return { ok: true, value: null };
  }

  const normalized = raw.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return { ok: true, value: null };
  }

  if (normalized.length > BIO_MAX_LENGTH) {
    return {
      ok: false,
      error: `A bio pode ter no máximo ${BIO_MAX_LENGTH} caracteres.`,
    };
  }

  return { ok: true, value: normalized };
}

export function validateAvatarColor(raw: string): ValidationResult<AvatarColor> {
  const normalized = raw.trim().toUpperCase();
  if (!AVATAR_COLOR_SET.has(normalized)) {
    return { ok: false, error: 'Escolha uma das cores disponíveis para o avatar.' };
  }

  return { ok: true, value: normalized as AvatarColor };
}

const AVATAR_PUBLIC_PREFIX = '/storage/v1/object/public/avatars/';

/**
 * Extracts the `<userId>/<filename>` storage key from a Supabase Storage public URL
 * only if the URL belongs to the `avatars` bucket and the given user's folder prefix.
 */
export function extractAvatarStoragePath(
  avatarUrl: string | null | undefined,
  userId: string,
): string | null {
  if (!avatarUrl || !userId) {
    return null;
  }

  try {
    const parsed = new URL(avatarUrl);
    const prefixIndex = parsed.pathname.indexOf(AVATAR_PUBLIC_PREFIX);
    if (prefixIndex === -1) {
      return null;
    }

    const relativePath = decodeURIComponent(
      parsed.pathname.slice(prefixIndex + AVATAR_PUBLIC_PREFIX.length),
    );

    if (!relativePath.startsWith(`${userId}/`)) {
      return null;
    }

    const remainder = relativePath.slice(userId.length + 1);
    if (!remainder || remainder.includes('/') || remainder.includes('..')) {
      return null;
    }

    return relativePath;
  } catch {
    return null;
  }
}

/**
 * Ensures an uploaded avatar URL belongs to this Supabase project's public `avatars/<userId>/` bucket.
 */
export function isValidAvatarUrlForUser(
  avatarUrl: string,
  supabaseUrl: string,
  userId: string,
): boolean {
  try {
    const parsedAvatar = new URL(avatarUrl);
    const parsedSupabase = new URL(supabaseUrl);
    if (parsedAvatar.origin !== parsedSupabase.origin) {
      return false;
    }
    return extractAvatarStoragePath(avatarUrl, userId) !== null;
  } catch {
    return false;
  }
}

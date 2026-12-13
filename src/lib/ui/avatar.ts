import { AVATAR_COLORS, type AvatarColor } from '@/lib/design/tokens';
import { hashString } from './hash';

const AVATAR_COLOR_SET: ReadonlySet<string> = new Set(AVATAR_COLORS);

/**
 * Extracts 1 or 2 uppercase initials from a person's display name.
 */
export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);

  if (parts.length === 0) {
    return '?';
  }

  const first = Array.from(parts[0] ?? '')[0] ?? '';
  if (parts.length === 1) {
    return first ? first.toLocaleUpperCase('pt-BR') : '?';
  }

  const last = Array.from(parts[parts.length - 1] ?? '')[0] ?? '';
  const combined = `${first}${last}`;
  return combined ? combined.toLocaleUpperCase('pt-BR') : '?';
}

/**
 * Returns a valid color from the 8-color avatar palette.
 * Uses the provided color when it belongs to the palette; otherwise picks deterministically from `seed`.
 */
export function resolveAvatarColor(color?: string | null, seed?: string): AvatarColor {
  if (color) {
    const normalized = color.trim().toUpperCase();
    if (AVATAR_COLOR_SET.has(normalized)) {
      return normalized as AvatarColor;
    }
  }

  const normalizedSeed = seed?.trim().toLowerCase() ?? '';
  if (!normalizedSeed) {
    return AVATAR_COLORS[0];
  }

  const index = hashString(normalizedSeed) % AVATAR_COLORS.length;
  return AVATAR_COLORS[index] ?? AVATAR_COLORS[0];
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Parses a comma-separated list of user UUIDs (e.g. `ADMIN_USER_IDS`).
 * Trims entries, lowercases valid UUIDs, ignores empty or malformed values,
 * and treats missing/empty input as an empty set (no admins).
 */
export function parseAdminUserIds(raw: string | null | undefined): Set<string> {
  const result = new Set<string>();
  if (typeof raw !== 'string' || raw.trim() === '') {
    return result;
  }

  for (const entry of raw.split(',')) {
    const trimmed = entry.trim();
    if (trimmed && UUID_RE.test(trimmed)) {
      result.add(trimmed.toLowerCase());
    }
  }

  return result;
}

/**
 * Returns true iff `userId` is a valid UUID listed in `raw` (defaults to `process.env.ADMIN_USER_IDS`).
 */
export function isAdminUser(
  userId: string | null | undefined,
  raw: string | undefined = process.env.ADMIN_USER_IDS,
): boolean {
  if (typeof userId !== 'string') {
    return false;
  }

  const normalized = userId.trim().toLowerCase();
  if (!normalized || !UUID_RE.test(normalized)) {
    return false;
  }

  return parseAdminUserIds(raw).has(normalized);
}

/**
 * Verifies that the user explicitly typed their @username (accepting a single optional leading `@`,
 * case-insensitive) before allowing permanent account deletion.
 */
export function matchesDeleteAccountConfirmation(
  typedInput: string | null | undefined,
  expectedUsername: string | null | undefined,
): boolean {
  if (typeof typedInput !== 'string' || typeof expectedUsername !== 'string') {
    return false;
  }

  const cleanExpected = expectedUsername.trim().replace(/^@/, '').toLowerCase();
  if (!cleanExpected || cleanExpected.startsWith('@')) {
    return false;
  }

  const cleanTyped = typedInput.trim().toLowerCase();
  if (!cleanTyped) {
    return false;
  }

  return cleanTyped === `@${cleanExpected}` || cleanTyped === cleanExpected;
}

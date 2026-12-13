import { describe, expect, it } from 'vitest';
import { matchesDeleteAccountConfirmation } from './delete';

describe('matchesDeleteAccountConfirmation', () => {
  it('accepts exact @username or bare username (case-insensitive, trimmed)', () => {
    expect(matchesDeleteAccountConfirmation('@nina', 'nina')).toBe(true);
    expect(matchesDeleteAccountConfirmation('nina', 'nina')).toBe(true);
    expect(matchesDeleteAccountConfirmation('  @NINA  ', 'nina')).toBe(true);
    expect(matchesDeleteAccountConfirmation('@caio.silva', '@caio.silva')).toBe(true);
  });

  it('rejects empty, mismatched, partial, or malformed confirmations', () => {
    expect(matchesDeleteAccountConfirmation('', 'nina')).toBe(false);
    expect(matchesDeleteAccountConfirmation('   ', 'nina')).toBe(false);
    expect(matchesDeleteAccountConfirmation('@nin', 'nina')).toBe(false);
    expect(matchesDeleteAccountConfirmation('@leo', 'nina')).toBe(false);
    expect(matchesDeleteAccountConfirmation('@@nina', 'nina')).toBe(false);
    expect(matchesDeleteAccountConfirmation('@nina', '')).toBe(false);
    expect(matchesDeleteAccountConfirmation(null, 'nina')).toBe(false);
    expect(matchesDeleteAccountConfirmation('@nina', undefined)).toBe(false);
  });
});

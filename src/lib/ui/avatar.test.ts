import { describe, expect, it } from 'vitest';
import { AVATAR_COLORS } from '@/lib/design/tokens';
import { getInitials, resolveAvatarColor } from './avatar';

describe('getInitials', () => {
  it('returns the single initial for one-word names', () => {
    expect(getInitials('Nina')).toBe('N');
    expect(getInitials('  léo  ')).toBe('L');
    expect(getInitials('érica')).toBe('É');
  });

  it('returns first and last initials for multi-word names', () => {
    expect(getInitials('Caio Silva')).toBe('CS');
    expect(getInitials('Ana Maria Braga')).toBe('AB');
    expect(getInitials('  milton   nascimento ')).toBe('MN');
  });

  it('falls back to "?" for empty or whitespace-only names', () => {
    expect(getInitials('')).toBe('?');
    expect(getInitials('   ')).toBe('?');
  });
});

describe('resolveAvatarColor', () => {
  it('accepts valid palette colors regardless of case or surrounding whitespace', () => {
    expect(resolveAvatarColor('#D7F75B')).toBe('#D7F75B');
    expect(resolveAvatarColor(' #b9a6ff ')).toBe('#B9A6FF');
    expect(resolveAvatarColor('#7ee0b8')).toBe('#7EE0B8');
  });

  it('falls back deterministically into the palette for invalid or missing colors', () => {
    const fromSeedA = resolveAvatarColor(null, 'Nina');
    const fromSeedARepeat = resolveAvatarColor('#123456', ' nina ');

    expect(AVATAR_COLORS).toContain(fromSeedA);
    expect(fromSeedA).toBe(fromSeedARepeat);
  });

  it('returns the default palette color when both color and seed are empty', () => {
    expect(resolveAvatarColor(null, '')).toBe(AVATAR_COLORS[0]);
    expect(resolveAvatarColor(undefined)).toBe(AVATAR_COLORS[0]);
  });
});

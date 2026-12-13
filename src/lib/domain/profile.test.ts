import { describe, expect, it } from 'vitest';
import {
  extractAvatarStoragePath,
  isValidAvatarUrlForUser,
  validateAvatarColor,
  validateBio,
  validateDisplayName,
} from './profile';

describe('profile helpers', () => {
  describe('validateDisplayName', () => {
    it('accepts trimmed names between 1 and 50 chars', () => {
      expect(validateDisplayName('  Nina  ')).toEqual({ ok: true, value: 'Nina' });
      expect(validateDisplayName('a'.repeat(50))).toEqual({ ok: true, value: 'a'.repeat(50) });
    });

    it('rejects empty or > 50 char names', () => {
      expect(validateDisplayName('   ').ok).toBe(false);
      expect(validateDisplayName('a'.repeat(51)).ok).toBe(false);
    });
  });

  describe('validateBio', () => {
    it('returns null for empty bio and accepts up to 160 chars', () => {
      expect(validateBio('')).toEqual({ ok: true, value: null });
      expect(validateBio('   ')).toEqual({ ok: true, value: null });
      expect(validateBio(null)).toEqual({ ok: true, value: null });
      expect(validateBio('Ouvindo Clube da Esquina')).toEqual({
        ok: true,
        value: 'Ouvindo Clube da Esquina',
      });
      expect(validateBio('a'.repeat(160)).ok).toBe(true);
    });

    it('normalizes CRLF and rejects > 160 chars', () => {
      expect(validateBio('linha 1\r\nlinha 2')).toEqual({
        ok: true,
        value: 'linha 1\nlinha 2',
      });
      expect(validateBio('a'.repeat(161)).ok).toBe(false);
    });
  });

  describe('validateAvatarColor', () => {
    it('accepts palette colors case-insensitively and rejects others', () => {
      expect(validateAvatarColor('#b9a6ff')).toEqual({ ok: true, value: '#B9A6FF' });
      expect(validateAvatarColor('#D7F75B')).toEqual({ ok: true, value: '#D7F75B' });
      expect(validateAvatarColor('#000000').ok).toBe(false);
      expect(validateAvatarColor('red').ok).toBe(false);
    });
  });

  describe('avatar storage URL helpers', () => {
    const supabaseUrl = 'https://example.supabase.co';
    const uid = '11111111-1111-1111-1111-111111111111';
    const otherUid = '22222222-2222-2222-2222-222222222222';
    const ownUrl = `${supabaseUrl}/storage/v1/object/public/avatars/${uid}/abc.webp`;

    it('extracts storage path only for the matching user prefix', () => {
      expect(extractAvatarStoragePath(ownUrl, uid)).toBe(`${uid}/abc.webp`);
      expect(extractAvatarStoragePath(ownUrl, otherUid)).toBeNull();
      expect(
        extractAvatarStoragePath(
          `${supabaseUrl}/storage/v1/object/public/other/${uid}/abc.webp`,
          uid,
        ),
      ).toBeNull();
      expect(extractAvatarStoragePath('https://lh3.googleusercontent.com/photo', uid)).toBeNull();
      expect(extractAvatarStoragePath(null, uid)).toBeNull();
    });

    it('validates that avatar URL belongs to the configured Supabase project and user', () => {
      expect(isValidAvatarUrlForUser(ownUrl, supabaseUrl, uid)).toBe(true);
      expect(isValidAvatarUrlForUser(ownUrl, supabaseUrl, otherUid)).toBe(false);
      expect(
        isValidAvatarUrlForUser(
          `https://evil.example/storage/v1/object/public/avatars/${uid}/abc.webp`,
          supabaseUrl,
          uid,
        ),
      ).toBe(false);
    });
  });
});

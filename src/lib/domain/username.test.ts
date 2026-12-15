import { describe, expect, it } from 'vitest';
import {
  isEmailDerivedDisplayName,
  isReservedUsername,
  normalizeUsername,
  RESERVED_USERNAMES,
  suggestUsernameFromDisplayName,
  validateUsername,
} from './username';

describe('username helpers', () => {
  describe('normalizeUsername', () => {
    it('trims whitespace, removes leading @ signs, and lowercases', () => {
      expect(normalizeUsername('  @Nina_99  ')).toBe('nina_99');
      expect(normalizeUsername('@@Caio.B')).toBe('caio.b');
      expect(normalizeUsername('  RAFA  ')).toBe('rafa');
    });
  });

  describe('validateUsername', () => {
    it('accepts valid usernames', () => {
      expect(validateUsername('nina')).toEqual({ ok: true, value: 'nina' });
      expect(validateUsername('@caio_s.99')).toEqual({ ok: true, value: 'caio_s.99' });
      expect(validateUsername('a_b')).toEqual({ ok: true, value: 'a_b' });
      expect(validateUsername('a'.repeat(20))).toEqual({ ok: true, value: 'a'.repeat(20) });
    });

    it('rejects empty, too short, too long, and invalid characters', () => {
      const empty = validateUsername('   ');
      expect(empty.ok).toBe(false);
      if (!empty.ok) expect(empty.code).toBe('empty');

      const short = validateUsername('ab');
      expect(short.ok).toBe(false);
      if (!short.ok) expect(short.code).toBe('too_short');

      const long = validateUsername('a'.repeat(21));
      expect(long.ok).toBe(false);
      if (!long.ok) expect(long.code).toBe('too_long');

      for (const bad of ['nina-silva', 'nina silva', 'nina!', 'léomendes', 'caio@b']) {
        const res = validateUsername(bad);
        expect(res.ok).toBe(false);
        if (!res.ok) expect(res.code).toBe('invalid_chars');
      }
    });

    it('rejects all required reserved usernames case-insensitively', () => {
      const requiredReserved = [
        'admin',
        'api',
        'app',
        'auth',
        'dev',
        'login',
        'logout',
        'sair',
        'perfil',
        'configuracoes',
        'privacidade',
        'termos',
        'buscar',
        'grupos',
        'rodada',
        'ladob',
        'suporte',
        'null',
        'undefined',
      ];

      for (const name of requiredReserved) {
        expect(isReservedUsername(name)).toBe(true);
        expect(isReservedUsername(name.toUpperCase())).toBe(true);
        const res = validateUsername(name);
        expect(res.ok).toBe(false);
        if (!res.ok) expect(res.code).toBe('reserved');
      }

      // Single-char reserved route "u" is also in the reserved list
      expect(isReservedUsername('u')).toBe(true);
      expect(RESERVED_USERNAMES).toContain('u');
    });

    it('does not block seed usernames', () => {
      for (const seed of ['voce', 'nina', 'rafa', 'bia', 'leo', 'theo']) {
        expect(validateUsername(seed)).toEqual({ ok: true, value: seed });
      }
    });
  });

  describe('suggestUsernameFromDisplayName', () => {
    it('strips accents, lowercases, and joins words with underscores', () => {
      expect(suggestUsernameFromDisplayName('Léo Mendes')).toBe('leo_mendes');
      expect(suggestUsernameFromDisplayName('Érica São João')).toBe('erica_sao_joao');
    });

    it('pads short names and handles empty/symbol-only inputs', () => {
      const shortSuggestion = suggestUsernameFromDisplayName('Lu');
      expect(validateUsername(shortSuggestion).ok).toBe(true);
      expect(shortSuggestion).toBe('lu_lb');

      const emptySuggestion = suggestUsernameFromDisplayName('   !!!   ');
      expect(validateUsername(emptySuggestion).ok).toBe(true);
      expect(emptySuggestion).toBe('ouvinte');
    });

    it('trims very long names to at most 20 characters', () => {
      const suggestion = suggestUsernameFromDisplayName(
        'Mariana Conceição Albuquerque Ferreira da Silva',
      );
      expect(suggestion.length).toBeLessThanOrEqual(20);
      expect(suggestion.length).toBeGreaterThanOrEqual(3);
      expect(validateUsername(suggestion).ok).toBe(true);
    });

    it('avoids suggesting reserved usernames', () => {
      const suggestion = suggestUsernameFromDisplayName('Admin');
      expect(validateUsername(suggestion).ok).toBe(true);
      expect(isReservedUsername(suggestion)).toBe(false);
    });
  });
});

describe('isEmailDerivedDisplayName', () => {
  it('is true for the e-mail local part the signup trigger uses', () => {
    expect(isEmailDerivedDisplayName('caio.teste', 'caio.teste@example.com')).toBe(true);
    expect(isEmailDerivedDisplayName('  caio.teste ', 'caio.teste@example.com')).toBe(true);
  });

  it('is true for empty names and the generic fallback', () => {
    expect(isEmailDerivedDisplayName(null, 'a@example.com')).toBe(true);
    expect(isEmailDerivedDisplayName('   ', 'a@example.com')).toBe(true);
    expect(isEmailDerivedDisplayName('Usuário', null)).toBe(true);
  });

  it('compares against the local part cut to 50 characters', () => {
    const local = 'x'.repeat(60);
    expect(isEmailDerivedDisplayName('x'.repeat(50), `${local}@example.com`)).toBe(true);
  });

  it('is false for names the person chose or got from Google', () => {
    expect(isEmailDerivedDisplayName('Caio Pinheiro', 'caio@example.com')).toBe(false);
    expect(isEmailDerivedDisplayName('Caio', 'caio.p@example.com')).toBe(false);
    expect(isEmailDerivedDisplayName('caio', null)).toBe(false);
  });
});

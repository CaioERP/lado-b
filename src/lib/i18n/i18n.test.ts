import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LOCALE,
  intlLocale,
  isLocale,
  LOCALES,
  ogLocale,
  otherLocale,
  resolveLocale,
} from './config';
import {
  createTranslator,
  interpolate,
  isPluralForms,
  plural,
  type NamespaceCatalog,
} from './format';
import { MESSAGES_BY_LOCALE, NAMESPACES } from './messages';

describe('i18n config', () => {
  it('validates supported locales and derives formatting helpers', () => {
    expect(LOCALES).toEqual(['pt-BR', 'en']);
    expect(DEFAULT_LOCALE).toBe('pt-BR');
    expect(isLocale('pt-BR')).toBe(true);
    expect(isLocale('en')).toBe(true);
    expect(isLocale('pt')).toBe(false);
    expect(isLocale('en-US')).toBe(false);
    expect(isLocale(null)).toBe(false);
    expect(isLocale(undefined)).toBe(false);

    expect(intlLocale('pt-BR')).toBe('pt-BR');
    expect(intlLocale('en')).toBe('en-US');
    expect(ogLocale('pt-BR')).toBe('pt_BR');
    expect(ogLocale('en')).toBe('en_US');
    expect(otherLocale('pt-BR')).toBe('en');
    expect(otherLocale('en')).toBe('pt-BR');
  });

  describe('resolveLocale', () => {
    it('prioritizes valid NEXT_LOCALE cookie over Accept-Language', () => {
      expect(resolveLocale({ cookie: 'en', acceptLanguage: 'pt-BR,pt;q=0.9' })).toBe('en');
      expect(resolveLocale({ cookie: 'pt-BR', acceptLanguage: 'en-US,en;q=0.9' })).toBe('pt-BR');
    });

    it('ignores invalid cookie values and falls back to Accept-Language', () => {
      expect(resolveLocale({ cookie: 'es', acceptLanguage: 'en-US,en;q=0.9' })).toBe('en');
      expect(resolveLocale({ cookie: '', acceptLanguage: 'en-GB' })).toBe('en');
      expect(resolveLocale({ cookie: 'en-US', acceptLanguage: 'pt-BR' })).toBe('pt-BR');
    });

    it('resolves Accept-Language when en* is preferred over pt*', () => {
      expect(resolveLocale({ acceptLanguage: 'en-US,en;q=0.9' })).toBe('en');
      expect(resolveLocale({ acceptLanguage: 'en-GB,pt-BR;q=0.8,pt;q=0.7' })).toBe('en');
      expect(resolveLocale({ acceptLanguage: 'fr-FR,en;q=0.8,pt-BR;q=0.5' })).toBe('en');
      expect(resolveLocale({ acceptLanguage: 'pt-BR;q=0.5,en-US;q=0.9' })).toBe('en');
      expect(resolveLocale({ acceptLanguage: 'en;q=0.8,pt;q=0.8' })).toBe('en');
      expect(resolveLocale({ acceptLanguage: 'EN-us' })).toBe('en');
    });

    it('defaults to pt-BR when pt* is preferred, tied first, or neither is present', () => {
      expect(resolveLocale({})).toBe('pt-BR');
      expect(resolveLocale({ acceptLanguage: null })).toBe('pt-BR');
      expect(resolveLocale({ acceptLanguage: '' })).toBe('pt-BR');
      expect(resolveLocale({ acceptLanguage: 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7' })).toBe(
        'pt-BR',
      );
      expect(resolveLocale({ acceptLanguage: 'pt-PT;q=0.9,en;q=0.9' })).toBe('pt-BR');
      expect(resolveLocale({ acceptLanguage: 'es-ES,fr;q=0.8' })).toBe('pt-BR');
      expect(resolveLocale({ acceptLanguage: 'en-US;q=0,pt-BR;q=0.5' })).toBe('pt-BR');
      expect(resolveLocale({ acceptLanguage: 'en;q=0' })).toBe('pt-BR');
      expect(resolveLocale({ acceptLanguage: 'en;q=invalid' })).toBe('pt-BR');
    });
  });
});

describe('i18n interpolation and pluralization', () => {
  it('interpolates {name} placeholders and preserves unknown placeholders', () => {
    expect(interpolate('Oi, {name}!', { name: 'Nina' })).toBe('Oi, Nina!');
    expect(interpolate('{a} of {b} ({a})', { a: 3, b: 4 })).toBe('3 of 4 (3)');
    expect(interpolate('Hello {missing}', { name: 'Nina' })).toBe('Hello {missing}');
    expect(interpolate('Plain text')).toBe('Plain text');
  });

  it('selects singular for 1/-1 and plural for 0 and >=2', () => {
    const forms = { one: '1 album', other: '{count} albums' } as const;
    expect(plural(0, forms)).toBe('0 albums');
    expect(plural(1, forms)).toBe('1 album');
    expect(plural(-1, forms)).toBe('1 album');
    expect(plural(2, forms)).toBe('2 albums');
    expect(plural(10, forms)).toBe('10 albums');
  });

  it('supports both plain strings and plural entries in createTranslator', () => {
    const t = createTranslator({
      hello: 'Hi, {name}',
      items: { one: '1 item in {list}', other: '{count} items in {list}' },
    } as const);

    expect(t('hello', { name: 'Leo' })).toBe('Hi, Leo');
    expect(t('items', { count: 1, list: 'Queue' })).toBe('1 item in Queue');
    expect(t('items', { count: 3, list: 'Queue' })).toBe('3 items in Queue');
  });
});

function extractPlaceholders(template: string): string[] {
  const matches = new Set<string>();
  const regex = /\{([a-zA-Z0-9_]+)\}/g;
  let match: RegExpExecArray | null = regex.exec(template);
  while (match !== null) {
    if (match[1]) {
      matches.add(match[1]);
    }
    match = regex.exec(template);
  }
  return Array.from(matches).sort();
}

describe('message catalog parity', () => {
  it('has identical namespaces, keys, value shapes, and interpolation placeholders in pt-BR and en', () => {
    expect(NAMESPACES.length).toBeGreaterThanOrEqual(10);

    for (const namespace of NAMESPACES) {
      const ptCatalog: NamespaceCatalog = MESSAGES_BY_LOCALE['pt-BR'][namespace];
      const enCatalog: NamespaceCatalog = MESSAGES_BY_LOCALE.en[namespace];

      const ptKeys = Object.keys(ptCatalog).sort();
      const enKeys = Object.keys(enCatalog).sort();

      expect(enKeys, `Key mismatch in namespace "${namespace}"`).toEqual(ptKeys);

      for (const key of ptKeys) {
        const ptVal = ptCatalog[key];
        const enVal = enCatalog[key];

        if (isPluralForms(ptVal)) {
          expect(isPluralForms(enVal), `${namespace}.${key} must be PluralForms in en`).toBe(true);
          if (isPluralForms(enVal)) {
            expect(
              enVal.one.trim().length,
              `${namespace}.${key}.one must be non-empty`,
            ).toBeGreaterThan(0);
            expect(
              enVal.other.trim().length,
              `${namespace}.${key}.other must be non-empty`,
            ).toBeGreaterThan(0);
            expect(
              extractPlaceholders(enVal.other),
              `Placeholder mismatch in ${namespace}.${key}.other`,
            ).toEqual(extractPlaceholders(ptVal.other));
          }
        } else {
          expect(typeof ptVal, `${namespace}.${key} must be string in pt-BR`).toBe('string');
          expect(typeof enVal, `${namespace}.${key} must be string in en`).toBe('string');
          if (typeof ptVal === 'string' && typeof enVal === 'string') {
            expect(
              enVal.trim().length,
              `${namespace}.${key} must be non-empty in en`,
            ).toBeGreaterThan(0);
            expect(
              extractPlaceholders(enVal),
              `Placeholder mismatch in ${namespace}.${key}`,
            ).toEqual(extractPlaceholders(ptVal));
          }
        }
      }
    }
  });
});

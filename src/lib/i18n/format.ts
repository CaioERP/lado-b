export interface PluralForms {
  readonly one: string;
  readonly other: string;
}

export type MessageValue = string | PluralForms;
export type NamespaceCatalog = Record<string, MessageValue>;

export type MessageShape<T extends NamespaceCatalog> = {
  readonly [K in keyof T]: T[K] extends PluralForms ? PluralForms : string;
};

export type TranslationVars = Record<string, string | number>;

export type Translator<T extends NamespaceCatalog> = <K extends keyof T & string>(
  key: K,
  ...args: T[K] extends PluralForms
    ? [vars: TranslationVars & { count: number }]
    : [vars?: TranslationVars]
) => string;

export function isPluralForms(value: unknown): value is PluralForms {
  return (
    typeof value === 'object' &&
    value !== null &&
    'one' in value &&
    'other' in value &&
    typeof (value as PluralForms).one === 'string' &&
    typeof (value as PluralForms).other === 'string'
  );
}

/**
 * Replaces `{name}` placeholders in `template` using `vars`.
 * Unknown placeholders are left untouched so mistakes surface clearly in tests.
 */
export function interpolate(template: string, vars?: TranslationVars): string {
  if (!vars) {
    return template;
  }

  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key: string) => {
    if (Object.prototype.hasOwnProperty.call(vars, key)) {
      return String(vars[key]);
    }
    return match;
  });
}

/**
 * Picks singular (`one`) when `Math.abs(count) === 1` and plural (`other`) otherwise,
 * then interpolates `{count}` along with any extra `vars`.
 */
export function plural(count: number, forms: PluralForms, vars?: TranslationVars): string {
  const safeCount = Number.isFinite(count) ? count : 0;
  const template = Math.abs(safeCount) === 1 ? forms.one : forms.other;
  return interpolate(template, { count: safeCount, ...vars });
}

export function createTranslator<T extends NamespaceCatalog>(catalog: T): Translator<T> {
  return ((key: keyof T & string, vars?: TranslationVars) => {
    const entry = catalog[key];
    if (entry === undefined) {
      return key;
    }
    if (typeof entry === 'string') {
      return interpolate(entry, vars);
    }
    const count = typeof vars?.count === 'number' ? vars.count : 0;
    return plural(count, entry, vars);
  }) as Translator<T>;
}

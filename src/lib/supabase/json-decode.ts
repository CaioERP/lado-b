export type Decoder<T> = (raw: unknown) => T | null;

const OPTIONAL_BRAND = Symbol('optional');
const DEFAULT_BRAND = Symbol('default');
const FIELD_BRAND = Symbol('field');

export interface OptionalSpec<T> {
  readonly [OPTIONAL_BRAND]: true;
  readonly decode: Decoder<T>;
}

export interface DefaultSpec<T> {
  readonly [DEFAULT_BRAND]: true;
  readonly decode: Decoder<T>;
  readonly fallback: T;
}

export type FieldSpec<T = unknown> = Decoder<T> | OptionalSpec<T> | DefaultSpec<T>;

export interface MappedField<S extends FieldSpec<unknown> = FieldSpec<unknown>> {
  readonly [FIELD_BRAND]: true;
  readonly key: string;
  readonly spec: S;
}

export type ShapeEntry = FieldSpec<unknown> | MappedField<FieldSpec<unknown>>;

type InferFieldSpec<S> =
  S extends OptionalSpec<infer T>
    ? T | null
    : S extends DefaultSpec<infer T>
      ? T
      : S extends Decoder<infer T>
        ? T
        : never;

type InferShapeEntry<E> = E extends MappedField<infer S> ? InferFieldSpec<S> : InferFieldSpec<E>;

export type InferObject<Shape extends Record<string, ShapeEntry>> = {
  [K in keyof Shape]: InferShapeEntry<Shape[K]>;
};

function isPlainObject(raw: unknown): raw is Record<string, unknown> {
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw);
}

function isOptionalSpec(entry: FieldSpec<unknown>): entry is OptionalSpec<unknown> {
  return typeof entry === 'object' && entry !== null && OPTIONAL_BRAND in entry;
}

function isDefaultSpec(entry: FieldSpec<unknown>): entry is DefaultSpec<unknown> {
  return typeof entry === 'object' && entry !== null && DEFAULT_BRAND in entry;
}

function isMappedField(entry: ShapeEntry): entry is MappedField<FieldSpec<unknown>> {
  return typeof entry === 'object' && entry !== null && FIELD_BRAND in entry;
}

export const str: Decoder<string> = (raw) => {
  return typeof raw === 'string' && raw.trim().length > 0 ? raw : null;
};

export const num: Decoder<number> = (raw) => {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw === 'string' && raw.trim() !== '') {
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

export function optional<T>(decoder: Decoder<T>): OptionalSpec<T> {
  return {
    [OPTIONAL_BRAND]: true,
    decode: decoder,
  };
}

export function withDefault<T>(decoder: Decoder<T>, fallback: T): DefaultSpec<T> {
  return {
    [DEFAULT_BRAND]: true,
    decode: decoder,
    fallback,
  };
}

export function field<S extends FieldSpec<unknown>>(key: string, spec: S): MappedField<S> {
  return {
    [FIELD_BRAND]: true,
    key,
    spec,
  };
}

export function object<Shape extends Record<string, ShapeEntry>>(
  shape: Shape,
): Decoder<InferObject<Shape>> {
  const entries = Object.entries(shape);

  return (raw) => {
    if (!isPlainObject(raw)) {
      return null;
    }

    const result: Record<string, unknown> = {};

    for (const [outKey, entry] of entries) {
      const sourceKey = isMappedField(entry) ? entry.key : outKey;
      const spec = isMappedField(entry) ? entry.spec : entry;
      const rawValue = raw[sourceKey];

      if (isOptionalSpec(spec)) {
        result[outKey] = spec.decode(rawValue);
      } else if (isDefaultSpec(spec)) {
        const decoded = spec.decode(rawValue);
        result[outKey] = decoded !== null ? decoded : spec.fallback;
      } else {
        const decoded = spec(rawValue);
        if (decoded === null) {
          return null;
        }
        result[outKey] = decoded;
      }
    }

    return result as InferObject<Shape>;
  };
}

export function arrayOf<T>(decoder: Decoder<T>): (raw: unknown) => T[] {
  return (raw) => {
    if (!Array.isArray(raw)) {
      return [];
    }

    const items: T[] = [];
    for (const entry of raw) {
      const decoded = decoder(entry);
      if (decoded !== null) {
        items.push(decoded);
      }
    }
    return items;
  };
}

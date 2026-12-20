'use client';

import { useId, useMemo, useState, type ReactNode } from 'react';
import { Cover } from '@/components/ui/cover';
import { useTranslations } from '@/lib/i18n/client';

export interface PickerOption {
  /** What the form stores (an album id, or a review id). */
  id: string;
  title: string;
  artist: string;
  coverUrl: string | null;
  /** Optional score shown in the accessible name, e.g. "9.0". */
  score?: string | null;
}

interface AlbumPickerProps {
  /** Radio group name (unique per picker on the page). */
  name: string;
  legend: string;
  hint?: string;
  options: readonly PickerOption[];
  value: string | null;
  onChange: (next: string | null) => void;
  /** Label of the "no selection" radio; omit when the picker cannot be cleared. */
  noneLabel?: string;
  /** How many options show before the user searches. */
  initialCount?: number;
  /** Shows a search box (filters all `options`). */
  searchLabel?: string;
  searchPlaceholder?: string;
  searchNone?: string;
  emptyText: string;
}

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

/**
 * A radiogroup of albums (cover, title, artist). Native radios, so arrow keys, Space and the
 * form semantics come for free. The search box filters every option; with no query only the
 * first `initialCount` show (plus the selected one, so it never disappears).
 */
export function AlbumPicker({
  name,
  legend,
  hint,
  options,
  value,
  onChange,
  noneLabel,
  initialCount = 12,
  searchLabel,
  searchPlaceholder,
  searchNone,
  emptyText,
}: AlbumPickerProps) {
  const t = useTranslations('profileLook');
  const searchId = useId();
  const [query, setQuery] = useState('');

  const visible = useMemo(() => {
    const needle = normalize(query);
    if (needle) {
      return options.filter((option) =>
        normalize(`${option.title} ${option.artist}`).includes(needle),
      );
    }
    const head = options.slice(0, initialCount);
    const selected = value ? options.find((option) => option.id === value) : undefined;
    if (selected && !head.some((option) => option.id === selected.id)) {
      return [selected, ...head];
    }
    return head;
  }, [initialCount, options, query, value]);

  const showSearch = Boolean(searchLabel) && options.length > initialCount;

  return (
    <fieldset className="space-y-2.5">
      <legend className="text-body font-semibold text-papel">{legend}</legend>
      {hint ? <p className="text-caption text-encarte">{hint}</p> : null}

      {showSearch ? (
        <div className="space-y-1.5">
          <label htmlFor={searchId} className="text-caption text-encarte">
            {searchLabel}
          </label>
          <input
            id={searchId}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={searchPlaceholder}
            autoComplete="off"
            className="min-h-11 w-full rounded-control border border-borda-controle bg-capa px-3 text-body text-papel placeholder:text-encarte/70 focus:border-papel focus:outline-none"
          />
        </div>
      ) : null}

      {options.length === 0 ? (
        <p className="text-caption text-encarte">{emptyText}</p>
      ) : (
        <div role="radiogroup" aria-label={legend} className="space-y-1.5">
          {noneLabel ? (
            <PickerRow
              name={name}
              id={`${name}-none`}
              checked={value === null}
              onSelect={() => onChange(null)}
              label={noneLabel}
            >
              <span className="text-body text-papel">{noneLabel}</span>
            </PickerRow>
          ) : null}

          {visible.map((option) => {
            const label = option.score
              ? t('albumOptionScore', {
                  title: option.title,
                  artist: option.artist,
                  score: option.score,
                })
              : t('albumOption', { title: option.title, artist: option.artist });
            return (
              <PickerRow
                key={option.id}
                name={name}
                id={`${name}-${option.id}`}
                checked={value === option.id}
                onSelect={() => onChange(option.id)}
                label={label}
              >
                <Cover
                  src={option.coverUrl}
                  alt=""
                  size="xs"
                  seed={`${option.artist}-${option.title}`}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-semibold text-papel">
                    {option.title}
                  </span>
                  <span className="block truncate text-caption text-encarte">{option.artist}</span>
                </span>
                {option.score ? (
                  <span className="shrink-0 text-caption tabular-nums text-encarte">
                    {option.score}
                  </span>
                ) : null}
              </PickerRow>
            );
          })}

          {query && visible.length === 0 ? (
            <p className="text-caption text-encarte">{searchNone}</p>
          ) : null}
        </div>
      )}
    </fieldset>
  );
}

interface PickerRowProps {
  name: string;
  id: string;
  checked: boolean;
  onSelect: () => void;
  label: string;
  children: ReactNode;
}

function PickerRow({ name, id, checked, onSelect, label, children }: PickerRowProps) {
  return (
    <label
      htmlFor={id}
      className={[
        'relative flex min-h-11 cursor-pointer items-center gap-3 rounded-control border px-2 py-1.5 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-papel',
        checked ? 'border-papel bg-capa' : 'border-linha hover:bg-capa/60',
      ].join(' ')}
    >
      <input
        id={id}
        type="radio"
        name={name}
        checked={checked}
        onChange={onSelect}
        aria-label={label}
        className="sr-only"
      />
      {children}
      <span
        aria-hidden="true"
        className={[
          'ml-auto h-4 w-4 shrink-0 rounded-pill border',
          checked ? 'border-papel bg-papel' : 'border-borda-controle',
        ].join(' ')}
      />
    </label>
  );
}

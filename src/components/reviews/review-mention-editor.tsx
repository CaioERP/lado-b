'use client';

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { Sheet } from '@/components/ui/sheet';
import {
  applyDisplayTextEdit,
  detectActiveMentionTrigger,
  insertMentionInDoc,
  parseRawToEditorDoc,
  serializeEditorDoc,
  type ActiveMentionTrigger,
  type EditorMentionDoc,
  type MentionAlbumSuggestion,
  type MentionUserSuggestion,
  type ReviewMentionToken,
} from '@/lib/domain/mentions';
import { useTranslations } from '@/lib/i18n/client';

export interface ReviewMentionEditorProps {
  id: string;
  name?: string;
  value: string;
  onChange: (nextRaw: string) => void;
  maxLength: number;
  placeholder?: string;
  disabled?: boolean;
  /** Optional extra footer rendered right below the mention buttons. */
  footerExtra?: ReactNode;
}

type PickerMode = 'album' | 'user';

function toAlbumToken(album: MentionAlbumSuggestion): ReviewMentionToken {
  if (album.albumId) {
    return { kind: 'album', albumId: album.albumId, label: album.title };
  }
  return { kind: 'deezer', deezerId: album.deezerId, label: album.title };
}

function toUserToken(user: MentionUserSuggestion): ReviewMentionToken {
  return { kind: 'user', userId: user.id, label: user.displayName };
}

export function ReviewMentionEditor({
  id,
  name = 'body',
  value,
  onChange,
  maxLength,
  placeholder,
  disabled = false,
  footerExtra,
}: ReviewMentionEditorProps) {
  const t = useTranslations('review');
  const listboxId = useId();
  const pickerInputId = useId();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const pickerInputRef = useRef<HTMLInputElement>(null);
  const savedSelectionRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });

  const [docState, setDocState] = useState<{ raw: string; doc: EditorMentionDoc }>(() => ({
    raw: value,
    doc: parseRawToEditorDoc(value),
  }));
  const doc = docState.raw === value ? docState.doc : parseRawToEditorDoc(value);

  const [activeTrigger, setActiveTrigger] = useState<ActiveMentionTrigger | null>(null);
  const [inlineUsers, setInlineUsers] = useState<MentionUserSuggestion[]>([]);
  const [inlineAlbums, setInlineAlbums] = useState<MentionAlbumSuggestion[]>([]);
  const [inlineLoading, setInlineLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [limitNotice, setLimitNotice] = useState<string | null>(null);

  const [pickerMode, setPickerMode] = useState<PickerMode | null>(null);
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerUsers, setPickerUsers] = useState<MentionUserSuggestion[]>([]);
  const [pickerAlbums, setPickerAlbums] = useState<MentionAlbumSuggestion[]>([]);
  const [pickerLoading, setPickerLoading] = useState(false);

  // Fetch inline autocomplete suggestions when # or @ trigger is active.
  useEffect(() => {
    if (!activeTrigger) {
      return;
    }

    const controller = new AbortController();
    const delayMs = activeTrigger.query.length === 0 ? 0 : 180;
    const endpoint =
      activeTrigger.trigger === '@'
        ? `/api/mentions/users?q=${encodeURIComponent(activeTrigger.query)}`
        : `/api/mentions/albums?q=${encodeURIComponent(activeTrigger.query)}`;

    const timer = window.setTimeout(async () => {
      setInlineLoading(true);
      try {
        const res = await fetch(endpoint, { signal: controller.signal });
        if (!res.ok) {
          return;
        }
        const payload = (await res.json()) as {
          users?: MentionUserSuggestion[];
          albums?: MentionAlbumSuggestion[];
        };
        if (controller.signal.aborted) {
          return;
        }
        if (activeTrigger.trigger === '@') {
          setInlineUsers(Array.isArray(payload.users) ? payload.users : []);
        } else {
          setInlineAlbums(Array.isArray(payload.albums) ? payload.albums : []);
        }
        setActiveIndex(0);
      } catch {
        // Ignore aborts and transient network errors so typing never breaks.
      } finally {
        if (!controller.signal.aborted) {
          setInlineLoading(false);
        }
      }
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [activeTrigger]);

  // Fetch search sheet suggestions when "Citar disco" or "Marcar pessoa" sheet is open.
  useEffect(() => {
    if (!pickerMode) {
      return;
    }

    const controller = new AbortController();
    const trimmed = pickerQuery.trim();
    const delayMs = trimmed.length === 0 ? 0 : 180;
    const endpoint =
      pickerMode === 'user'
        ? `/api/mentions/users?q=${encodeURIComponent(trimmed)}`
        : `/api/mentions/albums?q=${encodeURIComponent(trimmed)}`;

    const timer = window.setTimeout(async () => {
      setPickerLoading(true);
      try {
        const res = await fetch(endpoint, { signal: controller.signal });
        if (!res.ok) {
          return;
        }
        const payload = (await res.json()) as {
          users?: MentionUserSuggestion[];
          albums?: MentionAlbumSuggestion[];
        };
        if (controller.signal.aborted) {
          return;
        }
        if (pickerMode === 'user') {
          setPickerUsers(Array.isArray(payload.users) ? payload.users : []);
        } else {
          setPickerAlbums(Array.isArray(payload.albums) ? payload.albums : []);
        }
      } catch {
        // Ignore aborts and transient network errors.
      } finally {
        if (!controller.signal.aborted) {
          setPickerLoading(false);
        }
      }
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [pickerMode, pickerQuery]);

  // Auto-focus picker search input when sheet opens.
  useEffect(() => {
    if (!pickerMode) {
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      pickerInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [pickerMode]);

  function commitDoc(nextDoc: EditorMentionDoc): boolean {
    const nextRaw = serializeEditorDoc(nextDoc);
    if (nextRaw.length > maxLength) {
      setLimitNotice(t('mentionLimitReached', { max: maxLength }));
      return false;
    }
    setLimitNotice(null);
    setDocState({ raw: nextRaw, doc: nextDoc });
    onChange(nextRaw);
    return true;
  }

  function updateSelectionSnapshot() {
    const textarea = textareaRef.current;
    if (!textarea) {
      return;
    }
    savedSelectionRef.current = {
      start: textarea.selectionStart ?? doc.displayText.length,
      end: textarea.selectionEnd ?? doc.displayText.length,
    };
  }

  function syncTriggerFromTextarea(nextDoc: EditorMentionDoc, cursorPos: number) {
    const trigger = detectActiveMentionTrigger(nextDoc.displayText, cursorPos, nextDoc.spans);
    setActiveTrigger(trigger);
    if (!trigger) {
      setInlineUsers([]);
      setInlineAlbums([]);
      setInlineLoading(false);
    }
  }

  function handleTextChange(nextDisplayText: string, cursorPos: number) {
    const nextDoc = applyDisplayTextEdit(doc, nextDisplayText);
    if (!commitDoc(nextDoc)) {
      return;
    }
    savedSelectionRef.current = { start: cursorPos, end: cursorPos };
    syncTriggerFromTextarea(nextDoc, cursorPos);
  }

  function insertTokenAtRange(rangeStart: number, rangeEnd: number, token: ReviewMentionToken) {
    const { doc: nextDoc, nextCursor } = insertMentionInDoc(doc, rangeStart, rangeEnd, token);
    if (!commitDoc(nextDoc)) {
      return;
    }
    setActiveTrigger(null);
    setInlineUsers([]);
    setInlineAlbums([]);
    setPickerMode(null);
    setPickerQuery('');
    savedSelectionRef.current = { start: nextCursor, end: nextCursor };

    window.requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (textarea) {
        textarea.focus();
        textarea.setSelectionRange(nextCursor, nextCursor);
      }
    });
  }

  function handleSelectInlineUser(user: MentionUserSuggestion) {
    if (!activeTrigger) {
      return;
    }
    insertTokenAtRange(activeTrigger.start, activeTrigger.end, toUserToken(user));
  }

  function handleSelectInlineAlbum(album: MentionAlbumSuggestion) {
    if (!activeTrigger) {
      return;
    }
    insertTokenAtRange(activeTrigger.start, activeTrigger.end, toAlbumToken(album));
  }

  function handleOpenPicker(mode: PickerMode) {
    const textarea = textareaRef.current;
    if (textarea) {
      savedSelectionRef.current = {
        start: textarea.selectionStart ?? doc.displayText.length,
        end: textarea.selectionEnd ?? doc.displayText.length,
      };
    } else {
      savedSelectionRef.current = {
        start: doc.displayText.length,
        end: doc.displayText.length,
      };
    }
    setActiveTrigger(null);
    setPickerQuery('');
    setPickerUsers([]);
    setPickerAlbums([]);
    setPickerMode(mode);
  }

  const inlineItemsCount =
    activeTrigger?.trigger === '@'
      ? inlineUsers.length
      : activeTrigger?.trigger === '#'
        ? inlineAlbums.length
        : 0;
  const clampedActiveIndex =
    inlineItemsCount > 0 ? Math.min(activeIndex, inlineItemsCount - 1) : 0;
  const showInlinePopup = Boolean(activeTrigger);

  function handleTextareaKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (!showInlinePopup || !activeTrigger) {
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setActiveTrigger(null);
      setInlineUsers([]);
      setInlineAlbums([]);
      return;
    }

    if (inlineItemsCount === 0) {
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % inlineItemsCount);
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + inlineItemsCount) % inlineItemsCount);
      return;
    }

    if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault();
      if (activeTrigger.trigger === '@') {
        const picked = inlineUsers[clampedActiveIndex];
        if (picked) {
          handleSelectInlineUser(picked);
        }
      } else {
        const picked = inlineAlbums[clampedActiveIndex];
        if (picked) {
          handleSelectInlineAlbum(picked);
        }
      }
    }
  }

  const mirrorSegments = useMemo(() => {
    if (!doc.displayText) {
      return null;
    }
    const sorted = [...doc.spans].sort((a, b) => a.start - b.start);
    const nodes: ReactNode[] = [];
    let cursor = 0;

    for (const span of sorted) {
      if (span.start < cursor || span.end > doc.displayText.length) {
        continue;
      }
      if (span.start > cursor) {
        nodes.push(
          <span key={`t-${cursor}`}>{doc.displayText.slice(cursor, span.start)}</span>,
        );
      }
      const chunk = doc.displayText.slice(span.start, span.end);
      nodes.push(
        <span
          key={`m-${span.start}`}
          className={
            span.token.kind === 'user'
              ? 'rounded-[4px] bg-contraponto/20 text-contraponto'
              : 'rounded-[4px] bg-papel/15 text-papel underline decoration-papel/60 underline-offset-2'
          }
        >
          {chunk}
        </span>,
      );
      cursor = span.end;
    }

    if (cursor < doc.displayText.length) {
      nodes.push(<span key={`t-${cursor}`}>{doc.displayText.slice(cursor)}</span>);
    }

    return nodes;
  }, [doc]);

  function formatRelationBadge(relation: MentionUserSuggestion['relation']): string | null {
    if (relation === 'both' || relation === 'following') {
      return t('mentionRelationFollowing');
    }
    if (relation === 'group') {
      return t('mentionRelationGroup');
    }
    return null;
  }

  const activeDescendantId =
    showInlinePopup && inlineItemsCount > 0
      ? `${listboxId}-opt-${clampedActiveIndex}`
      : undefined;

  return (
    <div className="space-y-2">
      <div className="relative">
        {/* CSS Grid stack keeps mirror backdrop and textarea pixel-locked with zero scroll drift. */}
        <div className="grid max-h-64 min-h-[7rem] overflow-y-auto rounded-control border border-borda-controle bg-vinil focus-within:border-agulha">
          <div
            aria-hidden="true"
            data-testid="review-mention-mirror"
            className="pointer-events-none col-start-1 row-start-1 whitespace-pre-wrap break-words px-3.5 py-2.5 text-body font-normal text-papel"
          >
            {mirrorSegments}
            {'\u200b'}
          </div>
          <textarea
            ref={textareaRef}
            id={id}
            name={name}
            rows={4}
            disabled={disabled}
            value={doc.displayText}
            onChange={(event) => {
              const cursor = event.target.selectionStart ?? event.target.value.length;
              handleTextChange(event.target.value, cursor);
            }}
            onClick={() => {
              updateSelectionSnapshot();
              const cursor = textareaRef.current?.selectionStart;
              if (cursor !== undefined) {
                syncTriggerFromTextarea(doc, cursor);
              }
            }}
            onKeyUp={() => {
              updateSelectionSnapshot();
            }}
            onSelect={updateSelectionSnapshot}
            onKeyDown={handleTextareaKeyDown}
            role={showInlinePopup ? 'combobox' : undefined}
            aria-expanded={showInlinePopup ? true : undefined}
            aria-controls={showInlinePopup ? listboxId : undefined}
            aria-activedescendant={activeDescendantId}
            aria-autocomplete={showInlinePopup ? 'list' : undefined}
            placeholder={placeholder}
            className="col-start-1 row-start-1 w-full resize-none overflow-hidden bg-transparent px-3.5 py-2.5 text-body font-normal text-transparent caret-papel placeholder:text-encarte selection:bg-contraponto/30 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          />
        </div>

        {showInlinePopup && activeTrigger ? (
          <div
            id={listboxId}
            role="listbox"
            aria-label={t('mentionSuggestionsAria')}
            data-testid="mention-inline-suggestions"
            className="mt-1.5 max-h-60 overflow-y-auto rounded-control border border-borda-controle bg-capa p-1"
          >
            {inlineLoading && inlineItemsCount === 0 ? (
              <p className="px-3 py-2 text-caption text-encarte">{t('mentionSearching')}</p>
            ) : activeTrigger.trigger === '@' ? (
              inlineUsers.length === 0 ? (
                <p className="px-3 py-2 text-caption text-encarte">
                  {activeTrigger.query
                    ? t('mentionPersonNoResults', { query: activeTrigger.query })
                    : t('mentionPersonEmptyPrompt')}
                </p>
              ) : (
                inlineUsers.map((person, index) => {
                  const isHighlighted = index === clampedActiveIndex;
                  const relationLabel = formatRelationBadge(person.relation);
                  return (
                    <button
                      key={person.id}
                      id={`${listboxId}-opt-${index}`}
                      type="button"
                      role="option"
                      aria-selected={isHighlighted}
                      onMouseDown={(event) => {
                        event.preventDefault();
                        handleSelectInlineUser(person);
                      }}
                      className={[
                        'flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-[8px] px-2.5 py-1.5 text-left transition-colors',
                        isHighlighted ? 'bg-linha text-papel' : 'text-papel hover:bg-linha/70',
                      ].join(' ')}
                    >
                      <Avatar
                        name={person.displayName}
                        src={person.avatarUrl}
                        color={person.avatarColor}
                        size="sm"
                        decorative
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-caption font-semibold text-papel">
                          {person.displayName}
                        </span>
                        <span className="block truncate text-[0.75rem] text-encarte">
                          @{person.username}
                        </span>
                      </span>
                      {relationLabel ? (
                        <span className="shrink-0 rounded-pill border border-linha px-2 py-0.5 text-[0.75rem] text-encarte">
                          {relationLabel}
                        </span>
                      ) : null}
                    </button>
                  );
                })
              )
            ) : inlineAlbums.length === 0 ? (
              <p className="px-3 py-2 text-caption text-encarte">
                {activeTrigger.query
                  ? t('citeAlbumNoResults', { query: activeTrigger.query })
                  : t('citeAlbumEmptyPrompt')}
              </p>
            ) : (
              inlineAlbums.map((album, index) => {
                const isHighlighted = index === clampedActiveIndex;
                return (
                  <button
                    key={album.albumId ?? `deezer-${album.deezerId}`}
                    id={`${listboxId}-opt-${index}`}
                    type="button"
                    role="option"
                    aria-selected={isHighlighted}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      handleSelectInlineAlbum(album);
                    }}
                    className={[
                      'flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-[8px] px-2.5 py-1.5 text-left transition-colors',
                      isHighlighted ? 'bg-linha text-papel' : 'text-papel hover:bg-linha/70',
                    ].join(' ')}
                  >
                    <Cover
                      src={album.coverUrl}
                      alt=""
                      size="sm"
                      seed={`${album.artist}-${album.title}`}
                      className="h-9 w-9 shrink-0"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-caption font-semibold text-papel">
                        {album.title}
                      </span>
                      <span className="block truncate text-[0.75rem] text-encarte">
                        {album.year ? `${album.artist} · ${album.year}` : album.artist}
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        ) : null}
      </div>

      {limitNotice ? (
        <p role="alert" className="text-caption text-atrito">
          {limitNotice}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={disabled}
          data-testid="mention-cite-album-btn"
          onClick={() => handleOpenPicker('album')}
          className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-control border border-borda-controle bg-vinil px-3 py-2 text-caption font-medium text-encarte transition-colors hover:border-papel/60 hover:text-papel disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span aria-hidden="true" className="font-semibold text-papel/80">
            #
          </span>
          <span>{t('citeAlbumButton')}</span>
        </button>

        <button
          type="button"
          disabled={disabled}
          data-testid="mention-tag-person-btn"
          onClick={() => handleOpenPicker('user')}
          className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-control border border-borda-controle bg-vinil px-3 py-2 text-caption font-medium text-encarte transition-colors hover:border-contraponto/70 hover:text-contraponto disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span aria-hidden="true" className="font-semibold text-contraponto">
            @
          </span>
          <span>{t('mentionPersonButton')}</span>
        </button>
      </div>

      {footerExtra}

      <Sheet
        open={pickerMode !== null}
        onClose={() => {
          setPickerMode(null);
          setPickerQuery('');
        }}
        title={pickerMode === 'user' ? t('mentionPersonSheetTitle') : t('citeAlbumSheetTitle')}
        description={
          pickerMode === 'user'
            ? t('mentionPersonSheetDescription')
            : t('citeAlbumSheetDescription')
        }
      >
        <div className="space-y-4">
          <div>
            <label htmlFor={pickerInputId} className="sr-only">
              {pickerMode === 'user' ? t('mentionPersonSearchLabel') : t('citeAlbumSearchLabel')}
            </label>
            <input
              ref={pickerInputRef}
              id={pickerInputId}
              type="search"
              value={pickerQuery}
              onChange={(event) => setPickerQuery(event.target.value)}
              placeholder={
                pickerMode === 'user'
                  ? t('mentionPersonSearchPlaceholder')
                  : t('citeAlbumSearchPlaceholder')
              }
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              className="min-h-11 w-full rounded-control border border-borda-controle bg-vinil px-3.5 py-2.5 text-body text-papel placeholder:text-encarte focus:border-agulha"
            />
          </div>

          {pickerLoading ? (
            <p className="text-caption text-encarte">{t('mentionSearching')}</p>
          ) : pickerMode === 'user' ? (
            pickerUsers.length === 0 ? (
              <p className="text-caption text-encarte">
                {pickerQuery.trim()
                  ? t('mentionPersonNoResults', { query: pickerQuery.trim() })
                  : t('mentionPersonEmptyPrompt')}
              </p>
            ) : (
              <ul className="divide-y divide-linha">
                {pickerUsers.map((person) => {
                  const relationLabel = formatRelationBadge(person.relation);
                  return (
                    <li key={person.id}>
                      <button
                        type="button"
                        onClick={() => {
                          const { start, end } = savedSelectionRef.current;
                          insertTokenAtRange(start, end, toUserToken(person));
                        }}
                        className="flex min-h-11 w-full cursor-pointer items-center gap-3 py-2.5 text-left transition-colors hover:bg-vinil/60"
                      >
                        <Avatar
                          name={person.displayName}
                          src={person.avatarUrl}
                          color={person.avatarColor}
                          size="sm"
                          decorative
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-body font-semibold text-papel">
                            {person.displayName}
                          </span>
                          <span className="block truncate text-caption text-encarte">
                            @{person.username}
                          </span>
                        </span>
                        {relationLabel ? (
                          <span className="shrink-0 rounded-pill border border-linha px-2.5 py-0.5 text-caption text-encarte">
                            {relationLabel}
                          </span>
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )
          ) : pickerAlbums.length === 0 ? (
            <p className="text-caption text-encarte">
              {pickerQuery.trim()
                ? t('citeAlbumNoResults', { query: pickerQuery.trim() })
                : t('citeAlbumEmptyPrompt')}
            </p>
          ) : (
            <ul className="divide-y divide-linha">
              {pickerAlbums.map((album) => (
                <li key={album.albumId ?? `deezer-${album.deezerId}`}>
                  <button
                    type="button"
                    onClick={() => {
                      const { start, end } = savedSelectionRef.current;
                      insertTokenAtRange(start, end, toAlbumToken(album));
                    }}
                    className="flex min-h-11 w-full cursor-pointer items-center gap-3 py-2.5 text-left transition-colors hover:bg-vinil/60"
                  >
                    <Cover
                      src={album.coverUrl}
                      alt=""
                      size="sm"
                      seed={`${album.artist}-${album.title}`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body font-semibold text-papel">
                        {album.title}
                      </span>
                      <span className="block truncate text-caption text-encarte">
                        {album.year ? `${album.artist} · ${album.year}` : album.artist}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Sheet>
    </div>
  );
}

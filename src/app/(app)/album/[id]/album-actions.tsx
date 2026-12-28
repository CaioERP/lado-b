'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from 'react';
import { MemberTagPicker } from '@/components/groups/member-tag-picker';
import { useListenQueue } from '@/components/queue/use-listen-queue';
import { Button } from '@/components/ui/button';
import { List } from '@/components/ui/list-row';
import { Sheet } from '@/components/ui/sheet';
import { addAlbumToGroupAction } from '@/lib/actions/group';
import { toggleListenQueueAction } from '@/lib/actions/queue';
import { pinTopAlbumAction, unpinTopAlbumAction } from '@/lib/actions/top-albums';
import type { ViewerGroupAlbumOption } from '@/lib/data/groups';
import { formatMemberCount, GROUP_ALBUM_NOTE_MAX_LENGTH } from '@/lib/domain/group';
import type { StreamingLinks } from '@/lib/domain/streaming';
import { useLocale, useTranslations } from '@/lib/i18n/client';
import { useAlbumRating } from './album-rating-context';

interface AlbumActionsProps {
  albumId: string;
  albumTitle: string;
  streaming: StreamingLinks;
  initialInQueue: boolean;
  initialPinnedPosition: number | null;
  initialGroups: ViewerGroupAlbumOption[];
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      aria-hidden="true"
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      className={['shrink-0 transition-transform', open ? 'rotate-180' : ''].join(' ')}
    >
      <path
        d="M3.5 5.25L7 8.75L10.5 5.25"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function MoreIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none">
      <circle cx="4" cy="9" r="1.4" fill="currentColor" />
      <circle cx="9" cy="9" r="1.4" fill="currentColor" />
      <circle cx="14" cy="9" r="1.4" fill="currentColor" />
    </svg>
  );
}

export function AlbumActions({
  albumId,
  albumTitle,
  streaming,
  initialInQueue,
  initialPinnedPosition,
  initialGroups,
}: AlbumActionsProps) {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations('album');
  const tCommon = useTranslations('common');
  const { savedReview } = useAlbumRating();
  const hasReview = Boolean(savedReview);

  const listenMenuId = useId();
  const moreMenuId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const listenTriggerRef = useRef<HTMLButtonElement>(null);
  const moreTriggerRef = useRef<HTMLButtonElement>(null);

  const [listenOpen, setListenOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const {
    inQueue,
    isPending: isQueuePending,
    run: runQueue,
  } = useListenQueue(initialInQueue, { optimistic: true });
  const [pinnedPosition, setPinnedPosition] = useState<number | null>(initialPinnedPosition);
  const [groups, setGroups] = useState<ViewerGroupAlbumOption[]>(initialGroups);
  const [groupSheetOpen, setGroupSheetOpen] = useState(false);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(
    () => initialGroups.find((g) => !g.hasAlbum)?.id ?? null,
  );
  const [groupNote, setGroupNote] = useState('');
  const [taggedMemberIds, setTaggedMemberIds] = useState<string[]>([]);
  const [groupError, setGroupError] = useState<string | null>(null);
  const [groupNotice, setGroupNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isTopPending, startTopTransition] = useTransition();
  const [isGroupPending, startGroupTransition] = useTransition();

  useEffect(() => {
    if (!listenOpen && !moreOpen) {
      return;
    }

    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') {
        if (moreOpen) {
          setMoreOpen(false);
          moreTriggerRef.current?.focus();
        } else if (listenOpen) {
          setListenOpen(false);
          listenTriggerRef.current?.focus();
        }
      }
    }

    function handlePointerDown(event: MouseEvent) {
      if (
        containerRef.current &&
        event.target instanceof Node &&
        !containerRef.current.contains(event.target)
      ) {
        setListenOpen(false);
        setMoreOpen(false);
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [listenOpen, moreOpen]);

  function handleQueueToggle() {
    if (isQueuePending) {
      return;
    }

    setError(null);
    setNotice(null);
    const next = !inQueue;
    runQueue(next, () => toggleListenQueueAction(albumId, next), {
      onSuccess: (result) => {
        setNotice((result.inQueue ?? next) ? t('addedToQueue') : t('removedFromQueue'));
      },
      onFailure: setError,
    });
  }

  function handleTopToggle() {
    setMoreOpen(false);
    setError(null);
    setNotice(null);
    const currentlyPinned = pinnedPosition !== null;

    startTopTransition(async () => {
      if (currentlyPinned) {
        const result = await unpinTopAlbumAction(albumId);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setPinnedPosition(null);
        setNotice(t('removedFromTop4'));
      } else {
        const result = await pinTopAlbumAction(albumId);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setPinnedPosition(result.position);
        setNotice(t('pinnedToTop4'));
      }
    });
  }

  function handleOpenGroupSheet() {
    setMoreOpen(false);
    setGroupError(null);
    setGroupNotice(null);
    const firstAvailable = groups.find((g) => !g.hasAlbum)?.id ?? null;
    setSelectedGroupId(firstAvailable);
    setGroupNote('');
    setTaggedMemberIds([]);
    setGroupSheetOpen(true);
  }

  function handleAddToGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedGroupId) {
      return;
    }

    const trimmedNote = groupNote.trim();
    if (trimmedNote.length > GROUP_ALBUM_NOTE_MAX_LENGTH) {
      setGroupError(t('groupNoteTooLong', { max: GROUP_ALBUM_NOTE_MAX_LENGTH }));
      return;
    }

    setGroupError(null);
    setGroupNotice(null);
    const targetGroup = groups.find((g) => g.id === selectedGroupId);

    startGroupTransition(async () => {
      const result = await addAlbumToGroupAction(
        selectedGroupId,
        albumId,
        trimmedNote || null,
        taggedMemberIds,
      );
      if (!result.ok) {
        setGroupError(result.error);
        return;
      }

      const nextGroups = groups.map((g) =>
        g.id === selectedGroupId ? { ...g, hasAlbum: true } : g,
      );
      setGroups(nextGroups);
      setSelectedGroupId(nextGroups.find((g) => !g.hasAlbum)?.id ?? null);
      setGroupNote('');
      setTaggedMemberIds([]);
      setGroupNotice(
        targetGroup
          ? t('addedToGroupNamed', { groupName: targetGroup.name })
          : t('addedToGroupGeneric'),
      );
      router.refresh();
    });
  }

  const isPinned = pinnedPosition !== null;
  const hasAvailableGroup = groups.some((g) => !g.hasAlbum);
  const selectedGroup = groups.find((g) => g.id === selectedGroupId) ?? null;

  return (
    <div ref={containerRef} className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          ref={listenTriggerRef}
          type="button"
          aria-expanded={listenOpen}
          aria-controls={listenMenuId}
          onClick={() => {
            setMoreOpen(false);
            setListenOpen((prev) => !prev);
          }}
          className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-control border border-borda-controle bg-capa px-3.5 py-2 text-caption font-semibold text-papel transition-colors hover:bg-linha"
        >
          <span>{t('listenOn')}</span>
          <ChevronIcon open={listenOpen} />
        </button>

        <button
          type="button"
          aria-pressed={inQueue}
          disabled={isQueuePending}
          onClick={handleQueueToggle}
          className={[
            'inline-flex min-h-11 cursor-pointer items-center rounded-control border px-3.5 py-2 text-caption font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50',
            inQueue
              ? 'border-agulha/50 bg-capa text-agulha hover:border-agulha'
              : 'border-borda-controle bg-vinil text-papel hover:border-encarte hover:bg-capa',
          ].join(' ')}
        >
          {inQueue ? t('inQueue') : t('wantToListen')}
        </button>

        <div className="relative">
          <button
            ref={moreTriggerRef}
            type="button"
            data-testid="album-more-actions"
            aria-label={t('moreActionsAria')}
            aria-expanded={moreOpen}
            aria-controls={moreMenuId}
            onClick={() => {
              setListenOpen(false);
              setMoreOpen((prev) => !prev);
            }}
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-control border border-borda-controle bg-vinil text-encarte transition-colors hover:border-encarte hover:bg-capa hover:text-papel"
          >
            <MoreIcon />
          </button>

          {moreOpen ? (
            <div
              id={moreMenuId}
              className="absolute left-0 z-20 mt-2 min-w-52 rounded-control border border-borda-controle bg-capa p-1.5"
            >
              <ul aria-label={t('moreActionsMenuAria')} className="space-y-0.5">
                {hasReview ? (
                  <li>
                    <button
                      type="button"
                      aria-pressed={isPinned}
                      disabled={isTopPending}
                      onClick={handleTopToggle}
                      className={[
                        'flex min-h-11 w-full cursor-pointer items-center rounded-[8px] px-3 text-left text-caption font-semibold transition-colors hover:bg-linha disabled:cursor-not-allowed disabled:opacity-50',
                        isPinned ? 'text-agulha' : 'text-papel',
                      ].join(' ')}
                    >
                      {isPinned ? t('inTop4', { position: pinnedPosition }) : t('pinToTop4')}
                    </button>
                  </li>
                ) : null}

                <li>
                  <button
                    type="button"
                    onClick={handleOpenGroupSheet}
                    className="flex min-h-11 w-full cursor-pointer items-center rounded-[8px] px-3 text-left text-caption font-semibold text-papel transition-colors hover:bg-linha"
                  >
                    {t('addToGroup')}
                  </button>
                </li>
              </ul>
            </div>
          ) : null}
        </div>
      </div>

      {listenOpen ? (
        <div
          id={listenMenuId}
          aria-label={t('streamingServicesAria')}
          className="flex flex-wrap items-center gap-2 rounded-control border border-linha bg-capa p-2"
        >
          <a
            href={streaming.deezer}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setListenOpen(false)}
            className="inline-flex min-h-11 items-center justify-center rounded-control border border-borda-controle bg-vinil px-3.5 py-2 text-caption font-semibold text-papel transition-colors hover:border-papel/70 hover:bg-linha/60"
          >
            Deezer
          </a>
          <a
            href={streaming.spotify}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setListenOpen(false)}
            className="inline-flex min-h-11 items-center justify-center rounded-control border border-borda-controle bg-vinil px-3.5 py-2 text-caption font-semibold text-papel transition-colors hover:border-papel/70 hover:bg-linha/60"
          >
            Spotify
          </a>
          <a
            href={streaming.youtubeMusic}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setListenOpen(false)}
            className="inline-flex min-h-11 items-center justify-center rounded-control border border-borda-controle bg-vinil px-3.5 py-2 text-caption font-semibold text-papel transition-colors hover:border-papel/70 hover:bg-linha/60"
          >
            YouTube Music
          </a>
        </div>
      ) : null}

      {notice ? (
        <p role="status" aria-live="polite" className="text-caption text-agulha">
          {notice}
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="text-caption text-atrito">
          {error}
        </p>
      ) : null}

      <Sheet
        open={groupSheetOpen}
        onClose={() => {
          if (!isGroupPending) {
            setGroupSheetOpen(false);
          }
        }}
        title={t('addToGroup')}
        description={t('addToGroupDescription', { albumTitle })}
      >
        {groups.length === 0 ? (
          <div className="space-y-4">
            <p className="text-body text-encarte">{t('noGroupsMessage')}</p>
            <Link
              href="/grupos"
              className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold text-vinil transition-colors hover:bg-agulha/90"
            >
              {t('goToGroupsCta')}
            </Link>
          </div>
        ) : (
          <form onSubmit={handleAddToGroup} className="space-y-4">
            <List aria-label={t('yourGroupsAria')}>
              {groups.map((group) => {
                const isSelected = selectedGroupId === group.id;
                return (
                  <li key={group.id} className="py-2.5">
                    {group.hasAlbum ? (
                      <div className="flex min-h-11 items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-body font-semibold text-papel">
                            {group.name}
                          </p>
                          <p className="text-caption tabular-nums text-encarte">
                            {formatMemberCount(group.memberCount, locale)}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="text-caption font-semibold text-contraponto">
                            {t('alreadyInGroup')}
                          </span>
                          <Link
                            href={`/grupos/${group.id}`}
                            className="inline-flex min-h-11 items-center px-1.5 text-caption text-encarte underline underline-offset-4 hover:text-papel"
                          >
                            {t('openGroupLink')}
                          </Link>
                        </div>
                      </div>
                    ) : (
                      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-control px-1 transition-colors hover:bg-vinil/50">
                        <span className="flex min-w-0 flex-1 items-center gap-3">
                          <input
                            type="radio"
                            name="target-group"
                            value={group.id}
                            checked={isSelected}
                            onChange={() => {
                              setSelectedGroupId(group.id);
                              setTaggedMemberIds([]);
                            }}
                            className="h-4 w-4 accent-agulha"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-body font-semibold text-papel">
                              {group.name}
                            </span>
                            <span className="block text-caption tabular-nums text-encarte">
                              {formatMemberCount(group.memberCount, locale)}
                            </span>
                          </span>
                        </span>
                      </label>
                    )}
                  </li>
                );
              })}
            </List>

            {hasAvailableGroup ? (
              <div className="space-y-1.5 border-t border-linha pt-4">
                <label
                  htmlFor="album-group-note"
                  className="block text-caption font-semibold text-papel"
                >
                  {t('groupNoteLabel')}
                </label>
                <textarea
                  id="album-group-note"
                  rows={2}
                  maxLength={GROUP_ALBUM_NOTE_MAX_LENGTH}
                  value={groupNote}
                  onChange={(event) => setGroupNote(event.target.value)}
                  placeholder={t('groupNotePlaceholder')}
                  aria-invalid={Boolean(groupError) || undefined}
                  aria-describedby={groupError ? 'album-group-note-error' : undefined}
                  className="w-full rounded-control border border-borda-controle bg-vinil px-3.5 py-2.5 text-body text-papel placeholder:text-encarte focus:border-agulha"
                />
                <p className="text-right text-caption tabular-nums text-encarte">
                  {groupNote.trim().length}/{GROUP_ALBUM_NOTE_MAX_LENGTH}
                </p>
              </div>
            ) : null}

            {hasAvailableGroup && selectedGroup && selectedGroup.members.length > 0 ? (
              <MemberTagPicker
                members={selectedGroup.members}
                selectedIds={taggedMemberIds}
                onChange={setTaggedMemberIds}
                label={t('whoWillLikeLabel')}
                hint={t('whoWillLikeHint')}
                disabled={isGroupPending}
              />
            ) : null}

            {groupNotice ? (
              <p
                role="status"
                aria-live="polite"
                className="text-caption font-semibold text-agulha"
              >
                {groupNotice}
              </p>
            ) : null}

            {groupError ? (
              <p id="album-group-note-error" role="alert" className="text-caption text-atrito">
                {groupError}
              </p>
            ) : null}

            <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="ghost"
                disabled={isGroupPending}
                onClick={() => setGroupSheetOpen(false)}
              >
                {tCommon('close')}
              </Button>
              {hasAvailableGroup ? (
                <Button
                  type="submit"
                  variant="primary"
                  loading={isGroupPending}
                  disabled={!selectedGroupId}
                >
                  {t('addToGroupSubmit')}
                </Button>
              ) : null}
            </div>
          </form>
        )}
      </Sheet>
    </div>
  );
}

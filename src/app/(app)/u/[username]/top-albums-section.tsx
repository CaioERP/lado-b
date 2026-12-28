'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useOptimistic, useState, useTransition } from 'react';
import { Cover } from '@/components/ui/cover';
import { EditListToggleButton, RemoveItemButton } from '@/components/ui/list-edit-controls';
import { Score } from '@/components/ui/score';
import { setTopAlbumsSizeAction, unpinTopAlbumAction } from '@/lib/actions/top-albums';
import { buildLoginHref } from '@/lib/auth/public-routes';
import {
  TOP_ALBUMS_SIZES,
  type ProfileTopAlbumDisplayItem,
  type TopAlbumsMode,
  type TopAlbumsSize,
} from '@/lib/domain/top-albums';
import { useTranslations } from '@/lib/i18n/client';
import { TopAlbumPickerModal } from './top-picker-modal';

interface TopAlbumsSectionProps {
  albums: ProfileTopAlbumDisplayItem[];
  mode: TopAlbumsMode;
  size: TopAlbumsSize;
  isOwnProfile: boolean;
  isVisitor?: boolean;
}

export function TopAlbumsSection({
  albums,
  mode,
  size,
  isOwnProfile,
  isVisitor = false,
}: TopAlbumsSectionProps) {
  const router = useRouter();
  const t = useTranslations('profile');
  const [activeSize, setOptimisticSize] = useOptimistic<TopAlbumsSize, TopAlbumsSize>(
    size,
    (_current, next) => next,
  );
  const [editing, setEditing] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const isAuto = mode === 'auto';
  const visibleAlbums = isAuto
    ? albums.slice(0, activeSize)
    : albums.filter((item) => item.position <= activeSize);

  const heading = t('topHeading', { size: activeSize });
  const listAriaLabel = t('topListAria', { size: activeSize });
  const scoreTone = isOwnProfile ? 'mine' : 'other';
  const canEdit = !isAuto && isOwnProfile && visibleAlbums.length > 0;
  const showAddSlot = !isAuto && isOwnProfile && visibleAlbums.length < activeSize;

  const usedPositions = new Set(visibleAlbums.map((item) => item.position));
  let nextSlotNumber = visibleAlbums.length + 1;
  for (let pos = 1; pos <= activeSize; pos += 1) {
    if (!usedPositions.has(pos)) {
      nextSlotNumber = pos;
      break;
    }
  }

  const pickSlotLabel =
    nextSlotNumber === 1
      ? t('top4PickSlot1')
      : nextSlotNumber === 2
        ? t('top4PickSlot2')
        : nextSlotNumber === 3
          ? t('top4PickSlot3')
          : nextSlotNumber === 4
            ? t('top4PickSlot4')
            : t('top4PickSlotFallback', { slot: nextSlotNumber });

  const gridColsClass =
    activeSize === 10 ? 'grid-cols-2 sm:grid-cols-5' : 'grid-cols-2 sm:grid-cols-4';

  function handleSizeChange(nextSize: TopAlbumsSize) {
    if (nextSize === activeSize) {
      return;
    }

    setError(null);

    startTransition(async () => {
      setOptimisticSize(nextSize);
      const result = await setTopAlbumsSizeAction(nextSize);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  function handleUnpin(albumId: string) {
    setError(null);
    setRemovingId(albumId);

    startTransition(async () => {
      const result = await unpinTopAlbumAction(albumId);
      setRemovingId(null);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (visibleAlbums.length <= 1) {
        setEditing(false);
      }
      router.refresh();
    });
  }

  const sizeControl = isOwnProfile ? (
    <div
      role="group"
      aria-label={t('topSizeGroupAria')}
      className="inline-flex items-center rounded-control border border-linha bg-capa p-0.5"
    >
      {TOP_ALBUMS_SIZES.map((option) => {
        const selected = activeSize === option;
        return (
          <button
            key={option}
            type="button"
            disabled={isPending}
            aria-pressed={selected}
            aria-label={t('topSizeOptionAria', { size: option })}
            onClick={() => handleSizeChange(option)}
            className={[
              'inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-[8px] px-2.5 text-caption font-semibold tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-60',
              selected ? 'bg-agulha text-vinil' : 'text-encarte hover:text-papel',
            ].join(' ')}
          >
            {option}
          </button>
        );
      })}
    </div>
  ) : null;

  const pickerModal =
    !isAuto && isOwnProfile ? (
      <TopAlbumPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        size={activeSize}
        pinnedAlbumIds={albums.map((item) => item.albumId)}
        onPinned={() => router.refresh()}
      />
    ) : null;

  if (visibleAlbums.length === 0) {
    if (!isOwnProfile || isAuto) {
      return null;
    }

    return (
      <section
        aria-labelledby="profile-top4-heading"
        className="space-y-3 border-t border-linha pt-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="profile-top4-heading" className="text-sub font-semibold text-papel">
            {heading}
          </h2>
          {sizeControl}
        </div>
        {error ? (
          <p role="alert" className="text-caption text-atrito">
            {error}
          </p>
        ) : null}
        <p className="max-w-[60ch] text-body text-encarte">
          {t('topEmptyHint', { size: activeSize })}
        </p>
        <button
          type="button"
          data-testid="top4-empty-slot"
          onClick={() => {
            setError(null);
            setPickerOpen(true);
          }}
          className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-control border border-dashed border-borda-controle bg-capa/40 px-4 py-2.5 text-caption font-semibold text-encarte transition-colors hover:border-agulha hover:text-agulha"
        >
          <span aria-hidden="true" className="text-body leading-none font-normal">
            +
          </span>
          <span>{t('top4PickSlot1')}</span>
        </button>
        {pickerModal}
      </section>
    );
  }

  return (
    <section
      aria-labelledby="profile-top4-heading"
      className="space-y-4 border-t border-linha pt-6"
    >
      <div className="space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-baseline gap-2.5">
            <h2 id="profile-top4-heading" className="text-sub font-semibold text-papel">
              {heading}
            </h2>
            {!isAuto ? (
              <span className="text-caption tabular-nums text-encarte">
                {t('top4CountOfMax', { count: visibleAlbums.length, max: activeSize })}
              </span>
            ) : null}
          </div>

          {sizeControl || canEdit ? (
            <div className="flex flex-wrap items-center gap-2">
              {sizeControl}
              {canEdit ? (
                <EditListToggleButton
                  editing={editing}
                  onToggle={() => {
                    setError(null);
                    setEditing((prev) => !prev);
                  }}
                  editAriaLabel={t('topEditAria', { size: activeSize })}
                  doneAriaLabel={t('topDoneEditAria', { size: activeSize })}
                />
              ) : null}
            </div>
          ) : null}
        </div>

        {isAuto && isOwnProfile ? (
          <p className="flex flex-wrap items-center gap-x-1.5 text-caption text-encarte">
            <span>{t('topAutoHintPrefix')}</span>
            <Link
              href="/perfil/editar#top-albums-mode"
              className="inline-flex min-h-11 items-center font-semibold text-papel underline decoration-linha underline-offset-4 transition-colors hover:text-agulha hover:decoration-agulha"
            >
              {t('topAutoHintLink')}
            </Link>
          </p>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="text-caption text-atrito">
          {error}
        </p>
      ) : null}

      <ol
        aria-label={listAriaLabel}
        data-top-size={activeSize}
        className={['grid gap-2 sm:gap-3', gridColsClass].join(' ')}
      >
        {visibleAlbums.map((item) => {
          const isRemovingThis = isPending && removingId === item.albumId;
          const albumHref = isVisitor
            ? buildLoginHref(`/album/${item.albumId}`)
            : `/album/${item.albumId}`;

          return (
            <li key={item.albumId} className="flex flex-col gap-1.5">
              <Link
                href={albumHref}
                className="group relative block aspect-square overflow-hidden rounded-cover bg-capa"
              >
                <Cover
                  src={item.coverUrl}
                  alt=""
                  size="full"
                  sizes="(min-width: 640px) 165px, calc(50vw - 28px)"
                  seed={`${item.artist}-${item.title}`}
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-vinil/95 via-vinil/80 to-transparent px-2.5 pb-2 pt-10">
                  <div className="flex items-end justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-caption font-semibold leading-tight text-papel group-hover:text-agulha">
                        {item.title}
                      </p>
                      <p className="mt-0.5 truncate text-[0.75rem] leading-tight text-papel/80">
                        {item.artist}
                      </p>
                    </div>
                    {typeof item.score === 'number' ? (
                      <Score
                        value={item.score}
                        size="sm"
                        tone={scoreTone}
                        className="shrink-0 leading-none"
                      />
                    ) : null}
                  </div>
                </div>
              </Link>

              {editing && canEdit ? (
                <RemoveItemButton
                  disabled={isPending}
                  loading={isRemovingThis}
                  onClick={() => handleUnpin(item.albumId)}
                  ariaLabel={t('topRemoveAria', { title: item.title, size: activeSize })}
                  fullWidth
                />
              ) : null}
            </li>
          );
        })}

        {showAddSlot ? (
          <li data-testid="top4-empty-slot" className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setPickerOpen(true);
              }}
              className="group flex aspect-square w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-cover border border-dashed border-borda-controle bg-capa/40 p-3 text-center text-encarte transition-colors hover:border-agulha hover:text-agulha"
            >
              <span aria-hidden="true" className="text-title leading-none font-normal">
                +
              </span>
              <span className="text-[0.75rem] font-semibold leading-snug sm:text-caption">
                {pickSlotLabel}
              </span>
            </button>
          </li>
        ) : null}
      </ol>
      {pickerModal}
    </section>
  );
}

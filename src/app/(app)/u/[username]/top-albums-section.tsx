'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { Cover } from '@/components/ui/cover';
import { EditListToggleButton, RemoveItemButton } from '@/components/ui/list-edit-controls';
import { Score } from '@/components/ui/score';
import { unpinTopAlbumAction } from '@/lib/actions/top-albums';
import { buildLoginHref } from '@/lib/auth/public-routes';
import { TOP_ALBUMS_MAX } from '@/lib/domain/review';
import type { ProfileTopAlbumDisplayItem, TopAlbumsMode } from '@/lib/domain/top-albums';
import { useTranslations } from '@/lib/i18n/client';

interface TopAlbumsSectionProps {
  albums: ProfileTopAlbumDisplayItem[];
  mode: TopAlbumsMode;
  isOwnProfile: boolean;
  isVisitor?: boolean;
}

export function TopAlbumsSection({
  albums,
  mode,
  isOwnProfile,
  isVisitor = false,
}: TopAlbumsSectionProps) {
  const t = useTranslations('profile');
  const [editing, setEditing] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const isAuto = mode === 'auto';
  const heading = isAuto ? t('topAutoHeading') : t('top4Heading');
  const listAriaLabel = isAuto ? t('topAutoListAria') : t('top4ListAria');
  const scoreTone = isOwnProfile ? 'mine' : 'other';
  const canEdit = !isAuto && isOwnProfile && albums.length > 0;
  const showAddSlot = !isAuto && isOwnProfile && albums.length < TOP_ALBUMS_MAX;
  const nextSlotNumber = albums.length + 1;
  const pickSlotLabel =
    nextSlotNumber === 2
      ? t('top4PickSlot2')
      : nextSlotNumber === 3
        ? t('top4PickSlot3')
        : nextSlotNumber === 4
          ? t('top4PickSlot4')
          : t('top4PickSlotFallback', { slot: nextSlotNumber });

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
      if (albums.length <= 1) {
        setEditing(false);
      }
    });
  }

  if (albums.length === 0) {
    if (!isOwnProfile || isAuto) {
      return null;
    }

    return (
      <section
        aria-labelledby="profile-top4-heading"
        className="space-y-2 border-t border-linha pt-6"
      >
        <h2 id="profile-top4-heading" className="text-sub font-semibold text-papel">
          {t('top4Heading')}
        </h2>
        <p className="max-w-[60ch] text-body text-encarte">{t('top4EmptyHint')}</p>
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
                {t('top4CountOfMax', { count: albums.length, max: TOP_ALBUMS_MAX })}
              </span>
            ) : null}
          </div>

          {canEdit ? (
            <EditListToggleButton
              editing={editing}
              onToggle={() => {
                setError(null);
                setEditing((prev) => !prev);
              }}
              editAriaLabel={t('top4EditAria')}
              doneAriaLabel={t('top4DoneEditAria')}
            />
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

      <ol aria-label={listAriaLabel} className="grid grid-cols-4 gap-2 sm:gap-4">
        {albums.map((item) => {
          const isRemovingThis = isPending && removingId === item.albumId;
          const albumHref = isVisitor
            ? buildLoginHref(`/album/${item.albumId}`)
            : `/album/${item.albumId}`;

          return (
            <li key={item.albumId} className="flex flex-col gap-2">
              <Link href={albumHref} className="group block space-y-2 rounded-control">
                <div className="relative">
                  <Cover
                    src={item.coverUrl}
                    alt=""
                    size="full"
                    seed={`${item.artist}-${item.title}`}
                  />
                  {isAuto && typeof item.score === 'number' ? (
                    <span className="absolute bottom-1 right-1 rounded-control bg-vinil/85 px-1.5 py-0.5 leading-none backdrop-blur-sm">
                      <Score
                        value={item.score}
                        size="sm"
                        tone={scoreTone}
                        className="leading-none"
                      />
                    </span>
                  ) : null}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[0.75rem] font-semibold text-papel group-hover:text-agulha sm:text-caption">
                    {item.title}
                  </p>
                  <p className="truncate text-[0.75rem] text-encarte sm:text-caption">
                    {item.artist}
                  </p>
                </div>
              </Link>

              {editing && canEdit ? (
                <RemoveItemButton
                  disabled={isPending}
                  loading={isRemovingThis}
                  onClick={() => handleUnpin(item.albumId)}
                  ariaLabel={t('top4RemoveAria', { title: item.title })}
                  fullWidth
                />
              ) : null}
            </li>
          );
        })}

        {showAddSlot ? (
          <li data-testid="top4-empty-slot" className="flex flex-col gap-2">
            <Link href="#profile-reviews-heading" className="group block space-y-2 rounded-control">
              <div
                aria-hidden="true"
                className="flex aspect-square w-full flex-col items-center justify-center rounded-cover border border-dashed border-borda-controle bg-capa/40 text-encarte transition-colors group-hover:border-agulha group-hover:text-agulha"
              >
                <span className="text-title leading-none font-normal">+</span>
              </div>
              <p className="text-[0.75rem] font-semibold leading-snug text-encarte transition-colors group-hover:text-agulha sm:text-caption">
                {pickSlotLabel}
              </p>
            </Link>
          </li>
        ) : null}
      </ol>
    </section>
  );
}

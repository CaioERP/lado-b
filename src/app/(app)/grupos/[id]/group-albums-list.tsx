'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { GroupScoreBadge } from '@/components/social/group-score-badge';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Cover } from '@/components/ui/cover';
import { EditListToggleButton, RemoveItemButton } from '@/components/ui/list-edit-controls';
import { List } from '@/components/ui/list-row';
import { Score } from '@/components/ui/score';
import { Sheet } from '@/components/ui/sheet';
import { removeAlbumFromGroupAction } from '@/lib/actions/group';
import type { GroupAlbumItem } from '@/lib/data/groups';
import {
  canRemoveGroupAlbum,
  formatGroupAlbumCount,
  formatRatedProgress,
  type GroupRole,
} from '@/lib/domain/group';
import { useLocale, useTranslations } from '@/lib/i18n/client';

interface GroupAlbumsListProps {
  groupId: string;
  viewerId: string;
  viewerRole: GroupRole;
  /** Albums recommended to the group outside rounds (round albums are filtered out upstream). */
  initialAlbums: GroupAlbumItem[];
}

/** Indicações tab: albums recommended to the group, with who recommended them and their message. */
export function GroupAlbumsList({
  groupId,
  viewerId,
  viewerRole,
  initialAlbums,
}: GroupAlbumsListProps) {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations('groups');
  const tCommon = useTranslations('common');
  const [albums, setAlbums] = useState(initialAlbums);
  const [editing, setEditing] = useState(false);
  const [albumToRemove, setAlbumToRemove] = useState<GroupAlbumItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const hasAnyRemovable = albums.some((album) =>
    canRemoveGroupAlbum(viewerRole, album.addedBy, viewerId),
  );

  function handleConfirmRemove() {
    if (!albumToRemove) {
      return;
    }

    const target = albumToRemove;
    setError(null);
    setNotice(null);

    startTransition(async () => {
      const result = await removeAlbumFromGroupAction(groupId, target.albumId);
      if (!result.ok) {
        setError(result.error);
        return;
      }

      setAlbums((prev) => {
        const next = prev.filter((item) => item.albumId !== target.albumId);
        if (next.length === 0) {
          setEditing(false);
        }
        return next;
      });
      setAlbumToRemove(null);
      setNotice(t('albumRemovedNotice', { title: target.title }));
      router.refresh();
    });
  }

  if (albums.length === 0) {
    return (
      <section className="space-y-4 py-6">
        <p className="max-w-[54ch] text-body text-encarte">{t('albumsEmpty')}</p>
        <Link
          href={`/buscar?grupo=${groupId}`}
          className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold text-papel transition-colors hover:bg-linha"
        >
          {t('addAlbumCta')}
        </Link>
      </section>
    );
  }

  return (
    <section aria-label={t('albumsSectionAria')} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-caption tabular-nums text-encarte">
          {formatGroupAlbumCount(albums.length, locale)}
        </p>
        {hasAnyRemovable ? (
          <EditListToggleButton
            editing={editing}
            onToggle={() => {
              setError(null);
              setEditing((prev) => !prev);
            }}
            editAriaLabel={t('editAlbumsAria')}
            doneAriaLabel={t('doneEditingAlbumsAria')}
          />
        ) : null}
      </div>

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

      <List aria-label={t('albumsListAria')}>
        {albums.map((album) => {
          const canRemove = canRemoveGroupAlbum(viewerRole, album.addedBy, viewerId);
          const indicatedByLabel =
            album.addedBy === viewerId
              ? t('indicatedByYou')
              : album.addedByDisplayName
                ? t('indicatedBy', { name: album.addedByDisplayName })
                : t('indicatedByUnknown');

          return (
            <li key={album.albumId} className="space-y-2 py-4">
              <div className="flex items-start gap-3">
                <Link
                  href={`/album/${album.albumId}`}
                  className="group flex min-h-11 min-w-0 flex-1 items-start gap-3 rounded-control"
                >
                  <Cover
                    src={album.coverUrl}
                    alt=""
                    size="md"
                    seed={`${album.artist}-${album.title}`}
                  />

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="truncate text-body font-semibold text-papel group-hover:text-agulha">
                      {album.title}
                    </p>
                    <p className="truncate text-caption text-encarte">{album.artist}</p>
                    <p className="truncate pt-0.5 text-caption font-semibold text-papel/90">
                      {indicatedByLabel}
                    </p>
                    {album.taggedMembers.length > 0 ? (
                      <div
                        data-testid="indication-tagged-members"
                        className="flex flex-wrap items-center gap-2 pt-1"
                      >
                        {album.taggedMembers.some((member) => member.id === viewerId) ? (
                          <span
                            data-testid="indication-for-you-badge"
                            className="inline-flex items-center rounded-pill border border-contraponto/50 bg-capa px-2 py-0.5 text-[0.75rem] font-semibold leading-none text-contraponto"
                          >
                            {t('forYouBadge')}
                          </span>
                        ) : null}
                        <div className="flex items-center -space-x-1.5" aria-hidden="true">
                          {album.taggedMembers.slice(0, 4).map((member) => (
                            <Avatar
                              key={member.id}
                              name={member.displayName}
                              src={member.avatarUrl}
                              color={member.avatarColor}
                              size="sm"
                              decorative
                              className="h-6 w-6 text-[0.6875rem] ring-2 ring-vinil"
                            />
                          ))}
                          {album.taggedMembers.length > 4 ? (
                            <span className="inline-flex h-6 w-6 items-center justify-center rounded-pill bg-capa text-[0.6875rem] font-semibold tabular-nums text-encarte ring-2 ring-vinil">
                              +{album.taggedMembers.length - 4}
                            </span>
                          ) : null}
                        </div>
                        <span className="sr-only">
                          {t('taggedMembersSr', {
                            names: album.taggedMembers.map((m) => m.displayName).join(', '),
                          })}
                        </span>
                      </div>
                    ) : null}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1">
                      <p className="text-caption tabular-nums text-encarte">
                        {formatRatedProgress(album.ratedCount, album.memberCount, locale)}
                      </p>
                      {album.groupScore?.isControversial ? (
                        <span
                          data-testid="group-score-polemica"
                          className="inline-flex items-center rounded-pill border border-atrito/40 bg-capa px-2 py-0.5 text-[0.75rem] font-semibold leading-none text-atrito"
                        >
                          {t('polemicaPill')}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </Link>

                {/* While editing, the remove action takes the scores' place on the same row
                    (same pattern as the Fila), instead of sitting alone on a row below. */}
                {editing && canRemove ? (
                  <div className="flex shrink-0 items-center self-center pl-1">
                    <RemoveItemButton
                      ariaLabel={t('removeAlbumAria', { title: album.title })}
                      onClick={() => {
                        setError(null);
                        setAlbumToRemove(album);
                      }}
                    />
                  </div>
                ) : (
                  <div className="flex shrink-0 items-center gap-3 pl-1 text-right">
                    {album.viewerScore !== null ? (
                      <div className="flex flex-col items-end">
                        <Score value={album.viewerScore} size="sm" tone="mine" />
                        <span className="text-[0.75rem] text-encarte">{t('yourScoreLabel')}</span>
                      </div>
                    ) : null}

                    {album.groupScore ? (
                      <GroupScoreBadge groupScore={album.groupScore} variant="compact" />
                    ) : null}
                  </div>
                )}
              </div>

              {album.note ? (
                <p className="max-w-[60ch] whitespace-pre-line pl-[4.75rem] text-caption text-papel/85">
                  {album.note}
                </p>
              ) : null}
            </li>
          );
        })}
      </List>

      <Sheet
        open={Boolean(albumToRemove)}
        onClose={() => {
          if (!isPending) {
            setAlbumToRemove(null);
          }
        }}
        title={t('removeAlbumSheetTitle')}
        description={
          albumToRemove
            ? t('removeAlbumSheetDescription', { title: albumToRemove.title })
            : undefined
        }
      >
        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="ghost"
            disabled={isPending}
            onClick={() => setAlbumToRemove(null)}
          >
            {tCommon('cancel')}
          </Button>
          <Button type="button" variant="danger" loading={isPending} onClick={handleConfirmRemove}>
            {t('removeAlbumConfirm')}
          </Button>
        </div>
      </Sheet>
    </section>
  );
}

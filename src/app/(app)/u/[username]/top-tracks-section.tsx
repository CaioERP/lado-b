'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useOptimistic, useState, useTransition } from 'react';
import { Cover } from '@/components/ui/cover';
import { EditListToggleButton, RemoveItemButton } from '@/components/ui/list-edit-controls';
import { setTopTracksModeAction, unpinTopTrackAction } from '@/lib/actions/top-tracks';
import { buildLoginHref } from '@/lib/auth/public-routes';
import { formatScore } from '@/lib/domain/score';
import {
  TOP_TRACKS_MODES,
  TOP_TRACKS_SIZE,
  type ProfileTopTrackItem,
  type TopTracksMode,
} from '@/lib/domain/top-tracks';
import { useTranslations } from '@/lib/i18n/client';
import { TopTrackPickerModal } from './top-picker-modal';

interface TopTracksSectionProps {
  tracks: ProfileTopTrackItem[];
  mode: TopTracksMode;
  isOwnProfile: boolean;
  isVisitor?: boolean;
}

export function TopTracksSection({
  tracks,
  mode,
  isOwnProfile,
  isVisitor = false,
}: TopTracksSectionProps) {
  const router = useRouter();
  const t = useTranslations('profile');
  const [activeMode, setOptimisticMode] = useOptimistic<TopTracksMode, TopTracksMode>(
    mode,
    (_current, next) => next,
  );
  const [editing, setEditing] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const isAuto = activeMode === 'auto';
  const canEdit = !isAuto && isOwnProfile && tracks.length > 0;
  const showAddButton = !isAuto && isOwnProfile && tracks.length < TOP_TRACKS_SIZE;

  function handleModeChange(nextMode: TopTracksMode) {
    if (nextMode === activeMode) {
      return;
    }

    setError(null);
    if (nextMode === 'auto') {
      setEditing(false);
    }

    startTransition(async () => {
      setOptimisticMode(nextMode);
      const result = await setTopTracksModeAction(nextMode);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  function handleUnpin(trackId: string) {
    setError(null);
    setRemovingId(trackId);

    startTransition(async () => {
      const result = await unpinTopTrackAction(trackId);
      setRemovingId(null);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (tracks.length <= 1) {
        setEditing(false);
      }
      router.refresh();
    });
  }

  if (tracks.length === 0 && !isOwnProfile) {
    return null;
  }

  const modeControl = isOwnProfile ? (
    <div
      role="group"
      aria-label={t('topTracksModeGroupAria')}
      className="inline-flex items-center rounded-control border border-linha bg-capa p-0.5"
    >
      {TOP_TRACKS_MODES.map((option) => {
        const selected = activeMode === option;
        const label = option === 'auto' ? t('topTracksModeAuto') : t('topTracksModeManual');
        return (
          <button
            key={option}
            type="button"
            disabled={isPending}
            aria-pressed={selected}
            onClick={() => handleModeChange(option)}
            className={[
              'inline-flex min-h-10 cursor-pointer items-center justify-center rounded-[8px] px-3 text-caption font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60',
              selected ? 'bg-agulha text-vinil' : 'text-encarte hover:text-papel',
            ].join(' ')}
          >
            {label}
          </button>
        );
      })}
    </div>
  ) : null;

  return (
    <section
      aria-labelledby="profile-top-tracks-heading"
      className="space-y-4 border-t border-linha pt-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2.5">
          <h2 id="profile-top-tracks-heading" className="text-sub font-semibold text-papel">
            {t('topTracksHeading')}
          </h2>
          {!isAuto && tracks.length > 0 ? (
            <span className="text-caption tabular-nums text-encarte">
              {t('top4CountOfMax', { count: tracks.length, max: TOP_TRACKS_SIZE })}
            </span>
          ) : null}
        </div>

        {modeControl || canEdit ? (
          <div className="flex flex-wrap items-center gap-2">
            {modeControl}
            {canEdit ? (
              <EditListToggleButton
                editing={editing}
                onToggle={() => {
                  setError(null);
                  setEditing((prev) => !prev);
                }}
                editAriaLabel={t('topTracksEditAria')}
                doneAriaLabel={t('topTracksDoneEditAria')}
              />
            ) : null}
          </div>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="text-caption text-atrito">
          {error}
        </p>
      ) : null}

      {tracks.length === 0 ? (
        <div className="space-y-3">
          <p className="max-w-[60ch] text-body text-encarte">
            {isAuto ? t('topTracksEmptyAutoOwn') : t('topTracksEmptyManualOwn')}
          </p>
          {isAuto ? (
            <Link
              href="/buscar?tipo=musicas"
              className="inline-flex min-h-11 items-center text-caption font-semibold text-papel underline decoration-linha underline-offset-4 transition-colors hover:text-agulha hover:decoration-agulha"
            >
              {t('topTracksSearchSongsCta')}
            </Link>
          ) : showAddButton ? (
            <button
              type="button"
              data-testid="top-tracks-add-button"
              onClick={() => {
                setError(null);
                setPickerOpen(true);
              }}
              className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-control border border-dashed border-borda-controle bg-capa/40 px-4 py-2.5 text-caption font-semibold text-encarte transition-colors hover:border-agulha hover:text-agulha"
            >
              <span aria-hidden="true" className="text-body leading-none font-normal">
                +
              </span>
              <span>{t('topTracksAddButton')}</span>
            </button>
          ) : null}
        </div>
      ) : (
        <>
          <ol aria-label={t('topTracksListAria')} className="divide-y divide-linha">
            {tracks.map((item, index) => {
              const rank = index + 1;
              const isRemovingThis = isPending && removingId === item.trackId;
              const targetPath = `/album/${item.albumId}?faixa=${item.trackId}`;
              const href = isVisitor ? buildLoginHref(targetPath) : targetPath;
              const barPercent =
                typeof item.score === 'number'
                  ? Math.max(0, Math.min(100, (item.score / 10) * 100))
                  : 0;
              const formattedScore =
                typeof item.score === 'number' ? formatScore(item.score) : null;

              return (
                <li
                  key={item.trackId}
                  data-track-id={item.trackId}
                  className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:gap-3"
                >
                  <Link
                    href={href}
                    className="group flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-control"
                  >
                    <span className="w-5 shrink-0 text-right text-caption font-semibold tabular-nums text-encarte">
                      {rank}
                    </span>

                    <Cover
                      src={item.coverUrl}
                      alt=""
                      size="sm"
                      seed={`${item.artist}-${item.albumTitle}`}
                      className="h-10 w-10 shrink-0"
                    />

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-body font-semibold text-papel group-hover:text-agulha">
                        {item.title}
                      </p>
                      <p className="truncate text-caption text-encarte">{item.artist}</p>
                    </div>

                    {formattedScore !== null ? (
                      <div className="flex w-28 shrink-0 items-center gap-2 sm:w-40">
                        <div
                          aria-hidden="true"
                          className="h-2 flex-1 overflow-hidden rounded-cover bg-capa"
                        >
                          <div
                            className={[
                              'h-full rounded-cover',
                              isOwnProfile ? 'bg-agulha/75' : 'bg-contraponto/75',
                            ].join(' ')}
                            style={{ width: `${barPercent}%` }}
                          />
                        </div>
                        <span className="sr-only">
                          {t('topTrackScoreSr', { score: formattedScore })}
                        </span>
                        <span
                          aria-hidden="true"
                          className={[
                            'display-condensed w-8 shrink-0 text-right text-body font-bold tabular-nums',
                            isOwnProfile ? 'text-agulha' : 'text-papel',
                          ].join(' ')}
                        >
                          {formattedScore}
                        </span>
                      </div>
                    ) : null}
                  </Link>

                  {editing && canEdit ? (
                    <div className="flex justify-end sm:shrink-0">
                      <RemoveItemButton
                        disabled={isPending}
                        loading={isRemovingThis}
                        onClick={() => handleUnpin(item.trackId)}
                        ariaLabel={t('topTracksRemoveAria', { title: item.title })}
                      />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>

          {showAddButton ? (
            <button
              type="button"
              data-testid="top-tracks-add-button"
              onClick={() => {
                setError(null);
                setPickerOpen(true);
              }}
              className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-control border border-dashed border-borda-controle bg-capa/40 px-4 py-2.5 text-caption font-semibold text-encarte transition-colors hover:border-agulha hover:text-agulha"
            >
              <span aria-hidden="true" className="text-body leading-none font-normal">
                +
              </span>
              <span>{t('topTracksAddButton')}</span>
            </button>
          ) : null}
        </>
      )}

      {!isAuto && isOwnProfile ? (
        <TopTrackPickerModal
          open={pickerOpen}
          onClose={() => setPickerOpen(false)}
          pinnedTrackIds={tracks.map((item) => item.trackId)}
          onPinned={() => router.refresh()}
        />
      ) : null}
    </section>
  );
}

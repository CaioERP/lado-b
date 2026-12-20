'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { pinTopTrackAction, unpinTopTrackAction } from '@/lib/actions/top-tracks';
import { deleteTrackRatingAction, saveTrackRatingAction } from '@/lib/actions/track-rating';
import type { TrackRow } from '@/lib/data/albums';
import { formatTrackDuration } from '@/lib/domain/review';
import {
  formatAverageScore,
  formatScore,
  MAX_SCORE,
  MIN_SCORE,
  stepScore,
} from '@/lib/domain/score';
import {
  computeTrackVisibleStats,
  deriveViewerFavoriteTrack,
  formatTrackDisplayTitle,
  type TrackRatingSummary,
  type ViewerFavoriteTrack,
} from '@/lib/domain/track-rating';
import {
  getVisibleTracks,
  shouldAutoExpandTracklist,
  shouldTruncateTracklist,
} from '@/lib/domain/tracklist-preview';
import { useTranslations } from '@/lib/i18n/client';

const INTEGER_SCORES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

type RowFeedback = 'saving' | 'saved' | 'removed';

export type TracklistMode = 'preview' | 'rail' | 'embedded';

export interface TracklistSectionProps {
  albumId: string;
  tracks: TrackRow[];
  initialRatings: Record<string, TrackRatingSummary>;
  initialPinnedTrackIds?: string[];
  canRate: boolean;
  /** Display mode: preview (5-track preview on album < xl), rail (full list on xl right rail), embedded (collapsible in sheet). */
  mode?: TracklistMode;
  /** Backwards-compatible shorthand for mode="embedded". */
  embedded?: boolean;
  /** Notified whenever the viewer's derived favorite track changes. */
  onFavoriteChange?: (favorite: ViewerFavoriteTrack | null) => void;
  highlightTrackId?: string | null;
}

export function TracklistSection({
  albumId,
  tracks,
  initialRatings,
  initialPinnedTrackIds = [],
  canRate,
  mode,
  embedded = false,
  onFavoriteChange,
  highlightTrackId = null,
}: TracklistSectionProps) {
  const resolvedMode: TracklistMode = mode ?? (embedded ? 'embedded' : 'preview');
  const isEmbedded = resolvedMode === 'embedded';
  const isRail = resolvedMode === 'rail';
  const isPreview = resolvedMode === 'preview';

  const router = useRouter();
  const t = useTranslations('album');
  const tCommon = useTranslations('common');
  const instanceId = useId();
  const headingId = `${instanceId}-tracks-heading`;
  const panelId = `${instanceId}-tracks-panel`;

  const [viewerScores, setViewerScores] = useState<Record<string, number | null>>(() => {
    const initial: Record<string, number | null> = {};
    for (const track of tracks) {
      initial[track.id] = initialRatings[track.id]?.viewerScore ?? null;
    }
    return initial;
  });

  // A song picked in search arrives as ?faixa=<track id>: reveal and open its picker.
  const highlightedId =
    highlightTrackId && tracks.some((track) => track.id === highlightTrackId)
      ? highlightTrackId
      : null;

  const [isEmbeddedOpen, setIsEmbeddedOpen] = useState(highlightedId !== null);
  const [isPreviewExpanded, setIsPreviewExpanded] = useState(() =>
    shouldAutoExpandTracklist(tracks, highlightedId),
  );
  const [expandedTrackId, setExpandedTrackId] = useState<string | null>(
    canRate ? highlightedId : null,
  );
  const [pinnedTrackIds, setPinnedTrackIds] = useState<Set<string>>(
    () => new Set(initialPinnedTrackIds),
  );
  const [pendingTrackIds, setPendingTrackIds] = useState<Record<string, boolean>>({});
  const [rowFeedback, setRowFeedback] = useState<Record<string, RowFeedback>>({});
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const sectionRef = useRef<HTMLElement>(null);
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (!highlightedId || isEmbedded) {
      return;
    }
    const root = sectionRef.current;
    if (!root) {
      return;
    }
    const row = root.querySelector<HTMLElement>(`li[data-track-id="${highlightedId}"]`);
    if (!row) {
      return;
    }
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    row.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
    const firstChoice = row.querySelector<HTMLElement>(
      `[data-testid="track-picker-${highlightedId}"] button`,
    );
    (firstChoice ?? triggerRefs.current[highlightedId])?.focus({ preventScroll: true });
    // Run once for the song that came from search.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const totalDiscCount = useMemo(
    () => new Set(tracks.map((track) => track.disc_number)).size,
    [tracks],
  );
  const showDiscHeadings = totalDiscCount > 1;

  const { visible: displayedTracks, isTruncated } = useMemo(() => {
    if (!isPreview) {
      return { visible: tracks, hiddenCount: 0, isTruncated: false };
    }
    return getVisibleTracks(tracks, isPreviewExpanded);
  }, [isPreview, isPreviewExpanded, tracks]);

  const visibleDiscNumbers = useMemo(
    () =>
      Array.from(new Set(displayedTracks.map((track) => track.disc_number))).sort((a, b) => a - b),
    [displayedTracks],
  );

  const canTogglePreview = isPreview && shouldTruncateTracklist(tracks.length);

  const derivedFavorite = useMemo(
    () =>
      deriveViewerFavoriteTrack(
        tracks.map((track) => ({
          id: track.id,
          title: track.title,
          discNumber: track.disc_number,
          position: track.position,
        })),
        viewerScores,
      ),
    [tracks, viewerScores],
  );

  useEffect(() => {
    onFavoriteChange?.(derivedFavorite);
  }, [derivedFavorite, onFavoriteChange]);

  const totalSeconds = tracks.reduce((sum, track) => sum + (track.duration_s ?? 0), 0);
  const viewerRatedCount = Object.values(viewerScores).filter((score) => score !== null).length;
  const headerSummary = [
    totalSeconds >= 60 ? t('tracksTotalMinutes', { minutes: Math.round(totalSeconds / 60) }) : null,
    canRate && viewerRatedCount > 0 ? t('tracksRatedByViewer', { count: viewerRatedCount }) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  function setTrackPending(trackId: string, pending: boolean) {
    setPendingTrackIds((prev) => {
      if (pending) {
        return { ...prev, [trackId]: true };
      }
      const next = { ...prev };
      delete next[trackId];
      return next;
    });
  }

  function closePicker(trackId: string, restoreFocus: boolean) {
    setExpandedTrackId(null);
    if (restoreFocus) {
      triggerRefs.current[trackId]?.focus();
    }
  }

  function handlePickerKeyDown(event: KeyboardEvent<HTMLDivElement>, trackId: string) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closePicker(trackId, true);
    }
  }

  async function handleSaveScore(track: TrackRow, nextScore: number) {
    const displayTitle = formatTrackDisplayTitle(track.title);
    setErrorMessage(null);

    const previousScore = viewerScores[track.id] ?? null;
    setViewerScores((prev) => ({ ...prev, [track.id]: nextScore }));
    setTrackPending(track.id, true);
    setRowFeedback((prev) => ({ ...prev, [track.id]: 'saving' }));

    const result = await saveTrackRatingAction({
      albumId,
      trackId: track.id,
      score: nextScore,
    });

    setTrackPending(track.id, false);

    if (!result.ok) {
      setViewerScores((prev) => ({ ...prev, [track.id]: previousScore }));
      setRowFeedback((prev) => {
        const next = { ...prev };
        delete next[track.id];
        return next;
      });
      setErrorMessage(result.error);
      return;
    }

    setRowFeedback((prev) => ({ ...prev, [track.id]: 'saved' }));
    setLiveAnnouncement(
      t('trackSavedAnnouncement', { score: formatScore(result.score), title: displayTitle }),
    );
    if (!isEmbedded) {
      router.refresh();
    }
  }

  async function handleRemove(track: TrackRow) {
    const displayTitle = formatTrackDisplayTitle(track.title);
    setErrorMessage(null);

    const previousScore = viewerScores[track.id] ?? null;
    if (previousScore === null) {
      return;
    }

    setViewerScores((prev) => ({ ...prev, [track.id]: null }));
    setTrackPending(track.id, true);
    setRowFeedback((prev) => ({ ...prev, [track.id]: 'saving' }));

    const result = await deleteTrackRatingAction({
      albumId,
      trackId: track.id,
    });

    setTrackPending(track.id, false);

    if (!result.ok) {
      setViewerScores((prev) => ({ ...prev, [track.id]: previousScore }));
      setRowFeedback((prev) => {
        const next = { ...prev };
        delete next[track.id];
        return next;
      });
      setErrorMessage(result.error);
      return;
    }

    setPinnedTrackIds((prev) => {
      if (!prev.has(track.id)) {
        return prev;
      }
      const next = new Set(prev);
      next.delete(track.id);
      return next;
    });
    setRowFeedback((prev) => ({ ...prev, [track.id]: 'removed' }));
    setLiveAnnouncement(t('trackRemovedAnnouncement', { title: displayTitle }));
    setExpandedTrackId((current) => (current === track.id ? null : current));
    if (!isEmbedded) {
      router.refresh();
    }
  }

  async function handleTogglePinTop5(track: TrackRow) {
    const displayTitle = formatTrackDisplayTitle(track.title);
    setErrorMessage(null);
    const currentlyPinned = pinnedTrackIds.has(track.id);
    setTrackPending(track.id, true);

    const result = currentlyPinned
      ? await unpinTopTrackAction(track.id)
      : await pinTopTrackAction(track.id);

    setTrackPending(track.id, false);

    if (!result.ok) {
      setErrorMessage(result.error);
      return;
    }

    setPinnedTrackIds((prev) => {
      const next = new Set(prev);
      if (currentlyPinned) {
        next.delete(track.id);
      } else {
        next.add(track.id);
      }
      return next;
    });
    setLiveAnnouncement(
      currentlyPinned
        ? t('trackUnpinnedAnnouncement', { title: displayTitle })
        : t('trackPinnedAnnouncement', { title: displayTitle }),
    );
    router.refresh();
  }

  const showPanel = !isEmbedded || isEmbeddedOpen;

  return (
    <section
      ref={sectionRef}
      aria-labelledby={headingId}
      data-testid={isRail ? 'album-tracks-rail-section' : 'album-tracks-section'}
      data-tracklist-mode={resolvedMode}
      className={[
        isEmbedded
          ? 'border-b border-linha pb-2'
          : isRail
            ? 'space-y-3 border-l border-linha pl-5'
            : 'space-y-3 border-t border-linha pt-5',
        isEmbedded && isEmbeddedOpen ? 'space-y-3' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="space-y-1">
        {isEmbedded && tracks.length > 0 ? (
          <h2 id={headingId} className="text-sub font-semibold text-papel">
            <button
              type="button"
              aria-expanded={isEmbeddedOpen}
              aria-controls={panelId}
              onClick={() => setIsEmbeddedOpen((open) => !open)}
              className="group flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-control text-left"
            >
              <span className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <span>{t('tracksHeading')}</span>
                {headerSummary ? (
                  <span className="text-caption font-normal tabular-nums text-encarte">
                    {headerSummary}
                  </span>
                ) : null}
              </span>
              <span
                aria-hidden="true"
                className="inline-flex shrink-0 items-center gap-1.5 text-caption font-semibold text-encarte transition-colors group-hover:text-papel"
              >
                {isEmbeddedOpen ? t('tracksHide') : t('tracksShow')}
                <span
                  className={['transition-transform', isEmbeddedOpen ? 'rotate-180' : ''].join(' ')}
                >
                  ▾
                </span>
              </span>
            </button>
          </h2>
        ) : (
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id={headingId} className="text-sub font-semibold text-papel">
              {t('tracksHeading')}
            </h2>
            {headerSummary ? (
              <span className="text-caption tabular-nums text-encarte">{headerSummary}</span>
            ) : null}
          </div>
        )}

        {canRate && derivedFavorite ? (
          <p data-testid="derived-favorite-track" className="text-caption text-encarte">
            {t('tracksDerivedFavorite')}{' '}
            <span className="font-semibold text-papel">{derivedFavorite.title}</span>{' '}
            <span className="tabular-nums text-agulha">({formatScore(derivedFavorite.score)})</span>
          </p>
        ) : null}
      </div>

      {errorMessage ? (
        <p
          role="alert"
          className="rounded-control border border-atrito/40 bg-capa px-3.5 py-2.5 text-caption text-atrito"
        >
          {errorMessage}
        </p>
      ) : null}

      <p aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </p>

      {tracks.length === 0 ? (
        <p className="text-body text-encarte">{t('tracksEmpty')}</p>
      ) : (
        <div id={panelId} hidden={!showPanel} className={isRail ? 'space-y-4' : 'space-y-4'}>
          {canRate && !isRail ? (
            <p className="text-caption text-encarte">{t('tracksHint')}</p>
          ) : null}

          {visibleDiscNumbers.map((discNumber) => {
            const discTracks = displayedTracks.filter((track) => track.disc_number === discNumber);
            return (
              <div key={discNumber} className="space-y-1.5">
                {showDiscHeadings ? (
                  <h3 className="text-caption font-semibold text-encarte">
                    {t('discHeading', { number: discNumber })}
                  </h3>
                ) : null}

                <ol className="divide-y divide-linha">
                  {discTracks.map((track) => {
                    const displayTitle = formatTrackDisplayTitle(track.title);
                    const summary = initialRatings[track.id];
                    const viewerScore = viewerScores[track.id] ?? null;
                    const { averageScore, ratingCount } = computeTrackVisibleStats(
                      summary?.otherSum ?? 0,
                      summary?.otherCount ?? 0,
                      viewerScore,
                    );
                    const isPending = Boolean(pendingTrackIds[track.id]);
                    const isExpanded = expandedTrackId === track.id;
                    const feedback = rowFeedback[track.id];
                    const formattedAvg =
                      averageScore !== null ? formatAverageScore(averageScore) : null;
                    const activeInteger = viewerScore !== null ? Math.floor(viewerScore) : null;
                    const hasHalfStep = viewerScore !== null && viewerScore % 1 !== 0;
                    const pickerId = `${instanceId}-track-picker-${track.id}`;

                    return (
                      <li
                        key={track.id}
                        data-track-id={track.id}
                        data-highlighted={track.id === highlightedId ? 'true' : undefined}
                        className={
                          track.id === highlightedId
                            ? '-mx-2 rounded-control border border-agulha/70 px-2 py-2'
                            : 'py-2'
                        }
                      >
                        <div className="flex items-center justify-between gap-2.5">
                          <div className="flex min-w-0 flex-1 items-baseline gap-2">
                            <span className="w-5 shrink-0 text-right text-caption tabular-nums text-encarte">
                              {track.position}
                            </span>
                            <div className="min-w-0 flex-1">
                              <span
                                className={[
                                  'block break-words text-papel',
                                  isRail ? 'text-caption leading-snug' : 'text-body',
                                ].join(' ')}
                              >
                                {displayTitle}
                              </span>
                              {isRail ? (
                                <span className="text-[0.75rem] tabular-nums text-encarte">
                                  {formatTrackDuration(track.duration_s)}
                                </span>
                              ) : null}
                            </div>
                            {!isRail ? (
                              <span className="shrink-0 text-caption tabular-nums text-encarte">
                                {formatTrackDuration(track.duration_s)}
                              </span>
                            ) : null}
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            {feedback === 'saving' ? (
                              <span className="text-caption text-encarte">{tCommon('saving')}</span>
                            ) : feedback === 'saved' ? (
                              <span
                                role="status"
                                data-testid={`track-saved-${track.id}`}
                                className="text-caption font-semibold text-agulha"
                              >
                                {t('trackSaved')}
                              </span>
                            ) : feedback === 'removed' ? (
                              <span
                                role="status"
                                data-testid={`track-removed-${track.id}`}
                                className="text-caption text-encarte"
                              >
                                {t('trackRemoved')}
                              </span>
                            ) : null}

                            {/* Embedded (blind round sheet): the "average" would only echo the viewer's own score. */}
                            {!isEmbedded && formattedAvg !== null && ratingCount > 0 ? (
                              <span
                                data-testid={`track-average-${track.id}`}
                                className="inline-flex items-baseline gap-0.5 px-1 text-caption tabular-nums"
                              >
                                <span className="sr-only">
                                  {t('trackAvgSr', { avg: formattedAvg, count: ratingCount })}
                                </span>
                                <span
                                  aria-hidden="true"
                                  className="display-condensed text-body font-bold text-papel"
                                >
                                  {formattedAvg}
                                </span>
                                <span aria-hidden="true" className="text-encarte">
                                  ({ratingCount})
                                </span>
                              </span>
                            ) : null}

                            {canRate ? (
                              <button
                                ref={(node) => {
                                  triggerRefs.current[track.id] = node;
                                }}
                                type="button"
                                data-testid={`track-rate-trigger-${track.id}`}
                                aria-expanded={isExpanded}
                                aria-controls={pickerId}
                                aria-label={
                                  viewerScore !== null
                                    ? t('trackScoreAria', {
                                        title: displayTitle,
                                        score: formatScore(viewerScore),
                                      })
                                    : t('trackRateAria', { title: displayTitle })
                                }
                                disabled={isPending}
                                onClick={() =>
                                  setExpandedTrackId((current) =>
                                    current === track.id ? null : track.id,
                                  )
                                }
                                className={[
                                  'inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-control border px-2.5 py-2 tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-60',
                                  viewerScore !== null
                                    ? 'display-condensed border-agulha/60 bg-capa text-body font-bold text-agulha hover:border-agulha'
                                    : isExpanded
                                      ? 'border-papel bg-capa text-caption font-semibold text-papel'
                                      : 'border-borda-controle bg-vinil text-caption text-encarte hover:border-encarte hover:text-papel',
                                ].join(' ')}
                              >
                                {viewerScore !== null ? formatScore(viewerScore) : '—'}
                              </button>
                            ) : null}
                          </div>
                        </div>

                        {canRate && isExpanded ? (
                          <div
                            id={pickerId}
                            data-testid={`track-picker-${track.id}`}
                            onKeyDown={(event) => handlePickerKeyDown(event, track.id)}
                            className="mt-2.5 space-y-2 rounded-control border border-linha bg-capa p-2.5"
                          >
                            <div
                              role="group"
                              aria-label={t('trackPickerGroupAria', { title: displayTitle })}
                              className={
                                isRail
                                  ? 'grid grid-cols-6 gap-1'
                                  : 'grid grid-cols-11 gap-0.5 sm:gap-1'
                              }
                            >
                              {INTEGER_SCORES.map((value) => {
                                const isActiveBase = activeInteger === value;
                                const isExact = isActiveBase && !hasHalfStep;
                                const isHalfBase = isActiveBase && hasHalfStep;

                                return (
                                  <button
                                    key={value}
                                    type="button"
                                    aria-pressed={isActiveBase}
                                    aria-label={t('trackScoreOptionAria', {
                                      value,
                                      title: displayTitle,
                                    })}
                                    disabled={isPending}
                                    onClick={() => handleSaveScore(track, value)}
                                    className={[
                                      'display-condensed flex min-h-11 w-full cursor-pointer items-center justify-center rounded-control border text-caption transition-colors disabled:cursor-not-allowed disabled:opacity-60 sm:text-body',
                                      isExact
                                        ? 'border-agulha bg-agulha text-vinil'
                                        : isHalfBase
                                          ? 'border-agulha bg-vinil text-agulha ring-1 ring-agulha/60'
                                          : 'border-borda-controle bg-vinil text-papel hover:border-papel/70 hover:bg-linha/50',
                                    ].join(' ')}
                                  >
                                    {value}
                                  </button>
                                );
                              })}
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={
                                    isPending || viewerScore === null || viewerScore <= MIN_SCORE
                                  }
                                  aria-label={t('trackDecreaseAria', { title: displayTitle })}
                                  onClick={() => {
                                    if (viewerScore !== null) {
                                      handleSaveScore(track, stepScore(viewerScore, -1));
                                    }
                                  }}
                                  className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-control border border-borda-controle bg-vinil px-3 text-caption font-semibold tabular-nums text-papel transition-colors hover:bg-linha/60 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  −0.5
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    isPending || viewerScore === null || viewerScore >= MAX_SCORE
                                  }
                                  aria-label={t('trackIncreaseAria', { title: displayTitle })}
                                  onClick={() => {
                                    if (viewerScore !== null) {
                                      handleSaveScore(track, stepScore(viewerScore, 1));
                                    }
                                  }}
                                  className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-control border border-borda-controle bg-vinil px-3 text-caption font-semibold tabular-nums text-papel transition-colors hover:bg-linha/60 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  +0.5
                                </button>
                              </div>

                              <div className="flex flex-wrap items-center gap-1">
                                {viewerScore !== null ? (
                                  <button
                                    type="button"
                                    disabled={isPending}
                                    aria-pressed={pinnedTrackIds.has(track.id)}
                                    aria-label={
                                      pinnedTrackIds.has(track.id)
                                        ? t('trackUnpinTop5Aria', { title: displayTitle })
                                        : t('trackPinTop5Aria', { title: displayTitle })
                                    }
                                    onClick={() => handleTogglePinTop5(track)}
                                    className={[
                                      'inline-flex min-h-11 cursor-pointer items-center justify-center rounded-control px-3 text-caption font-medium transition-colors hover:bg-vinil/60 disabled:cursor-not-allowed disabled:opacity-50',
                                      pinnedTrackIds.has(track.id)
                                        ? 'text-agulha'
                                        : 'text-encarte hover:text-papel',
                                    ].join(' ')}
                                  >
                                    {pinnedTrackIds.has(track.id)
                                      ? t('trackInTop5')
                                      : t('trackPinTop5')}
                                  </button>
                                ) : null}

                                {viewerScore !== null ? (
                                  <button
                                    type="button"
                                    disabled={isPending}
                                    aria-label={t('trackRemoveAria', { title: displayTitle })}
                                    onClick={() => handleRemove(track)}
                                    className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-control px-3 text-caption font-medium text-atrito transition-colors hover:bg-vinil/60 disabled:cursor-not-allowed disabled:opacity-50"
                                  >
                                    {tCommon('remove')}
                                  </button>
                                ) : null}

                                <button
                                  type="button"
                                  onClick={() => closePicker(track.id, true)}
                                  className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-control px-3 text-caption font-medium text-encarte transition-colors hover:bg-vinil/60 hover:text-papel"
                                >
                                  {tCommon('close')}
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ol>
              </div>
            );
          })}

          {canTogglePreview ? (
            <div className="pt-1">
              <button
                type="button"
                data-testid="tracks-see-all"
                aria-expanded={isPreviewExpanded}
                onClick={() => setIsPreviewExpanded((expanded) => !expanded)}
                className="inline-flex min-h-11 cursor-pointer items-center rounded-control px-2 text-caption font-semibold text-contraponto transition-colors hover:bg-capa hover:text-contraponto/90"
              >
                {isTruncated ? t('tracksSeeAll', { count: tracks.length }) : t('tracksShowLess')}
              </button>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}

'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  deleteTrackRatingAction,
  saveTrackRatingAction,
} from '@/lib/actions/track-rating';
import type { TrackRow } from '@/lib/data/albums';
import { formatTrackDuration } from '@/lib/domain/review';
import {
  formatAverageScore,
  formatScore,
  parseScoreInput,
  SCORE_STEPS,
} from '@/lib/domain/score';
import {
  computeTrackVisibleStats,
  type TrackRatingSummary,
} from '@/lib/domain/track-rating';

interface TracklistSectionProps {
  albumId: string;
  tracks: TrackRow[];
  initialRatings: Record<string, TrackRatingSummary>;
  canRate: boolean;
}

export function TracklistSection({
  albumId,
  tracks,
  initialRatings,
  canRate,
}: TracklistSectionProps) {
  const router = useRouter();

  const [viewerScores, setViewerScores] = useState<Record<string, number | null>>(() => {
    const initial: Record<string, number | null> = {};
    for (const track of tracks) {
      initial[track.id] = initialRatings[track.id]?.viewerScore ?? null;
    }
    return initial;
  });

  const [pendingTrackIds, setPendingTrackIds] = useState<Record<string, boolean>>({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const discNumbers = Array.from(new Set(tracks.map((track) => track.disc_number))).sort(
    (a, b) => a - b,
  );
  const showDiscHeadings = discNumbers.length > 1;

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

  async function handleSelectChange(track: TrackRow, rawValue: string) {
    setErrorMessage(null);
    setStatusMessage(null);

    const previousScore = viewerScores[track.id] ?? null;

    if (rawValue === '') {
      if (previousScore === null) {
        return;
      }
      await handleRemove(track);
      return;
    }

    const parsed = parseScoreInput(rawValue);
    if (parsed === null) {
      setErrorMessage('Escolha uma nota entre 0 e 10, em passos de 0.5.');
      return;
    }

    setViewerScores((prev) => ({ ...prev, [track.id]: parsed }));
    setTrackPending(track.id, true);

    const result = await saveTrackRatingAction({
      albumId,
      trackId: track.id,
      score: parsed,
    });

    setTrackPending(track.id, false);

    if (!result.ok) {
      setViewerScores((prev) => ({ ...prev, [track.id]: previousScore }));
      setErrorMessage(result.error);
      return;
    }

    setStatusMessage(`Nota ${formatScore(result.score)} salva para ${track.title}.`);
    router.refresh();
  }

  async function handleRemove(track: TrackRow) {
    setErrorMessage(null);
    setStatusMessage(null);

    const previousScore = viewerScores[track.id] ?? null;
    if (previousScore === null) {
      return;
    }

    setViewerScores((prev) => ({ ...prev, [track.id]: null }));
    setTrackPending(track.id, true);

    const result = await deleteTrackRatingAction({
      albumId,
      trackId: track.id,
    });

    setTrackPending(track.id, false);

    if (!result.ok) {
      setViewerScores((prev) => ({ ...prev, [track.id]: previousScore }));
      setErrorMessage(result.error);
      return;
    }

    setStatusMessage(`Nota removida de ${track.title}.`);
    router.refresh();
  }

  return (
    <section aria-labelledby="album-tracks-heading" className="space-y-4 border-t border-linha pt-6">
      <div className="space-y-1">
        <h2 id="album-tracks-heading" className="text-sub font-semibold text-papel">
          Faixas
        </h2>
        {canRate && tracks.length > 0 ? (
          <p className="text-caption text-encarte">
            Notas por faixa são opcionais e independentes da nota do disco.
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

      <p role="status" aria-live="polite" className="sr-only">
        {statusMessage ?? ''}
      </p>

      {tracks.length === 0 ? (
        <p className="text-body text-encarte">Nenhuma faixa disponível para este disco.</p>
      ) : (
        <div className="space-y-5">
          {discNumbers.map((discNumber) => {
            const discTracks = tracks.filter((track) => track.disc_number === discNumber);
            return (
              <div key={discNumber} className="space-y-2">
                {showDiscHeadings ? (
                  <h3 className="text-caption font-semibold text-encarte">Disco {discNumber}</h3>
                ) : null}

                <ol className="divide-y divide-linha">
                  {discTracks.map((track) => {
                    const summary = initialRatings[track.id];
                    const viewerScore = viewerScores[track.id] ?? null;
                    const { averageScore, ratingCount } = computeTrackVisibleStats(
                      summary?.otherSum ?? 0,
                      summary?.otherCount ?? 0,
                      viewerScore,
                    );
                    const isPending = Boolean(pendingTrackIds[track.id]);
                    const formattedAvg =
                      averageScore !== null ? formatAverageScore(averageScore) : null;
                    const selectValue = viewerScore !== null ? formatScore(viewerScore) : '';

                    return (
                      <li
                        key={track.id}
                        data-track-id={track.id}
                        className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-2.5"
                      >
                        <div className="flex min-w-0 flex-1 items-baseline gap-3">
                          <span className="w-7 shrink-0 text-right text-caption tabular-nums text-encarte">
                            {track.position}
                          </span>
                          <span className="min-w-0 break-words text-body text-papel">
                            {track.title}
                          </span>
                          <span className="shrink-0 text-caption tabular-nums text-encarte">
                            {formatTrackDuration(track.duration_s)}
                          </span>
                        </div>

                        <div className="ml-auto flex shrink-0 items-center gap-2">
                          {formattedAvg !== null && ratingCount > 0 ? (
                            <span
                              data-testid={`track-average-${track.id}`}
                              className="inline-flex items-baseline gap-1 px-1.5 text-caption tabular-nums"
                            >
                              <span className="sr-only">
                                Média {formattedAvg} de 10 em {ratingCount}{' '}
                                {ratingCount === 1 ? 'avaliação' : 'avaliações'}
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
                            <div className="flex items-center gap-1">
                              <select
                                aria-label={`Sua nota para ${track.title}`}
                                value={selectValue}
                                disabled={isPending}
                                onChange={(event) => handleSelectChange(track, event.target.value)}
                                className={[
                                  'min-h-11 min-w-[4.75rem] cursor-pointer rounded-control border px-2.5 py-2 text-caption tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-agulha disabled:cursor-not-allowed disabled:opacity-60',
                                  viewerScore !== null
                                    ? 'display-condensed border-agulha/60 bg-capa text-body font-bold text-agulha'
                                    : 'border-borda-controle bg-vinil text-encarte hover:border-encarte hover:text-papel',
                                ].join(' ')}
                              >
                                <option value="">Sem nota</option>
                                {SCORE_STEPS.map((step) => {
                                  const label = formatScore(step);
                                  return (
                                    <option key={label} value={label}>
                                      {label}
                                    </option>
                                  );
                                })}
                              </select>

                              {viewerScore !== null ? (
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() => handleRemove(track)}
                                  aria-label={`Remover nota de ${track.title}`}
                                  title={`Remover nota de ${track.title}`}
                                  className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-control border border-borda-controle bg-vinil px-2 text-caption text-encarte transition-colors hover:border-atrito/60 hover:text-atrito focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-agulha disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  <span aria-hidden="true">×</span>
                                </button>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

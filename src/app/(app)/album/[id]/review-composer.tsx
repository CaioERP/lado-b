'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { ShareCardButton } from '@/components/cards/share-card-button';
import { Button } from '@/components/ui/button';
import { Score } from '@/components/ui/score';
import { Sheet } from '@/components/ui/sheet';
import { Surface } from '@/components/ui/surface';
import { deleteReviewAction, saveReviewAction } from '@/lib/actions/review';
import type { AlbumReviewItem, TrackRow } from '@/lib/data/albums';
import type { OpenAlbumRoundLink } from '@/lib/data/rounds';
import { buildCardDownloadFilename } from '@/lib/domain/retention';
import {
  REVIEW_BODY_MAX_LENGTH,
  REVIEW_QUICK_TAGS,
  type ReviewQuickTag,
} from '@/lib/domain/review';
import {
  clampAndSnapScore,
  formatScoreAriaLabel,
  MAX_SCORE,
  MIN_SCORE,
  SCORE_STEP,
  stepScore,
} from '@/lib/domain/score';

interface ReviewComposerProps {
  albumId: string;
  albumTitle: string;
  tracks: TrackRow[];
  initialReview: AlbumReviewItem | null;
  openRounds?: readonly OpenAlbumRoundLink[];
}

export function ReviewComposer({
  albumId,
  albumTitle,
  tracks,
  initialReview,
  openRounds = [],
}: ReviewComposerProps) {
  const router = useRouter();
  const [savedReview, setSavedReview] = useState<AlbumReviewItem | null>(initialReview);
  const [isEditing, setIsEditing] = useState<boolean>(initialReview === null);

  const [score, setScore] = useState<number>(initialReview?.score ?? 8);
  const [body, setBody] = useState<string>(initialReview?.body ?? '');
  const [favoriteTrackId, setFavoriteTrackId] = useState<string>(
    initialReview?.favoriteTrackId ?? '',
  );
  const [selectedTags, setSelectedTags] = useState<ReviewQuickTag[]>(initialReview?.tags ?? []);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleteSheetOpen, setDeleteSheetOpen] = useState(false);

  const [isSaving, startSaveTransition] = useTransition();
  const [isDeleting, startDeleteTransition] = useTransition();

  const hasMultipleDiscs = tracks.some((t) => t.disc_number > 1);

  function toggleTag(tag: ReviewQuickTag) {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    );
  }

  function openEditMode() {
    if (savedReview) {
      setScore(savedReview.score);
      setBody(savedReview.body ?? '');
      setFavoriteTrackId(savedReview.favoriteTrackId ?? '');
      setSelectedTags(savedReview.tags);
    }
    setError(null);
    setNotice(null);
    setIsEditing(true);
  }

  function handleCancelEdit() {
    if (savedReview) {
      setScore(savedReview.score);
      setBody(savedReview.body ?? '');
      setFavoriteTrackId(savedReview.favoriteTrackId ?? '');
      setSelectedTags(savedReview.tags);
      setIsEditing(false);
    }
    setError(null);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    const wasExisting = savedReview !== null;
    const snappedScore = clampAndSnapScore(score);
    const trimmedBody = body.trim() || null;
    const pickedTrack = tracks.find((track) => track.id === favoriteTrackId) ?? null;

    startSaveTransition(async () => {
      const result = await saveReviewAction({
        albumId,
        score: snappedScore,
        body,
        favoriteTrackId: favoriteTrackId || null,
        tags: selectedTags,
        isEditing: wasExisting,
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      const nowIso = new Date().toISOString();
      setSavedReview({
        id: result.reviewId,
        userId: savedReview?.userId ?? '',
        albumId,
        score: snappedScore,
        body: trimmedBody,
        favoriteTrackId: pickedTrack?.id ?? null,
        favoriteTrackTitle: pickedTrack?.title ?? null,
        tags: [...selectedTags],
        createdAt: savedReview?.createdAt ?? nowIso,
        updatedAt: nowIso,
        author: savedReview?.author ?? {
          id: '',
          username: '',
          displayName: '',
          avatarUrl: null,
          avatarColor: '#D7F75B',
        },
      });
      setIsEditing(false);
      setNotice(result.notice);
      router.refresh();
    });
  }

  function handleConfirmDelete() {
    setError(null);
    setNotice(null);

    startDeleteTransition(async () => {
      const result = await deleteReviewAction(albumId);
      if (!result.ok) {
        setDeleteSheetOpen(false);
        setError(result.error);
        return;
      }

      setDeleteSheetOpen(false);
      setSavedReview(null);
      setScore(8);
      setBody('');
      setFavoriteTrackId('');
      setSelectedTags([]);
      setIsEditing(true);
      setNotice(result.notice);
      router.refresh();
    });
  }

  const scoreAriaLabel = formatScoreAriaLabel(score);

  return (
    <Surface as="section" aria-label="Sua avaliação" className="space-y-5">
      {notice ? (
        <p
          role="status"
          aria-live="polite"
          className="rounded-control border border-agulha/40 bg-vinil/70 px-3.5 py-2.5 text-caption font-semibold text-agulha"
        >
          {notice}
        </p>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="rounded-control border border-atrito/40 bg-vinil/70 px-3.5 py-2.5 text-caption text-atrito"
        >
          {error}
        </p>
      ) : null}

      {savedReview && !isEditing ? (
        <div className="space-y-4">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-caption text-encarte">Sua nota</p>
              <Score value={savedReview.score} size="lg" tone="mine" />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <ShareCardButton
                cardUrl={`/api/cards/review/${savedReview.id}`}
                filename={buildCardDownloadFilename('review', albumTitle)}
                shareTitle={`Minha nota para ${albumTitle} — Lado B`}
                shareText={`Avaliei ${albumTitle} no Lado B`}
              />
              <Button type="button" variant="secondary" onClick={openEditMode}>
                Editar avaliação
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setDeleteSheetOpen(true)}
                className="text-atrito hover:bg-vinil/60 hover:text-atrito"
              >
                Excluir
              </Button>
            </div>
          </div>

          {savedReview.favoriteTrackTitle ? (
            <p className="text-caption text-encarte">
              Faixa favorita:{' '}
              <span className="font-semibold text-papel">{savedReview.favoriteTrackTitle}</span>
            </p>
          ) : null}

          {savedReview.tags.length > 0 ? (
            <ul aria-label="Suas tags" className="flex flex-wrap gap-2">
              {savedReview.tags.map((tag) => (
                <li
                  key={tag}
                  className="rounded-pill border border-linha bg-vinil px-3 py-1 text-caption text-papel"
                >
                  {tag}
                </li>
              ))}
            </ul>
          ) : null}

          {savedReview.body ? (
            <p className="max-w-[65ch] whitespace-pre-line text-body text-papel/95">
              {savedReview.body}
            </p>
          ) : null}

          {openRounds.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2.5 border-t border-linha pt-4">
              {openRounds.map((round) => (
                <Link
                  key={round.roundId}
                  href={`/grupos/${round.groupId}/rodadas/${round.roundNumber}`}
                  className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90 active:bg-agulha/80"
                >
                  {openRounds.length === 1
                    ? 'Ver as notas da rodada'
                    : `Ver as notas — ${round.groupName} (Rodada ${round.roundNumber})`}
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-3">
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <h2 className="text-sub font-semibold text-papel">
                  {savedReview ? 'Editar sua avaliação' : 'Avaliar este disco'}
                </h2>
                <p className="mt-0.5 text-caption text-encarte" aria-live="polite">
                  {scoreAriaLabel}
                </p>
              </div>
              <Score value={score} size="lg" tone="mine" />
            </div>

            <div className="flex items-center gap-2.5">
              <Button
                type="button"
                variant="secondary"
                aria-label="Diminuir nota em 0.5"
                disabled={score <= MIN_SCORE}
                onClick={() => setScore((prev) => stepScore(prev, -1))}
                className="shrink-0 px-3 tabular-nums"
              >
                −0.5
              </Button>

              <div className="flex min-h-11 min-w-0 flex-1 items-center">
                <label htmlFor="review-score-range" className="sr-only">
                  Nota de 0 a 10
                </label>
                <input
                  id="review-score-range"
                  name="score"
                  type="range"
                  min={MIN_SCORE}
                  max={MAX_SCORE}
                  step={SCORE_STEP}
                  value={score}
                  aria-label="Nota de 0 a 10"
                  aria-valuetext={scoreAriaLabel}
                  onChange={(event) => setScore(clampAndSnapScore(Number(event.target.value)))}
                  className="h-3 w-full cursor-pointer accent-agulha"
                />
              </div>

              <Button
                type="button"
                variant="secondary"
                aria-label="Aumentar nota em 0.5"
                disabled={score >= MAX_SCORE}
                onClick={() => setScore((prev) => stepScore(prev, 1))}
                className="shrink-0 px-3 tabular-nums"
              >
                +0.5
              </Button>
            </div>
          </div>

          {tracks.length > 0 ? (
            <div className="space-y-1.5">
              <label
                htmlFor="review-favorite-track"
                className="block text-caption font-semibold text-papel"
              >
                Faixa favorita
              </label>
              <select
                id="review-favorite-track"
                name="favorite_track_id"
                value={favoriteTrackId}
                onChange={(event) => setFavoriteTrackId(event.target.value)}
                className="min-h-11 w-full rounded-control border border-linha bg-vinil px-3.5 py-2.5 text-body text-papel focus:border-agulha focus:outline-none"
              >
                <option value="">Nenhuma faixa selecionada</option>
                {tracks.map((track) => (
                  <option key={track.id} value={track.id}>
                    {hasMultipleDiscs
                      ? `D${track.disc_number} · ${track.position}. ${track.title}`
                      : `${track.position}. ${track.title}`}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <fieldset className="space-y-2">
            <legend className="text-caption font-semibold text-papel">Tags rápidas</legend>
            <div className="flex flex-wrap gap-2">
              {REVIEW_QUICK_TAGS.map((tag) => {
                const active = selectedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleTag(tag)}
                    className={[
                      'inline-flex min-h-11 cursor-pointer items-center rounded-pill border px-3.5 py-2 text-caption transition-colors',
                      active
                        ? 'border-papel bg-papel/15 font-semibold text-papel'
                        : 'border-linha bg-vinil text-encarte hover:border-encarte hover:text-papel',
                    ].join(' ')}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="review-body" className="text-caption font-semibold text-papel">
                Comentário
              </label>
              <span className="text-caption tabular-nums text-encarte">
                {body.length}/{REVIEW_BODY_MAX_LENGTH}
              </span>
            </div>
            <textarea
              id="review-body"
              name="body"
              rows={4}
              maxLength={REVIEW_BODY_MAX_LENGTH}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              placeholder="O que você achou deste disco? (opcional)"
              className="w-full resize-y rounded-control border border-linha bg-vinil px-3.5 py-2.5 text-body text-papel placeholder:text-encarte/70 focus:border-agulha focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="primary" loading={isSaving}>
              {savedReview ? 'Salvar alterações' : 'Publicar nota'}
            </Button>

            {savedReview ? (
              <Button
                type="button"
                variant="secondary"
                disabled={isSaving}
                onClick={handleCancelEdit}
              >
                Cancelar
              </Button>
            ) : null}
          </div>
        </form>
      )}

      <Sheet
        open={deleteSheetOpen}
        onClose={() => setDeleteSheetOpen(false)}
        title="Excluir avaliação?"
        description={`Sua nota e comentário de "${albumTitle}" serão removidos permanentemente.`}
      >
        <div className="flex flex-wrap justify-end gap-2.5 pt-2">
          <Button
            type="button"
            variant="secondary"
            disabled={isDeleting}
            onClick={() => setDeleteSheetOpen(false)}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="danger"
            loading={isDeleting}
            onClick={handleConfirmDelete}
          >
            Excluir avaliação
          </Button>
        </div>
      </Sheet>
    </Surface>
  );
}

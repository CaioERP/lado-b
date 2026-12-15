'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition, type FormEvent, type KeyboardEvent } from 'react';
import { ShareCardButton } from '@/components/cards/share-card-button';
import { Button } from '@/components/ui/button';
import { Score } from '@/components/ui/score';
import { Sheet } from '@/components/ui/sheet';
import { Surface } from '@/components/ui/surface';
import { deleteReviewAction, saveReviewAction } from '@/lib/actions/review';
import type { AlbumReviewItem } from '@/lib/data/albums';
import type { OpenAlbumRoundLink } from '@/lib/data/rounds';
import { buildCardDownloadFilename } from '@/lib/domain/retention';
import {
  isValidReviewTag,
  REVIEW_BODY_MAX_LENGTH,
  REVIEW_QUICK_TAGS,
  REVIEW_TAG_MESSAGE_KEYS,
  type ReviewQuickTag,
} from '@/lib/domain/review';
import {
  clampAndSnapScore,
  formatScore,
  formatScoreAriaLabel,
  MAX_SCORE,
  MIN_SCORE,
  stepScore,
} from '@/lib/domain/score';
import { formatTrackDisplayTitle, type ViewerFavoriteTrack } from '@/lib/domain/track-rating';
import { useLocale, useTranslations } from '@/lib/i18n/client';

const INTEGER_SCORES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

interface ReviewComposerProps {
  albumId: string;
  albumTitle: string;
  initialReview: AlbumReviewItem | null;
  openRounds?: readonly OpenAlbumRoundLink[];
  derivedFavoriteTrack?: ViewerFavoriteTrack | null;
  /** Render directly inside a Sheet/dialog without outer Surface or duplicate heading. */
  embedded?: boolean;
  /** Called after a successful publish/save (e.g. to close the round sheet and refresh). */
  onPublished?: () => void;
}

export function ReviewComposer({
  albumId,
  albumTitle,
  initialReview,
  openRounds = [],
  derivedFavoriteTrack = null,
  embedded = false,
  onPublished,
}: ReviewComposerProps) {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations('review');
  const tCommon = useTranslations('common');
  const [savedReview, setSavedReview] = useState<AlbumReviewItem | null>(initialReview);
  const [isEditing, setIsEditing] = useState<boolean>(initialReview === null);

  const [score, setScore] = useState<number | null>(initialReview?.score ?? null);
  const [body, setBody] = useState<string>(initialReview?.body ?? '');
  const [selectedTags, setSelectedTags] = useState<ReviewQuickTag[]>(initialReview?.tags ?? []);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleteSheetOpen, setDeleteSheetOpen] = useState(false);

  const [isSaving, startSaveTransition] = useTransition();
  const [isDeleting, startDeleteTransition] = useTransition();

  const radioRefs = useRef<Array<HTMLButtonElement | null>>([]);

  function toggleTag(tag: ReviewQuickTag) {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    );
  }

  function openEditMode() {
    if (savedReview) {
      setScore(savedReview.score);
      setBody(savedReview.body ?? '');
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
      setSelectedTags(savedReview.tags);
      setIsEditing(false);
    }
    setError(null);
  }

  function selectIntegerScore(value: number) {
    setError(null);
    setScore(value);
  }

  function handleRadioKeyDown(event: KeyboardEvent<HTMLButtonElement>, currentValue: number) {
    let nextValue: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      nextValue = Math.min(MAX_SCORE, currentValue + 1);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      nextValue = Math.max(MIN_SCORE, currentValue - 1);
    } else if (event.key === 'Home') {
      nextValue = MIN_SCORE;
    } else if (event.key === 'End') {
      nextValue = MAX_SCORE;
    }

    if (nextValue !== null) {
      event.preventDefault();
      setError(null);
      setScore(nextValue);
      radioRefs.current[nextValue]?.focus();
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (score === null) {
      setError(t('chooseScoreBeforePublish'));
      return;
    }

    const wasExisting = savedReview !== null;
    const snappedScore = clampAndSnapScore(score);
    const trimmedBody = body.trim() || null;
    const resolvedFavoriteTrackId =
      derivedFavoriteTrack?.trackId ?? savedReview?.favoriteTrackId ?? null;
    const resolvedFavoriteTrackTitle =
      derivedFavoriteTrack?.title ?? savedReview?.favoriteTrackTitle ?? null;

    startSaveTransition(async () => {
      const result = await saveReviewAction({
        albumId,
        score: snappedScore,
        body,
        favoriteTrackId: resolvedFavoriteTrackId,
        tags: selectedTags,
        isEditing: wasExisting,
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      if (onPublished) {
        onPublished();
        return;
      }

      const nowIso = new Date().toISOString();
      setSavedReview({
        id: result.reviewId,
        userId: savedReview?.userId ?? '',
        albumId,
        score: snappedScore,
        body: trimmedBody,
        favoriteTrackId: resolvedFavoriteTrackId,
        favoriteTrackTitle: resolvedFavoriteTrackTitle,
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

      if (!wasExisting && openRounds.length === 1) {
        const targetRound = openRounds[0]!;
        router.push(`/grupos/${targetRound.groupId}/rodadas/${targetRound.roundNumber}`);
        return;
      }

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
      setScore(null);
      setBody('');
      setSelectedTags([]);
      setIsEditing(true);
      setNotice(result.notice);
      router.refresh();
    });
  }

  const activeInteger = score !== null ? Math.floor(score) : null;
  const hasHalfStep = score !== null && score % 1 !== 0;
  const scoreHelperText =
    score === null ? t('chooseScorePrompt') : formatScoreAriaLabel(score, locale);

  function getTagLabel(tag: string): string {
    return isValidReviewTag(tag) ? t(REVIEW_TAG_MESSAGE_KEYS[tag]) : tag;
  }

  const displayFavoriteTrackTitle = derivedFavoriteTrack
    ? derivedFavoriteTrack.title
    : savedReview?.favoriteTrackTitle
      ? formatTrackDisplayTitle(savedReview.favoriteTrackTitle)
      : null;

  const content = (
    <>
      {!embedded && !savedReview && openRounds.length > 0 ? (
        <div
          data-testid="composer-open-round-banner"
          className="space-y-1.5 rounded-control border border-contraponto/40 bg-vinil/80 px-3.5 py-2.5"
        >
          {openRounds.map((round) => (
            <p key={round.roundId} className="text-caption text-papel">
              {t('openRoundBannerPrefix')}{' '}
              <strong className="font-semibold text-contraponto">
                {t('openRoundBannerRound', { roundNumber: round.roundNumber })}
              </strong>{' '}
              {t('openRoundBannerIn')}{' '}
              <strong className="font-semibold text-papel">{round.groupName}</strong>
              {t('openRoundBannerSuffix')}
            </p>
          ))}
        </div>
      ) : null}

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
              <p className="text-caption text-encarte">{t('yourScore')}</p>
              <Score value={savedReview.score} size="lg" tone="mine" />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <ShareCardButton
                cardUrl={`/api/cards/review/${savedReview.id}`}
                filename={buildCardDownloadFilename('review', albumTitle)}
                label={t('shareCta')}
                shareTitle={t('shareTitle', { albumTitle })}
                shareText={t('shareText', { albumTitle })}
              />
              <Button type="button" variant="secondary" onClick={openEditMode}>
                {t('editReviewCta')}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setDeleteSheetOpen(true)}
                className="text-atrito hover:bg-vinil/60 hover:text-atrito"
              >
                {t('deleteCta')}
              </Button>
            </div>
          </div>

          {displayFavoriteTrackTitle ? (
            <p className="text-caption text-encarte">
              {t('favoriteTrackLabel')}{' '}
              <span className="font-semibold text-papel">{displayFavoriteTrackTitle}</span>
              {derivedFavoriteTrack ? (
                <span className="ml-1.5 tabular-nums text-agulha">
                  ({formatScore(derivedFavoriteTrack.score)})
                </span>
              ) : null}
            </p>
          ) : null}

          {savedReview.tags.length > 0 ? (
            <ul aria-label={t('yourTagsAria')} className="flex flex-wrap gap-2">
              {savedReview.tags.map((tag) => (
                <li
                  key={tag}
                  className="rounded-pill border border-linha bg-vinil px-3 py-1 text-caption text-papel"
                >
                  {getTagLabel(tag)}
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
                    ? t('viewRoundScoresSingle')
                    : t('viewRoundScoresMulti', {
                        groupName: round.groupName,
                        roundNumber: round.roundNumber,
                      })}
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className={embedded ? 'space-y-4' : 'space-y-5'}>
          <div className="space-y-3">
            <div className="flex items-baseline justify-between gap-4">
              <div>
                {embedded ? (
                  <p className="text-caption font-semibold text-papel">{t('yourScore')}</p>
                ) : (
                  <h2 className="text-sub font-semibold text-papel">
                    {savedReview ? t('editHeading') : t('rateHeading')}
                  </h2>
                )}
                <p
                  data-testid="composer-score-status"
                  className="mt-0.5 text-caption text-encarte"
                  aria-live="polite"
                >
                  {scoreHelperText}
                </p>
              </div>
              <Score value={score} size="lg" tone="mine" emptySymbol="—" />
            </div>

            <div className="space-y-2.5">
              <div
                role="radiogroup"
                aria-label={t('scoreRadiogroupAria')}
                className="grid grid-cols-11 gap-0.5 sm:gap-1"
              >
                {INTEGER_SCORES.map((value) => {
                  const isActiveBase = activeInteger === value;
                  const isExact = isActiveBase && !hasHalfStep;
                  const isHalfBase = isActiveBase && hasHalfStep;
                  const isTabbable = isActiveBase || (activeInteger === null && value === 0);

                  return (
                    <button
                      key={value}
                      ref={(node) => {
                        radioRefs.current[value] = node;
                      }}
                      type="button"
                      role="radio"
                      aria-checked={isActiveBase}
                      aria-label={t('scoreOptionAria', { value })}
                      tabIndex={isTabbable ? 0 : -1}
                      onClick={() => selectIntegerScore(value)}
                      onKeyDown={(event) => handleRadioKeyDown(event, value)}
                      className={[
                        'display-condensed flex min-h-11 w-full cursor-pointer items-center justify-center rounded-control border text-caption transition-colors sm:text-body',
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

              <div className="flex items-center justify-between gap-2.5">
                <Button
                  type="button"
                  variant="secondary"
                  aria-label={t('decreaseHalfAria')}
                  disabled={score === null || score <= MIN_SCORE}
                  onClick={() => setScore((prev) => (prev === null ? null : stepScore(prev, -1)))}
                  className="px-4 tabular-nums"
                >
                  −0.5
                </Button>

                <span className="text-caption tabular-nums text-encarte">
                  {score !== null
                    ? t('fineTuneLabel', { score: formatScore(score) })
                    : t('halfStepsHint')}
                </span>

                <Button
                  type="button"
                  variant="secondary"
                  aria-label={t('increaseHalfAria')}
                  disabled={score === null || score >= MAX_SCORE}
                  onClick={() => setScore((prev) => (prev === null ? null : stepScore(prev, 1)))}
                  className="px-4 tabular-nums"
                >
                  +0.5
                </Button>
              </div>
            </div>
          </div>

          {derivedFavoriteTrack ? (
            <p className="text-caption text-encarte">
              {t('derivedFavoriteHint')}{' '}
              <span className="font-semibold text-papel">{derivedFavoriteTrack.title}</span>{' '}
              <span className="tabular-nums text-agulha">
                ({formatScore(derivedFavoriteTrack.score)})
              </span>
            </p>
          ) : null}

          <fieldset className="space-y-2">
            <legend className="text-caption font-semibold text-papel">
              {t('quickTagsLegend')}
            </legend>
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
                        : 'border-borda-controle bg-vinil text-encarte hover:border-encarte hover:text-papel',
                    ].join(' ')}
                  >
                    {getTagLabel(tag)}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="review-body" className="text-caption font-semibold text-papel">
                {t('commentLabel')}
              </label>
              <span className="text-caption tabular-nums text-encarte">
                {body.length}/{REVIEW_BODY_MAX_LENGTH}
              </span>
            </div>
            <textarea
              id="review-body"
              name="body"
              rows={embedded ? 2 : 4}
              maxLength={REVIEW_BODY_MAX_LENGTH}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              placeholder={t('commentPlaceholder')}
              className="w-full resize-y rounded-control border border-borda-controle bg-vinil px-3.5 py-2.5 text-body text-papel placeholder:text-encarte focus:border-agulha"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="primary" loading={isSaving} disabled={score === null}>
              {savedReview ? tCommon('saveChanges') : t('publishScoreCta')}
            </Button>

            {savedReview ? (
              <Button
                type="button"
                variant="secondary"
                disabled={isSaving}
                onClick={handleCancelEdit}
              >
                {tCommon('cancel')}
              </Button>
            ) : null}
          </div>
        </form>
      )}

      {!embedded ? (
        <Sheet
          open={deleteSheetOpen}
          onClose={() => setDeleteSheetOpen(false)}
          title={t('deleteSheetTitle')}
          description={t('deleteSheetDescription', { albumTitle })}
        >
          <div className="flex flex-wrap justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="secondary"
              disabled={isDeleting}
              onClick={() => setDeleteSheetOpen(false)}
            >
              {tCommon('cancel')}
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={isDeleting}
              onClick={handleConfirmDelete}
            >
              {t('deleteConfirmCta')}
            </Button>
          </div>
        </Sheet>
      ) : null}
    </>
  );

  if (embedded) {
    return <div className="space-y-4">{content}</div>;
  }

  return (
    <Surface as="section" aria-label={t('sectionAria')} className="space-y-5">
      {content}
    </Surface>
  );
}

'use client';

import {
  useId,
  useMemo,
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { TracklistSection } from '@/app/(app)/album/[id]/tracklist-section';
import { ShareCardButton } from '@/components/cards/share-card-button';
import { ReviewMentionEditor } from '@/components/reviews/review-mention-editor';
import { useReviewDraft } from '@/components/reviews/use-review-draft';
import { Button } from '@/components/ui/button';
import { Score } from '@/components/ui/score';
import { Sheet, type SheetVariant } from '@/components/ui/sheet';
import { deleteReviewAction, saveReviewAction } from '@/lib/actions/review';
import type { AlbumReviewItem, TrackRow } from '@/lib/data/albums';
import type { OpenAlbumRoundLink } from '@/lib/data/rounds';
import {
  createReviewDraft,
  getVisibleQuickTags,
  isReviewDraftDirty,
  type ReviewDraft,
  type ReviewDraftBaseline,
} from '@/lib/domain/rating-sheet';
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
import {
  formatTrackDisplayTitle,
  type TrackRatingSummary,
  type ViewerFavoriteTrack,
} from '@/lib/domain/track-rating';
import { useLocale, useTranslations } from '@/lib/i18n/client';

const INTEGER_SCORES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export interface RatingSheetPublishedResult {
  review: AlbumReviewItem;
  notice: string;
  wasExisting: boolean;
}

export interface RatingSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  variant?: SheetVariant;
  viewerId?: string;
  albumId: string;
  albumTitle: string;
  initialReview: AlbumReviewItem | null;
  openRounds?: readonly OpenAlbumRoundLink[];
  showOpenRoundBanner?: boolean;
  tracks?: TrackRow[];
  trackRatings?: Record<string, TrackRatingSummary>;
  pinnedTrackIds?: string[];
  externalFavoriteTrack?: ViewerFavoriteTrack | null;
  draft?: ReviewDraft;
  onDraftChange?: (next: ReviewDraft) => void;
  /** Optional extension point directly below the review textarea (e.g. future mention controls). */
  reviewFieldFooter?: ReactNode;
  onPublished?: (result: RatingSheetPublishedResult) => void;
  onDeleted?: (notice: string) => void;
}

function toBaseline(review: AlbumReviewItem | null): ReviewDraftBaseline | null {
  if (!review) {
    return null;
  }
  return {
    score: review.score,
    body: review.body,
    tags: review.tags,
  };
}

export function RatingSheet({
  open,
  onClose,
  title,
  description,
  variant = 'drawer',
  viewerId,
  albumId,
  albumTitle,
  initialReview,
  openRounds = [],
  showOpenRoundBanner = false,
  tracks = [],
  trackRatings = {},
  pinnedTrackIds = [],
  externalFavoriteTrack = null,
  draft: controlledDraft,
  onDraftChange,
  reviewFieldFooter,
  onPublished,
  onDeleted,
}: RatingSheetProps) {
  const locale = useLocale();
  const t = useTranslations('review');
  const tCommon = useTranslations('common');
  const bodyFieldId = useId();
  const radioRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const unsavedConfirmRef = useRef<HTMLDivElement>(null);

  const baseline = useMemo(() => toBaseline(initialReview), [initialReview]);
  const {
    draft: uncontrolledDraft,
    setDraft: setUncontrolledDraft,
    resetDraft: resetUncontrolledDraft,
  } = useReviewDraft({
    viewerId: controlledDraft === undefined ? (viewerId ?? null) : null,
    albumId: controlledDraft === undefined ? albumId : null,
    baseline,
  });
  const currentDraft = controlledDraft ?? uncontrolledDraft;

  const [showAllTags, setShowAllTags] = useState(false);
  const [sheetFavoriteTrack, setSheetFavoriteTrack] = useState<ViewerFavoriteTrack | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmingUnsavedClose, setConfirmingUnsavedClose] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const [isSaving, startSaveTransition] = useTransition();
  const [isDeleting, startDeleteTransition] = useTransition();

  function updateDraft(updater: (prev: ReviewDraft) => ReviewDraft) {
    const next = updater(currentDraft);
    if (onDraftChange) {
      onDraftChange(next);
    } else {
      setUncontrolledDraft(next);
    }
  }

  const isDirty = isReviewDraftDirty(currentDraft, baseline);

  function handleRequestClose() {
    if (isSaving || isDeleting) {
      return;
    }

    if (confirmingDelete) {
      setConfirmingDelete(false);
      return;
    }

    if (isDirty && !confirmingUnsavedClose) {
      setConfirmingUnsavedClose(true);
      if (typeof window !== 'undefined') {
        window.requestAnimationFrame(() => {
          unsavedConfirmRef.current?.focus();
        });
      }
      return;
    }

    setConfirmingUnsavedClose(false);
    setError(null);
    onClose();
  }

  function handleConfirmCloseKeepDraft() {
    setConfirmingUnsavedClose(false);
    setError(null);
    onClose();
  }

  function toggleTag(tag: ReviewQuickTag) {
    setConfirmingUnsavedClose(false);
    updateDraft((prev) => ({
      ...prev,
      tags: prev.tags.includes(tag)
        ? prev.tags.filter((item) => item !== tag)
        : [...prev.tags, tag],
    }));
  }

  function selectIntegerScore(value: number) {
    setError(null);
    setConfirmingUnsavedClose(false);
    updateDraft((prev) => ({ ...prev, score: value }));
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
      setConfirmingUnsavedClose(false);
      updateDraft((prev) => ({ ...prev, score: nextValue }));
      radioRefs.current[nextValue]?.focus();
    }
  }

  const resolvedFavorite = sheetFavoriteTrack ?? externalFavoriteTrack;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setConfirmingUnsavedClose(false);

    if (currentDraft.score === null) {
      setError(t('chooseScoreBeforePublish'));
      return;
    }

    const wasExisting = initialReview !== null;
    const snappedScore = clampAndSnapScore(currentDraft.score);
    const trimmedBody = currentDraft.body.trim() || null;
    const resolvedFavoriteTrackId =
      resolvedFavorite?.trackId ?? initialReview?.favoriteTrackId ?? null;
    const resolvedFavoriteTrackTitle =
      resolvedFavorite?.title ?? initialReview?.favoriteTrackTitle ?? null;

    startSaveTransition(async () => {
      const result = await saveReviewAction({
        albumId,
        score: snappedScore,
        body: currentDraft.body,
        favoriteTrackId: resolvedFavoriteTrackId,
        tags: currentDraft.tags,
        isEditing: wasExisting,
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      const nowIso = new Date().toISOString();
      const saved: AlbumReviewItem = {
        id: result.reviewId,
        userId: initialReview?.userId ?? '',
        albumId,
        score: snappedScore,
        body: result.savedBody !== undefined ? result.savedBody : trimmedBody,
        favoriteTrackId: resolvedFavoriteTrackId,
        favoriteTrackTitle: resolvedFavoriteTrackTitle,
        tags: [...currentDraft.tags],
        createdAt: initialReview?.createdAt ?? nowIso,
        updatedAt: nowIso,
        author: initialReview?.author ?? {
          id: '',
          username: '',
          displayName: '',
          avatarUrl: null,
          avatarColor: '#D7F75B',
        },
      };

      const nextBaseline = toBaseline(saved);
      if (onDraftChange) {
        onDraftChange(createReviewDraft(nextBaseline));
      } else {
        resetUncontrolledDraft(nextBaseline);
      }
      setConfirmingDelete(false);
      setConfirmingUnsavedClose(false);
      onPublished?.({ review: saved, notice: result.notice, wasExisting });
    });
  }

  function handleConfirmDelete() {
    setError(null);
    setConfirmingUnsavedClose(false);

    startDeleteTransition(async () => {
      const result = await deleteReviewAction(albumId);
      if (!result.ok) {
        setConfirmingDelete(false);
        setError(result.error);
        return;
      }

      if (onDraftChange) {
        onDraftChange(createReviewDraft(null));
      } else {
        resetUncontrolledDraft(null);
      }
      setConfirmingDelete(false);
      onDeleted?.(result.notice);
    });
  }

  const activeInteger = currentDraft.score !== null ? Math.floor(currentDraft.score) : null;
  const hasHalfStep = currentDraft.score !== null && currentDraft.score % 1 !== 0;
  const scoreHelperText =
    currentDraft.score === null
      ? t('chooseScorePrompt')
      : formatScoreAriaLabel(currentDraft.score, locale);

  function getTagLabel(tag: string): string {
    return isValidReviewTag(tag) ? t(REVIEW_TAG_MESSAGE_KEYS[tag]) : tag;
  }

  const { visible: visibleTags, hiddenCount: hiddenTagsCount } = getVisibleQuickTags(
    REVIEW_QUICK_TAGS,
    currentDraft.tags,
    showAllTags,
  );

  const displayFavoriteTitle = resolvedFavorite
    ? resolvedFavorite.title
    : initialReview?.favoriteTrackTitle
      ? formatTrackDisplayTitle(initialReview.favoriteTrackTitle)
      : null;

  return (
    <Sheet
      open={open}
      onClose={handleRequestClose}
      title={title}
      description={description}
      variant={variant}
    >
      {open ? (
        <div className="space-y-4">
          {confirmingUnsavedClose ? (
            <div
              ref={unsavedConfirmRef}
              tabIndex={-1}
              role="alertdialog"
              aria-label={t('unsavedConfirmTitle')}
              data-testid="rating-unsaved-confirm"
              className="space-y-3 rounded-control border border-atrito/50 bg-vinil p-3.5 focus:outline-none"
            >
              <div className="space-y-1">
                <p className="text-body font-semibold text-papel">{t('unsavedConfirmTitle')}</p>
                <p className="text-caption text-encarte">{t('unsavedConfirmBody')}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setConfirmingUnsavedClose(false)}
                >
                  {t('unsavedKeepEditingCta')}
                </Button>
                <Button type="button" variant="ghost" onClick={handleConfirmCloseKeepDraft}>
                  {t('unsavedCloseKeepDraftCta')}
                </Button>
              </div>
            </div>
          ) : null}

          {showOpenRoundBanner && !initialReview && openRounds.length > 0 ? (
            <div
              data-testid="composer-open-round-banner"
              className="space-y-1 rounded-control border border-contraponto/40 bg-vinil/80 px-3.5 py-2.5"
            >
              {openRounds.map((round) => (
                <p key={round.roundId} className="text-caption text-papel">
                  {t('openRoundBannerFull', {
                    roundNumber: round.roundNumber,
                    groupName: round.groupName,
                  })}
                </p>
              ))}
            </div>
          ) : null}

          {error ? (
            <p
              role="alert"
              className="rounded-control border border-atrito/40 bg-vinil/70 px-3.5 py-2.5 text-caption text-atrito"
            >
              {error}
            </p>
          ) : null}

          {tracks.length > 0 ? (
            <TracklistSection
              albumId={albumId}
              tracks={tracks}
              initialRatings={trackRatings}
              initialPinnedTrackIds={pinnedTrackIds}
              canRate
              mode="embedded"
              onFavoriteChange={setSheetFavoriteTrack}
            />
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-3">
              <div className="flex items-baseline justify-between gap-4">
                <div>
                  <p className="text-caption font-semibold text-papel">{t('yourScore')}</p>
                  <p
                    data-testid="composer-score-status"
                    className="mt-0.5 text-caption text-encarte"
                    aria-live="polite"
                  >
                    {scoreHelperText}
                  </p>
                </div>
                <Score value={currentDraft.score} size="lg" tone="mine" emptySymbol="—" />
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
                    disabled={currentDraft.score === null || currentDraft.score <= MIN_SCORE}
                    onClick={() => {
                      setConfirmingUnsavedClose(false);
                      updateDraft((prev) => ({
                        ...prev,
                        score: prev.score === null ? null : stepScore(prev.score, -1),
                      }));
                    }}
                    className="px-4 tabular-nums"
                  >
                    −0.5
                  </Button>

                  <span className="text-caption tabular-nums text-encarte">
                    {currentDraft.score !== null
                      ? t('fineTuneLabel', { score: formatScore(currentDraft.score) })
                      : t('halfStepsHint')}
                  </span>

                  <Button
                    type="button"
                    variant="secondary"
                    aria-label={t('increaseHalfAria')}
                    disabled={currentDraft.score === null || currentDraft.score >= MAX_SCORE}
                    onClick={() => {
                      setConfirmingUnsavedClose(false);
                      updateDraft((prev) => ({
                        ...prev,
                        score: prev.score === null ? null : stepScore(prev.score, 1),
                      }));
                    }}
                    className="px-4 tabular-nums"
                  >
                    +0.5
                  </Button>
                </div>
              </div>
            </div>

            {displayFavoriteTitle ? (
              <p className="text-caption text-encarte">
                {resolvedFavorite ? t('derivedFavoriteHint') : t('favoriteTrackLabel')}{' '}
                <span className="font-semibold text-papel">{displayFavoriteTitle}</span>
                {resolvedFavorite ? (
                  <span className="ml-1.5 tabular-nums text-agulha">
                    ({formatScore(resolvedFavorite.score)})
                  </span>
                ) : null}
              </p>
            ) : null}

            <fieldset className="space-y-2">
              <legend className="text-caption font-semibold text-papel">
                {t('quickTagsLegend')}
              </legend>
              <div className="flex flex-wrap gap-2">
                {visibleTags.map((tag) => {
                  const active = currentDraft.tags.includes(tag);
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

                {hiddenTagsCount > 0 || showAllTags ? (
                  <button
                    type="button"
                    data-testid="toggle-more-tags"
                    aria-expanded={showAllTags}
                    onClick={() => setShowAllTags((prev) => !prev)}
                    className="inline-flex min-h-11 cursor-pointer items-center rounded-pill border border-linha bg-transparent px-3.5 py-2 text-caption font-semibold text-encarte transition-colors hover:border-encarte hover:text-papel"
                  >
                    {showAllTags ? t('fewerTagsButton') : t('moreTagsButton')}
                  </button>
                ) : null}
              </div>
            </fieldset>

            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <label htmlFor={bodyFieldId} className="text-caption font-semibold text-papel">
                  {t('commentLabel')}
                </label>
                <span className="text-caption tabular-nums text-encarte">
                  {currentDraft.body.length}/{REVIEW_BODY_MAX_LENGTH}
                </span>
              </div>
              <ReviewMentionEditor
                id={bodyFieldId}
                name="body"
                maxLength={REVIEW_BODY_MAX_LENGTH}
                value={currentDraft.body}
                disabled={isSaving || isDeleting}
                onChange={(nextBody) => {
                  setConfirmingUnsavedClose(false);
                  updateDraft((prev) => ({ ...prev, body: nextBody }));
                }}
                placeholder={t('commentPlaceholder')}
                footerExtra={reviewFieldFooter}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Button
                type="submit"
                variant="primary"
                loading={isSaving}
                disabled={currentDraft.score === null || isDeleting}
                className="flex-1 sm:flex-none"
              >
                {initialReview ? tCommon('saveChanges') : t('publishScoreCta')}
              </Button>
            </div>
          </form>

          {initialReview ? (
            <div className="space-y-3 border-t border-linha pt-4">
              {confirmingDelete ? (
                <div
                  role="alertdialog"
                  aria-label={t('deleteSheetTitle')}
                  data-testid="rating-delete-confirm"
                  className="space-y-3 rounded-control border border-atrito/40 bg-vinil p-3.5"
                >
                  <div className="space-y-1">
                    <p className="text-body font-semibold text-papel">{t('deleteSheetTitle')}</p>
                    <p className="text-caption text-encarte">
                      {t('deleteSheetDescription', { albumTitle })}
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={isDeleting}
                      onClick={() => setConfirmingDelete(false)}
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
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <ShareCardButton
                    cardUrl={`/api/cards/review/${initialReview.id}`}
                    filename={buildCardDownloadFilename('review', albumTitle)}
                    label={t('shareCta')}
                    shareTitle={t('shareTitle', { albumTitle })}
                    shareText={t('shareText', { albumTitle })}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={isSaving}
                    onClick={() => setConfirmingDelete(true)}
                    className="text-atrito hover:bg-vinil/60 hover:text-atrito"
                  >
                    {t('deleteReviewCta')}
                  </Button>
                </div>
              )}
            </div>
          ) : null}
        </div>
      ) : null}
    </Sheet>
  );
}

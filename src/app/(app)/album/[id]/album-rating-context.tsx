'use client';

import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { RatingSheet, type RatingSheetPublishedResult } from '@/components/reviews/rating-sheet';
import { useReviewDraft } from '@/components/reviews/use-review-draft';
import { Button } from '@/components/ui/button';
import { Score } from '@/components/ui/score';
import type { AlbumReviewItem, TrackRow } from '@/lib/data/albums';
import type { OpenAlbumRoundLink } from '@/lib/data/rounds';
import {
  isReviewDraftDirty,
  stripAvaliarFromSearch,
  type ReviewDraftBaseline,
} from '@/lib/domain/rating-sheet';
import type { TrackRatingSummary, ViewerFavoriteTrack } from '@/lib/domain/track-rating';
import { useTranslations } from '@/lib/i18n/client';
import { markRoundPublished } from '@/lib/ui/round-published-flag';

interface AlbumRatingContextValue {
  savedReview: AlbumReviewItem | null;
  hasDraft: boolean;
  sheetOpen: boolean;
  notice: string | null;
  openSheet: () => void;
  setDerivedFavoriteTrack: (favorite: ViewerFavoriteTrack | null) => void;
}

const AlbumRatingContext = createContext<AlbumRatingContextValue | null>(null);

export function useAlbumRating(): AlbumRatingContextValue {
  const ctx = useContext(AlbumRatingContext);
  if (!ctx) {
    throw new Error('useAlbumRating must be used inside AlbumRatingProvider');
  }
  return ctx;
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

export interface AlbumRatingProviderProps {
  viewerId: string;
  albumId: string;
  albumTitle: string;
  initialReview: AlbumReviewItem | null;
  initialOpenSheet: boolean;
  openRounds: readonly OpenAlbumRoundLink[];
  tracks: TrackRow[];
  trackRatings: Record<string, TrackRatingSummary>;
  pinnedTrackIds: string[];
  initialDerivedFavoriteTrack: ViewerFavoriteTrack | null;
  children: ReactNode;
}

export function AlbumRatingProvider({
  viewerId,
  albumId,
  albumTitle,
  initialReview,
  initialOpenSheet,
  openRounds,
  tracks,
  trackRatings,
  pinnedTrackIds,
  initialDerivedFavoriteTrack,
  children,
}: AlbumRatingProviderProps) {
  const router = useRouter();
  const t = useTranslations('review');

  const [savedReview, setSavedReview] = useState<AlbumReviewItem | null>(initialReview);
  const [sheetOpen, setSheetOpen] = useState<boolean>(initialOpenSheet);
  const baseline = useMemo(() => toBaseline(savedReview), [savedReview]);
  const { draft, setDraft, resetDraft } = useReviewDraft({
    viewerId,
    albumId,
    baseline,
  });
  const [derivedFavoriteTrack, setDerivedFavoriteTrack] = useState<ViewerFavoriteTrack | null>(
    initialDerivedFavoriteTrack,
  );
  const [notice, setNotice] = useState<string | null>(null);

  const hasDraft = useMemo(() => isReviewDraftDirty(draft, baseline), [draft, baseline]);

  const cleanAvaliarUrl = useCallback(() => {
    if (typeof window === 'undefined' || !window.location.search.includes('avaliar=')) {
      return;
    }
    const nextUrl = stripAvaliarFromSearch(window.location.pathname, window.location.search);
    window.history.replaceState(null, '', nextUrl);
  }, []);

  const openSheet = useCallback(() => {
    setNotice(null);
    setSheetOpen(true);
  }, []);

  const handleClose = useCallback(() => {
    setSheetOpen(false);
    cleanAvaliarUrl();
  }, [cleanAvaliarUrl]);

  const handlePublished = useCallback(
    ({ review, notice: publishedNotice, wasExisting }: RatingSheetPublishedResult) => {
      setSavedReview(review);
      resetDraft(toBaseline(review));
      setSheetOpen(false);
      setNotice(publishedNotice);
      cleanAvaliarUrl();

      if (!wasExisting && openRounds.length === 1) {
        const targetRound = openRounds[0]!;
        markRoundPublished(targetRound.groupId, targetRound.roundNumber);
        router.push(`/grupos/${targetRound.groupId}/rodadas/${targetRound.roundNumber}`);
        return;
      }

      router.refresh();
    },
    [cleanAvaliarUrl, openRounds, resetDraft, router],
  );

  const handleDeleted = useCallback(
    (deletedNotice: string) => {
      setSavedReview(null);
      resetDraft(null);
      setSheetOpen(false);
      setNotice(deletedNotice);
      cleanAvaliarUrl();
      router.refresh();
    },
    [cleanAvaliarUrl, resetDraft, router],
  );

  const value = useMemo<AlbumRatingContextValue>(
    () => ({
      savedReview,
      hasDraft,
      sheetOpen,
      notice,
      openSheet,
      setDerivedFavoriteTrack,
    }),
    [savedReview, hasDraft, sheetOpen, notice, openSheet],
  );

  const sheetTitle = savedReview ? t('sheetEditTitle') : t('sheetRateTitle', { albumTitle });

  return (
    <AlbumRatingContext.Provider value={value}>
      {children}

      <AlbumStickyRatingBar />

      <RatingSheet
        open={sheetOpen}
        onClose={handleClose}
        title={sheetTitle}
        description={savedReview ? albumTitle : undefined}
        variant="drawer"
        albumId={albumId}
        albumTitle={albumTitle}
        initialReview={savedReview}
        openRounds={openRounds}
        showOpenRoundBanner={!savedReview && openRounds.length > 0}
        tracks={tracks}
        trackRatings={trackRatings}
        pinnedTrackIds={pinnedTrackIds}
        externalFavoriteTrack={derivedFavoriteTrack}
        draft={draft}
        onDraftChange={setDraft}
        onPublished={handlePublished}
        onDeleted={handleDeleted}
      />
    </AlbumRatingContext.Provider>
  );
}

/** Desktop (lg+) score / Rate CTA rendered on the right side of the album header. */
export function AlbumHeaderScore() {
  const { savedReview, hasDraft, openSheet } = useAlbumRating();
  const t = useTranslations('review');

  return (
    <div
      data-testid="album-header-score"
      aria-label={t('headerScoreAria')}
      className="hidden shrink-0 flex-col items-end gap-1.5 lg:flex"
    >
      {savedReview ? (
        <>
          <div className="flex items-baseline gap-2.5">
            <span className="text-caption text-encarte">{t('yourScore')}</span>
            <Score value={savedReview.score} size="md" tone="mine" />
          </div>
          <div className="flex items-center gap-2">
            {hasDraft ? (
              <span className="text-[0.75rem] font-medium text-encarte">{t('draftBadge')}</span>
            ) : null}
            <Button
              type="button"
              variant="secondary"
              onClick={openSheet}
              className="px-3.5 py-2 text-caption"
            >
              {t('editShortCta')}
            </Button>
          </div>
        </>
      ) : (
        <div className="flex flex-col items-end gap-1.5">
          <Button type="button" variant="primary" onClick={openSheet}>
            {t('rateButtonCta')}
          </Button>
          {hasDraft ? (
            <span className="text-[0.75rem] font-medium text-encarte">{t('draftBadge')}</span>
          ) : null}
        </div>
      )}
    </div>
  );
}

/** Mobile (< lg) sticky rating bar sitting directly above the bottom navigation. */
function AlbumStickyRatingBar() {
  const { savedReview, hasDraft, openSheet } = useAlbumRating();
  const t = useTranslations('review');

  return (
    <div
      role="region"
      aria-label={t('stickyBarAria')}
      data-testid="album-sticky-rating-bar"
      className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-20 border-t border-linha bg-capa/95 backdrop-blur-sm lg:hidden"
    >
      <div className="mx-auto flex max-w-[680px] items-center justify-between gap-3 px-5 py-2.5">
        <div className="flex min-w-0 items-baseline gap-2.5">
          <span className="text-caption text-encarte">{t('yourScore')}</span>
          <Score
            value={savedReview ? savedReview.score : null}
            size="sm"
            tone="mine"
            emptySymbol="—"
          />
          {hasDraft ? (
            <span className="rounded-pill border border-linha bg-vinil px-2 py-0.5 text-[0.75rem] text-encarte">
              {t('draftBadge')}
            </span>
          ) : null}
        </div>

        <Button
          type="button"
          variant={savedReview ? 'secondary' : 'primary'}
          onClick={openSheet}
          className="shrink-0"
        >
          {savedReview ? t('editShortCta') : t('rateButtonCta')}
        </Button>
      </div>
    </div>
  );
}

/** Live status notice rendered near the top of the album page after saving/deleting a review. */
export function AlbumRatingNotice() {
  const { notice } = useAlbumRating();
  if (!notice) {
    return null;
  }

  return (
    <p
      role="status"
      aria-live="polite"
      data-testid="album-rating-notice"
      className="rounded-control border border-agulha/40 bg-capa px-3.5 py-2.5 text-caption font-semibold text-agulha"
    >
      {notice}
    </p>
  );
}

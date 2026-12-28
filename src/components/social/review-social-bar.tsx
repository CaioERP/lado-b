'use client';

import Link from 'next/link';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
  type FocusEvent,
  type FormEvent,
} from 'react';
import { ReactionPeopleSheet } from '@/components/social/reaction-people-sheet';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { List } from '@/components/ui/list-row';
import { Sheet } from '@/components/ui/sheet';
import {
  createCommentAction,
  deleteCommentAction,
  editCommentAction,
  toggleReactionAction,
} from '@/lib/actions/social';
import { formatReviewDatePtBr } from '@/lib/domain/review';
import {
  buildReviewConversationAnchor,
  COMMENT_BODY_MAX_LENGTH,
  formatCommentCountLabel,
  formatReactionPeople,
  getReactionLabel,
  REACTIONS,
  toggleReactionSummary,
  type ReactionDefinition,
  type ReactionKind,
  type ReactionPerson,
  type ReviewCommentItem,
  type ReviewReactionSummary,
  type ReviewSocialData,
} from '@/lib/domain/social';
import { useLocale, useTranslations } from '@/lib/i18n/client';
import type { Locale } from '@/lib/i18n/config';

export interface ReviewSocialBarProps {
  groupId: string;
  reviewId: string;
  viewerId: string;
  viewer?: ReactionPerson;
  canModerate: boolean;
  initialSocial: ReviewSocialData;
  albumId?: string;
  roundNumber?: number;
  className?: string;
}

function CommentIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path
        d="M3 4.25C3 3.55964 3.55964 3 4.25 3H11.75C12.4404 3 13 3.55964 13 4.25V9.75C13 10.4404 12.4404 11 11.75 11H6.5L3.5 13.25V11H4.25C3.55964 11 3 10.4404 3 9.75V4.25Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ReactIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none">
      <circle cx="8" cy="8" r="5.5" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="6.25" cy="7" r="0.75" fill="currentColor" />
      <circle cx="9.75" cy="7" r="0.75" fill="currentColor" />
      <path
        d="M5.75 9.5C6.35 10.35 7.1 10.75 8 10.75C8.9 10.75 9.65 10.35 10.25 9.5"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

interface ReactionPillProps {
  def: ReactionDefinition;
  summary: ReviewReactionSummary;
  viewerId: string;
  locale: Locale;
  pending: boolean;
  onToggle: (kind: ReactionKind) => void;
}

function ReactionPill({ def, summary, viewerId, locale, pending, onToggle }: ReactionPillProps) {
  const tooltipId = useId();
  const tooltipRef = useRef<HTMLSpanElement>(null);
  const lastTouchTimeRef = useRef<number>(0);

  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const label = getReactionLabel(def.kind, locale);
  const peopleText = formatReactionPeople(summary.people, viewerId, locale);
  const tooltipOpen = (hovered || focused) && !dismissed;

  useEffect(() => {
    if (!tooltipOpen) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setDismissed(true);
        setHovered(false);
        setFocused(false);
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [tooltipOpen]);

  useLayoutEffect(() => {
    const el = tooltipRef.current;
    if (!tooltipOpen || !el) {
      return;
    }

    el.style.transform = 'translateX(-50%)';
    const rect = el.getBoundingClientRect();
    const margin = 16;
    const viewportWidth = window.innerWidth;
    let delta = 0;

    if (rect.left < margin) {
      delta = margin - rect.left;
    } else if (rect.right > viewportWidth - margin) {
      delta = viewportWidth - margin - rect.right;
    }

    el.style.transform = `translateX(calc(-50% + ${Math.round(delta)}px))`;
  }, [tooltipOpen, peopleText]);

  function handleMouseEnter() {
    if (Date.now() - lastTouchTimeRef.current < 800) {
      return;
    }
    setDismissed(false);
    setHovered(true);
  }

  function handleMouseLeave() {
    setHovered(false);
    setDismissed(false);
  }

  function handleFocus(event: FocusEvent<HTMLButtonElement>) {
    if (Date.now() - lastTouchTimeRef.current < 800) {
      return;
    }
    if (event.currentTarget.matches(':focus-visible')) {
      setDismissed(false);
      setFocused(true);
    }
  }

  function handleBlur() {
    setFocused(false);
    setDismissed(false);
  }

  function handleTouchStart() {
    lastTouchTimeRef.current = Date.now();
    setHovered(false);
    setFocused(false);
  }

  // A long press fires its emulated mouse events after touchend, past the touchstart window.
  function handleTouchEnd() {
    lastTouchTimeRef.current = Date.now();
  }

  const active = summary.reactedByViewer;

  return (
    <span className="relative inline-flex">
      <button
        type="button"
        aria-pressed={active}
        aria-describedby={tooltipOpen ? tooltipId : undefined}
        disabled={pending}
        onClick={() => onToggle(def.kind)}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className={[
          'inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-pill border px-2.5 text-caption transition-colors disabled:opacity-60',
          active
            ? 'border-agulha/60 bg-capa font-semibold text-agulha'
            : 'border-linha bg-capa/60 text-papel/90 hover:border-borda-controle hover:text-papel',
        ].join(' ')}
      >
        <span aria-hidden="true" className="text-[1rem] leading-none">
          {def.emoji}
        </span>
        <span className="sr-only">{label}</span>
        <span className="tabular-nums">
          <span className="sr-only"> (</span>
          {summary.count}
          <span className="sr-only">)</span>
        </span>
      </button>

      {tooltipOpen ? (
        <span
          ref={tooltipRef}
          id={tooltipId}
          role="tooltip"
          className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 w-max max-w-[min(18rem,calc(100vw-2rem))] rounded-control border border-borda-controle bg-capa px-3 py-2 text-left text-caption text-papel"
        >
          <span className="flex items-center gap-1.5 font-semibold text-papel">
            <span aria-hidden="true">{def.emoji}</span>
            <span>{label}</span>
          </span>
          {peopleText ? (
            <span className="mt-0.5 block break-words [overflow-wrap:anywhere] text-encarte">
              {peopleText}
            </span>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}

export function ReviewSocialBar({
  groupId,
  reviewId,
  viewerId,
  viewer,
  canModerate,
  initialSocial,
  albumId,
  roundNumber,
  className = '',
}: ReviewSocialBarProps) {
  const locale = useLocale();
  const t = useTranslations('social');
  const tCommon = useTranslations('common');

  const panelId = useId();
  const pickerId = useId();
  const composerId = useId();
  const errorId = useId();

  const pickerContainerRef = useRef<HTMLDivElement>(null);
  const pickerTriggerRef = useRef<HTMLButtonElement>(null);
  const peopleTriggerRef = useRef<HTMLButtonElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  const conversationAnchor = buildReviewConversationAnchor(reviewId);

  const [reactions, setReactions] = useState<ReviewReactionSummary[]>(initialSocial.reactions);
  const [comments, setComments] = useState<ReviewCommentItem[]>(initialSocial.comments);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [peopleSheetOpen, setPeopleSheetOpen] = useState(false);

  useEffect(() => {
    if (!peopleSheetOpen) {
      return;
    }
    // The sheet unmounts on close, so its own focus restore never runs. The cleanup runs once
    // the modal has left the DOM and the trigger is no longer inert.
    const trigger = peopleTriggerRef.current;
    return () => {
      trigger?.focus({ preventScroll: true });
    };
  }, [peopleSheetOpen]);

  useEffect(() => {
    const targetHash = `#${conversationAnchor}`;

    function openConversationFromHash() {
      if (window.location.hash !== targetHash) {
        return;
      }
      setCommentsOpen(true);
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.requestAnimationFrame(() => {
        barRef.current?.scrollIntoView({
          behavior: reduceMotion ? 'auto' : 'smooth',
          block: 'center',
        });
      });
    }

    const frame = window.requestAnimationFrame(openConversationFromHash);
    window.addEventListener('hashchange', openConversationFromHash);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('hashchange', openConversationFromHash);
    };
  }, [conversationAnchor]);

  useEffect(() => {
    if (!pickerOpen) {
      return;
    }

    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (
        pickerContainerRef.current &&
        !pickerContainerRef.current.contains(target) &&
        !pickerTriggerRef.current?.contains(target)
      ) {
        setPickerOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setPickerOpen(false);
        pickerTriggerRef.current?.focus();
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [pickerOpen]);

  const [composerBody, setComposerBody] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingBody, setEditingBody] = useState('');

  const [deletingComment, setDeletingComment] = useState<ReviewCommentItem | null>(null);
  const [pendingKinds, setPendingKinds] = useState<ReactionKind[]>([]);
  const [isSubmitting, startSubmitting] = useTransition();
  const [isMutatingComment, startMutatingComment] = useTransition();

  const resolvedViewer: ReactionPerson = viewer ??
    initialSocial.viewer ?? {
      id: viewerId,
      username: '',
      displayName: t('reactionViewerSelf'),
      avatarUrl: null,
      avatarColor: null,
    };

  function handleToggleReaction(kind: ReactionKind) {
    if (pendingKinds.includes(kind)) {
      return;
    }

    setError(null);
    setPendingKinds((current) => [...current, kind]);

    const previousSummary = reactions.find((item) => item.kind === kind);
    setReactions((current) => toggleReactionSummary(current, kind, resolvedViewer));

    void toggleReactionAction({
      groupId,
      reviewId,
      kind,
      albumId,
      roundNumber,
    }).then((result) => {
      setPendingKinds((current) => current.filter((item) => item !== kind));
      // The action toggles the stored state. When it ends opposite to the optimistic one, this
      // screen was stale (reacted elsewhere) and the stored state matches what it showed before.
      const expected = !(previousSummary?.reactedByViewer ?? false);
      if (!result.ok || result.data.reacted !== expected) {
        setReactions((current) =>
          previousSummary
            ? current.map((item) => (item.kind === kind ? previousSummary : item))
            : toggleReactionSummary(current, kind, resolvedViewer),
        );
      }
      if (!result.ok) {
        setError(result.error);
      }
    });
  }

  function handleSubmitComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = composerBody.trim();
    if (!trimmed) {
      setError(t('errCommentEmpty'));
      return;
    }

    setError(null);
    setNotice(null);

    startSubmitting(async () => {
      const result = await createCommentAction({
        groupId,
        reviewId,
        body: trimmed,
        albumId,
        roundNumber,
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setComments((current) => [...current, result.data.comment]);
      setComposerBody('');
      setNotice(result.notice ?? t('commentPublishedNotice'));
    });
  }

  function startEdit(comment: ReviewCommentItem) {
    setEditingId(comment.id);
    setEditingBody(comment.body);
    setError(null);
    setNotice(null);
  }

  function handleSaveEdit(commentId: string) {
    const trimmed = editingBody.trim();
    if (!trimmed) {
      setError(t('errCommentEmptyOnSave'));
      return;
    }

    setError(null);
    setNotice(null);

    startMutatingComment(async () => {
      const result = await editCommentAction({
        commentId,
        groupId,
        body: trimmed,
        albumId,
        roundNumber,
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setComments((current) =>
        current.map((item) =>
          item.id === commentId
            ? { ...item, body: result.data.body, editedAt: result.data.editedAt }
            : item,
        ),
      );
      setEditingId(null);
      setEditingBody('');
      setNotice(result.notice ?? t('commentUpdatedNotice'));
    });
  }

  function handleConfirmDelete() {
    if (!deletingComment) {
      return;
    }

    const targetId = deletingComment.id;
    setError(null);
    setNotice(null);

    startMutatingComment(async () => {
      const result = await deleteCommentAction({
        commentId: targetId,
        groupId,
        albumId,
        roundNumber,
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setComments((current) => current.filter((item) => item.id !== targetId));
      setDeletingComment(null);
      if (editingId === targetId) {
        setEditingId(null);
        setEditingBody('');
      }
      setNotice(result.notice ?? t('commentDeletedNotice'));
    });
  }

  const reactionMap = new Map(reactions.map((item) => [item.kind, item]));
  const visibleReactions = REACTIONS.filter((def) => (reactionMap.get(def.kind)?.count ?? 0) > 0);
  const commentsToggleLabel = formatCommentCountLabel(comments.length, locale);

  return (
    <div
      ref={barRef}
      id={conversationAnchor}
      data-testid="review-social-bar"
      data-group-id={groupId}
      data-review-id={reviewId}
      className={['space-y-3 pt-1', className].filter(Boolean).join(' ')}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        {visibleReactions.length > 0 ? (
          <div
            role="group"
            aria-label={t('reactionsGroupAria')}
            className="flex flex-wrap items-center gap-1.5"
          >
            {visibleReactions.map((def) => {
              const summary = reactionMap.get(def.kind)!;

              return (
                <ReactionPill
                  key={def.kind}
                  def={def}
                  summary={summary}
                  viewerId={viewerId}
                  locale={locale}
                  pending={pendingKinds.includes(def.kind)}
                  onToggle={handleToggleReaction}
                />
              );
            })}
          </div>
        ) : null}

        {visibleReactions.length > 0 ? (
          <button
            ref={peopleTriggerRef}
            type="button"
            data-testid="reaction-people-button"
            onClick={() => setPeopleSheetOpen(true)}
            className="inline-flex min-h-11 cursor-pointer items-center rounded-pill border border-transparent px-3 text-caption text-encarte transition-colors hover:bg-capa hover:text-papel"
          >
            {t('whoReactedButton')}
          </button>
        ) : null}

        <button
          ref={pickerTriggerRef}
          type="button"
          aria-expanded={pickerOpen}
          aria-controls={pickerId}
          onClick={() => setPickerOpen((prev) => !prev)}
          className={[
            'inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-pill border px-3 text-caption transition-colors',
            pickerOpen
              ? 'border-borda-controle bg-capa font-semibold text-papel'
              : 'border-transparent bg-transparent text-encarte hover:bg-capa hover:text-papel',
          ].join(' ')}
        >
          <ReactIcon />
          <span>{t('reactButton')}</span>
        </button>

        <button
          type="button"
          data-testid="review-comments-toggle"
          aria-expanded={commentsOpen}
          aria-controls={panelId}
          aria-label={comments.length === 0 ? t('commentOnReviewAria') : commentsToggleLabel}
          onClick={() => setCommentsOpen((prev) => !prev)}
          className={[
            'inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-pill border px-3 text-caption transition-colors',
            commentsOpen
              ? 'border-contraponto/60 bg-capa font-semibold text-papel'
              : comments.length > 0
                ? 'border-linha bg-capa/60 font-semibold text-papel/90 hover:border-borda-controle hover:text-papel'
                : 'border-transparent bg-transparent text-encarte hover:bg-capa hover:text-papel',
          ].join(' ')}
        >
          <CommentIcon />
          <span className="tabular-nums">{commentsToggleLabel}</span>
        </button>
      </div>

      {pickerOpen ? (
        <div
          ref={pickerContainerRef}
          id={pickerId}
          role="group"
          aria-label={t('chooseReactionAria')}
          data-testid="reaction-picker"
          className="grid w-full max-w-[19.5rem] grid-cols-6 rounded-sheet border border-borda-controle bg-capa sm:gap-1 sm:p-1"
        >
          {REACTIONS.map((def) => {
            const summary = reactionMap.get(def.kind) ?? {
              kind: def.kind,
              count: 0,
              reactedByViewer: false,
              people: [],
            };
            const active = summary.reactedByViewer;

            return (
              <button
                key={def.kind}
                type="button"
                aria-pressed={active}
                disabled={pendingKinds.includes(def.kind)}
                onClick={() => {
                  handleToggleReaction(def.kind);
                  setPickerOpen(false);
                }}
                className={[
                  'inline-flex min-h-11 w-full min-w-0 cursor-pointer items-center justify-center rounded-pill border px-1 text-caption transition-colors disabled:opacity-60',
                  active
                    ? 'border-agulha/60 bg-vinil font-semibold text-agulha'
                    : 'border-transparent bg-transparent text-encarte hover:bg-vinil hover:text-papel',
                ].join(' ')}
              >
                <span aria-hidden="true" className="text-[1.0625rem] leading-none">
                  {def.emoji}
                </span>
                <span className="sr-only">{getReactionLabel(def.kind, locale)}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      {error ? (
        <p id={errorId} role="alert" className="text-caption font-semibold text-atrito">
          {error}
        </p>
      ) : null}

      {notice ? (
        <p role="status" className="text-caption font-semibold text-agulha">
          {notice}
        </p>
      ) : null}

      {commentsOpen ? (
        <div
          id={panelId}
          data-testid="review-comments-panel"
          className="space-y-4 border-l-2 border-linha pl-4 pt-1"
        >
          {comments.length === 0 ? (
            <p className="text-caption text-encarte">{t('commentsEmpty')}</p>
          ) : (
            <List aria-label={t('commentsListAria')}>
              {comments.map((comment) => {
                const isOwn = comment.author.id === viewerId;
                const canDelete = isOwn || canModerate;
                const isEditing = editingId === comment.id;

                return (
                  <li key={comment.id} className="space-y-2 py-3">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={`/u/${comment.author.username}`}
                        className="group flex min-h-11 min-w-0 items-center gap-2.5 rounded-control"
                      >
                        <Avatar
                          name={comment.author.displayName}
                          src={comment.author.avatarUrl}
                          color={comment.author.avatarColor}
                          size="sm"
                          decorative
                        />
                        <div className="min-w-0">
                          <p className="truncate text-caption font-semibold text-papel group-hover:text-agulha">
                            {comment.author.displayName}
                          </p>
                          <p className="text-[0.75rem] text-encarte/80">
                            {formatReviewDatePtBr(comment.createdAt, undefined, locale)}
                            {comment.editedAt ? t('editedSuffix') : ''}
                          </p>
                        </div>
                      </Link>

                      {!isEditing && (isOwn || canDelete) ? (
                        <div className="flex shrink-0 items-center gap-1">
                          {isOwn ? (
                            <button
                              type="button"
                              onClick={() => startEdit(comment)}
                              className="inline-flex min-h-11 cursor-pointer items-center px-2 text-caption text-encarte transition-colors hover:text-papel"
                            >
                              {t('editCommentButton')}
                            </button>
                          ) : null}
                          {canDelete ? (
                            <button
                              type="button"
                              onClick={() => setDeletingComment(comment)}
                              className="inline-flex min-h-11 cursor-pointer items-center px-2 text-caption text-atrito transition-colors hover:text-atrito/80"
                            >
                              {t('deleteCommentButton')}
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                    </div>

                    {isEditing ? (
                      <div className="space-y-2.5 pl-9">
                        <label htmlFor={`edit-${comment.id}`} className="sr-only">
                          {t('editCommentLabelSr')}
                        </label>
                        <textarea
                          id={`edit-${comment.id}`}
                          value={editingBody}
                          onChange={(e) => setEditingBody(e.target.value)}
                          maxLength={COMMENT_BODY_MAX_LENGTH}
                          rows={3}
                          aria-invalid={Boolean(error) || undefined}
                          aria-describedby={error ? errorId : undefined}
                          className="w-full rounded-control border border-borda-controle bg-capa px-3 py-2 text-body text-papel placeholder:text-encarte"
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-caption tabular-nums text-encarte">
                            {editingBody.length}/{COMMENT_BODY_MAX_LENGTH}
                          </span>
                          <div className="flex items-center gap-2">
                            <Button
                              variant="ghost"
                              disabled={isMutatingComment}
                              onClick={() => {
                                setEditingId(null);
                                setEditingBody('');
                              }}
                            >
                              {tCommon('cancel')}
                            </Button>
                            <Button
                              variant="secondary"
                              loading={isMutatingComment}
                              onClick={() => handleSaveEdit(comment.id)}
                            >
                              {t('saveButton')}
                            </Button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="max-w-[65ch] whitespace-pre-line break-words pl-9 text-body text-papel/90">
                        {comment.body}
                      </p>
                    )}
                  </li>
                );
              })}
            </List>
          )}

          <form onSubmit={handleSubmitComment} className="space-y-2.5">
            <label htmlFor={composerId} className="sr-only">
              {t('writeCommentLabelSr')}
            </label>
            <textarea
              id={composerId}
              value={composerBody}
              onChange={(e) => setComposerBody(e.target.value)}
              maxLength={COMMENT_BODY_MAX_LENGTH}
              rows={2}
              placeholder={t('writeCommentPlaceholder')}
              aria-invalid={Boolean(error) || undefined}
              aria-describedby={error ? errorId : undefined}
              className="w-full rounded-control border border-borda-controle bg-capa px-3.5 py-2.5 text-body text-papel placeholder:text-encarte"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-caption tabular-nums text-encarte">
                {composerBody.length}/{COMMENT_BODY_MAX_LENGTH}
              </span>
              <Button type="submit" variant="secondary" loading={isSubmitting}>
                {t('commentCta')}
              </Button>
            </div>
          </form>
        </div>
      ) : null}

      {peopleSheetOpen ? (
        <ReactionPeopleSheet
          open
          onClose={() => setPeopleSheetOpen(false)}
          reactions={reactions}
          viewerId={viewerId}
        />
      ) : null}

      {deletingComment ? (
        <Sheet
          open
          onClose={() => {
            if (!isMutatingComment) {
              setDeletingComment(null);
            }
          }}
          title={t('deleteCommentSheetTitle')}
          description={
            deletingComment.author.id !== viewerId
              ? t('deleteCommentOtherDesc', { name: deletingComment.author.displayName })
              : t('deleteCommentOwnDesc')
          }
        >
          <div className="flex flex-wrap justify-end gap-2.5 pt-2">
            <Button
              variant="secondary"
              disabled={isMutatingComment}
              onClick={() => setDeletingComment(null)}
            >
              {tCommon('cancel')}
            </Button>
            <Button variant="danger" loading={isMutatingComment} onClick={handleConfirmDelete}>
              {t('deleteCommentConfirm')}
            </Button>
          </div>
        </Sheet>
      ) : null}
    </div>
  );
}

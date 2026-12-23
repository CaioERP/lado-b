'use client';

import type { Ref } from 'react';
import type { RankedDiscoveryItem } from '@/lib/domain/discovery';
import { useTranslations } from '@/lib/i18n/client';

export type DiscoveryAnswerAction = 'queue' | 'known' | 'dislike';

export interface DiscoveryNoticeState {
  id: number;
  album: RankedDiscoveryItem;
  action: DiscoveryAnswerAction;
  origin: 'feature' | 'shelf';
  status: 'pending' | 'confirmed';
  undoable: boolean;
  queuedAlbumUuid?: string;
}

interface DiscoveryNoticeProps {
  notice: DiscoveryNoticeState | null;
  isUndoing: boolean;
  onUndo: () => void;
  containerRef?: Ref<HTMLDivElement>;
  undoButtonRef?: Ref<HTMLButtonElement>;
}

export function DiscoveryNotice({
  notice,
  isUndoing,
  onUndo,
  containerRef,
  undoButtonRef,
}: DiscoveryNoticeProps) {
  const t = useTranslations('discover');

  if (!notice) {
    return null;
  }

  const title = notice.album.candidate.title;
  const message =
    notice.action === 'queue'
      ? t('noticeAddedToQueue', { title })
      : notice.action === 'known'
        ? t('noticeMarkedKnown', { title })
        : t('noticeDismissed', { title });

  const canUndo = notice.status === 'confirmed' && notice.undoable;

  return (
    <div
      ref={containerRef}
      tabIndex={-1}
      className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 flex items-center justify-between gap-3 rounded-control border border-borda-controle bg-capa px-4 py-2 focus:outline-none lg:bottom-6"
    >
      <p role="status" aria-live="polite" className="min-w-0 text-caption text-papel">
        {message}
      </p>

      {canUndo ? (
        <button
          ref={undoButtonRef}
          type="button"
          disabled={isUndoing}
          onClick={onUndo}
          className="inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded-control px-3 text-caption font-semibold text-agulha transition-colors hover:bg-vinil/60 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t('undoCta')}
        </button>
      ) : null}
    </div>
  );
}

'use client';

import { useTranslations } from '@/lib/i18n/client';

interface EditListToggleButtonProps {
  editing: boolean;
  onToggle: () => void;
  editAriaLabel?: string;
  doneAriaLabel?: string;
}

/**
 * Unified edit-mode toggle shared across Group albums, Top 4, and Fila
 * so destructive "Remover" controls stay hidden until explicitly requested.
 */
export function EditListToggleButton({
  editing,
  onToggle,
  editAriaLabel,
  doneAriaLabel,
}: EditListToggleButtonProps) {
  const t = useTranslations('common');

  return (
    <button
      type="button"
      aria-pressed={editing}
      aria-label={editing ? (doneAriaLabel ?? t('doneEditing')) : editAriaLabel}
      onClick={onToggle}
      className={[
        'inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-control px-3 text-caption font-semibold transition-colors',
        editing
          ? 'border border-agulha/50 bg-capa text-agulha'
          : 'border border-transparent text-encarte hover:bg-capa hover:text-papel',
      ].join(' ')}
    >
      {editing ? t('done') : t('edit')}
    </button>
  );
}

interface RemoveItemButtonProps {
  onClick: () => void;
  ariaLabel: string;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  className?: string;
}

/**
 * Uniform destructive "Remover" button shown inside edit mode across Group albums, Top 4, and Fila.
 */
export function RemoveItemButton({
  onClick,
  ariaLabel,
  disabled = false,
  loading = false,
  fullWidth = false,
  className = '',
}: RemoveItemButtonProps) {
  const t = useTranslations('common');

  return (
    <button
      type="button"
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      aria-label={ariaLabel}
      onClick={onClick}
      className={[
        'inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-control border border-atrito/40 bg-vinil px-3 text-caption font-semibold text-atrito transition-colors hover:bg-atrito/10 disabled:cursor-not-allowed disabled:opacity-50',
        fullWidth ? 'w-full px-1.5 text-[0.75rem] sm:px-3 sm:text-caption' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {loading ? t('removing') : t('remove')}
    </button>
  );
}

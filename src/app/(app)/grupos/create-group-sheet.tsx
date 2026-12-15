'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { createGroupAction } from '@/lib/actions/group';
import { GROUP_NAME_MAX_LENGTH, USER_MAX_GROUPS, validateGroupName } from '@/lib/domain/group';
import { useLocale, useTranslations } from '@/lib/i18n/client';

interface CreateGroupSheetProps {
  atLimit: boolean;
  variant?: 'primary' | 'secondary';
}

export function CreateGroupSheet({ atLimit, variant = 'primary' }: CreateGroupSheetProps) {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations('groups');
  const tCommon = useTranslations('common');
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const validation = validateGroupName(name, locale);
  const showInlineError = name.trim().length > 0 && !validation.ok;

  function handleOpen() {
    setError(null);
    setOpen(true);
  }

  function handleClose() {
    if (isPending) {
      return;
    }
    setOpen(false);
    setError(null);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const check = validateGroupName(name, locale);
    if (!check.ok) {
      setError(check.error);
      return;
    }

    setError(null);
    startTransition(async () => {
      const result = await createGroupAction(check.value);
      if (!result.ok) {
        setError(result.error);
        return;
      }

      setOpen(false);
      setName('');
      router.push(`/grupos/${result.data.groupId}?criado=1`);
      router.refresh();
    });
  }

  return (
    <>
      <Button type="button" variant={variant} disabled={atLimit} onClick={handleOpen}>
        {t('createButton')}
      </Button>

      <Sheet
        open={open}
        onClose={handleClose}
        title={t('createSheetTitle')}
        description={t('createSheetDescription')}
      >
        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <div className="space-y-2">
            <label htmlFor="new-group-name" className="block text-body font-semibold text-papel">
              {t('groupNameLabel')}
            </label>
            <input
              id="new-group-name"
              name="name"
              type="text"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (error) {
                  setError(null);
                }
              }}
              maxLength={GROUP_NAME_MAX_LENGTH}
              placeholder={t('groupNamePlaceholder')}
              autoComplete="off"
              required
              aria-invalid={Boolean(error || showInlineError) || undefined}
              aria-describedby={
                error ? 'new-group-name-hint new-group-name-error' : 'new-group-name-hint'
              }
              className="min-h-11 w-full rounded-control border border-borda-controle bg-vinil px-3.5 py-2.5 text-body text-papel placeholder:text-encarte focus:border-agulha"
            />
            <div className="flex items-center justify-between gap-2 text-caption">
              <p
                id="new-group-name-hint"
                aria-live="polite"
                className={showInlineError ? 'text-atrito' : 'text-encarte'}
              >
                {showInlineError
                  ? validation.error
                  : t('groupNameHint', { max: GROUP_NAME_MAX_LENGTH })}
              </p>
              <span className="tabular-nums text-encarte">
                {name.trim().length}/{GROUP_NAME_MAX_LENGTH}
              </span>
            </div>
          </div>

          {error ? (
            <p id="new-group-name-error" role="alert" className="text-caption text-atrito">
              {error}
            </p>
          ) : null}

          {atLimit ? (
            <p className="text-caption text-atrito">{t('limitShort', { max: USER_MAX_GROUPS })}</p>
          ) : null}

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" onClick={handleClose} disabled={isPending}>
              {tCommon('cancel')}
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={isPending}
              disabled={!validation.ok || atLimit}
            >
              {t('createButton')}
            </Button>
          </div>
        </form>
      </Sheet>
    </>
  );
}

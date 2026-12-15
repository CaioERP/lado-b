'use client';

import { useEffect, useRef, useState, useTransition, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { matchesDeleteAccountConfirmation } from '@/lib/account/delete';
import { deleteAccountAction } from '@/lib/actions/account';
import { useTranslations } from '@/lib/i18n/client';

interface AccountDataSectionProps {
  username: string;
}

export function AccountDataSection({ username }: AccountDataSectionProps) {
  const t = useTranslations('profileEdit');
  const tCommon = useTranslations('common');

  const [open, setOpen] = useState(false);
  const [typedConfirmation, setTypedConfirmation] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const confirmInputRef = useRef<HTMLInputElement>(null);

  const matchesUsername = matchesDeleteAccountConfirmation(typedConfirmation, username);

  useEffect(() => {
    if (!open) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      confirmInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  function handleClose() {
    if (isPending) {
      return;
    }
    setOpen(false);
    setTypedConfirmation('');
    setError(null);
  }

  function handleDelete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!matchesUsername) {
      setError(t('deleteConfirmMismatch', { username }));
      confirmInputRef.current?.focus();
      return;
    }

    setError(null);
    startTransition(async () => {
      try {
        const result = await deleteAccountAction(typedConfirmation);
        if (result && !result.ok) {
          setError(result.error);
        }
      } catch (caught) {
        // Next.js redirect() throws a framework navigation error on success; rethrow it.
        if (
          typeof caught === 'object' &&
          caught !== null &&
          'digest' in caught &&
          typeof (caught as { digest?: unknown }).digest === 'string' &&
          (caught as { digest: string }).digest.startsWith('NEXT_REDIRECT')
        ) {
          throw caught;
        }
        setError(t('deleteGenericError'));
      }
    });
  }

  return (
    <div className="space-y-8 pt-2">
      {/* Export personal data */}
      <section
        aria-labelledby="export-data-heading"
        className="space-y-3 border-t border-linha pt-6"
      >
        <div className="space-y-1">
          <h2 id="export-data-heading" className="text-sub font-semibold text-papel">
            {t('exportHeading')}
          </h2>
          <p className="max-w-[58ch] text-caption text-encarte">{t('exportDescription')}</p>
        </div>

        <div>
          <a
            href="/api/conta/exportar"
            download
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha active:bg-linha/80"
          >
            {t('exportButton')}
          </a>
        </div>
      </section>

      {/* Delete account */}
      <section
        aria-labelledby="delete-account-heading"
        className="space-y-3 border-t border-linha pt-6"
      >
        <div className="space-y-1">
          <h2 id="delete-account-heading" className="text-sub font-semibold text-atrito">
            {t('deleteHeading')}
          </h2>
          <p className="max-w-[58ch] text-caption text-encarte">{t('deleteDescription')}</p>
        </div>

        <div>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setOpen(true)}
            className="border border-atrito/40 text-atrito hover:bg-capa hover:text-atrito"
          >
            {t('deleteButton')}
          </Button>
        </div>

        <Sheet
          open={open}
          onClose={handleClose}
          title={t('deleteSheetTitle')}
          description={t('deleteSheetDescription', { username })}
        >
          <form onSubmit={handleDelete} className="space-y-4" noValidate>
            <ul className="list-disc space-y-1.5 pl-5 text-caption text-encarte">
              <li>{t('deleteBullet1')}</li>
              <li>{t('deleteBullet2')}</li>
              <li>{t('deleteBullet3')}</li>
            </ul>

            <div className="space-y-1.5">
              <label
                htmlFor="delete-account-confirm"
                className="block text-caption font-semibold text-papel"
              >
                {t('deleteConfirmLabel')}
              </label>
              <input
                ref={confirmInputRef}
                id="delete-account-confirm"
                name="confirm_username"
                type="text"
                value={typedConfirmation}
                onChange={(event) => {
                  setTypedConfirmation(event.target.value);
                  if (error) {
                    setError(null);
                  }
                }}
                placeholder={`@${username}`}
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                disabled={isPending}
                aria-describedby={
                  error
                    ? 'delete-account-confirm-hint delete-account-error'
                    : 'delete-account-confirm-hint'
                }
                aria-invalid={Boolean(error) || undefined}
                className="min-h-11 w-full rounded-control border border-borda-controle bg-vinil px-3.5 py-2.5 text-body text-papel placeholder:text-encarte focus:border-atrito disabled:opacity-50"
              />
              <p id="delete-account-confirm-hint" className="text-caption text-encarte">
                {t('deleteConfirmHintPrefix')}{' '}
                <span className="font-semibold text-papel">@{username}</span>{' '}
                {t('deleteConfirmHintSuffix')}
              </p>
            </div>

            {error ? (
              <p id="delete-account-error" role="alert" className="text-caption text-atrito">
                {error}
              </p>
            ) : null}

            <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <Button type="button" variant="ghost" disabled={isPending} onClick={handleClose}>
                {tCommon('cancel')}
              </Button>
              <Button
                type="submit"
                variant="danger"
                loading={isPending}
                disabled={!matchesUsername}
              >
                {t('deleteButton')}
              </Button>
            </div>
          </form>
        </Sheet>
      </section>
    </div>
  );
}

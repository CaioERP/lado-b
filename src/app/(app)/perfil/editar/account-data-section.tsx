'use client';

import { useEffect, useRef, useState, useTransition, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { matchesDeleteAccountConfirmation } from '@/lib/account/delete';
import { deleteAccountAction } from '@/lib/actions/account';

interface AccountDataSectionProps {
  username: string;
}

export function AccountDataSection({ username }: AccountDataSectionProps) {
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
      setError(`Digite @${username} exatamente para confirmar a exclusão.`);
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
        setError('Não foi possível excluir sua conta agora. Tente novamente em instantes.');
      }
    });
  }

  return (
    <div className="space-y-8 pt-2">
      {/* Export personal data */}
      <section aria-labelledby="export-data-heading" className="space-y-3 border-t border-linha pt-6">
        <div className="space-y-1">
          <h2 id="export-data-heading" className="text-sub font-semibold text-papel">
            Exportar meus dados
          </h2>
          <p className="max-w-[58ch] text-caption text-encarte">
            Baixe uma cópia em JSON com seu perfil, avaliações, tags, Top 4, seguidores, grupos,
            fila, comentários, reações e escolhas de rodada.
          </p>
        </div>

        <div>
          <a
            href="/api/conta/exportar"
            download
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha active:bg-linha/80"
          >
            Exportar meus dados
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
            Excluir conta
          </h2>
          <p className="max-w-[58ch] text-caption text-encarte">
            Remove permanentemente sua conta, suas avaliações, comentários, reações, seguidores e
            fila. Grupos que você criou passam para o membro mais antigo, ou são excluídos se você
            for o único membro.
          </p>
        </div>

        <div>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setOpen(true)}
            className="border border-atrito/40 text-atrito hover:bg-capa hover:text-atrito"
          >
            Excluir conta
          </Button>
        </div>

        <Sheet
          open={open}
          onClose={handleClose}
          title="Excluir conta permanentemente?"
          description={`Essa ação não pode ser desfeita. Digite @${username} abaixo para confirmar.`}
        >
          <form onSubmit={handleDelete} className="space-y-4" noValidate>
            <ul className="list-disc space-y-1.5 pl-5 text-caption text-encarte">
              <li>Suas avaliações, tags, Top 4, fila, comentários, reações e seguidores somem.</li>
              <li>
                Grupos criados por você passam para o membro mais antigo; grupos em que você está
                sozinho são excluídos.
              </li>
              <li>
                Rodadas abertas continuam normalmente e rodadas aguardando sua escolha avançam para
                o próximo membro.
              </li>
            </ul>

            <div className="space-y-1.5">
              <label
                htmlFor="delete-account-confirm"
                className="block text-caption font-semibold text-papel"
              >
                Confirme seu @username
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
                Digite <span className="font-semibold text-papel">@{username}</span> para liberar a
                exclusão.
              </p>
            </div>

            {error ? (
              <p id="delete-account-error" role="alert" className="text-caption text-atrito">
                {error}
              </p>
            ) : null}

            <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <Button type="button" variant="ghost" disabled={isPending} onClick={handleClose}>
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="danger"
                loading={isPending}
                disabled={!matchesUsername}
              >
                Excluir conta
              </Button>
            </div>
          </form>
        </Sheet>
      </section>
    </div>
  );
}

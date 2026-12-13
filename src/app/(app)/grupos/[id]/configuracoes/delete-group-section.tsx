'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { deleteGroupAction } from '@/lib/actions/group';

interface DeleteGroupSectionProps {
  groupId: string;
  groupName: string;
}

export function DeleteGroupSection({ groupId, groupName }: DeleteGroupSectionProps) {
  const [open, setOpen] = useState(false);
  const [typedName, setTypedName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const matchesName = typedName.trim() === groupName.trim();

  function handleClose() {
    if (isPending) {
      return;
    }
    setOpen(false);
    setTypedName('');
    setError(null);
  }

  function handleDelete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!matchesName) {
      setError(`Digite "${groupName}" exatamente para confirmar.`);
      return;
    }

    setError(null);
    startTransition(async () => {
      const result = await deleteGroupAction(groupId, typedName);
      if (result && !result.ok) {
        setError(result.error);
      }
    });
  }

  return (
    <section aria-labelledby="delete-group-heading" className="space-y-3 border-t border-linha pt-6">
      <div className="space-y-1">
        <h2 id="delete-group-heading" className="text-sub font-semibold text-atrito">
          Excluir grupo
        </h2>
        <p className="max-w-[58ch] text-caption text-encarte">
          Remove o grupo, seus convites e a lista de discos do grupo permanentemente. As avaliações
          individuais de cada membro continuam nos perfis.
        </p>
      </div>

      <Button
        type="button"
        variant="ghost"
        onClick={() => setOpen(true)}
        className="border border-atrito/40 text-atrito hover:bg-capa hover:text-atrito"
      >
        Excluir grupo
      </Button>

      <Sheet
        open={open}
        onClose={handleClose}
        title="Excluir grupo permanentemente?"
        description={`Essa ação não pode ser desfeita. Digite "${groupName}" abaixo para confirmar.`}
      >
        <form onSubmit={handleDelete} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="delete-group-confirm" className="block text-caption font-semibold text-papel">
              Nome do grupo
            </label>
            <input
              id="delete-group-confirm"
              type="text"
              value={typedName}
              onChange={(event) => setTypedName(event.target.value)}
              placeholder={groupName}
              autoComplete="off"
              aria-invalid={Boolean(error) || undefined}
              aria-describedby={error ? 'delete-group-error' : undefined}
              className="min-h-11 w-full rounded-control border border-borda-controle bg-vinil px-3.5 py-2.5 text-body text-papel placeholder:text-encarte focus:border-atrito"
            />
          </div>

          {error ? (
            <p id="delete-group-error" role="alert" className="text-caption text-atrito">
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
              disabled={!matchesName}
            >
              Confirmar exclusão
            </Button>
          </div>
        </form>
      </Sheet>
    </section>
  );
}

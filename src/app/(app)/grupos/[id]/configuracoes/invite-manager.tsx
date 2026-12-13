'use client';

import { useState, useSyncExternalStore, useTransition, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { List } from '@/components/ui/list-row';
import { Sheet } from '@/components/ui/sheet';
import { Surface } from '@/components/ui/surface';
import { createInviteAction, revokeInviteAction } from '@/lib/actions/group';
import type { GroupInviteItem } from '@/lib/data/groups';
import {
  formatInviteExpiry,
  formatInviteUses,
  INVITE_DEFAULT_EXPIRY_DAYS,
  INVITE_DEFAULT_MAX_USES,
  INVITE_EXPIRY_DAYS_OPTIONS,
  INVITE_MAX_USES_MAX,
  INVITE_MAX_USES_MIN,
  type InviteExpiryDays,
} from '@/lib/domain/group';

interface InviteManagerProps {
  groupId: string;
  groupName: string;
  initialInvites: GroupInviteItem[];
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback.
    }
  }

  if (typeof document === 'undefined') {
    return false;
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();

  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  } finally {
    document.body.removeChild(textarea);
  }

  return copied;
}

const noopSubscribe = () => () => {};
const getCanShareSnapshot = () =>
  typeof navigator !== 'undefined' && typeof navigator.share === 'function';
const getCanShareServerSnapshot = () => false;

export function InviteManager({ groupId, groupName, initialInvites }: InviteManagerProps) {
  const [invites, setInvites] = useState<GroupInviteItem[]>(initialInvites);
  const [expiryDays, setExpiryDays] = useState<InviteExpiryDays>(INVITE_DEFAULT_EXPIRY_DAYS);
  const [maxUses, setMaxUses] = useState<number>(INVITE_DEFAULT_MAX_USES);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const canShare = useSyncExternalStore(
    noopSubscribe,
    getCanShareSnapshot,
    getCanShareServerSnapshot,
  );
  const [inviteToRevoke, setInviteToRevoke] = useState<GroupInviteItem | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isCreating, startCreateTransition] = useTransition();
  const [isRevoking, startRevokeTransition] = useTransition();

  function buildInviteUrl(token: string): string {
    if (typeof window === 'undefined') {
      return `/convite/${token}`;
    }
    return `${window.location.origin}/convite/${token}`;
  }

  function handleCreateInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    startCreateTransition(async () => {
      const result = await createInviteAction(groupId, expiryDays, maxUses);
      if (!result.ok) {
        setError(result.error);
        return;
      }

      const created: GroupInviteItem = {
        id: result.data.id,
        groupId,
        token: result.data.token,
        createdAt: result.data.createdAt,
        expiresAt: result.data.expiresAt,
        maxUses: result.data.maxUses,
        uses: result.data.uses,
        revokedAt: null,
        createdByDisplayName: null,
      };

      setInvites((prev) => [created, ...prev]);
      setNotice('Link de convite criado');
    });
  }

  async function handleCopyLink(invite: GroupInviteItem) {
    setError(null);
    const url = buildInviteUrl(invite.token);
    const ok = await copyTextToClipboard(url);
    if (!ok) {
      setError('Não foi possível copiar automaticamente. Selecione e copie o link manualmente.');
      return;
    }

    setCopiedId(invite.id);
    setNotice('Link copiado');
  }

  async function handleShareLink(invite: GroupInviteItem) {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
      return;
    }

    try {
      await navigator.share({
        title: `Convite para ${groupName} no Lado B`,
        text: `Entra no grupo ${groupName} no Lado B pra avaliar discos junto:`,
        url: buildInviteUrl(invite.token),
      });
    } catch {
      // Ignore user cancellation of native share sheet.
    }
  }

  function handleConfirmRevoke() {
    if (!inviteToRevoke) {
      return;
    }

    const target = inviteToRevoke;
    setError(null);
    setNotice(null);

    startRevokeTransition(async () => {
      const result = await revokeInviteAction(groupId, target.id);
      if (!result.ok) {
        setError(result.error);
        setInviteToRevoke(null);
        return;
      }

      setInvites((prev) => prev.filter((item) => item.id !== target.id));
      setInviteToRevoke(null);
      setNotice('Convite revogado');
    });
  }

  return (
    <section id="convites" aria-labelledby="invites-heading" className="space-y-4">
      <div className="space-y-1">
        <h2 id="invites-heading" className="text-sub font-semibold text-papel">
          Convites
        </h2>
        <p className="text-caption text-encarte">
          Gere links exclusivos para chamar amigos. Quem ainda não tem conta cria o perfil e entra
          direto no grupo.
        </p>
      </div>

      <Surface padding="md">
        <form onSubmit={handleCreateInvite} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="invite-expiry-days"
                className="block text-caption font-semibold text-papel"
              >
                Validade
              </label>
              <select
                id="invite-expiry-days"
                value={expiryDays}
                onChange={(event) => setExpiryDays(Number(event.target.value) as InviteExpiryDays)}
                className="min-h-11 w-full rounded-control border border-linha bg-vinil px-3.5 py-2 text-body text-papel focus:border-agulha focus:outline-none"
              >
                {INVITE_EXPIRY_DAYS_OPTIONS.map((days) => (
                  <option key={days} value={days}>
                    {days === 1 ? '1 dia' : `${days} dias`}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="invite-max-uses"
                className="block text-caption font-semibold text-papel"
              >
                Limite de usos
              </label>
              <input
                id="invite-max-uses"
                type="number"
                min={INVITE_MAX_USES_MIN}
                max={INVITE_MAX_USES_MAX}
                value={maxUses}
                onChange={(event) => setMaxUses(Number(event.target.value))}
                className="min-h-11 w-full rounded-control border border-linha bg-vinil px-3.5 py-2 text-body tabular-nums text-papel focus:border-agulha focus:outline-none"
              />
            </div>
          </div>

          <Button type="submit" variant="primary" loading={isCreating}>
            Criar link de convite
          </Button>
        </form>
      </Surface>

      {notice ? (
        <p role="status" aria-live="polite" className="text-caption font-semibold text-agulha">
          {notice}
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="text-caption text-atrito">
          {error}
        </p>
      ) : null}

      {invites.length === 0 ? (
        <p className="text-body text-encarte">Nenhum link de convite ativo no momento.</p>
      ) : (
        <List aria-label="Links de convite ativos">
          {invites.map((invite) => {
            const isCopied = copiedId === invite.id;
            const invitePath = `/convite/${invite.token}`;

            return (
              <li key={invite.id} className="space-y-3 py-4">
                <div className="space-y-1">
                  <p className="break-all text-caption text-papel" data-invite-path={invitePath}>
                    {invitePath}
                  </p>
                  <p className="text-caption tabular-nums text-encarte">
                    {formatInviteUses(invite.uses, invite.maxUses)}
                  </p>
                  <p className="text-caption text-encarte">
                    {formatInviteExpiry(invite.expiresAt)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => handleCopyLink(invite)}
                    className={isCopied ? 'border-agulha/60 text-agulha' : ''}
                  >
                    {isCopied ? 'Link copiado' : 'Copiar link'}
                  </Button>

                  {canShare ? (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => handleShareLink(invite)}
                    >
                      Compartilhar
                    </Button>
                  ) : null}

                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setError(null);
                      setInviteToRevoke(invite);
                    }}
                    className="text-atrito hover:bg-capa hover:text-atrito"
                  >
                    Revogar
                  </Button>
                </div>
              </li>
            );
          })}
        </List>
      )}

      <Sheet
        open={Boolean(inviteToRevoke)}
        onClose={() => {
          if (!isRevoking) {
            setInviteToRevoke(null);
          }
        }}
        title="Revogar convite?"
        description="Quem tentar abrir esse link não vai mais conseguir entrar no grupo. Quem já entrou continua membro normalmente."
      >
        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="ghost"
            disabled={isRevoking}
            onClick={() => setInviteToRevoke(null)}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="danger"
            loading={isRevoking}
            onClick={handleConfirmRevoke}
          >
            Revogar convite
          </Button>
        </div>
      </Sheet>
    </section>
  );
}

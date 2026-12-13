'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { DEV_SEED_USERS, type DevSeedUser } from '@/lib/auth/dev-login';

interface DevLoginPanelProps {
  nextPath: string;
}

export function DevLoginPanel({ nextPath }: DevLoginPanelProps) {
  const router = useRouter();
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleDevSignIn(user: DevSeedUser) {
    setErrorMessage(null);
    setPendingEmail(user.email);

    try {
      const response = await fetch('/api/auth/dev-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: user.email, next: nextPath }),
      });

      const payload = (await response.json()) as {
        ok?: boolean;
        redirectTo?: string;
        error?: string;
      };

      if (!response.ok || !payload.ok) {
        setErrorMessage(payload.error ?? 'Não foi possível entrar com esse usuário de teste.');
        setPendingEmail(null);
        return;
      }

      router.replace(payload.redirectTo ?? '/');
      router.refresh();
    } catch {
      setErrorMessage('Não foi possível conectar ao servidor. Tente novamente.');
      setPendingEmail(null);
    }
  }

  return (
    <section aria-labelledby="dev-login-heading" className="mt-6 border-t border-linha pt-6">
      <div className="mb-3">
        <h2 id="dev-login-heading" className="text-body font-semibold text-papel">
          Entrar como usuário de teste
        </h2>
        <p className="mt-1 text-caption text-encarte">
          Atalho disponível apenas em desenvolvimento para alternar entre contas.
        </p>
      </div>

      <ul className="divide-y divide-linha">
        {DEV_SEED_USERS.map((user) => {
          const isPending = pendingEmail === user.email;

          return (
            <li key={user.email}>
              <button
                type="button"
                disabled={pendingEmail !== null}
                onClick={() => handleDevSignIn(user)}
                className="-mx-2 flex min-h-11 w-[calc(100%+1rem)] cursor-pointer items-center gap-3 rounded-control px-2 py-2 text-left transition-colors hover:bg-linha/50 active:bg-linha disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Avatar name={user.displayName} color={user.avatarColor} size="sm" decorative />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-semibold text-papel">
                    {isPending ? 'Entrando…' : user.displayName}
                  </span>
                  <span className="block truncate text-caption text-encarte">@{user.username}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {errorMessage ? (
        <p role="alert" className="mt-3 text-caption text-atrito">
          {errorMessage}
        </p>
      ) : null}
    </section>
  );
}

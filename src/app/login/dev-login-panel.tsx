'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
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
        setErrorMessage(payload.error ?? 'Falha ao entrar com usuário de teste.');
        setPendingEmail(null);
        return;
      }

      router.replace(payload.redirectTo ?? '/');
      router.refresh();
    } catch {
      setErrorMessage('Não foi possível conectar ao servidor local.');
      setPendingEmail(null);
    }
  }

  return (
    <section aria-labelledby="dev-login-heading" className="mt-6 border-t border-divider pt-6">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="dev-login-heading" className="label-mono text-text-subtle">
          Entrar como (dev)
        </h2>
        <span className="rounded-pill bg-pill-lime px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-[0.08em] text-accent uppercase">
          local
        </span>
      </div>

      <p className="mb-3 text-xs leading-relaxed text-text-muted">
        Atalho exclusivo de desenvolvimento para testar fluxos com vários usuários sem precisar de
        seis contas Google.
      </p>

      <ul className="grid grid-cols-2 gap-2">
        {DEV_SEED_USERS.map((user) => {
          const isPending = pendingEmail === user.email;
          const initial = user.displayName.charAt(0).toUpperCase();

          return (
            <li key={user.email}>
              <button
                type="button"
                disabled={pendingEmail !== null}
                onClick={() => handleDevSignIn(user)}
                className="flex min-h-11 w-full items-center gap-2.5 rounded-button border border-border bg-surface-2 px-3 py-2 text-left transition-colors hover:bg-segment-selected disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span
                  aria-hidden="true"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-pill font-display text-xs font-bold text-on-accent"
                  style={{ backgroundColor: user.avatarColor }}
                >
                  {initial}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-text">
                    {isPending ? 'Entrando…' : user.displayName}
                  </span>
                  <span className="block truncate font-mono text-[10px] text-text-subtle">
                    @{user.username}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {errorMessage ? (
        <p role="alert" className="mt-3 text-center text-xs text-danger">
          {errorMessage}
        </p>
      ) : null}
    </section>
  );
}

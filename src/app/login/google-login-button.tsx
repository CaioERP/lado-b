'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { createClient } from '@/lib/supabase/client';
import { getSupabaseEnv } from '@/lib/supabase/env';

interface GoogleLoginButtonProps {
  nextPath: string;
}

const PROVIDER_DISABLED_MESSAGE =
  'O login com Google ainda não está ativado neste projeto. Em desenvolvimento, use um dos usuários de teste abaixo.';

function isProviderDisabledError(message: string): boolean {
  return /unsupported provider|provider is not enabled/i.test(message);
}

function GoogleIcon() {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 18 18"
      fill="none"
      className="shrink-0"
    >
      <path
        d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615Z"
        fill="currentColor"
      />
      <path
        d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18Z"
        fill="currentColor"
      />
      <path
        d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332Z"
        fill="currentColor"
      />
      <path
        d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function GoogleLoginButton({ nextPath }: GoogleLoginButtonProps) {
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleGoogleLogin() {
    setErrorMessage(null);

    const env = getSupabaseEnv();
    if (!env) {
      setErrorMessage(
        'O Supabase não está configurado neste ambiente. Preencha as variáveis locais e tente novamente.',
      );
      return;
    }

    setLoading(true);
    try {
      // Check Supabase Auth settings before redirecting so a disabled Google provider
      // shows a friendly error on /login instead of leaving the user on a raw 400 JSON page.
      const settingsResponse = await fetch(`${env.url}/auth/v1/settings`, {
        headers: { apikey: env.anonKey },
      });

      if (settingsResponse.ok) {
        const settings = (await settingsResponse.json()) as {
          external?: { google?: boolean };
        };

        if (settings.external?.google === false) {
          setErrorMessage(PROVIDER_DISABLED_MESSAGE);
          setLoading(false);
          return;
        }
      }

      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
        },
      });

      if (error) {
        setErrorMessage(
          isProviderDisabledError(error.message)
            ? PROVIDER_DISABLED_MESSAGE
            : 'Não foi possível iniciar o login com Google. Tente novamente.',
        );
        setLoading(false);
      }
    } catch {
      setErrorMessage('Não foi possível conectar ao servidor de autenticação. Tente novamente.');
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      <Button
        type="button"
        variant="primary"
        fullWidth
        loading={loading}
        onClick={handleGoogleLogin}
        className="min-h-12"
      >
        {!loading ? <GoogleIcon /> : null}
        <span>{loading ? 'Redirecionando…' : 'Entrar com Google'}</span>
      </Button>

      {errorMessage ? (
        <p role="alert" className="text-caption text-atrito">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}

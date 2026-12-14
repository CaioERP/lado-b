'use client';

import { useActionState, useState } from 'react';
import { Button } from '@/components/ui/button';
import { PasswordInput } from '@/components/ui/password-input';
import { Surface } from '@/components/ui/surface';
import { updatePasswordAction, type UpdatePasswordActionState } from '@/lib/actions/auth';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@/lib/domain/auth';

interface PasswordSettingsSectionProps {
  email: string | null;
  initialHasPassword: boolean;
}

const initialState: UpdatePasswordActionState = {};

export function PasswordSettingsSection({
  email,
  initialHasPassword,
}: PasswordSettingsSectionProps) {
  const [hasPassword, setHasPassword] = useState(initialHasPassword);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [state, formAction, pending] = useActionState(
    async (prevState: UpdatePasswordActionState, formData: FormData) => {
      const result = await updatePasswordAction(prevState, formData);
      if (result.ok) {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        if (result.hasPassword) {
          setHasPassword(true);
        }
      }
      return result;
    },
    initialState,
  );

  return (
    <Surface
      as="section"
      id="senha"
      aria-labelledby="password-settings-heading"
      padding="lg"
      className="scroll-mt-20 space-y-5"
    >
      <div className="space-y-1">
        <h2 id="password-settings-heading" className="text-sub font-semibold text-papel">
          Senha
        </h2>
        <p className="max-w-[58ch] text-caption text-encarte">
          {hasPassword
            ? 'Altere a senha usada para entrar com seu e-mail.'
            : 'Sua conta usa apenas o Google por enquanto. Crie uma senha para também poder entrar com seu e-mail.'}
        </p>
        {email ? (
          <p className="text-caption text-encarte">
            E-mail da conta: <span className="font-semibold text-papel">{email}</span>
          </p>
        ) : null}
      </div>

      <form action={formAction} className="space-y-4" noValidate>
        {hasPassword ? (
          <PasswordInput
            id="settings-current-password"
            name="currentPassword"
            label="Senha atual"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            autoComplete="current-password"
            maxLength={PASSWORD_MAX_LENGTH}
            error={state.fieldErrors?.currentPassword}
            disabled={pending}
            showLabel="Mostrar senha atual"
            hideLabel="Ocultar senha atual"
          />
        ) : null}

        <PasswordInput
          id="settings-new-password"
          name="newPassword"
          label={hasPassword ? 'Nova senha' : 'Senha'}
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
          autoComplete="new-password"
          maxLength={PASSWORD_MAX_LENGTH}
          hint={`Mínimo de ${PASSWORD_MIN_LENGTH} caracteres.`}
          error={state.fieldErrors?.newPassword}
          disabled={pending}
          showLabel={hasPassword ? 'Mostrar nova senha' : 'Mostrar senha'}
          hideLabel={hasPassword ? 'Ocultar nova senha' : 'Ocultar senha'}
        />

        <PasswordInput
          id="settings-confirm-password"
          name="confirmPassword"
          label={hasPassword ? 'Confirmar nova senha' : 'Confirmar senha'}
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          autoComplete="new-password"
          maxLength={PASSWORD_MAX_LENGTH}
          error={state.fieldErrors?.confirmPassword}
          disabled={pending}
          showLabel="Mostrar confirmação de senha"
          hideLabel="Ocultar confirmação de senha"
        />

        <div aria-live="polite" aria-atomic="true">
          {state.error ? (
            <div
              role="alert"
              className="rounded-control border border-atrito/40 bg-vinil px-4 py-3 text-caption text-atrito"
            >
              {state.error}
            </div>
          ) : null}

          {state.ok && state.message ? (
            <div
              role="status"
              className="rounded-control border border-linha bg-vinil px-4 py-3 text-caption text-papel"
            >
              {state.message}
            </div>
          ) : null}
        </div>

        <div className="pt-1">
          <Button type="submit" variant="secondary" loading={pending}>
            {hasPassword
              ? pending
                ? 'Salvando…'
                : 'Alterar senha'
              : pending
                ? 'Criando senha…'
                : 'Criar senha'}
          </Button>
        </div>

        {hasPassword ? (
          <p className="text-caption text-encarte">
            Esqueceu a senha? Fale com quem administra o grupo.
          </p>
        ) : null}
      </form>
    </Surface>
  );
}

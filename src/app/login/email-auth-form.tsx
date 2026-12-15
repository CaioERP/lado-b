'use client';

import { useActionState, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { PasswordInput } from '@/components/ui/password-input';
import {
  signInWithEmailAction,
  signUpWithEmailAction,
  type EmailAuthActionState,
} from '@/lib/actions/auth';
import {
  EMAIL_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  type AuthMode,
} from '@/lib/domain/auth';
import { useTranslations } from '@/lib/i18n/client';

interface EmailAuthFormProps {
  nextPath: string;
  initialMode?: AuthMode;
  /** Primary styling when e-mail is the main login method (Google disabled). */
  primary?: boolean;
}

const initialState: EmailAuthActionState = {};

interface EmailAuthPanelProps {
  mode: AuthMode;
  email: string;
  onEmailChange: (value: string) => void;
  nextPath: string;
  primary: boolean;
}

function EmailAuthPanel({ mode, email, onEmailChange, nextPath, primary }: EmailAuthPanelProps) {
  const t = useTranslations('auth');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');

  const action = mode === 'signin' ? signInWithEmailAction : signUpWithEmailAction;
  const [state, formAction, pending] = useActionState(action, initialState);

  const isSignUp = mode === 'signup';
  const emailError = state.fieldErrors?.email;

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={nextPath} />

      <div className="space-y-1.5">
        <label htmlFor="email-auth-email" className="block text-caption font-semibold text-papel">
          {t('emailLabel')}
        </label>
        <input
          id="email-auth-email"
          name="email"
          type="email"
          value={email}
          onChange={(event) => onEmailChange(event.target.value)}
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          inputMode="email"
          maxLength={EMAIL_MAX_LENGTH}
          placeholder={t('emailPlaceholder')}
          required
          disabled={pending}
          aria-invalid={Boolean(emailError) || undefined}
          aria-describedby={emailError ? 'email-auth-email-error' : undefined}
          className={[
            'min-h-11 w-full rounded-control border bg-vinil px-3.5 py-2.5 text-body text-papel placeholder:text-encarte transition-colors focus:border-agulha disabled:cursor-not-allowed disabled:opacity-50',
            emailError ? 'border-atrito' : 'border-borda-controle',
          ].join(' ')}
        />
        {emailError ? (
          <p id="email-auth-email-error" role="alert" className="text-caption text-atrito">
            {emailError}
          </p>
        ) : null}
      </div>

      <PasswordInput
        id="email-auth-password"
        name="password"
        label={t('passwordLabel')}
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        autoComplete={isSignUp ? 'new-password' : 'current-password'}
        maxLength={PASSWORD_MAX_LENGTH}
        hint={isSignUp ? t('passwordMinHint', { min: PASSWORD_MIN_LENGTH }) : undefined}
        error={state.fieldErrors?.password}
        disabled={pending}
      />

      {isSignUp ? (
        <PasswordInput
          id="email-auth-password-confirm"
          name="passwordConfirm"
          label={t('passwordConfirmLabel')}
          value={passwordConfirm}
          onChange={(event) => setPasswordConfirm(event.target.value)}
          autoComplete="new-password"
          maxLength={PASSWORD_MAX_LENGTH}
          error={state.fieldErrors?.passwordConfirm}
          disabled={pending}
          showLabel={t('showPasswordConfirm')}
          hideLabel={t('hidePasswordConfirm')}
        />
      ) : null}

      <div aria-live="polite" aria-atomic="true">
        {state.error ? (
          <div
            role="alert"
            className="rounded-control border border-atrito/40 bg-vinil px-4 py-3 text-caption text-atrito"
          >
            {state.error}
          </div>
        ) : null}
      </div>

      <Button
        type="submit"
        variant={primary ? 'primary' : 'secondary'}
        fullWidth
        loading={pending}
        className="min-h-12"
      >
        {isSignUp
          ? pending
            ? t('submitSignUpPending')
            : t('submitSignUp')
          : pending
            ? t('submitSignInPending')
            : primary
              ? t('submitSignIn')
              : t('submitSignInEmail')}
      </Button>
    </form>
  );
}

export function EmailAuthForm({
  nextPath,
  initialMode = 'signin',
  primary = false,
}: EmailAuthFormProps) {
  const t = useTranslations('auth');
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState('');

  const signInTabRef = useRef<HTMLButtonElement>(null);
  const signUpTabRef = useRef<HTMLButtonElement>(null);

  function activateMode(nextMode: AuthMode, focusTab = false) {
    setMode(nextMode);
    if (focusTab) {
      if (nextMode === 'signin') {
        signInTabRef.current?.focus();
      } else {
        signUpTabRef.current?.focus();
      }
    }
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      activateMode(mode === 'signin' ? 'signup' : 'signin', true);
    } else if (event.key === 'Home') {
      event.preventDefault();
      activateMode('signin', true);
    } else if (event.key === 'End') {
      event.preventDefault();
      activateMode('signup', true);
    }
  }

  return (
    <div>
      <div
        role="tablist"
        aria-label={t('accessModeAria')}
        className="grid grid-cols-2 gap-1 rounded-control border border-linha bg-vinil p-1"
      >
        <button
          ref={signInTabRef}
          type="button"
          role="tab"
          id="email-auth-tab-signin"
          aria-selected={mode === 'signin'}
          aria-controls="email-auth-panel"
          tabIndex={mode === 'signin' ? 0 : -1}
          onClick={() => activateMode('signin')}
          onKeyDown={handleTabKeyDown}
          className={[
            'inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[7px] border px-3 text-body font-semibold transition-colors',
            mode === 'signin'
              ? 'border-borda-controle bg-capa text-papel'
              : 'border-transparent text-encarte hover:text-papel',
          ].join(' ')}
        >
          {t('tabSignIn')}
        </button>

        <button
          ref={signUpTabRef}
          type="button"
          role="tab"
          id="email-auth-tab-signup"
          aria-selected={mode === 'signup'}
          aria-controls="email-auth-panel"
          tabIndex={mode === 'signup' ? 0 : -1}
          onClick={() => activateMode('signup')}
          onKeyDown={handleTabKeyDown}
          className={[
            'inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[7px] border px-3 text-body font-semibold transition-colors',
            mode === 'signup'
              ? 'border-borda-controle bg-capa text-papel'
              : 'border-transparent text-encarte hover:text-papel',
          ].join(' ')}
        >
          {t('tabSignUp')}
        </button>
      </div>

      <div
        role="tabpanel"
        id="email-auth-panel"
        aria-labelledby={mode === 'signin' ? 'email-auth-tab-signin' : 'email-auth-tab-signup'}
        className="mt-4"
      >
        <EmailAuthPanel
          key={mode}
          mode={mode}
          email={email}
          onEmailChange={setEmail}
          nextPath={nextPath}
          primary={primary}
        />
      </div>

      <p className="mt-4 text-center text-caption text-encarte">{t('forgotPasswordHint')}</p>
    </div>
  );
}

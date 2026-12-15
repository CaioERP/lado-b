'use client';

import { useActionState, useState } from 'react';
import { Button } from '@/components/ui/button';
import { completeOnboardingAction, type OnboardingActionState } from '@/lib/actions/profile';
import { normalizeUsername, USERNAME_MAX_LENGTH, validateUsername } from '@/lib/domain/username';
import { useLocale, useTranslations } from '@/lib/i18n/client';

interface OnboardingFormProps {
  suggestedUsername: string;
  nextPath: string;
}

const initialState: OnboardingActionState = {};

export function OnboardingForm({ suggestedUsername, nextPath }: OnboardingFormProps) {
  const locale = useLocale();
  const t = useTranslations('onboarding');
  const [value, setValue] = useState(suggestedUsername);
  const [state, formAction, pending] = useActionState(completeOnboardingAction, initialState);

  const validation = validateUsername(value, locale);
  const showInlineHint = value.trim().length > 0 && !validation.ok;

  return (
    <form action={formAction} className="space-y-5" noValidate>
      <input type="hidden" name="next" value={nextPath} />

      <div className="space-y-2">
        <label htmlFor="onboarding-username" className="block text-body font-semibold text-papel">
          {t('usernameLabel')}
        </label>

        <div className="flex min-h-11 items-center rounded-control border border-borda-controle bg-vinil px-3.5 focus-within:border-agulha has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-agulha">
          <span className="select-none text-body text-encarte" aria-hidden="true">
            @
          </span>
          <input
            id="onboarding-username"
            name="username"
            type="text"
            value={value}
            onChange={(event) => setValue(normalizeUsername(event.target.value))}
            maxLength={USERNAME_MAX_LENGTH}
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            aria-invalid={Boolean(state.error || showInlineHint) || undefined}
            aria-describedby={
              state.error
                ? 'onboarding-username-hint onboarding-username-error'
                : 'onboarding-username-hint'
            }
            className="w-full bg-transparent py-2.5 pl-1 text-body text-papel placeholder:text-encarte focus:outline-none"
            placeholder={t('usernamePlaceholder')}
          />
        </div>

        <p
          id="onboarding-username-hint"
          aria-live="polite"
          className={['text-caption', showInlineHint ? 'text-atrito' : 'text-encarte'].join(' ')}
        >
          {showInlineHint ? validation.error : t('usernameHint')}
        </p>
      </div>

      {state.error ? (
        <div
          id="onboarding-username-error"
          role="alert"
          className="rounded-control border border-atrito/40 bg-vinil px-4 py-3 text-caption text-atrito"
        >
          {state.error}
        </div>
      ) : null}

      <Button type="submit" variant="primary" fullWidth loading={pending} disabled={!validation.ok}>
        {t('continueButton')}
      </Button>
    </form>
  );
}

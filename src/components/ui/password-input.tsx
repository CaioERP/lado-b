'use client';

import { useState, type ChangeEvent } from 'react';
import { useTranslations } from '@/lib/i18n/client';

interface PasswordInputProps {
  id: string;
  name: string;
  label: string;
  value: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  autoComplete: 'current-password' | 'new-password';
  placeholder?: string;
  hint?: string;
  error?: string;
  disabled?: boolean;
  required?: boolean;
  maxLength?: number;
  showLabel?: string;
  hideLabel?: string;
}

function EyeIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none">
      <path
        d="M2.25 10C3.85 6.85 6.65 5 10 5C13.35 5 16.15 6.85 17.75 10C16.15 13.15 13.35 15 10 15C6.65 15 3.85 13.15 2.25 10Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle cx="10" cy="10" r="2.5" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none">
      <path d="M3 3L17 17" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path
        d="M8.25 5.28C8.81 5.1 9.4 5 10 5C13.35 5 16.15 6.85 17.75 10C17.07 11.33 16.14 12.44 15.02 13.26"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12.35 14.56C11.61 14.85 10.82 15 10 15C6.65 15 3.85 13.15 2.25 10C3.03 8.46 4.16 7.22 5.51 6.38"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8.5 8.5C8.18 8.88 8 9.42 8 10C8 11.1 8.9 12 10 12C10.58 12 11.12 11.82 11.5 11.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PasswordInput({
  id,
  name,
  label,
  value,
  onChange,
  autoComplete,
  placeholder,
  hint,
  error,
  disabled = false,
  required = true,
  maxLength,
  showLabel,
  hideLabel,
}: PasswordInputProps) {
  const t = useTranslations('common');
  const [visible, setVisible] = useState(false);
  const resolvedShowLabel = showLabel ?? t('showPassword');
  const resolvedHideLabel = hideLabel ?? t('hidePassword');

  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy =
    [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-caption font-semibold text-papel">
        {label}
      </label>

      <div
        className={[
          'flex min-h-11 items-center rounded-control border bg-vinil pl-3.5 pr-1 transition-colors focus-within:border-agulha has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-agulha',
          error ? 'border-atrito' : 'border-borda-controle',
          disabled ? 'opacity-50' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <input
          id={id}
          name={name}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={maxLength}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
          className="min-w-0 flex-1 bg-transparent py-2.5 text-body text-papel placeholder:text-encarte focus:outline-none disabled:cursor-not-allowed"
        />

        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          disabled={disabled}
          aria-label={visible ? resolvedHideLabel : resolvedShowLabel}
          aria-pressed={visible}
          className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-control text-encarte transition-colors hover:text-papel disabled:cursor-not-allowed"
        >
          {visible ? <EyeOffIcon /> : <EyeIcon />}
        </button>
      </div>

      {hint ? (
        <p id={hintId} className="text-caption text-encarte">
          {hint}
        </p>
      ) : null}

      {error ? (
        <p id={errorId} role="alert" className="text-caption text-atrito">
          {error}
        </p>
      ) : null}
    </div>
  );
}

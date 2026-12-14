import type { ValidationResult } from './profile';

export const EMAIL_MAX_LENGTH = 254;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 72;

export type AuthMode = 'signin' | 'signup';

/**
 * Parses the `/login?modo=...` query parameter into an `AuthMode`.
 * Only `'criar'` opens the sign-up tab; any other value defaults to `'signin'`.
 */
export function parseLoginMode(raw: string | null | undefined): AuthMode {
  if (typeof raw !== 'string') {
    return 'signin';
  }
  return raw.trim().toLowerCase() === 'criar' ? 'signup' : 'signin';
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const AUTH_ERROR_MESSAGES = {
  invalidCredentials: 'E-mail ou senha incorretos.',
  existingAccount: 'Esse e-mail já tem conta. Use a aba Entrar com sua senha.',
  rateLimited: 'Muitas tentativas em sequência. Aguarde alguns instantes e tente novamente.',
  weakPassword: `Escolha uma senha mais forte com pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`,
  samePassword: 'A nova senha precisa ser diferente da senha atual.',
  wrongCurrentPassword: 'A senha atual está incorreta.',
  invalidEmail: 'Informe um e-mail válido.',
  signupDisabled: 'O cadastro com e-mail não está disponível no momento.',
  genericSignIn: 'Não foi possível entrar agora. Tente novamente em instantes.',
  genericSignUp: 'Não foi possível criar sua conta agora. Tente novamente em instantes.',
  genericVerifyPassword:
    'Não foi possível verificar sua senha atual agora. Tente novamente em instantes.',
  genericUpdatePassword:
    'Não foi possível salvar sua nova senha agora. Tente novamente em instantes.',
  serviceUnavailable: 'Serviço indisponível no momento. Tente novamente.',
} as const;

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validateEmail(raw: string): ValidationResult<string> {
  const normalized = normalizeEmail(raw);

  if (!normalized) {
    return { ok: false, error: 'Informe seu e-mail.' };
  }

  if (normalized.length > EMAIL_MAX_LENGTH || !EMAIL_REGEX.test(normalized)) {
    return { ok: false, error: AUTH_ERROR_MESSAGES.invalidEmail };
  }

  return { ok: true, value: normalized };
}

/**
 * Validates a password entered on sign-in (only checks non-empty to avoid leaking policy details).
 * Passwords are never trimmed so intentional leading/trailing spaces remain intact.
 */
export function validateSignInPassword(raw: string): ValidationResult<string> {
  if (raw.length === 0) {
    return { ok: false, error: 'Informe sua senha.' };
  }

  if (raw.length > PASSWORD_MAX_LENGTH) {
    return { ok: false, error: AUTH_ERROR_MESSAGES.invalidCredentials };
  }

  return { ok: true, value: raw };
}

/**
 * Validates a newly chosen password (sign-up or password creation/update).
 * Matches Supabase Auth `password_min_length = 8` and bcrypt's 72-character ceiling.
 */
export function validateNewPassword(raw: string): ValidationResult<string> {
  if (raw.length === 0) {
    return { ok: false, error: 'Informe uma senha.' };
  }

  if (raw.length < PASSWORD_MIN_LENGTH) {
    return {
      ok: false,
      error: `A senha precisa ter pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`,
    };
  }

  if (raw.length > PASSWORD_MAX_LENGTH) {
    return {
      ok: false,
      error: `A senha pode ter no máximo ${PASSWORD_MAX_LENGTH} caracteres.`,
    };
  }

  if (raw.trim().length === 0) {
    return {
      ok: false,
      error: 'A senha não pode conter apenas espaços.',
    };
  }

  return { ok: true, value: raw };
}

export function validateCurrentPassword(raw: string): ValidationResult<string> {
  if (raw.length === 0) {
    return { ok: false, error: 'Informe sua senha atual.' };
  }

  if (raw.length > PASSWORD_MAX_LENGTH) {
    return { ok: false, error: AUTH_ERROR_MESSAGES.wrongCurrentPassword };
  }

  return { ok: true, value: raw };
}

export function validatePasswordConfirmation(
  password: string,
  confirmation: string,
): ValidationResult<string> {
  if (confirmation.length === 0) {
    return { ok: false, error: 'Confirme sua senha.' };
  }

  if (confirmation !== password) {
    return { ok: false, error: 'As senhas não coincidem.' };
  }

  return { ok: true, value: confirmation };
}

export interface SupabaseAuthErrorLike {
  code?: string;
  status?: number;
  message?: string;
}

export type SupabaseAuthErrorContext =
  'signin' | 'signup' | 'verify_current_password' | 'update_password';

export function isRateLimitAuthError(error: SupabaseAuthErrorLike | null | undefined): boolean {
  if (!error) {
    return false;
  }

  const code = error.code?.toLowerCase() ?? '';
  const message = error.message ?? '';

  return (
    error.status === 429 ||
    code === 'over_request_rate_limit' ||
    code === 'over_email_send_rate_limit' ||
    /rate limit|too many requests/i.test(message)
  );
}

/**
 * Maps Supabase Auth errors to friendly, consistent pt-BR copy without ever echoing raw errors.
 */
export function mapSupabaseAuthError(
  error: SupabaseAuthErrorLike | null | undefined,
  context: SupabaseAuthErrorContext,
): string {
  if (isRateLimitAuthError(error)) {
    return AUTH_ERROR_MESSAGES.rateLimited;
  }

  const code = error?.code?.toLowerCase() ?? '';
  const message = error?.message ?? '';
  const status = error?.status;

  if (context === 'signin') {
    if (
      code === 'invalid_credentials' ||
      code === 'email_not_confirmed' ||
      status === 400 ||
      /invalid login credentials|invalid credentials/i.test(message)
    ) {
      return AUTH_ERROR_MESSAGES.invalidCredentials;
    }

    return AUTH_ERROR_MESSAGES.genericSignIn;
  }

  if (context === 'signup') {
    if (
      code === 'user_already_exists' ||
      code === 'email_exists' ||
      /already registered|already exists|user already/i.test(message)
    ) {
      return AUTH_ERROR_MESSAGES.existingAccount;
    }

    if (
      code === 'weak_password' ||
      /weak password|password should be at least|password is known to be weak/i.test(message)
    ) {
      return AUTH_ERROR_MESSAGES.weakPassword;
    }

    if (
      code === 'email_address_invalid' ||
      (code === 'validation_failed' && /email/i.test(message)) ||
      /invalid.*email|unable to validate email/i.test(message)
    ) {
      return AUTH_ERROR_MESSAGES.invalidEmail;
    }

    if (code === 'signup_disabled' || code === 'email_provider_disabled') {
      return AUTH_ERROR_MESSAGES.signupDisabled;
    }

    return AUTH_ERROR_MESSAGES.genericSignUp;
  }

  if (context === 'verify_current_password') {
    if (
      code === 'invalid_credentials' ||
      status === 400 ||
      /invalid login credentials|invalid credentials/i.test(message)
    ) {
      return AUTH_ERROR_MESSAGES.wrongCurrentPassword;
    }

    return AUTH_ERROR_MESSAGES.genericVerifyPassword;
  }

  // context === 'update_password'
  if (code === 'same_password' || /different from the old password|same password/i.test(message)) {
    return AUTH_ERROR_MESSAGES.samePassword;
  }

  if (
    code === 'weak_password' ||
    /weak password|password should be at least|password is known to be weak/i.test(message)
  ) {
    return AUTH_ERROR_MESSAGES.weakPassword;
  }

  return AUTH_ERROR_MESSAGES.genericUpdatePassword;
}

export interface AuthUserIdentityLike {
  identities?: ReadonlyArray<{ provider?: string | null }> | null;
  app_metadata?: Record<string, unknown> | null;
}

/**
 * Returns true if the Supabase user already has an e-mail/password identity.
 * Google-only users have only `{ provider: 'google' }` until they set a password.
 */
export function hasEmailPasswordIdentity(user: AuthUserIdentityLike | null | undefined): boolean {
  if (!user) {
    return false;
  }

  if (Array.isArray(user.identities) && user.identities.length > 0) {
    if (user.identities.some((identity) => identity.provider === 'email')) {
      return true;
    }
  }

  const providers = user.app_metadata?.providers;
  if (Array.isArray(providers) && providers.includes('email')) {
    return true;
  }

  return user.app_metadata?.provider === 'email';
}

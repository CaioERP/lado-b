import { describe, expect, it } from 'vitest';
import {
  AUTH_ERROR_MESSAGES,
  hasEmailPasswordIdentity,
  isRateLimitAuthError,
  mapSupabaseAuthError,
  parseLoginMode,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  validateCurrentPassword,
  validateEmail,
  validateNewPassword,
  validatePasswordConfirmation,
  validateSignInPassword,
} from './auth';

describe('validateEmail', () => {
  it('normalizes valid emails by trimming and lowercasing', () => {
    expect(validateEmail('  Caio.Teste+1@Example.COM  ')).toEqual({
      ok: true,
      value: 'caio.teste+1@example.com',
    });
  });

  it('rejects empty and malformed emails', () => {
    expect(validateEmail('')).toEqual({ ok: false, error: 'Informe seu e-mail.' });
    expect(validateEmail('   ')).toEqual({ ok: false, error: 'Informe seu e-mail.' });
    expect(validateEmail('sem-arroba')).toEqual({
      ok: false,
      error: AUTH_ERROR_MESSAGES.invalidEmail,
    });
    expect(validateEmail('user@localhost')).toEqual({
      ok: false,
      error: AUTH_ERROR_MESSAGES.invalidEmail,
    });
    expect(validateEmail('user@domain.a')).toEqual({
      ok: false,
      error: AUTH_ERROR_MESSAGES.invalidEmail,
    });
    expect(validateEmail('a b@example.com')).toEqual({
      ok: false,
      error: AUTH_ERROR_MESSAGES.invalidEmail,
    });
  });

  it('rejects emails longer than 254 characters', () => {
    const longLocal = 'a'.repeat(245);
    expect(validateEmail(`${longLocal}@example.com`)).toEqual({
      ok: false,
      error: AUTH_ERROR_MESSAGES.invalidEmail,
    });
  });
});

describe('validateSignInPassword', () => {
  it('accepts non-empty passwords without trimming whitespace', () => {
    expect(validateSignInPassword('  minha-senha  ')).toEqual({
      ok: true,
      value: '  minha-senha  ',
    });
  });

  it('rejects empty passwords', () => {
    expect(validateSignInPassword('')).toEqual({ ok: false, error: 'Informe sua senha.' });
  });

  it('rejects overlong passwords with the generic invalid-credentials message', () => {
    expect(validateSignInPassword('a'.repeat(PASSWORD_MAX_LENGTH + 1))).toEqual({
      ok: false,
      error: AUTH_ERROR_MESSAGES.invalidCredentials,
    });
  });
});

describe('validateNewPassword', () => {
  it('accepts passwords between 8 and 72 characters', () => {
    const min = 'a'.repeat(PASSWORD_MIN_LENGTH);
    const max = 'b'.repeat(PASSWORD_MAX_LENGTH);
    expect(validateNewPassword(min)).toEqual({ ok: true, value: min });
    expect(validateNewPassword(max)).toEqual({ ok: true, value: max });
    expect(validateNewPassword(' senha 123 ')).toEqual({ ok: true, value: ' senha 123 ' });
  });

  it('rejects empty, too short, too long, and whitespace-only passwords', () => {
    expect(validateNewPassword('')).toEqual({ ok: false, error: 'Informe uma senha.' });
    expect(validateNewPassword('1234567')).toEqual({
      ok: false,
      error: 'A senha precisa ter pelo menos 8 caracteres.',
    });
    expect(validateNewPassword('x'.repeat(PASSWORD_MAX_LENGTH + 1))).toEqual({
      ok: false,
      error: 'A senha pode ter no máximo 72 caracteres.',
    });
    expect(validateNewPassword('        ')).toEqual({
      ok: false,
      error: 'A senha não pode conter apenas espaços.',
    });
  });
});

describe('validateCurrentPassword', () => {
  it('accepts non-empty current passwords and rejects empty or overlong values', () => {
    expect(validateCurrentPassword('atual1234')).toEqual({ ok: true, value: 'atual1234' });
    expect(validateCurrentPassword('')).toEqual({ ok: false, error: 'Informe sua senha atual.' });
    expect(validateCurrentPassword('z'.repeat(PASSWORD_MAX_LENGTH + 1))).toEqual({
      ok: false,
      error: AUTH_ERROR_MESSAGES.wrongCurrentPassword,
    });
  });
});

describe('validatePasswordConfirmation', () => {
  it('accepts matching confirmation and rejects empty or mismatched values', () => {
    expect(validatePasswordConfirmation('segredo123', 'segredo123')).toEqual({
      ok: true,
      value: 'segredo123',
    });
    expect(validatePasswordConfirmation('segredo123', '')).toEqual({
      ok: false,
      error: 'Confirme sua senha.',
    });
    expect(validatePasswordConfirmation('segredo123', 'outro1234')).toEqual({
      ok: false,
      error: 'As senhas não coincidem.',
    });
  });
});

describe('mapSupabaseAuthError', () => {
  it('maps rate-limit errors in all contexts', () => {
    expect(isRateLimitAuthError({ status: 429 })).toBe(true);
    expect(isRateLimitAuthError({ code: 'over_request_rate_limit' })).toBe(true);
    expect(mapSupabaseAuthError({ status: 429, message: 'Raw rate limit' }, 'signin')).toBe(
      AUTH_ERROR_MESSAGES.rateLimited,
    );
    expect(mapSupabaseAuthError({ code: 'over_email_send_rate_limit' }, 'signup')).toBe(
      AUTH_ERROR_MESSAGES.rateLimited,
    );
    expect(mapSupabaseAuthError({ message: 'Too many requests' }, 'update_password')).toBe(
      AUTH_ERROR_MESSAGES.rateLimited,
    );
  });

  it('maps sign-in errors to generic credentials message and never echoes raw errors', () => {
    expect(
      mapSupabaseAuthError(
        { code: 'invalid_credentials', message: 'Invalid login credentials' },
        'signin',
      ),
    ).toBe('E-mail ou senha incorretos.');
    expect(
      mapSupabaseAuthError({ status: 500, message: 'raw postgres connection failed' }, 'signin'),
    ).toBe(AUTH_ERROR_MESSAGES.genericSignIn);
  });

  it('maps sign-up existing account, weak password, invalid email, and fallback', () => {
    expect(
      mapSupabaseAuthError(
        { code: 'user_already_exists', message: 'User already registered' },
        'signup',
      ),
    ).toBe('Esse e-mail já tem conta. Use a aba Entrar com sua senha.');
    expect(
      mapSupabaseAuthError({ code: 'weak_password', message: 'Password is weak' }, 'signup'),
    ).toBe(AUTH_ERROR_MESSAGES.weakPassword);
    expect(
      mapSupabaseAuthError({ code: 'email_address_invalid', message: 'bad email' }, 'signup'),
    ).toBe(AUTH_ERROR_MESSAGES.invalidEmail);
    expect(
      mapSupabaseAuthError({ status: 500, message: 'internal supabase stack trace' }, 'signup'),
    ).toBe(AUTH_ERROR_MESSAGES.genericSignUp);
  });

  it('maps current-password verification and password-update errors', () => {
    expect(mapSupabaseAuthError({ code: 'invalid_credentials' }, 'verify_current_password')).toBe(
      AUTH_ERROR_MESSAGES.wrongCurrentPassword,
    );
    expect(
      mapSupabaseAuthError(
        {
          code: 'same_password',
          message: 'New password should be different from the old password.',
        },
        'update_password',
      ),
    ).toBe(AUTH_ERROR_MESSAGES.samePassword);
    expect(mapSupabaseAuthError({ code: 'weak_password' }, 'update_password')).toBe(
      AUTH_ERROR_MESSAGES.weakPassword,
    );
    expect(
      mapSupabaseAuthError({ status: 500, message: 'unexpected error' }, 'update_password'),
    ).toBe(AUTH_ERROR_MESSAGES.genericUpdatePassword);
  });
});

describe('hasEmailPasswordIdentity', () => {
  it('returns true when email provider is in identities or app_metadata', () => {
    expect(hasEmailPasswordIdentity({ identities: [{ provider: 'email' }] })).toBe(true);
    expect(
      hasEmailPasswordIdentity({
        identities: [{ provider: 'google' }, { provider: 'email' }],
      }),
    ).toBe(true);
    expect(
      hasEmailPasswordIdentity({
        identities: [{ provider: 'google' }],
        app_metadata: { providers: ['google', 'email'] },
      }),
    ).toBe(true);
    expect(hasEmailPasswordIdentity({ app_metadata: { provider: 'email' } })).toBe(true);
  });

  it('returns false for Google-only or missing user objects', () => {
    expect(
      hasEmailPasswordIdentity({
        identities: [{ provider: 'google' }],
        app_metadata: { provider: 'google', providers: ['google'] },
      }),
    ).toBe(false);
    expect(hasEmailPasswordIdentity(null)).toBe(false);
    expect(hasEmailPasswordIdentity({})).toBe(false);
  });
});

describe('parseLoginMode', () => {
  it('returns signup only for "criar" (case-insensitive and trimmed)', () => {
    expect(parseLoginMode('criar')).toBe('signup');
    expect(parseLoginMode('  CRIAR  ')).toBe('signup');
  });

  it('defaults to signin for missing or unrecognized values', () => {
    expect(parseLoginMode(undefined)).toBe('signin');
    expect(parseLoginMode(null)).toBe('signin');
    expect(parseLoginMode('')).toBe('signin');
    expect(parseLoginMode('entrar')).toBe('signin');
    expect(parseLoginMode('signup')).toBe('signin');
    expect(parseLoginMode('criar-conta')).toBe('signin');
  });
});

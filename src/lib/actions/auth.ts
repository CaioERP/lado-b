'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { sanitizeNextPath } from '@/lib/auth/safe-next';
import {
  getAuthErrorMessages,
  hasEmailPasswordIdentity,
  isRateLimitAuthError,
  mapSupabaseAuthError,
  validateCurrentPassword,
  validateEmail,
  validateNewPassword,
  validatePasswordConfirmation,
  validateSignInPassword,
} from '@/lib/domain/auth';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { createClient } from '@/lib/supabase/server';

export interface EmailAuthActionState {
  error?: string;
  fieldErrors?: {
    email?: string;
    password?: string;
    passwordConfirm?: string;
  };
}

export interface UpdatePasswordActionState {
  ok?: boolean;
  hasPassword?: boolean;
  message?: string;
  error?: string;
  fieldErrors?: {
    currentPassword?: string;
    newPassword?: string;
    confirmPassword?: string;
  };
}

function buildOnboardingPath(nextPath: string): string {
  return nextPath !== '/' ? `/bem-vindo?next=${encodeURIComponent(nextPath)}` : '/bem-vindo';
}

export async function signInWithEmailAction(
  _prevState: EmailAuthActionState,
  formData: FormData,
): Promise<EmailAuthActionState> {
  const locale = await getLocale();
  const authErrors = getAuthErrorMessages(locale);

  const rawEmail = String(formData.get('email') ?? '');
  const rawPassword = String(formData.get('password') ?? '');
  const nextPath = sanitizeNextPath(String(formData.get('next') ?? ''));

  const emailResult = validateEmail(rawEmail, locale);
  const passwordResult = validateSignInPassword(rawPassword, locale);

  const fieldErrors: NonNullable<EmailAuthActionState['fieldErrors']> = {};
  if (!emailResult.ok) {
    fieldErrors.email = emailResult.error;
  }
  if (!passwordResult.ok) {
    fieldErrors.password = passwordResult.error;
  }

  if (Object.keys(fieldErrors).length > 0 || !emailResult.ok || !passwordResult.ok) {
    return { fieldErrors };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { error: authErrors.serviceUnavailable };
  }

  let signedInUserId: string | null = null;

  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: emailResult.value,
      password: passwordResult.value,
    });

    if (error || !data.user) {
      return { error: mapSupabaseAuthError(error, 'signin', locale) };
    }

    signedInUserId = data.user.id;
  } catch {
    return { error: authErrors.genericSignIn };
  }

  let hasUsername = false;
  try {
    const { data: profile } = await supabase
      .from('profiles')
      .select('username')
      .eq('id', signedInUserId)
      .maybeSingle();

    hasUsername = Boolean(profile?.username?.trim());
  } catch {
    // Fall back to redirecting to nextPath so the app layout can resolve the profile.
    hasUsername = true;
  }

  revalidatePath('/', 'layout');
  redirect(hasUsername ? nextPath : buildOnboardingPath(nextPath));
}

export async function signUpWithEmailAction(
  _prevState: EmailAuthActionState,
  formData: FormData,
): Promise<EmailAuthActionState> {
  const locale = await getLocale();
  const authErrors = getAuthErrorMessages(locale);
  const tAuth = getTranslator(locale, 'auth');

  const rawEmail = String(formData.get('email') ?? '');
  const rawPassword = String(formData.get('password') ?? '');
  const rawPasswordConfirm = String(formData.get('passwordConfirm') ?? '');
  const nextPath = sanitizeNextPath(String(formData.get('next') ?? ''));

  const emailResult = validateEmail(rawEmail, locale);
  const passwordResult = validateNewPassword(rawPassword, locale);
  const confirmResult = validatePasswordConfirmation(rawPassword, rawPasswordConfirm, locale);

  const fieldErrors: NonNullable<EmailAuthActionState['fieldErrors']> = {};
  if (!emailResult.ok) {
    fieldErrors.email = emailResult.error;
  }
  if (!passwordResult.ok) {
    fieldErrors.password = passwordResult.error;
  }
  if (!confirmResult.ok) {
    fieldErrors.passwordConfirm = confirmResult.error;
  }

  if (
    Object.keys(fieldErrors).length > 0 ||
    !emailResult.ok ||
    !passwordResult.ok ||
    !confirmResult.ok
  ) {
    return { fieldErrors };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { error: authErrors.serviceUnavailable };
  }

  try {
    const { data, error } = await supabase.auth.signUp({
      email: emailResult.value,
      password: passwordResult.value,
    });

    if (error) {
      return { error: mapSupabaseAuthError(error, 'signup', locale) };
    }

    // Supabase returns an obfuscated user with an empty identities array when the email already exists.
    if (Array.isArray(data.user?.identities) && data.user.identities.length === 0) {
      return { error: authErrors.existingAccount };
    }

    if (!data.session || !data.user) {
      return {
        error: tAuth('errSignUpIncomplete'),
      };
    }
  } catch {
    return { error: authErrors.genericSignUp };
  }

  revalidatePath('/', 'layout');
  redirect(buildOnboardingPath(nextPath));
}

export async function updatePasswordAction(
  _prevState: UpdatePasswordActionState,
  formData: FormData,
): Promise<UpdatePasswordActionState> {
  const locale = await getLocale();
  const authErrors = getAuthErrorMessages(locale);
  const tAuth = getTranslator(locale, 'auth');

  const supabase = await createClient();
  if (!supabase) {
    return { error: authErrors.serviceUnavailable };
  }

  // Mutating actions always verify the session server-side with getUser() (not getClaims()).
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: tAuth('errSessionExpiredPassword') };
  }

  const hasPassword = hasEmailPasswordIdentity(user);

  const rawCurrentPassword = String(formData.get('currentPassword') ?? '');
  const rawNewPassword = String(formData.get('newPassword') ?? '');
  const rawConfirmPassword = String(formData.get('confirmPassword') ?? '');

  const currentPasswordResult = hasPassword
    ? validateCurrentPassword(rawCurrentPassword, locale)
    : null;
  const newPasswordResult = validateNewPassword(rawNewPassword, locale);
  const confirmResult = validatePasswordConfirmation(rawNewPassword, rawConfirmPassword, locale);

  const fieldErrors: NonNullable<UpdatePasswordActionState['fieldErrors']> = {};

  if (currentPasswordResult && !currentPasswordResult.ok) {
    fieldErrors.currentPassword = currentPasswordResult.error;
  }
  if (!newPasswordResult.ok) {
    fieldErrors.newPassword = newPasswordResult.error;
  }
  if (!confirmResult.ok) {
    fieldErrors.confirmPassword = confirmResult.error;
  }
  if (
    hasPassword &&
    currentPasswordResult?.ok &&
    newPasswordResult.ok &&
    currentPasswordResult.value === newPasswordResult.value
  ) {
    fieldErrors.newPassword = authErrors.samePassword;
  }

  if (
    Object.keys(fieldErrors).length > 0 ||
    !newPasswordResult.ok ||
    !confirmResult.ok ||
    (currentPasswordResult && !currentPasswordResult.ok)
  ) {
    return { fieldErrors };
  }

  if (hasPassword && currentPasswordResult?.ok) {
    const email = user.email?.trim();
    if (!email) {
      return { error: tAuth('errAccountEmailNotFound') };
    }

    try {
      const { data: verifyData, error: verifyError } = await supabase.auth.signInWithPassword({
        email,
        password: currentPasswordResult.value,
      });

      if (verifyError || !verifyData.user || verifyData.user.id !== user.id) {
        if (isRateLimitAuthError(verifyError)) {
          return { error: mapSupabaseAuthError(verifyError, 'verify_current_password', locale) };
        }
        return {
          fieldErrors: {
            currentPassword: mapSupabaseAuthError(verifyError, 'verify_current_password', locale),
          },
        };
      }
    } catch {
      return { error: authErrors.genericVerifyPassword };
    }
  }

  try {
    const { error: updateError } = await supabase.auth.updateUser({
      password: newPasswordResult.value,
    });

    if (updateError) {
      const mappedError = mapSupabaseAuthError(updateError, 'update_password', locale);
      if (mappedError === authErrors.samePassword) {
        return { fieldErrors: { newPassword: mappedError } };
      }
      return { error: mappedError };
    }
  } catch {
    return { error: authErrors.genericUpdatePassword };
  }

  revalidatePath('/perfil/editar');

  return {
    ok: true,
    hasPassword: true,
    message: hasPassword ? tAuth('passwordUpdatedSuccess') : tAuth('passwordCreatedSuccess'),
  };
}

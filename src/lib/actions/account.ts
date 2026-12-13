'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createAccountAdminClient } from '@/lib/account/admin';
import { matchesDeleteAccountConfirmation } from '@/lib/account/delete';
import { createClient } from '@/lib/supabase/server';

export type DeleteAccountActionResult = { ok: false; error: string };

export async function deleteAccountAction(
  rawConfirmation: string,
): Promise<DeleteAccountActionResult> {
  const supabase = await createClient();
  if (!supabase) {
    return { ok: false, error: 'Serviço indisponível no momento. Tente novamente.' };
  }

  // Ensure the server-only admin client is available before touching any DB records.
  const adminClient = createAccountAdminClient();
  if (!adminClient) {
    return {
      ok: false,
      error: 'A exclusão de conta não está disponível neste ambiente. Tente novamente mais tarde.',
    };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: 'Sua sessão expirou. Entre novamente para continuar.' };
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('username')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError || !profile?.username) {
    return {
      ok: false,
      error: 'Não foi possível verificar seu @username agora. Tente novamente.',
    };
  }

  if (!matchesDeleteAccountConfirmation(rawConfirmation, profile.username)) {
    return {
      ok: false,
      error: `Digite @${profile.username} exatamente para confirmar a exclusão.`,
    };
  }

  // 1. Collect the user's own avatar storage objects before deleting DB data (best-effort).
  let avatarObjectPaths: string[] = [];
  try {
    const { data: objects } = await supabase.storage.from('avatars').list(user.id, { limit: 100 });
    if (objects && objects.length > 0) {
      avatarObjectPaths = objects
        .filter((obj) => Boolean(obj.name))
        .map((obj) => `${user.id}/${obj.name}`);
    }
  } catch {
    // Non-fatal: continue deleting the account even if storage listing fails.
  }

  // 2. Clean up all public-schema data for auth.uid() via SECURITY DEFINER RPC:
  //    transfers multi-member group ownership, deletes sole-member groups, advances awaiting-pick
  //    rounds where auth.uid() was picker, cleans stale notifications, and deletes the profile row.
  const { error: cleanupError } = await supabase.rpc('delete_own_account');
  if (cleanupError) {
    return {
      ok: false,
      error: 'Não foi possível excluir seus dados agora. Tente novamente em instantes.',
    };
  }

  // 3. Best-effort cleanup of avatar objects in Supabase Storage.
  if (avatarObjectPaths.length > 0) {
    try {
      await adminClient.storage.from('avatars').remove(avatarObjectPaths);
    } catch {
      // Non-fatal: database records are already deleted; continue removing the auth account.
    }
  }

  // 4. Delete the auth.users record via the server-only admin client.
  const { error: deleteUserError } = await adminClient.auth.admin.deleteUser(user.id);
  if (deleteUserError) {
    return {
      ok: false,
      error:
        'Seus dados foram removidos, mas houve um erro ao encerrar a conta. Tente sair e entrar novamente ou fale com o suporte.',
    };
  }

  // 5. Clear local session cookies before redirecting to /login.
  try {
    await supabase.auth.signOut({ scope: 'local' });
  } catch {
    // Proceed to /login even if clearing local session fails.
  }

  revalidatePath('/', 'layout');
  redirect('/login?aviso=conta_excluida');
}

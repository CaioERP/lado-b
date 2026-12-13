import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Wordmark } from '@/components/ui/wordmark';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const supabase = await createClient();
  if (!supabase) {
    redirect('/login');
  }

  let user = null;
  try {
    const { data, error } = await supabase.auth.getUser();
    if (!error) {
      user = data.user;
    }
  } catch {
    user = null;
  }

  if (!user) {
    redirect('/login');
  }

  let displayName: string | null = null;
  try {
    const { data: profile } = await supabase
      .from('profiles')
      .select('display_name')
      .eq('id', user.id)
      .maybeSingle<{ display_name: string | null }>();

    displayName = profile?.display_name?.trim() || null;
  } catch {
    displayName = null;
  }

  const fallbackName =
    (typeof user.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim()) ||
    (typeof user.user_metadata?.name === 'string' && user.user_metadata.name.trim()) ||
    user.email?.split('@')[0] ||
    'amigo';

  const greetingName = displayName || fallbackName;

  return (
    <main className="flex min-h-dvh flex-col bg-bg px-4 py-8">
      <header className="mx-auto flex w-full max-w-md items-center justify-between pb-8">
        <Wordmark size="sm" />
        <form action="/auth/signout" method="post">
          <Button type="submit" variant="secondary">
            Sair
          </Button>
        </form>
      </header>

      <section className="mx-auto flex w-full max-w-md flex-1 items-center">
        <div className="w-full rounded-card border border-border bg-surface p-6 sm:p-8">
          <p className="label-mono mb-2 text-accent">Sessão ativa</p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-text">
            Oi, {greetingName}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-text-muted">
            Você entrou no Lado B. As próximas telas chegam a partir do marco M1.
          </p>
        </div>
      </section>
    </main>
  );
}

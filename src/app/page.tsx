import { redirect } from 'next/navigation';
import { Avatar } from '@/components/ui/avatar';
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
  let username: string | null = null;
  let avatarUrl: string | null = null;
  let avatarColor: string | null = null;

  try {
    const { data: profile } = await supabase
      .from('profiles')
      .select('display_name, username, avatar_url, avatar_color')
      .eq('id', user.id)
      .maybeSingle();

    displayName = profile?.display_name?.trim() || null;
    username = profile?.username?.trim() || null;
    avatarUrl = profile?.avatar_url?.trim() || null;
    avatarColor = profile?.avatar_color?.trim() || null;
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
    <div className="min-h-dvh bg-vinil text-papel lg:mx-auto lg:grid lg:max-w-[1040px] lg:grid-cols-[200px_minmax(0,680px)] lg:gap-10 lg:px-6">
      <header className="flex items-center justify-between border-b border-linha px-5 py-4 lg:sticky lg:top-0 lg:h-dvh lg:flex-col lg:items-start lg:justify-between lg:border-b-0 lg:border-r lg:border-linha lg:px-0 lg:py-8 lg:pr-6">
        <Wordmark size="sm" />
        <form action="/auth/signout" method="post">
          <Button type="submit" variant="secondary">
            Sair
          </Button>
        </form>
      </header>

      <main className="mx-auto w-full max-w-[680px] px-5 py-8 lg:mx-0 lg:px-0 lg:py-10">
        <section className="flex items-center gap-3.5 pb-8">
          <Avatar name={greetingName} src={avatarUrl} color={avatarColor} size="md" decorative />
          <div className="min-w-0 flex-1">
            <h1 className="display-condensed text-headline text-papel">Oi, {greetingName}</h1>
            {username ? (
              <p className="mt-0.5 truncate text-caption text-encarte">@{username}</p>
            ) : null}
          </div>
        </section>

        <section className="border-t border-linha pt-6">
          <h2 className="text-sub font-semibold text-papel">Nenhum grupo ainda</h2>
          <p className="mt-2 max-w-[60ch] text-body text-encarte">
            Você entrou no Lado B. Em breve seus grupos, rodadas da semana e notas dos amigos vão
            aparecer aqui.
          </p>
        </section>
      </main>
    </div>
  );
}

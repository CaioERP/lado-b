import Link from 'next/link';
import { getTranslations } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';

export default async function ProfileNotFound() {
  const [identity, t] = await Promise.all([getSessionIdentity(), getTranslations('profile')]);
  const isSignedIn = Boolean(identity);

  return (
    <div className="space-y-6 py-4">
      <div className="space-y-2">
        <h1 className="display-condensed text-headline text-papel">{t('notFoundHeading')}</h1>
        <p className="max-w-[55ch] text-body text-encarte">
          {isSignedIn ? t('notFoundBodySignedIn') : t('notFoundBodyVisitor')}
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        {isSignedIn ? (
          <>
            <Link
              href="/buscar"
              className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90"
            >
              {t('notFoundSearchPeople')}
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha"
            >
              {t('notFoundBackHome')}
            </Link>
          </>
        ) : (
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90"
          >
            {t('notFoundSignIn')}
          </Link>
        )}
      </div>
    </div>
  );
}

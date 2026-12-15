import type { Metadata } from 'next';
import Link from 'next/link';
import { Avatar } from '@/components/ui/avatar';
import { Surface } from '@/components/ui/surface';
import { Wordmark } from '@/components/ui/wordmark';
import { getInvitePreview } from '@/lib/data/groups';
import {
  formatMemberCount,
  getInviteErrorDescription,
  getInviteStateLabel,
} from '@/lib/domain/group';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale, getTranslations } from '@/lib/i18n/server';
import { createClient } from '@/lib/supabase/server';
import { AcceptInviteButton } from './accept-invite-button';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('onboarding');
  return {
    title: t('inviteMetadataTitle'),
  };
}

interface InvitePageProps {
  params: Promise<{ token: string }>;
}

export default async function InvitePage({ params }: InvitePageProps) {
  const [{ token }, locale, supabase] = await Promise.all([params, getLocale(), createClient()]);
  const t = getTranslator(locale, 'onboarding');
  const decodedToken = decodeURIComponent(token).trim();

  if (!supabase) {
    return (
      <main className="flex min-h-dvh flex-col justify-center bg-vinil px-5 py-10">
        <div className="mx-auto w-full max-w-[440px]">
          <header className="mb-8">
            <Wordmark size="lg" />
          </header>
          <Surface as="section" padding="lg" className="space-y-4">
            <h1 className="display-condensed text-title text-papel">
              {t('inviteUnavailableTitle')}
            </h1>
            <p className="text-body text-encarte">{t('inviteUnavailableBody')}</p>
          </Surface>
        </div>
      </main>
    );
  }

  let isSignedIn = false;
  try {
    const { data, error } = await supabase.auth.getUser();
    isSignedIn = !error && Boolean(data.user);
  } catch {
    isSignedIn = false;
  }

  const preview = await getInvitePreview(supabase, decodedToken);
  const hasGroupInfo = Boolean(preview.groupName);
  const loginHref = `/login?next=${encodeURIComponent(`/convite/${decodedToken}`)}`;

  return (
    <main className="flex min-h-dvh flex-col justify-center bg-vinil px-5 py-10">
      <div className="mx-auto w-full max-w-[440px]">
        <header className="mb-8">
          <Wordmark size="lg" />
        </header>

        <Surface as="section" padding="lg" className="space-y-6">
          {hasGroupInfo ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <Avatar
                  name={preview.inviterDisplayName ?? t('inviteMemberFallback')}
                  src={preview.inviterAvatarUrl}
                  color={preview.inviterAvatarColor}
                  size="md"
                  decorative
                />
                <p className="text-body text-encarte">
                  <strong className="font-semibold text-papel">
                    {preview.inviterDisplayName ?? t('inviteFriendFallback')}
                  </strong>{' '}
                  {t('inviteInvitedYouPrefix')}
                </p>
              </div>

              <div className="space-y-1">
                <h1 className="display-condensed text-headline text-papel">{preview.groupName}</h1>
                {preview.memberCount !== null ? (
                  <p className="text-caption tabular-nums text-encarte">
                    {formatMemberCount(preview.memberCount, locale)}
                  </p>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <h1 className="display-condensed text-headline text-papel">
                {getInviteStateLabel(preview.invalidReason, false, locale)}
              </h1>
              <p className="text-body text-encarte">
                {getInviteErrorDescription(preview.invalidReason ?? 'not_found', locale)}
              </p>
            </div>
          )}

          {preview.alreadyMember ? (
            <div className="space-y-4 border-t border-linha pt-5">
              <p className="text-body text-encarte">{t('inviteAlreadyMemberBody')}</p>
              <AcceptInviteButton token={decodedToken} label={t('inviteOpenGroupButton')} />
            </div>
          ) : !preview.isValid ? (
            <div className="space-y-4 border-t border-linha pt-5">
              {hasGroupInfo ? (
                <div className="space-y-1.5">
                  <p className="text-body font-semibold text-atrito">
                    {getInviteStateLabel(preview.invalidReason, false, locale)}
                  </p>
                  <p className="text-caption text-encarte">
                    {getInviteErrorDescription(preview.invalidReason ?? 'not_found', locale)}
                  </p>
                </div>
              ) : null}

              <Link
                href={isSignedIn ? '/grupos' : '/login'}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-control border border-linha bg-vinil px-4 py-2.5 text-body font-semibold text-papel transition-colors hover:bg-linha"
              >
                {isSignedIn ? t('inviteGoToGroups') : t('inviteGoToLogin')}
              </Link>
            </div>
          ) : isSignedIn ? (
            <div className="space-y-3 border-t border-linha pt-5">
              <AcceptInviteButton token={decodedToken} label={t('inviteJoinGroupButton')} />
              <p className="text-caption text-encarte">{t('inviteJoinHint')}</p>
            </div>
          ) : (
            <div className="space-y-3 border-t border-linha pt-5">
              <Link
                href={loginHref}
                className="inline-flex min-h-12 w-full items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold text-vinil transition-colors hover:bg-agulha/90 active:bg-agulha/80"
              >
                {t('inviteSignInToAccept')}
              </Link>
              <p className="text-caption text-encarte">{t('inviteNoAccountHint')}</p>
            </div>
          )}
        </Surface>

        <footer className="mt-6 text-center">
          <Link
            href={isSignedIn ? '/grupos' : '/privacidade'}
            className="inline-flex min-h-11 items-center px-2 text-caption text-encarte underline underline-offset-4 transition-colors hover:text-papel"
          >
            {isSignedIn ? t('inviteBackToGroups') : t('invitePrivacyLink')}
          </Link>
        </footer>
      </div>
    </main>
  );
}

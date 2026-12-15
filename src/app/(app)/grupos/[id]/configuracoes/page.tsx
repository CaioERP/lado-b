import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { isUuid } from '@/lib/data/albums';
import { getGroupRow, getGroupSettingsData } from '@/lib/data/groups';
import { canDeleteGroup, canManageGroup } from '@/lib/domain/group';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getTranslations } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';
import { DeleteGroupSection } from './delete-group-section';
import { GroupSettingsForm } from './group-settings-form';
import { InviteManager } from './invite-manager';
import { RoundsSettingsSection } from './rounds-settings-section';

export const dynamic = 'force-dynamic';

interface GroupSettingsPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: GroupSettingsPageProps): Promise<Metadata> {
  const [{ id }, session, t] = await Promise.all([
    params,
    getSessionIdentity(),
    getTranslations('groups'),
  ]);
  if (!isUuid(id) || !session) {
    return { title: t('metadataSettingsTitle') };
  }

  const group = await getGroupRow(session.supabase, id);
  if (!group) {
    return { title: t('metadataNotFound') };
  }

  return { title: t('metadataSettingsForGroup', { name: group.name }) };
}

export default async function GroupSettingsPage({ params }: GroupSettingsPageProps) {
  const [session, { id }, t] = await Promise.all([
    getSessionIdentity(),
    params,
    getTranslations('groups'),
  ]);
  if (!session) {
    redirect('/login');
  }

  const settingsData = await getGroupSettingsData(session.supabase, id, session.user.id);

  if (!settingsData) {
    notFound();
  }

  if (!canManageGroup(settingsData.viewerRole)) {
    redirect(`/grupos/${settingsData.group.id}`);
  }

  return (
    <TranslationsProvider namespaces={['groups']}>
      <div className="space-y-8">
        <header className="space-y-3">
          <Link
            href={`/grupos/${settingsData.group.id}`}
            className="inline-flex min-h-11 items-center text-caption text-encarte transition-colors hover:text-papel"
          >
            {t('backToGroup', { name: settingsData.group.name })}
          </Link>

          <div className="space-y-1">
            <h1 className="display-condensed text-headline text-papel">{t('settingsHeading')}</h1>
            <p className="text-body text-encarte">{settingsData.group.name}</p>
          </div>
        </header>

        <InviteManager
          groupId={settingsData.group.id}
          groupName={settingsData.group.name}
          initialInvites={settingsData.activeInvites}
        />

        <RoundsSettingsSection
          groupId={settingsData.group.id}
          groupName={settingsData.group.name}
          initialRoundsEnabled={settingsData.group.roundsEnabled}
          initialRoundDurationDays={settingsData.group.roundDurationDays}
          initialPickerTimeoutHours={settingsData.group.pickerTimeoutHours}
          hasOpenRound={settingsData.hasOpenRound}
          currentRoundNumber={settingsData.currentRoundNumber}
          rotationMembers={settingsData.rotationMembers}
        />

        <GroupSettingsForm
          groupId={settingsData.group.id}
          initialName={settingsData.group.name}
          initialRoundDurationDays={settingsData.group.roundDurationDays}
          initialPickerTimeoutHours={settingsData.group.pickerTimeoutHours}
        />

        {canDeleteGroup(settingsData.viewerRole) ? (
          <DeleteGroupSection groupId={settingsData.group.id} groupName={settingsData.group.name} />
        ) : null}
      </div>
    </TranslationsProvider>
  );
}

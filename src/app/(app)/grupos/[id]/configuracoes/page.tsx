import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { isUuid } from '@/lib/data/albums';
import { getGroupRow, getGroupSettingsData } from '@/lib/data/groups';
import { canDeleteGroup, canManageGroup } from '@/lib/domain/group';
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
  const [{ id }, session] = await Promise.all([params, getSessionIdentity()]);
  if (!isUuid(id) || !session) {
    return { title: 'Configurações do grupo' };
  }

  const group = await getGroupRow(session.supabase, id);
  if (!group) {
    return { title: 'Grupo não encontrado' };
  }

  return { title: `Configurações — ${group.name}` };
}

export default async function GroupSettingsPage({ params }: GroupSettingsPageProps) {
  const [session, { id }] = await Promise.all([getSessionIdentity(), params]);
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
    <div className="space-y-8">
      <header className="space-y-3">
        <Link
          href={`/grupos/${settingsData.group.id}`}
          className="inline-flex min-h-11 items-center text-caption text-encarte transition-colors hover:text-papel"
        >
          Voltar para {settingsData.group.name}
        </Link>

        <div className="space-y-1">
          <h1 className="display-condensed text-headline text-papel">Configurações</h1>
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
  );
}

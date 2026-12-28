import { beforeEach, describe, expect, it, vi } from 'vitest';

const revalidatePath = vi.fn();

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));

import {
  revalidateAfterAvatarChange,
  revalidateAfterDiscoveryChange,
  revalidateAfterFollowChange,
  revalidateAfterGroupAlbumAdded,
  revalidateAfterGroupMembershipChange,
  revalidateAfterGroupSettingsChange,
  revalidateAfterNotificationsRead,
  revalidateAfterProfileAppearanceChange,
  revalidateAfterQueueChange,
  revalidateAfterReviewChange,
  revalidateAfterReviewSocialChange,
  revalidateAfterRoundScheduleChange,
  revalidateAfterTopAlbumsSettingChange,
  revalidateAfterTopPinChange,
  revalidateAfterTrackRatingChange,
} from './revalidate';

describe('action revalidation helpers', () => {
  beforeEach(() => {
    revalidatePath.mockReset();
  });

  it('revalidateAfterReviewChange revalidates review paths with and without username', () => {
    revalidateAfterReviewChange({ albumId: 'a', username: 'nina' });
    expect(revalidatePath.mock.calls).toEqual([
      ['/'],
      ['/album/a'],
      ['/buscar'],
      ['/fila'],
      ['/grupos', 'layout'],
      ['/u/nina'],
    ]);

    revalidatePath.mockReset();
    revalidateAfterReviewChange({ albumId: 'a', username: null });
    expect(revalidatePath.mock.calls).toEqual([
      ['/'],
      ['/album/a'],
      ['/buscar'],
      ['/fila'],
      ['/grupos', 'layout'],
    ]);
  });

  it('revalidateAfterTrackRatingChange revalidates album and groups layout', () => {
    revalidateAfterTrackRatingChange('album-1');
    expect(revalidatePath.mock.calls).toEqual([['/album/album-1'], ['/grupos', 'layout']]);
  });

  it('revalidateAfterQueueChange revalidates all queue views', () => {
    revalidateAfterQueueChange('album-1');
    expect(revalidatePath.mock.calls).toEqual([
      ['/'],
      ['/buscar'],
      ['/fila'],
      ['/descobrir'],
      ['/em-alta'],
      ['/notificacoes'],
      ['/match/[username]', 'page'],
      ['/album/album-1'],
    ]);
  });

  it('revalidateAfterDiscoveryChange revalidates discover and home', () => {
    revalidateAfterDiscoveryChange();
    expect(revalidatePath.mock.calls).toEqual([['/descobrir'], ['/']]);
  });

  it('revalidateAfterGroupMembershipChange revalidates groups list and group page', () => {
    revalidateAfterGroupMembershipChange('g-1');
    expect(revalidatePath.mock.calls).toEqual([['/grupos'], ['/grupos/g-1']]);
  });

  it('revalidateAfterGroupSettingsChange revalidates groups list, group page and settings', () => {
    revalidateAfterGroupSettingsChange('g-1');
    expect(revalidatePath.mock.calls).toEqual([
      ['/grupos'],
      ['/grupos/g-1'],
      ['/grupos/g-1/configuracoes'],
    ]);
  });

  it('revalidateAfterGroupAlbumAdded revalidates group, album and search', () => {
    revalidateAfterGroupAlbumAdded('g-1', 'a-1');
    expect(revalidatePath.mock.calls).toEqual([
      ['/grupos'],
      ['/grupos/g-1'],
      ['/album/a-1'],
      ['/buscar'],
    ]);
  });

  it('revalidateAfterRoundScheduleChange revalidates group page and settings', () => {
    revalidateAfterRoundScheduleChange('g-1');
    expect(revalidatePath.mock.calls).toEqual([['/grupos/g-1'], ['/grupos/g-1/configuracoes']]);
  });

  it('revalidateAfterReviewSocialChange handles optional roundNumber and albumId', () => {
    revalidateAfterReviewSocialChange({ groupId: 'g-1', roundNumber: 3, albumId: 'a-1' });
    expect(revalidatePath.mock.calls).toEqual([
      ['/grupos/g-1'],
      ['/grupos/g-1/rodadas/3'],
      ['/album/a-1'],
      ['/notificacoes'],
    ]);

    revalidatePath.mockReset();
    revalidateAfterReviewSocialChange({ groupId: 'g-1' });
    expect(revalidatePath.mock.calls).toEqual([['/grupos/g-1'], ['/notificacoes']]);
  });

  it('revalidateAfterNotificationsRead revalidates root layout and notifications', () => {
    revalidateAfterNotificationsRead();
    expect(revalidatePath.mock.calls).toEqual([['/', 'layout'], ['/notificacoes']]);
  });

  it('revalidateAfterProfileAppearanceChange revalidates personalize and optional profile', () => {
    revalidateAfterProfileAppearanceChange('nina');
    expect(revalidatePath.mock.calls).toEqual([['/perfil/personalizar'], ['/u/nina']]);

    revalidatePath.mockReset();
    revalidateAfterProfileAppearanceChange(null);
    expect(revalidatePath.mock.calls).toEqual([['/perfil/personalizar']]);
  });

  it('revalidateAfterAvatarChange revalidates layout, edit profile and optional profile', () => {
    revalidateAfterAvatarChange('nina');
    expect(revalidatePath.mock.calls).toEqual([['/', 'layout'], ['/perfil/editar'], ['/u/nina']]);

    revalidatePath.mockReset();
    revalidateAfterAvatarChange(null);
    expect(revalidatePath.mock.calls).toEqual([['/', 'layout'], ['/perfil/editar']]);
  });

  it('revalidateAfterFollowChange revalidates target and optional viewer paths', () => {
    revalidateAfterFollowChange({ targetUsername: 'leo', viewerUsername: 'nina' });
    expect(revalidatePath.mock.calls).toEqual([
      ['/u/leo'],
      ['/u/leo/seguidores'],
      ['/buscar'],
      ['/em-alta'],
      ['/notificacoes'],
      ['/u/nina'],
      ['/u/nina/seguidores'],
      ['/u/nina/seguindo'],
    ]);

    revalidatePath.mockReset();
    revalidateAfterFollowChange({ targetUsername: 'leo', viewerUsername: null });
    expect(revalidatePath.mock.calls).toEqual([
      ['/u/leo'],
      ['/u/leo/seguidores'],
      ['/buscar'],
      ['/em-alta'],
      ['/notificacoes'],
    ]);
  });

  it('revalidateAfterTopAlbumsSettingChange revalidates edit profile and optional profile', () => {
    revalidateAfterTopAlbumsSettingChange('nina');
    expect(revalidatePath.mock.calls).toEqual([['/perfil/editar'], ['/u/nina']]);

    revalidatePath.mockReset();
    revalidateAfterTopAlbumsSettingChange(null);
    expect(revalidatePath.mock.calls).toEqual([['/perfil/editar']]);
  });

  it('revalidateAfterTopPinChange revalidates optional album and optional profile', () => {
    revalidateAfterTopPinChange({ albumId: 'a-1', username: 'nina' });
    expect(revalidatePath.mock.calls).toEqual([['/album/a-1'], ['/u/nina']]);

    revalidatePath.mockReset();
    revalidateAfterTopPinChange({ albumId: null, username: null });
    expect(revalidatePath.mock.calls).toEqual([]);
  });
});

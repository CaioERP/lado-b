import 'server-only';

import { revalidatePath } from 'next/cache';

/*
 * Event-named revalidation helpers (only path sets of 2+ paths shared by 2+ actions):
 * - revalidateAfterReviewChange
 * - revalidateAfterTrackRatingChange
 * - revalidateAfterQueueChange
 * - revalidateAfterDiscoveryChange
 * - revalidateAfterGroupMembershipChange
 * - revalidateAfterGroupSettingsChange
 * - revalidateAfterGroupAlbumAdded
 * - revalidateAfterRoundScheduleChange
 * - revalidateAfterReviewSocialChange
 * - revalidateAfterNotificationsRead
 * - revalidateAfterProfileAppearanceChange
 * - revalidateAfterAvatarChange
 * - revalidateAfterFollowChange
 * - revalidateAfterTopAlbumsSettingChange
 * - revalidateAfterTopPinChange
 */

/** Revalidates home, album, search, queue, groups layout, and optional user profile after a review change. */
export function revalidateAfterReviewChange(input: {
  albumId: string;
  username: string | null;
}): void {
  revalidatePath('/');
  revalidatePath(`/album/${input.albumId}`);
  revalidatePath('/buscar');
  revalidatePath('/fila');
  revalidatePath('/grupos', 'layout');
  if (input.username) {
    revalidatePath(`/u/${input.username}`);
  }
}

/** Revalidates album page and groups layout after a track rating save or removal. */
export function revalidateAfterTrackRatingChange(albumId: string): void {
  revalidatePath(`/album/${albumId}`);
  revalidatePath('/grupos', 'layout');
}

/** Revalidates all pages displaying listen queue state for an album. */
export function revalidateAfterQueueChange(albumId: string): void {
  revalidatePath('/');
  revalidatePath('/buscar');
  revalidatePath('/fila');
  revalidatePath('/descobrir');
  revalidatePath('/em-alta');
  revalidatePath('/notificacoes');
  revalidatePath('/match/[username]', 'page');
  revalidatePath(`/album/${albumId}`);
}

/** Revalidates discovery page and home after discovery feedback or snapshot refresh. */
export function revalidateAfterDiscoveryChange(): void {
  revalidatePath('/descobrir');
  revalidatePath('/');
}

/** Revalidates groups list and group page after membership changes. */
export function revalidateAfterGroupMembershipChange(groupId: string): void {
  revalidatePath('/grupos');
  revalidatePath(`/grupos/${groupId}`);
}

/** Revalidates groups list, group page, and group settings after settings or ownership changes. */
export function revalidateAfterGroupSettingsChange(groupId: string): void {
  revalidatePath('/grupos');
  revalidatePath(`/grupos/${groupId}`);
  revalidatePath(`/grupos/${groupId}/configuracoes`);
}

/** Revalidates groups list, group page, album, and search after adding an album to a group. */
export function revalidateAfterGroupAlbumAdded(groupId: string, albumId: string): void {
  revalidatePath('/grupos');
  revalidatePath(`/grupos/${groupId}`);
  revalidatePath(`/album/${albumId}`);
  revalidatePath('/buscar');
}

/** Revalidates group page and settings after starting or stopping rounds. */
export function revalidateAfterRoundScheduleChange(groupId: string): void {
  revalidatePath(`/grupos/${groupId}`);
  revalidatePath(`/grupos/${groupId}/configuracoes`);
}

/** Revalidates group, optional round/album, and notifications after reaction or comment changes. */
export function revalidateAfterReviewSocialChange(input: {
  groupId: string;
  albumId?: string;
  roundNumber?: number;
}): void {
  revalidatePath(`/grupos/${input.groupId}`);
  if (input.roundNumber !== undefined) {
    revalidatePath(`/grupos/${input.groupId}/rodadas/${input.roundNumber}`);
  }
  if (input.albumId) {
    revalidatePath(`/album/${input.albumId}`);
  }
  revalidatePath('/notificacoes');
}

/** Revalidates root layout badge and notifications list after marking notifications read. */
export function revalidateAfterNotificationsRead(): void {
  revalidatePath('/', 'layout');
  revalidatePath('/notificacoes');
}

/** Revalidates appearance editor and optional user profile after look or pinned review changes. */
export function revalidateAfterProfileAppearanceChange(username: string | null): void {
  revalidatePath('/perfil/personalizar');
  if (username) {
    revalidatePath(`/u/${username}`);
  }
}

/** Revalidates root layout, profile editor, and optional user profile after avatar changes. */
export function revalidateAfterAvatarChange(username: string | null): void {
  revalidatePath('/', 'layout');
  revalidatePath('/perfil/editar');
  if (username) {
    revalidatePath(`/u/${username}`);
  }
}

/** Revalidates target and optional viewer profile/follow pages after follow or unfollow. */
export function revalidateAfterFollowChange(input: {
  targetUsername: string;
  viewerUsername: string | null;
}): void {
  revalidatePath(`/u/${input.targetUsername}`);
  revalidatePath(`/u/${input.targetUsername}/seguidores`);
  revalidatePath('/buscar');
  revalidatePath('/em-alta');
  revalidatePath('/notificacoes');
  if (input.viewerUsername) {
    revalidatePath(`/u/${input.viewerUsername}`);
    revalidatePath(`/u/${input.viewerUsername}/seguidores`);
    revalidatePath(`/u/${input.viewerUsername}/seguindo`);
  }
}

/** Revalidates profile editor and optional user profile after Top Albums mode or size changes. */
export function revalidateAfterTopAlbumsSettingChange(username: string | null): void {
  revalidatePath('/perfil/editar');
  if (username) {
    revalidatePath(`/u/${username}`);
  }
}

/** Revalidates optional album and user profile after pinning or unpinning a top album/track. */
export function revalidateAfterTopPinChange(input: {
  albumId: string | null;
  username: string | null;
}): void {
  if (input.albumId) {
    revalidatePath(`/album/${input.albumId}`);
  }
  if (input.username) {
    revalidatePath(`/u/${input.username}`);
  }
}

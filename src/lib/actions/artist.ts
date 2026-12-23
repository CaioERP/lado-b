'use server';

import { addDeezerAlbumToQueueAction, type DeezerQueueActionResult } from '@/lib/actions/queue';

export type ArtistDeezerQueueActionResult = DeezerQueueActionResult;

/**
 * Imports a Deezer album on demand and adds it to the viewer's listen queue from an artist page.
 * Never attaches `recommended_by` since the pick comes from artist navigation, not a friend tag.
 */
export async function addArtistDeezerAlbumToQueueAction(
  deezerAlbumId: number,
): Promise<ArtistDeezerQueueActionResult> {
  return addDeezerAlbumToQueueAction(deezerAlbumId);
}

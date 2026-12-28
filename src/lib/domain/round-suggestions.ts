export const ROUND_SUGGESTIONS_VISIBLE = 5;
export const ROUND_SUGGESTIONS_MAX = 30;

export interface RoundSuggestion {
  albumId: string;
  deezerId: number;
  title: string;
  artist: string;
  year: number | null;
  coverUrl: string | null;
  viewerScore: number | null;
  suggestedBy: string | null;
}

export interface RoundIndicationCandidate extends RoundSuggestion {
  ratedCount: number;
  addedAt: string;
}

function compareAddedAtDesc(a: string, b: string): number {
  const aMs = Date.parse(a);
  const bMs = Date.parse(b);
  if (Number.isFinite(aMs) && Number.isFinite(bMs) && aMs !== bMs) {
    return bMs - aMs;
  }
  return b.localeCompare(a);
}

function toSuggestion(item: RoundSuggestion): RoundSuggestion {
  return {
    albumId: item.albumId,
    deezerId: item.deezerId,
    title: item.title,
    artist: item.artist,
    year: item.year,
    coverUrl: item.coverUrl,
    viewerScore: item.viewerScore,
    suggestedBy: item.suggestedBy,
  };
}

/**
 * Selects and orders round-pick suggestions from the viewer's queue and group indications,
 * excluding albums already used in any round of the group and keeping overlaps only in `queue`.
 */
export function buildRoundSuggestions(input: {
  queue: readonly RoundSuggestion[];
  indications: readonly RoundIndicationCandidate[];
  playedAlbumIds: ReadonlySet<string>;
}): { queue: RoundSuggestion[]; indications: RoundSuggestion[] } {
  const queue: RoundSuggestion[] = [];
  const queueAlbumIds = new Set<string>();

  for (const item of input.queue) {
    if (input.playedAlbumIds.has(item.albumId) || queueAlbumIds.has(item.albumId)) {
      continue;
    }
    queueAlbumIds.add(item.albumId);
    queue.push(toSuggestion(item));
    if (queue.length >= ROUND_SUGGESTIONS_MAX) {
      break;
    }
  }

  const indicationIds = new Set<string>();
  const filteredIndications: RoundIndicationCandidate[] = [];
  for (const item of input.indications) {
    if (
      input.playedAlbumIds.has(item.albumId) ||
      queueAlbumIds.has(item.albumId) ||
      indicationIds.has(item.albumId)
    ) {
      continue;
    }
    indicationIds.add(item.albumId);
    filteredIndications.push(item);
  }

  filteredIndications.sort((a, b) => {
    if (a.ratedCount !== b.ratedCount) {
      return a.ratedCount - b.ratedCount;
    }
    return compareAddedAtDesc(a.addedAt, b.addedAt);
  });

  const indications = filteredIndications
    .slice(0, ROUND_SUGGESTIONS_MAX)
    .map((item) => toSuggestion(item));

  return { queue, indications };
}

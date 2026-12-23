import type { DeezerArtistAlbum } from '@/lib/catalog/deezer-types';
import { matchReleaseGroupTitle } from '@/lib/catalog/musicbrainz-core.mjs';
import {
  classifyReleaseKind,
  inferAlbumKindFromTitle,
  normalizeDiscographyTitle,
  type ArtistAlbumKind,
  type ArtistCatalogRelease,
  type ArtistDiscographyItem,
} from './artist';

export interface CatalogAlbumMatch {
  matchedReleaseId: string | null;
  year: number | null;
  kind: ArtistAlbumKind;
}

export interface LocalArtistAlbumRecord {
  id: string;
  deezerId: number;
  title: string;
  coverUrl: string | null;
  originalYear: number | null;
  /** Stored Deezer year on `albums.year` — used ONLY to disambiguate homonyms, never displayed. */
  deezerYear: number | null;
  /** True only when RLS-visible reviews exist on this album. */
  hasVisibleReviews: boolean;
  viewerScore: number | null;
  inQueue: boolean;
}

/**
 * Matches a single album (title + Deezer year) against MusicBrainz release-groups cached
 * in `artist_catalogs.releases`. Never falls back to Deezer's year for display.
 */
export function matchAlbumToCatalogReleases(
  input: {
    title: string;
    deezerYear: number | null;
    localOriginalYear?: number | null;
  },
  releases: readonly ArtistCatalogRelease[] | null,
): CatalogAlbumMatch {
  const fallbackYear = input.localOriginalYear ?? null;

  if (!releases || releases.length === 0) {
    return {
      matchedReleaseId: null,
      year: fallbackYear,
      kind: inferAlbumKindFromTitle(input.title),
    };
  }

  const candidates = releases.filter(
    (release) => matchReleaseGroupTitle(input.title, release.title).matched,
  );

  if (candidates.length === 0) {
    return {
      matchedReleaseId: null,
      year: fallbackYear,
      kind: inferAlbumKindFromTitle(input.title),
    };
  }

  if (candidates.length === 1) {
    const only = candidates[0]!;
    return {
      matchedReleaseId: only.id,
      year: only.year ?? fallbackYear,
      kind: classifyReleaseKind(only),
    };
  }

  if (input.deezerYear !== null) {
    const byYear = candidates.filter((candidate) => candidate.year === input.deezerYear);
    if (byYear.length === 1) {
      const unique = byYear[0]!;
      return {
        matchedReleaseId: unique.id,
        year: unique.year ?? fallbackYear,
        kind: classifyReleaseKind(unique),
      };
    }
  }

  const kinds = new Set(candidates.map((candidate) => classifyReleaseKind(candidate)));
  const agreedKind =
    kinds.size === 1 ? kinds.values().next().value! : inferAlbumKindFromTitle(input.title);

  return {
    matchedReleaseId: null,
    year: null,
    kind: agreedKind,
  };
}

interface DeezerMatchedEntry {
  deezer: DeezerArtistAlbum;
  baseKey: string;
  match: CatalogAlbumMatch;
}

function isEvaluatedLocal(local: LocalArtistAlbumRecord): boolean {
  return local.hasVisibleReviews || local.viewerScore !== null;
}

function pickPreferredDeezerEntry(
  entries: readonly DeezerMatchedEntry[],
  localByDeezerId: ReadonlyMap<number, LocalArtistAlbumRecord>,
): DeezerMatchedEntry {
  let best = entries[0]!;

  for (let i = 1; i < entries.length; i += 1) {
    const candidate = entries[i]!;
    const bestLocal = localByDeezerId.get(best.deezer.id);
    const candLocal = localByDeezerId.get(candidate.deezer.id);

    const bestEval = bestLocal ? isEvaluatedLocal(bestLocal) : false;
    const candEval = candLocal ? isEvaluatedLocal(candLocal) : false;
    if (candEval !== bestEval) {
      if (candEval) {
        best = candidate;
      }
      continue;
    }

    const bestHasLocal = bestLocal !== undefined;
    const candHasLocal = candLocal !== undefined;
    if (candHasLocal !== bestHasLocal) {
      if (candHasLocal) {
        best = candidate;
      }
      continue;
    }

    const candYear = candidate.deezer.year;
    const bestYear = best.deezer.year;
    if (candYear !== null && bestYear === null) {
      best = candidate;
      continue;
    }
    if (candYear !== null && bestYear !== null && candYear < bestYear) {
      best = candidate;
      continue;
    }
    if (candYear === bestYear && candidate.deezer.fans > best.deezer.fans) {
      best = candidate;
    }
  }

  return best;
}

/**
 * Builds the full artist discography:
 * - Keeps Deezer releases with `recordType === 'album'`
 * - Matches each release to `artist_catalogs.releases` for original year & album kind
 * - Deduplicates editions with the same normalized title, EXCEPT homonyms whose Deezer years
 *   match different MusicBrainz release-groups (both stay)
 * - Redirects links to an evaluated local edition with the same title
 * - Appends local-only albums of this artist that Deezer does not list
 */
export function buildArtistCatalogDiscography(
  deezerAlbums: readonly DeezerArtistAlbum[],
  localAlbums: readonly LocalArtistAlbumRecord[],
  catalogReleases: readonly ArtistCatalogRelease[] | null,
): ArtistDiscographyItem[] {
  const localByDeezerId = new Map<number, LocalArtistAlbumRecord>();
  const reviewedLocalsByBaseTitle = new Map<string, LocalArtistAlbumRecord[]>();

  for (const local of localAlbums) {
    localByDeezerId.set(local.deezerId, local);
    const baseKey = normalizeDiscographyTitle(local.title);
    if (baseKey && isEvaluatedLocal(local)) {
      const list = reviewedLocalsByBaseTitle.get(baseKey) ?? [];
      list.push(local);
      reviewedLocalsByBaseTitle.set(baseKey, list);
    }
  }

  const byBaseKey = new Map<string, DeezerMatchedEntry[]>();

  for (const deezer of deezerAlbums) {
    if (deezer.recordType.trim().toLowerCase() !== 'album') {
      continue;
    }
    const baseKey = normalizeDiscographyTitle(deezer.title);
    if (!baseKey) {
      continue;
    }

    const directLocal = localByDeezerId.get(deezer.id);
    const match = matchAlbumToCatalogReleases(
      {
        title: deezer.title,
        deezerYear: deezer.year,
        localOriginalYear: directLocal?.originalYear ?? null,
      },
      catalogReleases,
    );

    const list = byBaseKey.get(baseKey) ?? [];
    list.push({ deezer, baseKey, match });
    byBaseKey.set(baseKey, list);
  }

  const consumedLocalIds = new Set<string>();
  const items: ArtistDiscographyItem[] = [];

  for (const [baseKey, bucket] of byBaseKey.entries()) {
    const groupsByRelease = new Map<string, DeezerMatchedEntry[]>();
    const unmatched: DeezerMatchedEntry[] = [];

    for (const entry of bucket) {
      if (entry.match.matchedReleaseId) {
        const list = groupsByRelease.get(entry.match.matchedReleaseId) ?? [];
        list.push(entry);
        groupsByRelease.set(entry.match.matchedReleaseId, list);
      } else {
        unmatched.push(entry);
      }
    }

    const groups: DeezerMatchedEntry[][] =
      groupsByRelease.size > 0 ? Array.from(groupsByRelease.values()) : [unmatched];

    // If there are both matched homonym groups and unmatched/reissue entries for the same base title,
    // fold unmatched entries into the matched group matching their local year or the first group so
    // an undated reissue doesn't duplicate a dated homonym.
    if (groupsByRelease.size > 0 && unmatched.length > 0) {
      for (const extra of unmatched) {
        const extraLocal = localByDeezerId.get(extra.deezer.id);
        const targetByYear =
          extraLocal?.originalYear != null
            ? groups.find((g) => g[0]?.match.year === extraLocal.originalYear)
            : undefined;
        (targetByYear ?? groups[0]!).push(extra);
      }
    }

    for (const group of groups) {
      const rep = pickPreferredDeezerEntry(group, localByDeezerId);
      const maxFans = group.reduce((max, item) => Math.max(max, item.deezer.fans), 0);

      let linkedLocal: LocalArtistAlbumRecord | null = null;
      for (const item of group) {
        const candidateLocal = localByDeezerId.get(item.deezer.id);
        if (candidateLocal && !consumedLocalIds.has(candidateLocal.id)) {
          if (
            !linkedLocal ||
            (isEvaluatedLocal(candidateLocal) && !isEvaluatedLocal(linkedLocal))
          ) {
            linkedLocal = candidateLocal;
          }
        }
      }

      if (!linkedLocal || !isEvaluatedLocal(linkedLocal)) {
        const reviewedMatches = (reviewedLocalsByBaseTitle.get(baseKey) ?? []).filter(
          (local) => !consumedLocalIds.has(local.id),
        );
        if (reviewedMatches.length > 0) {
          const fallbackMatch =
            groups.length === 1
              ? reviewedMatches[0]!
              : (reviewedMatches.find(
                  (local) =>
                    (rep.match.year !== null && local.originalYear === rep.match.year) ||
                    (rep.deezer.year !== null && local.deezerYear === rep.deezer.year),
                ) ?? null);

          if (fallbackMatch) {
            linkedLocal = fallbackMatch;
          }
        }
      }

      if (linkedLocal) {
        consumedLocalIds.add(linkedLocal.id);
      }

      items.push({
        deezerId: rep.deezer.id,
        localAlbumId: linkedLocal?.id ?? null,
        title: rep.deezer.title,
        coverUrl: rep.deezer.coverUrl ?? linkedLocal?.coverUrl ?? null,
        year: rep.match.year ?? linkedLocal?.originalYear ?? null,
        kind: rep.match.kind,
        fans: maxFans,
        viewerScore: linkedLocal?.viewerScore ?? null,
        inQueue: linkedLocal?.inQueue ?? false,
      });
    }
  }

  for (const local of localAlbums) {
    if (consumedLocalIds.has(local.id)) {
      continue;
    }

    const baseKey = normalizeDiscographyTitle(local.title);
    const hasDeezerBucket = Boolean(baseKey && byBaseKey.has(baseKey));
    if (hasDeezerBucket && !isEvaluatedLocal(local) && !local.inQueue) {
      continue;
    }

    const match = matchAlbumToCatalogReleases(
      {
        title: local.title,
        deezerYear: local.deezerYear,
        localOriginalYear: local.originalYear,
      },
      catalogReleases,
    );

    items.push({
      deezerId: local.deezerId,
      localAlbumId: local.id,
      title: local.title,
      coverUrl: local.coverUrl,
      year: match.year ?? local.originalYear ?? null,
      kind: match.kind,
      fans: 0,
      viewerScore: local.viewerScore,
      inQueue: local.inQueue,
    });
  }

  return items;
}

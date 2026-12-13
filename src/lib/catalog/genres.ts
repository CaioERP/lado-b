import { stripAccents } from '@/lib/domain/search';

export interface CuratedGenreDefinition {
  readonly slug: string;
  readonly name: string;
  readonly parentSlug: string;
  readonly parentName: string;
  readonly aliases: readonly string[];
}

/**
 * Curated fine-genre allowlist (~44 slugs) mapped to broad parent genres.
 * Used to filter noisy Last.fm album tags when LASTFM_API_KEY is configured.
 */
export const CURATED_GENRES: readonly CuratedGenreDefinition[] = [
  // Brazilian & Lusophone
  { slug: 'mpb', name: 'MPB', parentSlug: 'mpb-brasil', parentName: 'Música brasileira', aliases: ['mpb', 'musica popular brasileira'] },
  { slug: 'bossa-nova', name: 'Bossa nova', parentSlug: 'mpb-brasil', parentName: 'Música brasileira', aliases: ['bossa nova', 'bossanova'] },
  { slug: 'tropicalia', name: 'Tropicália', parentSlug: 'mpb-brasil', parentName: 'Música brasileira', aliases: ['tropicalia', 'tropicalismo'] },
  { slug: 'samba', name: 'Samba', parentSlug: 'mpb-brasil', parentName: 'Música brasileira', aliases: ['samba', 'samba rock', 'samba-rock'] },
  { slug: 'pagode', name: 'Pagode', parentSlug: 'mpb-brasil', parentName: 'Música brasileira', aliases: ['pagode'] },
  { slug: 'forro', name: 'Forró', parentSlug: 'mpb-brasil', parentName: 'Música brasileira', aliases: ['forro', 'baiao'] },
  { slug: 'choro', name: 'Choro', parentSlug: 'mpb-brasil', parentName: 'Música brasileira', aliases: ['choro', 'chorinho'] },
  { slug: 'funk-carioca', name: 'Funk carioca', parentSlug: 'mpb-brasil', parentName: 'Música brasileira', aliases: ['funk carioca', 'baile funk', 'brazilian funk', 'funk brasileiro'] },
  { slug: 'manguebeat', name: 'Manguebeat', parentSlug: 'mpb-brasil', parentName: 'Música brasileira', aliases: ['manguebeat', 'mangue beat'] },
  { slug: 'clube-da-esquina', name: 'Clube da Esquina', parentSlug: 'mpb-brasil', parentName: 'Música brasileira', aliases: ['clube da esquina'] },

  // Rock & Alternative
  { slug: 'indie-rock', name: 'Indie rock', parentSlug: 'rock', parentName: 'Rock', aliases: ['indie rock', 'indie'] },
  { slug: 'alternative-rock', name: 'Rock alternativo', parentSlug: 'rock', parentName: 'Rock', aliases: ['alternative rock', 'alt rock', 'alt-rock'] },
  { slug: 'shoegaze', name: 'Shoegaze', parentSlug: 'rock', parentName: 'Rock', aliases: ['shoegaze', 'shoegazing'] },
  { slug: 'post-punk', name: 'Pós-punk', parentSlug: 'rock', parentName: 'Rock', aliases: ['post-punk', 'post punk'] },
  { slug: 'psychedelic-rock', name: 'Rock psicodélico', parentSlug: 'rock', parentName: 'Rock', aliases: ['psychedelic rock', 'psych rock', 'psychedelic'] },
  { slug: 'progressive-rock', name: 'Rock progressivo', parentSlug: 'rock', parentName: 'Rock', aliases: ['progressive rock', 'prog rock', 'prog'] },
  { slug: 'punk-rock', name: 'Punk rock', parentSlug: 'rock', parentName: 'Rock', aliases: ['punk rock', 'punk'] },
  { slug: 'hardcore', name: 'Hardcore', parentSlug: 'rock', parentName: 'Rock', aliases: ['hardcore', 'hardcore punk'] },
  { slug: 'grunge', name: 'Grunge', parentSlug: 'rock', parentName: 'Rock', aliases: ['grunge'] },
  { slug: 'post-rock', name: 'Post-rock', parentSlug: 'rock', parentName: 'Rock', aliases: ['post-rock', 'post rock'] },
  { slug: 'garage-rock', name: 'Garage rock', parentSlug: 'rock', parentName: 'Rock', aliases: ['garage rock', 'garage'] },

  // Pop
  { slug: 'art-pop', name: 'Art pop', parentSlug: 'pop', parentName: 'Pop', aliases: ['art pop', 'art-pop'] },
  { slug: 'synth-pop', name: 'Synth-pop', parentSlug: 'pop', parentName: 'Pop', aliases: ['synth-pop', 'synthpop', 'synth pop'] },
  { slug: 'dream-pop', name: 'Dream pop', parentSlug: 'pop', parentName: 'Pop', aliases: ['dream pop', 'dreampop', 'dream-pop'] },
  { slug: 'hyperpop', name: 'Hyperpop', parentSlug: 'pop', parentName: 'Pop', aliases: ['hyperpop', 'hyper pop', 'pc music'] },
  { slug: 'indie-pop', name: 'Indie pop', parentSlug: 'pop', parentName: 'Pop', aliases: ['indie pop', 'chamber pop'] },
  { slug: 'electropop', name: 'Electropop', parentSlug: 'pop', parentName: 'Pop', aliases: ['electropop', 'electro-pop', 'dance-pop', 'dance pop'] },

  // Hip-Hop & Rap
  { slug: 'trap', name: 'Trap', parentSlug: 'hip-hop', parentName: 'Hip-Hop', aliases: ['trap', 'trap music'] },
  { slug: 'boom-bap', name: 'Boom bap', parentSlug: 'hip-hop', parentName: 'Hip-Hop', aliases: ['boom bap', 'boom-bap'] },
  { slug: 'conscious-hip-hop', name: 'Rap consciente', parentSlug: 'hip-hop', parentName: 'Hip-Hop', aliases: ['conscious hip hop', 'conscious hip-hop', 'conscious rap'] },
  { slug: 'experimental-hip-hop', name: 'Hip-hop experimental', parentSlug: 'hip-hop', parentName: 'Hip-Hop', aliases: ['experimental hip hop', 'experimental hip-hop', 'abstract hip hop', 'alternative hip hop'] },

  // R&B, Soul & Funk
  { slug: 'neo-soul', name: 'Neo-soul', parentSlug: 'r-b-soul', parentName: 'R&B / Soul', aliases: ['neo-soul', 'neo soul', 'neosoul'] },
  { slug: 'alternative-rnb', name: 'R&B alternativo', parentSlug: 'r-b-soul', parentName: 'R&B / Soul', aliases: ['alternative r&b', 'alternative rnb', 'alt r&b', 'pbr&b'] },
  { slug: 'soul', name: 'Soul', parentSlug: 'r-b-soul', parentName: 'R&B / Soul', aliases: ['soul', 'classic soul'] },
  { slug: 'funk', name: 'Funk', parentSlug: 'r-b-soul', parentName: 'R&B / Soul', aliases: ['funk', 'p-funk'] },

  // Electronic
  { slug: 'house', name: 'House', parentSlug: 'electronic', parentName: 'Eletrônica', aliases: ['house', 'deep house', 'french house', 'uk house'] },
  { slug: 'techno', name: 'Techno', parentSlug: 'electronic', parentName: 'Eletrônica', aliases: ['techno', 'minimal techno'] },
  { slug: 'ambient', name: 'Ambient', parentSlug: 'electronic', parentName: 'Eletrônica', aliases: ['ambient', 'dark ambient'] },
  { slug: 'idm', name: 'IDM', parentSlug: 'electronic', parentName: 'Eletrônica', aliases: ['idm', 'intelligent dance music'] },
  { slug: 'trip-hop', name: 'Trip-hop', parentSlug: 'electronic', parentName: 'Eletrônica', aliases: ['trip-hop', 'trip hop', 'triphop'] },
  { slug: 'drum-and-bass', name: 'Drum and bass', parentSlug: 'electronic', parentName: 'Eletrônica', aliases: ['drum and bass', 'drum & bass', 'dnb', 'jungle'] },
  { slug: 'uk-garage', name: 'UK garage', parentSlug: 'electronic', parentName: 'Eletrônica', aliases: ['uk garage', '2-step', 'ukg'] },

  // Jazz, Folk, Metal & Reggae
  { slug: 'modal-jazz', name: 'Modal jazz', parentSlug: 'jazz', parentName: 'Jazz', aliases: ['modal jazz', 'cool jazz', 'hard bop', 'bebop'] },
  { slug: 'jazz-fusion', name: 'Jazz fusion', parentSlug: 'jazz', parentName: 'Jazz', aliases: ['jazz fusion', 'fusion', 'nu jazz'] },
  { slug: 'folk', name: 'Folk', parentSlug: 'folk', parentName: 'Folk', aliases: ['folk', 'indie folk', 'singer-songwriter', 'singer songwriter'] },
  { slug: 'heavy-metal', name: 'Heavy metal', parentSlug: 'metal', parentName: 'Metal', aliases: ['heavy metal', 'thrash metal', 'doom metal', 'black metal', 'metal'] },
  { slug: 'dub-reggae', name: 'Reggae e dub', parentSlug: 'reggae', parentName: 'Reggae', aliases: ['reggae', 'dub', 'roots reggae'] },
];

function normalizeTagKey(raw: string): string {
  return stripAccents(raw)
    .toLowerCase()
    .replace(/[_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ALIAS_LOOKUP = new Map<string, CuratedGenreDefinition>();
for (const def of CURATED_GENRES) {
  ALIAS_LOOKUP.set(normalizeTagKey(def.slug), def);
  ALIAS_LOOKUP.set(normalizeTagKey(def.name), def);
  for (const alias of def.aliases) {
    ALIAS_LOOKUP.set(normalizeTagKey(alias), def);
  }
}

export function slugifyGenre(name: string): string {
  return stripAccents(name)
    .toLowerCase()
    .replace(/&/g, ' e ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export interface LastfmRawTag {
  name?: string;
  count?: number | string;
}

export interface CuratedGenreMatch {
  slug: string;
  name: string;
  parentSlug: string;
  parentName: string;
  weight: number;
}

/**
 * Filters raw Last.fm album tags against CURATED_GENRES, deduplicating by slug
 * and returning up to `maxTags` fine genres ordered by Last.fm tag count.
 */
export function filterCuratedLastfmTags(
  rawTags: readonly LastfmRawTag[],
  maxTags = 5,
): CuratedGenreMatch[] {
  const ranked = rawTags
    .map((tag) => ({
      name: typeof tag.name === 'string' ? tag.name : '',
      count: typeof tag.count === 'number' ? tag.count : Number(tag.count ?? 0),
    }))
    .filter((tag) => tag.name.trim().length > 0)
    .sort((a, b) => (Number.isFinite(b.count) ? b.count : 0) - (Number.isFinite(a.count) ? a.count : 0));

  const seen = new Set<string>();
  const matches: CuratedGenreMatch[] = [];

  for (const tag of ranked) {
    const key = normalizeTagKey(tag.name);
    const definition = ALIAS_LOOKUP.get(key);
    if (!definition || seen.has(definition.slug)) {
      continue;
    }

    seen.add(definition.slug);
    matches.push({
      slug: definition.slug,
      name: definition.name,
      parentSlug: definition.parentSlug,
      parentName: definition.parentName,
      weight: 1,
    });

    if (matches.length >= maxTags) {
      break;
    }
  }

  return matches;
}

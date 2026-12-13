import process from 'node:process';
import { createClient } from '@supabase/supabase-js';
import { getDevSeedPassword } from '../../src/lib/auth/dev-seed-password.mjs';
import { DEV_SEED_USERS } from '../../src/lib/auth/dev-seed-users.mjs';
import {
  extractDeezerError,
  mapDeezerAlbumBundle,
} from '../../src/lib/catalog/deezer-mapper.mjs';
import { loadLocalEnv, requireEnv } from './env.mjs';

loadLocalEnv();

const supabaseUrl = requireEnv('NEXT_PUBLIC_SUPABASE_URL');
const serviceRoleKey = requireEnv('SUPABASE_SERVICE_ROLE_KEY');
const password = getDevSeedPassword();

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

const DEEZER_API_BASE = 'https://api.deezer.com';

/**
 * Canonical M2 seed catalog: 15 real albums (7 Brazilian + 8 international) verified via Deezer API.
 */
const SEED_ALBUMS = [
  { key: 'clube-da-esquina', deezerId: 104485932, label: 'Clube Da Esquina — Milton Nascimento' },
  { key: 'acabou-chorare', deezerId: 800651951, label: 'Acabou Chorare — Novos Baianos' },
  { key: 'tropicalia', deezerId: 201080412, label: 'Tropicália Ou Panis Et Circensis — Caetano Veloso' },
  { key: 'construcao', deezerId: 223741, label: 'Construção — Chico Buarque' },
  { key: 'sobrevivendo', deezerId: 15151267, label: "Sobrevivendo no Inferno — Racionais MC's" },
  { key: 'tabua-de-esmeralda', deezerId: 432731, label: 'A Tabua De Esmeralda — Jorge Ben Jor' },
  { key: 'transa', deezerId: 99744, label: 'Transa — Caetano Veloso' },
  { key: 'blonde', deezerId: 344137457, label: 'Blonde — Frank Ocean' },
  { key: 'brat', deezerId: 597350882, label: 'BRAT — Charli xcx' },
  { key: 'in-rainbows', deezerId: 14880659, label: 'In Rainbows — Radiohead' },
  { key: 'kind-of-blue', deezerId: 1441464, label: 'Kind Of Blue — Miles Davis' },
  { key: 'tpab', deezerId: 9896728, label: 'To Pimp A Butterfly — Kendrick Lamar' },
  { key: 'discovery', deezerId: 302127, label: 'Discovery — Daft Punk' },
  { key: 'dummy', deezerId: 109301, label: 'Dummy — Portishead' },
  { key: 'rumours', deezerId: 6237061, label: 'Rumours — Fleetwood Mac' },
];

/**
 * Seed follows between @ladob.dev accounts.
 * Note: Nina intentionally does NOT follow Rafa initially so M1 e2e follow/unfollow starts clean.
 */
const SEED_FOLLOWS = [
  ['voce', 'nina'],
  ['voce', 'rafa'],
  ['voce', 'bia'],
  ['voce', 'leo'],
  ['nina', 'bia'],
  ['nina', 'leo'],
  ['nina', 'theo'],
  ['rafa', 'nina'],
  ['rafa', 'bia'],
  ['rafa', 'theo'],
  ['bia', 'nina'],
  ['bia', 'rafa'],
  ['bia', 'leo'],
  ['leo', 'rafa'],
  ['leo', 'theo'],
  ['theo', 'nina'],
  ['theo', 'bia'],
  ['theo', 'leo'],
];

/**
 * Varied reviews across the 6 seed users (agreements, strong disagreements, tags, bodies, fav track position).
 * `voce` starts with 2 reviews so the "avalie 3" onboarding progress is immediately visible.
 * `nina` leaves several seeded albums (e.g. Discovery, Rumours, Dummy, Transa) unreviewed for E2E tests.
 */
const SEED_REVIEWS = [
  // Você (2 reviews -> onboarding "2 de 3 discos avaliados")
  {
    username: 'voce',
    albumKey: 'clube-da-esquina',
    score: 9.5,
    favoriteTrackPosition: 1,
    tags: ['Clássico', 'Pra ouvir de fone'],
    body: 'Cada vez que volto nesse disco descubro uma camada nova de arranjo.',
  },
  {
    username: 'voce',
    albumKey: 'discovery',
    score: 8.5,
    favoriteTrackPosition: 1,
    tags: ['Viciante', 'Produção impecável'],
    body: 'Começa no talo e segura o ritmo do começo ao fim.',
  },

  // Nina (4 reviews)
  {
    username: 'nina',
    albumKey: 'blonde',
    score: 9.5,
    favoriteTrackPosition: 9,
    tags: ['Pra ouvir de fone', 'Letra forte'],
    body: 'Disco de madrugada. A virada no meio de Nights nunca perde a graça.',
  },
  {
    username: 'nina',
    albumKey: 'clube-da-esquina',
    score: 10.0,
    favoriteTrackPosition: 1,
    tags: ['Clássico', 'Melhor da carreira'],
    body: 'Impossível escolher um defeito. Patrimônio absoluto.',
  },
  {
    username: 'nina',
    albumKey: 'brat',
    score: 8.5,
    favoriteTrackPosition: 1,
    tags: ['Viciante', 'Produção impecável'],
    body: 'Caótico do jeito certo e cheio de refrão grudento.',
  },
  {
    username: 'nina',
    albumKey: 'in-rainbows',
    score: 9.0,
    favoriteTrackPosition: 4,
    tags: ['Pra ouvir de fone', 'Cresceu em mim'],
    body: 'Weird Fishes sozinha já vale o disco inteiro.',
  },

  // Rafa (8 reviews -> rich distribution + full Top 4)
  {
    username: 'rafa',
    albumKey: 'clube-da-esquina',
    score: 10.0,
    favoriteTrackPosition: 2,
    tags: ['Clássico', 'Melhor da carreira'],
    body: 'O maior disco brasileiro. Ponto final.',
  },
  {
    username: 'rafa',
    albumKey: 'acabou-chorare',
    score: 9.5,
    favoriteTrackPosition: 2,
    tags: ['Clássico', 'Viciante'],
    body: 'Alegria pura e guitarra afiada no mesmo pacote.',
  },
  {
    username: 'rafa',
    albumKey: 'in-rainbows',
    score: 9.5,
    favoriteTrackPosition: 1,
    tags: ['Produção impecável', 'Pra ouvir de fone'],
    body: 'Quente, direto e sem uma única faixa sobrando.',
  },
  {
    username: 'rafa',
    albumKey: 'tpab',
    score: 9.0,
    favoriteTrackPosition: 3,
    tags: ['Letra forte', 'Produção impecável'],
    body: 'Banda ao vivo monstruosa e texto denso em cada faixa.',
  },
  {
    username: 'rafa',
    albumKey: 'blonde',
    score: 8.5,
    favoriteTrackPosition: 3,
    tags: ['Cresceu em mim', 'Pra ouvir de fone'],
    body: 'Demorei pra entrar no clima, mas quando clicou virou favorito.',
  },
  {
    username: 'rafa',
    albumKey: 'discovery',
    score: 8.0,
    favoriteTrackPosition: 4,
    tags: ['Viciante'],
    body: 'Samples geniais, nostalgia na medida.',
  },
  {
    username: 'rafa',
    albumKey: 'rumours',
    score: 7.5,
    favoriteTrackPosition: 2,
    tags: ['Clássico'],
    body: 'Ótimo de ouvir inteiro, mesmo já sabendo cada refrão de cor.',
  },
  {
    username: 'rafa',
    albumKey: 'brat',
    score: 5.5,
    favoriteTrackPosition: 6,
    tags: ['Superestimado'],
    body: 'Tem boas ideias de pista, mas cansa rápido fora do rolê.',
  },

  // Bia (6 reviews)
  {
    username: 'bia',
    albumKey: 'brat',
    score: 9.5,
    favoriteTrackPosition: 6,
    tags: ['Viciante', 'Melhor da carreira'],
    body: 'Reinventou o pop de pista sem perder a vulnerabilidade nas letras.',
  },
  {
    username: 'bia',
    albumKey: 'discovery',
    score: 9.5,
    favoriteTrackPosition: 6,
    tags: ['Produção impecável', 'Viciante'],
    body: 'Digital Love e Something About Us são perfeitas.',
  },
  {
    username: 'bia',
    albumKey: 'blonde',
    score: 9.0,
    favoriteTrackPosition: 7,
    tags: ['Letra forte', 'Pra ouvir de fone'],
    body: 'Self Control ainda me desmonta toda vez.',
  },
  {
    username: 'bia',
    albumKey: 'acabou-chorare',
    score: 9.0,
    favoriteTrackPosition: 1,
    tags: ['Clássico', 'Viciante'],
    body: 'Energia solar do primeiro ao último acorde.',
  },
  {
    username: 'bia',
    albumKey: 'sobrevivendo',
    score: 8.5,
    favoriteTrackPosition: 3,
    tags: ['Letra forte', 'Clássico'],
    body: 'Um soco no estômago necessário até hoje.',
  },
  {
    username: 'bia',
    albumKey: 'kind-of-blue',
    score: 7.0,
    favoriteTrackPosition: 1,
    tags: ['Pra ouvir de fone'],
    body: 'Elegante demais pra dias chuvosos, mas não é o que mais escuto.',
  },

  // Léo (6 reviews -> contrarian takes)
  {
    username: 'leo',
    albumKey: 'sobrevivendo',
    score: 10.0,
    favoriteTrackPosition: 6,
    tags: ['Clássico', 'Letra forte', 'Melhor da carreira'],
    body: 'Diário de um Detento e Capítulo 4 Versículo 3 estão em outro patamar.',
  },
  {
    username: 'leo',
    albumKey: 'in-rainbows',
    score: 9.5,
    favoriteTrackPosition: 8,
    tags: ['Produção impecável'],
    body: 'O equilíbrio perfeito entre experimento e canção.',
  },
  {
    username: 'leo',
    albumKey: 'clube-da-esquina',
    score: 9.0,
    favoriteTrackPosition: 3,
    tags: ['Clássico'],
    body: 'Longuíssimo, mas quase tudo acerta em cheio.',
  },
  {
    username: 'leo',
    albumKey: 'blonde',
    score: 6.5,
    favoriteTrackPosition: 1,
    tags: ['Superestimado'],
    body: 'Tem momentos lindos, mas muito interlúdio que quebra o ritmo.',
  },
  {
    username: 'leo',
    albumKey: 'rumours',
    score: 6.0,
    favoriteTrackPosition: 7,
    tags: ['Superestimado'],
    body: 'Bem gravado, mas polido demais pro meu gosto.',
  },
  {
    username: 'leo',
    albumKey: 'brat',
    score: 4.0,
    favoriteTrackPosition: 3,
    tags: ['Superestimado'],
    body: 'Barulhento demais e repetitivo. Não entendi o hype.',
  },

  // Theo (6 reviews -> jazz, MPB psicodélica, trip-hop)
  {
    username: 'theo',
    albumKey: 'kind-of-blue',
    score: 10.0,
    favoriteTrackPosition: 1,
    tags: ['Clássico', 'Pra ouvir de fone'],
    body: 'Espaço entre as notas. Nenhum disco de jazz envelheceu melhor.',
  },
  {
    username: 'theo',
    albumKey: 'transa',
    score: 9.5,
    favoriteTrackPosition: 1,
    tags: ['Clássico', 'Cresceu em mim'],
    body: 'Saudade do Brasil filtrada por Londres. Hipnótico.',
  },
  {
    username: 'theo',
    albumKey: 'tabua-de-esmeralda',
    score: 9.5,
    favoriteTrackPosition: 1,
    tags: ['Clássico', 'Viciante'],
    body: 'Violão percussivo de outro planeta.',
  },
  {
    username: 'theo',
    albumKey: 'tpab',
    score: 9.5,
    favoriteTrackPosition: 1,
    tags: ['Produção impecável', 'Letra forte'],
    body: 'Jazz, funk e hip-hop costurados com precisão cirúrgica.',
  },
  {
    username: 'theo',
    albumKey: 'dummy',
    score: 9.0,
    favoriteTrackPosition: 2,
    tags: ['Pra ouvir de fone', 'Produção impecável'],
    body: 'Atmosfera noturna insuperável.',
  },
  {
    username: 'theo',
    albumKey: 'construcao',
    score: 9.0,
    favoriteTrackPosition: 5,
    tags: ['Letra forte', 'Clássico'],
    body: 'A faixa-título é aula de composição e arranjo.',
  },
  {
    username: 'theo',
    albumKey: 'tropicalia',
    score: 8.5,
    favoriteTrackPosition: 2,
    tags: ['Clássico'],
    body: 'Manifesto musical que ainda soa ousado.',
  },
];

const SEED_TOP_ALBUMS = {
  nina: ['clube-da-esquina', 'blonde', 'in-rainbows'],
  rafa: ['clube-da-esquina', 'acabou-chorare', 'in-rainbows', 'tpab'],
  bia: ['brat', 'discovery', 'blonde', 'acabou-chorare'],
  leo: ['sobrevivendo', 'in-rainbows', 'clube-da-esquina'],
  theo: ['kind-of-blue', 'transa', 'tabua-de-esmeralda', 'dummy'],
};

const SEED_QUEUE = {
  voce: [
    { albumKey: 'blonde', recommendedBy: 'nina' },
    { albumKey: 'transa', recommendedBy: 'theo' },
  ],
  nina: [
    { albumKey: 'dummy', recommendedBy: 'theo' },
    { albumKey: 'construcao', recommendedBy: null },
  ],
  rafa: [
    { albumKey: 'tabua-de-esmeralda', recommendedBy: 'theo' },
    { albumKey: 'sobrevivendo', recommendedBy: 'leo' },
  ],
  bia: [{ albumKey: 'tropicalia', recommendedBy: null }],
  leo: [{ albumKey: 'dummy', recommendedBy: 'theo' }],
  theo: [{ albumKey: 'acabou-chorare', recommendedBy: 'rafa' }],
};

async function listAllUsers() {
  const usersByEmail = new Map();
  let page = 1;
  const perPage = 200;

  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage });
    if (error) {
      throw new Error(`Failed to list users: ${error.message}`);
    }

    for (const user of data.users) {
      if (user.email) {
        usersByEmail.set(user.email.toLowerCase(), user);
      }
    }

    if (data.users.length < perPage) {
      break;
    }
    page += 1;
  }

  return usersByEmail;
}

async function fetchDeezerJson(path) {
  const response = await fetch(`${DEEZER_API_BASE}${path}`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    throw new Error(`Deezer HTTP ${response.status} for ${path}`);
  }

  const payload = await response.json();
  const apiError = extractDeezerError(payload);
  if (apiError) {
    throw new Error(`Deezer API error (${apiError.code}): ${apiError.message}`);
  }

  return payload;
}

async function ensureSeedAlbum(entry) {
  const { data: existingAlbum } = await supabase
    .from('albums')
    .select('id, track_count')
    .eq('deezer_id', entry.deezerId)
    .maybeSingle();

  if (existingAlbum) {
    const { data: existingTracks } = await supabase
      .from('tracks')
      .select('id, disc_number, position')
      .eq('album_id', existingAlbum.id)
      .order('disc_number', { ascending: true })
      .order('position', { ascending: true });

    if ((existingTracks?.length ?? 0) > 0 || existingAlbum.track_count === 0) {
      return {
        albumId: existingAlbum.id,
        tracks: existingTracks ?? [],
        imported: false,
      };
    }
  }

  const [albumPayload, tracksPayload] = await Promise.all([
    fetchDeezerJson(`/album/${entry.deezerId}`),
    fetchDeezerJson(`/album/${entry.deezerId}/tracks?limit=500`),
  ]);

  const bundle = mapDeezerAlbumBundle(albumPayload, tracksPayload);
  if (!bundle) {
    throw new Error(`Could not map Deezer album ${entry.deezerId} (${entry.label})`);
  }

  const { data: upsertedAlbum, error: albumError } = await supabase
    .from('albums')
    .upsert(
      {
        deezer_id: bundle.deezerId,
        title: bundle.title,
        artist: bundle.artist,
        year: bundle.year,
        cover_url: bundle.coverUrl,
        track_count: bundle.trackCount,
        deezer_url: bundle.deezerUrl,
      },
      { onConflict: 'deezer_id' },
    )
    .select('id')
    .single();

  if (albumError || !upsertedAlbum) {
    throw new Error(`Failed to upsert album ${entry.deezerId}: ${albumError?.message ?? 'unknown'}`);
  }

  const albumId = upsertedAlbum.id;

  if (bundle.tracks.length > 0) {
    const { error: tracksError } = await supabase.from('tracks').upsert(
      bundle.tracks.map((track) => ({
        album_id: albumId,
        disc_number: track.discNumber,
        position: track.position,
        title: track.title,
        duration_s: track.durationS,
      })),
      { onConflict: 'album_id,disc_number,position' },
    );

    if (tracksError) {
      throw new Error(`Failed to upsert tracks for ${entry.deezerId}: ${tracksError.message}`);
    }
  }

  if (bundle.genres.length > 0) {
    const { data: upsertedGenres, error: genresError } = await supabase
      .from('genres')
      .upsert(
        bundle.genres.map((g) => ({ slug: g.slug, name: g.name, source: 'deezer' })),
        { onConflict: 'slug' },
      )
      .select('id, slug');

    if (genresError) {
      throw new Error(`Failed to upsert genres for ${entry.deezerId}: ${genresError.message}`);
    }

    const albumGenreRows = (upsertedGenres ?? []).map((g) => ({
      album_id: albumId,
      genre_id: g.id,
      weight: 0.5,
    }));

    if (albumGenreRows.length > 0) {
      await supabase.from('album_genres').upsert(albumGenreRows, {
        onConflict: 'album_id,genre_id',
      });
    }
  }

  const { data: savedTracks } = await supabase
    .from('tracks')
    .select('id, disc_number, position')
    .eq('album_id', albumId)
    .order('disc_number', { ascending: true })
    .order('position', { ascending: true });

  return {
    albumId,
    tracks: savedTracks ?? [],
    imported: true,
  };
}

// 1. Seed users & profiles
const existingByEmail = await listAllUsers();
const userIdByUsername = new Map();

let createdUsers = 0;
let skippedUsers = 0;

for (const seedUser of DEV_SEED_USERS) {
  const email = seedUser.email.toLowerCase();
  const existing = existingByEmail.get(email);
  let userId;

  if (existing) {
    userId = existing.id;
    skippedUsers += 1;
    console.log(`Skipped existing user ${email} (@${seedUser.username})`);
  } else {
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: seedUser.displayName,
        avatar_color: seedUser.avatarColor,
      },
    });

    if (error || !data.user) {
      console.error(`Failed to create user ${email}: ${error?.message ?? 'unknown error'}`);
      process.exit(1);
    }

    userId = data.user.id;
    createdUsers += 1;
    console.log(`Created user ${email} (@${seedUser.username})`);
  }

  userIdByUsername.set(seedUser.username, userId);

  const { error: profileError } = await supabase
    .from('profiles')
    .update({
      username: seedUser.username,
      display_name: seedUser.displayName,
      avatar_color: seedUser.avatarColor,
    })
    .eq('id', userId);

  if (profileError) {
    console.error(`Failed to update profile for ${email}: ${profileError.message}`);
    process.exit(1);
  }
}

// 2. Seed catalog albums from Deezer (with light pacing to respect rate limits)
const albumByKey = new Map();
let importedAlbums = 0;
let existingAlbumsCount = 0;

for (const entry of SEED_ALBUMS) {
  const result = await ensureSeedAlbum(entry);
  albumByKey.set(entry.key, result);
  if (result.imported) {
    importedAlbums += 1;
    console.log(`Imported album ${entry.label} (deezer_id=${entry.deezerId})`);
    await new Promise((resolve) => setTimeout(resolve, 180));
  } else {
    existingAlbumsCount += 1;
  }
}

// 3. Seed follows between seed users
const followRows = [];
for (const [followerUsername, followeeUsername] of SEED_FOLLOWS) {
  const followerId = userIdByUsername.get(followerUsername);
  const followeeId = userIdByUsername.get(followeeUsername);
  if (followerId && followeeId) {
    followRows.push({ follower_id: followerId, followee_id: followeeId });
  }
}

if (followRows.length > 0) {
  const { error: followError } = await supabase
    .from('follows')
    .upsert(followRows, { onConflict: 'follower_id,followee_id', ignoreDuplicates: true });

  if (followError) {
    console.error(`Failed to seed follows: ${followError.message}`);
    process.exit(1);
  }
}

// 4. Seed reviews & review tags for seed users (only touching @ladob.dev rows)
let syncedReviews = 0;

for (const rev of SEED_REVIEWS) {
  const userId = userIdByUsername.get(rev.username);
  const albumEntry = albumByKey.get(rev.albumKey);
  if (!userId || !albumEntry) {
    continue;
  }

  const favoriteTrack =
    rev.favoriteTrackPosition !== undefined
      ? albumEntry.tracks.find(
          (t) => t.disc_number === 1 && t.position === rev.favoriteTrackPosition,
        ) ?? albumEntry.tracks[0] ?? null
      : null;

  const { data: upsertedReview, error: reviewError } = await supabase
    .from('reviews')
    .upsert(
      {
        user_id: userId,
        album_id: albumEntry.albumId,
        score: rev.score,
        body: rev.body ?? null,
        favorite_track_id: favoriteTrack?.id ?? null,
      },
      { onConflict: 'user_id,album_id' },
    )
    .select('id')
    .single();

  if (reviewError || !upsertedReview) {
    console.error(
      `Failed to seed review for @${rev.username} on ${rev.albumKey}: ${reviewError?.message ?? 'unknown'}`,
    );
    process.exit(1);
  }

  syncedReviews += 1;

  if (rev.tags && rev.tags.length > 0) {
    const { error: tagsError } = await supabase.from('review_tags').upsert(
      rev.tags.map((tag) => ({ review_id: upsertedReview.id, tag })),
      { onConflict: 'review_id,tag', ignoreDuplicates: true },
    );

    if (tagsError) {
      console.error(`Failed to seed review tags for @${rev.username}: ${tagsError.message}`);
      process.exit(1);
    }
  }
}

// 5. Seed Top 4 albums for seed users
let syncedTopAlbums = 0;

for (const [username, albumKeys] of Object.entries(SEED_TOP_ALBUMS)) {
  const userId = userIdByUsername.get(username);
  if (!userId) {
    continue;
  }

  // Clear and re-insert this seed user's Top 4 so position changes stay idempotent.
  await supabase.from('profile_top_albums').delete().eq('user_id', userId);

  const rows = [];
  for (let i = 0; i < Math.min(4, albumKeys.length); i += 1) {
    const albumEntry = albumByKey.get(albumKeys[i]);
    if (albumEntry) {
      rows.push({
        user_id: userId,
        position: i + 1,
        album_id: albumEntry.albumId,
      });
    }
  }

  if (rows.length > 0) {
    const { error: topError } = await supabase.from('profile_top_albums').insert(rows);
    if (topError) {
      console.error(`Failed to seed Top 4 for @${username}: ${topError.message}`);
      process.exit(1);
    }
    syncedTopAlbums += rows.length;
  }
}

// 6. Seed listen queue items for seed users
let syncedQueueItems = 0;

for (const [username, entries] of Object.entries(SEED_QUEUE)) {
  const userId = userIdByUsername.get(username);
  if (!userId) {
    continue;
  }

  const rows = [];
  for (const item of entries) {
    const albumEntry = albumByKey.get(item.albumKey);
    if (!albumEntry) {
      continue;
    }

    rows.push({
      user_id: userId,
      album_id: albumEntry.albumId,
      recommended_by: item.recommendedBy ? userIdByUsername.get(item.recommendedBy) ?? null : null,
    });
  }

  if (rows.length > 0) {
    const { error: queueError } = await supabase
      .from('listen_queue')
      .upsert(rows, { onConflict: 'user_id,album_id', ignoreDuplicates: true });

    if (queueError) {
      console.error(`Failed to seed listen queue for @${username}: ${queueError.message}`);
      process.exit(1);
    }
    syncedQueueItems += rows.length;
  }
}

console.log(
  `Seed complete: ${createdUsers} users created, ${skippedUsers} skipped; ${importedAlbums} albums imported (${existingAlbumsCount} already in catalog); ${followRows.length} follows, ${syncedReviews} reviews, ${syncedTopAlbums} Top 4 pins, ${syncedQueueItems} queue items synced.`,
);

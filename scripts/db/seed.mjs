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
 * Curated fine genres (weight 1.0) attached idempotently to each seed album so genre profiles
 * and S_genero reflect realistic musical taste alongside Deezer's broad genres (weight 0.5).
 */
const SEED_CURATED_GENRES = {
  'clube-da-esquina': [
    { slug: 'mpb', name: 'MPB' },
    { slug: 'clube-da-esquina', name: 'Clube da Esquina' },
  ],
  'acabou-chorare': [
    { slug: 'mpb', name: 'MPB' },
    { slug: 'samba', name: 'Samba' },
    { slug: 'psychedelic-rock', name: 'Rock psicodélico' },
  ],
  tropicalia: [
    { slug: 'tropicalia', name: 'Tropicália' },
    { slug: 'mpb', name: 'MPB' },
    { slug: 'psychedelic-rock', name: 'Rock psicodélico' },
  ],
  construcao: [
    { slug: 'mpb', name: 'MPB' },
    { slug: 'samba', name: 'Samba' },
  ],
  sobrevivendo: [
    { slug: 'conscious-hip-hop', name: 'Rap consciente' },
    { slug: 'boom-bap', name: 'Boom bap' },
  ],
  'tabua-de-esmeralda': [
    { slug: 'mpb', name: 'MPB' },
    { slug: 'samba', name: 'Samba' },
    { slug: 'funk', name: 'Funk' },
  ],
  transa: [
    { slug: 'mpb', name: 'MPB' },
    { slug: 'tropicalia', name: 'Tropicália' },
  ],
  blonde: [
    { slug: 'alternative-rnb', name: 'R&B alternativo' },
    { slug: 'neo-soul', name: 'Neo-soul' },
  ],
  brat: [
    { slug: 'hyperpop', name: 'Hyperpop' },
    { slug: 'electropop', name: 'Electropop' },
  ],
  'in-rainbows': [
    { slug: 'alternative-rock', name: 'Rock alternativo' },
    { slug: 'art-pop', name: 'Art pop' },
  ],
  'kind-of-blue': [{ slug: 'modal-jazz', name: 'Modal jazz' }],
  tpab: [
    { slug: 'conscious-hip-hop', name: 'Rap consciente' },
    { slug: 'jazz-fusion', name: 'Jazz fusion' },
  ],
  discovery: [
    { slug: 'house', name: 'House' },
    { slug: 'electropop', name: 'Electropop' },
  ],
  dummy: [{ slug: 'trip-hop', name: 'Trip-hop' }],
  rumours: [
    { slug: 'folk', name: 'Folk' },
    { slug: 'alternative-rock', name: 'Rock alternativo' },
  ],
};

/**
 * Seed follows between @ladob.dev accounts.
 * Note: Nina intentionally does NOT follow Rafa initially so M1 e2e follow/unfollow starts clean.
 */
const SEED_FOLLOWS = [
  ['voce', 'nina'],
  ['voce', 'rafa'],
  ['voce', 'bia'],
  ['voce', 'leo'],
  ['nina', 'voce'],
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
 * Varied reviews across the 6 seed users so every pair in "Domingo de Disco" shares >= 5
 * reviewed albums with a realistic spread of matches (Nina–Rafa very high, Bia–Léo low).
 * `nina` leaves Discovery, Rumours, Dummy, and Transa unreviewed for E2E tests.
 */
const SEED_REVIEWS = [
  // Você (6 reviews — shares >= 5 albums with every member of Domingo de Disco)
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
  {
    username: 'voce',
    albumKey: 'in-rainbows',
    score: 9.0,
    favoriteTrackPosition: 4,
    tags: ['Produção impecável', 'Pra ouvir de fone'],
    body: 'Disco enxuto, quente e impossível de pular faixa.',
  },
  {
    username: 'voce',
    albumKey: 'blonde',
    score: 8.5,
    favoriteTrackPosition: 9,
    tags: ['Pra ouvir de fone', 'Cresceu em mim'],
    body: 'Cada audição de madrugada abre um detalhe diferente.',
  },
  {
    username: 'voce',
    albumKey: 'sobrevivendo',
    score: 8.5,
    favoriteTrackPosition: 6,
    tags: ['Clássico', 'Letra forte'],
    body: 'Peso histórico e narrativa que não envelhecem.',
  },
  {
    username: 'voce',
    albumKey: 'brat',
    score: 7.0,
    favoriteTrackPosition: 1,
    tags: ['Viciante'],
    body: 'Funciona muito bem no volume alto, mesmo quando exagera na distorção.',
  },

  // Nina (8 reviews — leaves Discovery, Rumours, Dummy, Transa unreviewed for E2E)
  {
    username: 'nina',
    albumKey: 'blonde',
    score: 9.0,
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
    score: 7.5,
    favoriteTrackPosition: 1,
    tags: ['Viciante', 'Produção impecável'],
    body: 'Caótico do jeito certo e cheio de refrão grudento.',
  },
  {
    username: 'nina',
    albumKey: 'in-rainbows',
    score: 9.5,
    favoriteTrackPosition: 4,
    tags: ['Pra ouvir de fone', 'Cresceu em mim'],
    body: 'Weird Fishes sozinha já vale o disco inteiro.',
  },
  {
    username: 'nina',
    albumKey: 'acabou-chorare',
    score: 9.5,
    favoriteTrackPosition: 2,
    tags: ['Clássico', 'Viciante'],
    body: 'Sol em forma de disco. Guitarra e samba num casamento irrepetível.',
  },
  {
    username: 'nina',
    albumKey: 'tpab',
    score: 9.0,
    favoriteTrackPosition: 3,
    tags: ['Letra forte', 'Produção impecável'],
    body: 'Arranjos de jazz e discurso afiado do início ao fim.',
  },
  {
    username: 'nina',
    albumKey: 'sobrevivendo',
    score: 9.0,
    favoriteTrackPosition: 6,
    tags: ['Clássico', 'Letra forte'],
    body: 'Crônica urbana impecável, cada batida pesa.',
  },
  {
    username: 'nina',
    albumKey: 'kind-of-blue',
    score: 8.5,
    favoriteTrackPosition: 1,
    tags: ['Clássico', 'Pra ouvir de fone'],
    body: 'Clima noturno perfeito, parece simples até você prestar atenção.',
  },

  // Rafa (10 reviews — very high match with Nina, rich distribution + full Top 4)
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
    score: 9.0,
    favoriteTrackPosition: 3,
    tags: ['Cresceu em mim', 'Pra ouvir de fone'],
    body: 'Demorei pra entrar no clima, mas quando clicou virou favorito.',
  },
  {
    username: 'rafa',
    albumKey: 'sobrevivendo',
    score: 9.0,
    favoriteTrackPosition: 3,
    tags: ['Clássico', 'Letra forte'],
    body: 'Obrigatório pra entender o rap brasileiro.',
  },
  {
    username: 'rafa',
    albumKey: 'kind-of-blue',
    score: 8.5,
    favoriteTrackPosition: 1,
    tags: ['Clássico'],
    body: 'Referência eterna de jazz modal, nunca cansa.',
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

  // Bia (8 reviews — loves pop/electronic/R&B, low match with Léo)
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
    score: 9.5,
    favoriteTrackPosition: 7,
    tags: ['Letra forte', 'Pra ouvir de fone'],
    body: 'Self Control ainda me desmonta toda vez.',
  },
  {
    username: 'bia',
    albumKey: 'acabou-chorare',
    score: 8.5,
    favoriteTrackPosition: 1,
    tags: ['Clássico', 'Viciante'],
    body: 'Energia solar do primeiro ao último acorde.',
  },
  {
    username: 'bia',
    albumKey: 'sobrevivendo',
    score: 5.5,
    favoriteTrackPosition: 3,
    tags: ['Letra forte'],
    body: 'Respeito a importância, mas quase nunca volto pra ouvir inteiro.',
  },
  {
    username: 'bia',
    albumKey: 'clube-da-esquina',
    score: 5.5,
    favoriteTrackPosition: 1,
    tags: ['Superestimado'],
    body: 'Lindo em trechos, mas longo demais pro meu ritmo.',
  },
  {
    username: 'bia',
    albumKey: 'in-rainbows',
    score: 5.0,
    favoriteTrackPosition: 4,
    tags: ['Superestimado'],
    body: 'Bem produzido, só não bate comigo como bate com o resto do grupo.',
  },
  {
    username: 'bia',
    albumKey: 'kind-of-blue',
    score: 4.5,
    favoriteTrackPosition: 1,
    tags: ['Pra ouvir de fone'],
    body: 'Elegante demais pra dias chuvosos, mas me dá sono rápido.',
  },

  // Léo (8 reviews — contrarian: loves rap/rock/classic/jazz, clashes sharply with Bia)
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
    score: 9.5,
    favoriteTrackPosition: 3,
    tags: ['Clássico'],
    body: 'Longuíssimo, mas quase tudo acerta em cheio.',
  },
  {
    username: 'leo',
    albumKey: 'kind-of-blue',
    score: 9.0,
    favoriteTrackPosition: 1,
    tags: ['Clássico', 'Pra ouvir de fone'],
    body: 'Cada solo respira no tempo certo.',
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
    albumKey: 'blonde',
    score: 5.0,
    favoriteTrackPosition: 1,
    tags: ['Superestimado'],
    body: 'Tem momentos lindos, mas muito interlúdio que quebra o ritmo.',
  },
  {
    username: 'leo',
    albumKey: 'discovery',
    score: 4.5,
    favoriteTrackPosition: 4,
    tags: ['Superestimado'],
    body: 'Repetitivo demais fora da pista.',
  },
  {
    username: 'leo',
    albumKey: 'brat',
    score: 3.5,
    favoriteTrackPosition: 3,
    tags: ['Superestimado'],
    body: 'Barulhento demais e repetitivo. Não entendi o hype.',
  },

  // Theo (11 reviews — jazz, MPB psicodélica, trip-hop + Domingo de Disco overlap)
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
    albumKey: 'clube-da-esquina',
    score: 9.5,
    favoriteTrackPosition: 2,
    tags: ['Clássico', 'Pra ouvir de fone'],
    body: 'Harmonia que ninguém no mundo repetiu com essa naturalidade.',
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
    albumKey: 'in-rainbows',
    score: 9.0,
    favoriteTrackPosition: 4,
    tags: ['Produção impecável'],
    body: 'Texturas de guitarra e bateria impecáveis.',
  },
  {
    username: 'theo',
    albumKey: 'sobrevivendo',
    score: 8.5,
    favoriteTrackPosition: 6,
    tags: ['Clássico', 'Letra forte'],
    body: 'Produção minimalista que deixa cada verso cortar fundo.',
  },
  {
    username: 'theo',
    albumKey: 'tropicalia',
    score: 8.5,
    favoriteTrackPosition: 2,
    tags: ['Clássico'],
    body: 'Manifesto musical que ainda soa ousado.',
  },
  {
    username: 'theo',
    albumKey: 'blonde',
    score: 8.0,
    favoriteTrackPosition: 9,
    tags: ['Pra ouvir de fone'],
    body: 'Minimalismo corajoso, excelente de ouvir tarde da noite.',
  },
  {
    username: 'theo',
    albumKey: 'brat',
    score: 5.0,
    favoriteTrackPosition: 1,
    tags: ['Superestimado'],
    body: 'Energia boa, mas a estética saturada não conversa muito comigo.',
  },
  {
    username: 'theo',
    albumKey: 'acabou-chorare',
    score: 9.0,
    favoriteTrackPosition: 2,
    tags: ['Clássico', 'Viciante'],
    body: 'Samba-rock com energia solar, impossível ouvir parado.',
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
  theo: [{ albumKey: 'rumours', recommendedBy: 'rafa' }],
};

/**
 * Seed groups owned by @ladob.dev accounts.
 * "Domingo de Disco" has all 6 seed users and 8 albums (leaving Rumours, Dummy, etc. out for E2E).
 * "Clube do vinil" has 3 members (Rafa, Nina, Você) so Theo/Bia/Léo are non-members.
 */
const SEED_GROUPS = [
  {
    name: 'Domingo de Disco',
    ownerUsername: 'nina',
    roundsEnabled: true,
    roundDurationDays: 7,
    pickerTimeoutHours: 48,
    members: [
      { username: 'nina', role: 'owner', rotationOrder: 1 },
      { username: 'rafa', role: 'admin', rotationOrder: 2 },
      { username: 'voce', role: 'member', rotationOrder: 3 },
      { username: 'bia', role: 'member', rotationOrder: 4 },
      { username: 'leo', role: 'member', rotationOrder: 5 },
      { username: 'theo', role: 'member', rotationOrder: 6 },
    ],
    albums: [
      { albumKey: 'clube-da-esquina', addedBy: 'nina', note: 'Obrigatório pra abrir o grupo.' },
      { albumKey: 'blonde', addedBy: 'nina', note: 'Disco de madrugada, ouçam no fone.' },
      { albumKey: 'brat', addedBy: 'bia', note: 'Quero ver quem vai aguentar até o fim.' },
      { albumKey: 'in-rainbows', addedBy: 'rafa', note: null },
      { albumKey: 'acabou-chorare', addedBy: 'rafa', note: 'Pra ouvir domingo de manhã.' },
      { albumKey: 'discovery', addedBy: 'voce', note: null },
      { albumKey: 'sobrevivendo', addedBy: 'leo', note: 'Clássico absoluto.' },
      { albumKey: 'kind-of-blue', addedBy: 'theo', note: 'Menos é mais.' },
    ],
    // 4 past closed rounds + 1 current OPEN round 5 (rated by 4/6: Nina, Rafa, Bia, Theo;
    // unrated by Você and Léo; closes_at = now + 5 days at seed time).
    rounds: [
      {
        number: 1,
        albumKey: 'clube-da-esquina',
        pickerUsername: 'nina',
        pickerRotationOrder: 1,
        opensOffsetDays: -35,
        closesOffsetDays: -28,
      },
      {
        number: 2,
        albumKey: 'blonde',
        pickerUsername: 'rafa',
        pickerRotationOrder: 2,
        opensOffsetDays: -28,
        closesOffsetDays: -21,
      },
      {
        number: 3,
        albumKey: 'brat',
        pickerUsername: 'voce',
        pickerRotationOrder: 3,
        opensOffsetDays: -21,
        closesOffsetDays: -14,
      },
      {
        number: 4,
        albumKey: 'in-rainbows',
        pickerUsername: 'bia',
        pickerRotationOrder: 4,
        opensOffsetDays: -14,
        closesOffsetDays: -7,
      },
      {
        number: 5,
        albumKey: 'acabou-chorare',
        pickerUsername: 'leo',
        pickerRotationOrder: 5,
        opensOffsetDays: -2,
        closesOffsetDays: 5,
      },
    ],
  },
  {
    name: 'Clube do vinil',
    ownerUsername: 'rafa',
    roundsEnabled: false,
    roundDurationDays: 7,
    pickerTimeoutHours: 48,
    members: [
      { username: 'rafa', role: 'owner', rotationOrder: 1 },
      { username: 'nina', role: 'admin', rotationOrder: 2 },
      { username: 'voce', role: 'member', rotationOrder: 3 },
    ],
    albums: [
      { albumKey: 'transa', addedBy: 'rafa', note: 'Prensagem linda de ouvir inteira.' },
      { albumKey: 'tabua-de-esmeralda', addedBy: 'nina', note: null },
      { albumKey: 'tpab', addedBy: 'voce', note: 'Obra-prima moderna.' },
      { albumKey: 'blonde', addedBy: 'rafa', note: 'Edição dupla linda de ouvir do início ao fim.' },
    ],
    rounds: [],
  },
];

/**
 * M6 seed reactions scoped by group (closed rounds in Domingo de Disco + separate thread in Clube do vinil).
 */
const SEED_REACTIONS = [
  // Domingo de Disco (closed rounds 1, 2, 3)
  {
    groupName: 'Domingo de Disco',
    reviewAuthor: 'voce',
    albumKey: 'blonde',
    reactor: 'nina',
    kind: 'fogo',
  },
  {
    groupName: 'Domingo de Disco',
    reviewAuthor: 'voce',
    albumKey: 'blonde',
    reactor: 'rafa',
    kind: 'concordo',
  },
  {
    groupName: 'Domingo de Disco',
    reviewAuthor: 'rafa',
    albumKey: 'blonde',
    reactor: 'nina',
    kind: 'fogo',
  },
  {
    groupName: 'Domingo de Disco',
    reviewAuthor: 'rafa',
    albumKey: 'blonde',
    reactor: 'bia',
    kind: 'coracao',
  },
  {
    groupName: 'Domingo de Disco',
    reviewAuthor: 'leo',
    albumKey: 'brat',
    reactor: 'bia',
    kind: 'discordo',
  },
  {
    groupName: 'Domingo de Disco',
    reviewAuthor: 'leo',
    albumKey: 'brat',
    reactor: 'nina',
    kind: 'risada',
  },
  {
    groupName: 'Domingo de Disco',
    reviewAuthor: 'nina',
    albumKey: 'clube-da-esquina',
    reactor: 'rafa',
    kind: 'coracao',
  },
  {
    groupName: 'Domingo de Disco',
    reviewAuthor: 'nina',
    albumKey: 'clube-da-esquina',
    reactor: 'voce',
    kind: 'fogo',
  },
  // Clube do vinil (separate reactions on the SAME Blonde reviews to demo group scoping)
  {
    groupName: 'Clube do vinil',
    reviewAuthor: 'rafa',
    albumKey: 'blonde',
    reactor: 'voce',
    kind: 'concordo',
  },
  {
    groupName: 'Clube do vinil',
    reviewAuthor: 'voce',
    albumKey: 'blonde',
    reactor: 'nina',
    kind: 'coracao',
  },
];

/**
 * M6 seed comments scoped by group.
 * Rafa's Blonde review intentionally has two independent threads: one in Domingo de Disco
 * and a distinct one in Clube do vinil.
 */
const SEED_COMMENTS = [
  // Domingo de Disco
  {
    groupName: 'Domingo de Disco',
    reviewAuthor: 'rafa',
    albumKey: 'blonde',
    commenter: 'nina',
    body: 'No Domingo de Disco esse foi o disco que mais cresceu depois da segunda audição.',
  },
  {
    groupName: 'Domingo de Disco',
    reviewAuthor: 'rafa',
    albumKey: 'blonde',
    commenter: 'bia',
    body: 'Self Control e Nights fecham o disco num nível absurdo.',
  },
  {
    groupName: 'Domingo de Disco',
    reviewAuthor: 'voce',
    albumKey: 'blonde',
    commenter: 'rafa',
    body: 'Concordo demais, de madrugada esse disco abre outro universo.',
  },
  {
    groupName: 'Domingo de Disco',
    reviewAuthor: 'leo',
    albumKey: 'brat',
    commenter: 'bia',
    body: '3,5 em BRAT é crime no Domingo de Disco, Léo!',
  },
  {
    groupName: 'Domingo de Disco',
    reviewAuthor: 'leo',
    albumKey: 'brat',
    commenter: 'leo',
    body: 'Mantenho firme a nota, Bia. Prefiro Racionais.',
  },
  {
    groupName: 'Domingo de Disco',
    reviewAuthor: 'nina',
    albumKey: 'clube-da-esquina',
    commenter: 'rafa',
    body: 'Nota 10 indiscutível pra abrir as rodadas do grupo.',
  },
  // Clube do vinil (distinct thread on Rafa's exact same Blonde review)
  {
    groupName: 'Clube do vinil',
    reviewAuthor: 'rafa',
    albumKey: 'blonde',
    commenter: 'nina',
    body: 'Aqui no Clube do vinil essa prensagem merece audição inteira sem pausa.',
  },
  {
    groupName: 'Clube do vinil',
    reviewAuthor: 'rafa',
    albumKey: 'blonde',
    commenter: 'voce',
    body: 'Lado B no vinil fica ainda melhor.',
  },
];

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

// 2b. Seed curated fine genres (weight 1.0) for seeded albums (idempotent)
const curatedGenreDefs = new Map();
for (const genres of Object.values(SEED_CURATED_GENRES)) {
  for (const genre of genres) {
    curatedGenreDefs.set(genre.slug, genre);
  }
}

const { data: upsertedCuratedGenres, error: curatedGenresError } = await supabase
  .from('genres')
  .upsert(
    Array.from(curatedGenreDefs.values()).map((g) => ({
      slug: g.slug,
      name: g.name,
      source: 'curated',
    })),
    { onConflict: 'slug' },
  )
  .select('id, slug');

if (curatedGenresError) {
  console.error(`Failed to seed curated genres: ${curatedGenresError.message}`);
  process.exit(1);
}

const curatedGenreIdBySlug = new Map((upsertedCuratedGenres ?? []).map((g) => [g.slug, g.id]));
const curatedAlbumGenreRows = [];

for (const [albumKey, genres] of Object.entries(SEED_CURATED_GENRES)) {
  const albumEntry = albumByKey.get(albumKey);
  if (!albumEntry) {
    continue;
  }

  for (const genre of genres) {
    const genreId = curatedGenreIdBySlug.get(genre.slug);
    if (genreId) {
      curatedAlbumGenreRows.push({
        album_id: albumEntry.albumId,
        genre_id: genreId,
        weight: 1.0,
      });
    }
  }
}

if (curatedAlbumGenreRows.length > 0) {
  const { error: albumGenresError } = await supabase
    .from('album_genres')
    .upsert(curatedAlbumGenreRows, { onConflict: 'album_id,genre_id' });

  if (albumGenresError) {
    console.error(`Failed to seed curated album genres: ${albumGenresError.message}`);
    process.exit(1);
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
const seedNowMs = Date.now();
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

/**
 * Deterministic review timestamps anchored to seedNowMs so:
 * - Rounds 1-4 (closed) and Round 5 (open) have realistic post-opening response times for "Mais pontual"
 * - All 6 Domingo de Disco members qualify for current-season awards
 * - Retrospectives (semana, mes, ano, tudo) and previous-ISO-week weekly_retro have real data
 */
const ROUND_REVIEW_DELAY_HOURS = {
  'clube-da-esquina': { baseDays: -35, delays: { nina: 2, rafa: 6, voce: 14, theo: 18, bia: 28, leo: 40 } },
  blonde: { baseDays: -28, delays: { nina: 3, rafa: 8, voce: 16, theo: 20, bia: 24, leo: 48 } },
  brat: { baseDays: -21, delays: { nina: 1, rafa: 10, voce: 12, bia: 15, theo: 22, leo: 36 } },
  'in-rainbows': { baseDays: -14, delays: { nina: 2, rafa: 6, voce: 96, theo: 52, bia: 72, leo: 108 } },
  'acabou-chorare': { baseDays: -2, delays: { nina: 4, theo: 6, rafa: 8, bia: 12 } },
};

const OTHER_REVIEW_OFFSETS_HOURS = {
  discovery: { voce: -72, rafa: -96, bia: -70, leo: -43 },
  sobrevivendo: { voce: -24, nina: -72, rafa: -48, bia: -45, leo: -22, theo: -20 },
  'kind-of-blue': { nina: -216, rafa: -214, bia: -212, leo: -210, theo: -208 },
  tpab: { nina: -215, rafa: -211, theo: -180 },
  rumours: { rafa: -260, leo: -250 },
  transa: { theo: -300 },
  'tabua-de-esmeralda': { theo: -320 },
  dummy: { theo: -340 },
  construcao: { theo: -360 },
  tropicalia: { theo: -380 },
};

function computeSeedReviewCreatedAtIso(username, albumKey) {
  const roundEntry = ROUND_REVIEW_DELAY_HOURS[albumKey];
  if (roundEntry) {
    const delayHours = roundEntry.delays[username] ?? 24;
    return new Date(seedNowMs + roundEntry.baseDays * DAY_MS + delayHours * HOUR_MS).toISOString();
  }
  const otherEntry = OTHER_REVIEW_OFFSETS_HOURS[albumKey];
  const offsetHours = otherEntry?.[username] ?? -240;
  return new Date(seedNowMs + offsetHours * HOUR_MS).toISOString();
}

let syncedReviews = 0;
const reviewIdByUserAlbum = new Map();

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

  const reviewCreatedAt = computeSeedReviewCreatedAtIso(rev.username, rev.albumKey);

  const { data: upsertedReview, error: reviewError } = await supabase
    .from('reviews')
    .upsert(
      {
        user_id: userId,
        album_id: albumEntry.albumId,
        score: rev.score,
        body: rev.body ?? null,
        favorite_track_id: favoriteTrack?.id ?? null,
        created_at: reviewCreatedAt,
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

  reviewIdByUserAlbum.set(`${rev.username}:${rev.albumKey}`, upsertedReview.id);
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

// 7. Seed groups, members, group albums, and rounds (idempotent, only touching seed users' groups)
let syncedGroups = 0;
let syncedGroupMembers = 0;
let syncedGroupAlbums = 0;
let syncedRounds = 0;
const groupIdByName = new Map();
let domingoRound5 = null;

for (const groupDef of SEED_GROUPS) {
  const ownerId = userIdByUsername.get(groupDef.ownerUsername);
  if (!ownerId) {
    continue;
  }

  const { data: existingGroup, error: findGroupError } = await supabase
    .from('groups')
    .select('id')
    .eq('owner_id', ownerId)
    .eq('name', groupDef.name)
    .maybeSingle();

  if (findGroupError) {
    console.error(`Failed to query group "${groupDef.name}": ${findGroupError.message}`);
    process.exit(1);
  }

  let groupId = existingGroup?.id ?? null;

  if (!groupId) {
    const { data: createdGroup, error: createGroupError } = await supabase
      .from('groups')
      .insert({
        name: groupDef.name,
        owner_id: ownerId,
        rounds_enabled: Boolean(groupDef.roundsEnabled),
        round_duration_days: groupDef.roundDurationDays,
        picker_timeout_hours: groupDef.pickerTimeoutHours,
      })
      .select('id')
      .single();

    if (createGroupError || !createdGroup) {
      console.error(
        `Failed to create group "${groupDef.name}": ${createGroupError?.message ?? 'unknown'}`,
      );
      process.exit(1);
    }

    groupId = createdGroup.id;
  } else {
    const { error: updateGroupError } = await supabase
      .from('groups')
      .update({
        rounds_enabled: Boolean(groupDef.roundsEnabled),
      })
      .eq('id', groupId);

    if (updateGroupError) {
      console.error(
        `Failed to sync rounds_enabled for "${groupDef.name}": ${updateGroupError.message}`,
      );
      process.exit(1);
    }
  }

  groupIdByName.set(groupDef.name, groupId);
  syncedGroups += 1;

  // Insert owner first, then other members with staggered joined_at so oldest-member order is deterministic.
  const baseTimeMs = Date.UTC(2026, 11, 1, 12, 0, 0);
  for (let i = 0; i < groupDef.members.length; i += 1) {
    const member = groupDef.members[i];
    const memberUserId = userIdByUsername.get(member.username);
    if (!memberUserId) {
      continue;
    }

    const { data: existingMember } = await supabase
      .from('group_members')
      .select('user_id')
      .eq('group_id', groupId)
      .eq('user_id', memberUserId)
      .maybeSingle();

    if (!existingMember) {
      const { error: memberError } = await supabase.from('group_members').insert({
        group_id: groupId,
        user_id: memberUserId,
        role: member.role,
        rotation_order: member.rotationOrder,
        joined_at: new Date(baseTimeMs + i * 3_600_000).toISOString(),
      });

      if (memberError) {
        console.error(
          `Failed to seed member @${member.username} in "${groupDef.name}": ${memberError.message}`,
        );
        process.exit(1);
      }
    }

    syncedGroupMembers += 1;
  }

  const groupAlbumRows = [];
  for (let i = 0; i < groupDef.albums.length; i += 1) {
    const entry = groupDef.albums[i];
    const albumEntry = albumByKey.get(entry.albumKey);
    const addedById = userIdByUsername.get(entry.addedBy) ?? ownerId;
    if (!albumEntry) {
      continue;
    }

    groupAlbumRows.push({
      group_id: groupId,
      album_id: albumEntry.albumId,
      added_by: addedById,
      note: entry.note ?? null,
      added_at: new Date(baseTimeMs + (i + 1) * 86_400_000).toISOString(),
    });
  }

  if (groupAlbumRows.length > 0) {
    const { error: groupAlbumsError } = await supabase
      .from('group_albums')
      .upsert(groupAlbumRows, { onConflict: 'group_id,album_id', ignoreDuplicates: true });

    if (groupAlbumsError) {
      console.error(
        `Failed to seed group albums for "${groupDef.name}": ${groupAlbumsError.message}`,
      );
      process.exit(1);
    }

    syncedGroupAlbums += groupAlbumRows.length;
  }

  // Sync rounds for this seed group (idempotent; only touches this @ladob.dev seed group).
  const roundDefs = groupDef.rounds ?? [];
  if (roundDefs.length > 0) {
    const maxSeedRoundNumber = Math.max(...roundDefs.map((r) => r.number));

    // Remove any higher-numbered rounds that might have been auto-created after a prior seed expired.
    await supabase
      .from('rounds')
      .delete()
      .eq('group_id', groupId)
      .gt('number', maxSeedRoundNumber);

    for (const roundDef of roundDefs) {
      const albumEntry = albumByKey.get(roundDef.albumKey);
      const pickerId = userIdByUsername.get(roundDef.pickerUsername);
      if (!albumEntry || !pickerId) {
        continue;
      }

      const opensAtMs = seedNowMs + roundDef.opensOffsetDays * DAY_MS;
      const closesAtMs = seedNowMs + roundDef.closesOffsetDays * DAY_MS;
      const pickerDeadlineMs = opensAtMs + groupDef.pickerTimeoutHours * HOUR_MS;

      const roundPayload = {
        group_id: groupId,
        number: roundDef.number,
        album_id: albumEntry.albumId,
        picker_id: pickerId,
        picker_rotation_order: roundDef.pickerRotationOrder,
        picker_deadline: new Date(pickerDeadlineMs).toISOString(),
        opens_at: new Date(opensAtMs).toISOString(),
        closes_at: new Date(closesAtMs).toISOString(),
      };

      const { data: existingRound } = await supabase
        .from('rounds')
        .select('id')
        .eq('group_id', groupId)
        .eq('number', roundDef.number)
        .maybeSingle();

      const roundQuery = existingRound
        ? supabase
            .from('rounds')
            .update(roundPayload)
            .eq('id', existingRound.id)
            .select('id, number, album_id, picker_id')
            .single()
        : supabase
            .from('rounds')
            .insert(roundPayload)
            .select('id, number, album_id, picker_id')
            .single();

      const { data: upsertedRound, error: roundError } = await roundQuery;

      if (roundError) {
        console.error(
          `Failed to seed round ${roundDef.number} for "${groupDef.name}": ${roundError.message}`,
        );
        process.exit(1);
      }

      if (groupDef.name === 'Domingo de Disco' && roundDef.number === 5 && upsertedRound) {
        domingoRound5 = {
          id: upsertedRound.id,
          groupId,
          number: upsertedRound.number,
          albumId: upsertedRound.album_id,
          pickerId: upsertedRound.picker_id,
        };
      }

      syncedRounds += 1;
    }
  }
}

// 8. Seed M6 group-scoped reactions, comments, and demo notifications for `voce`
// Reactions and comments fire the real DB notification triggers automatically.
let syncedReactions = 0;
for (const rx of SEED_REACTIONS) {
  const groupId = groupIdByName.get(rx.groupName);
  const reviewId = reviewIdByUserAlbum.get(`${rx.reviewAuthor}:${rx.albumKey}`);
  const reactorId = userIdByUsername.get(rx.reactor);
  if (!groupId || !reviewId || !reactorId) {
    continue;
  }

  const { error: rxError } = await supabase.from('reactions').upsert(
    {
      review_id: reviewId,
      group_id: groupId,
      user_id: reactorId,
      kind: rx.kind,
    },
    { onConflict: 'review_id,group_id,user_id,kind', ignoreDuplicates: true },
  );

  if (rxError) {
    console.error(`Failed to seed reaction in "${rx.groupName}": ${rxError.message}`);
    process.exit(1);
  }
  syncedReactions += 1;
}

let syncedComments = 0;
for (const cm of SEED_COMMENTS) {
  const groupId = groupIdByName.get(cm.groupName);
  const reviewId = reviewIdByUserAlbum.get(`${cm.reviewAuthor}:${cm.albumKey}`);
  const commenterId = userIdByUsername.get(cm.commenter);
  if (!groupId || !reviewId || !commenterId) {
    continue;
  }

  const { data: existingComment, error: findCommentError } = await supabase
    .from('comments')
    .select('id')
    .eq('group_id', groupId)
    .eq('review_id', reviewId)
    .eq('user_id', commenterId)
    .eq('body', cm.body)
    .maybeSingle();

  if (findCommentError) {
    console.error(`Failed to query comment in "${cm.groupName}": ${findCommentError.message}`);
    process.exit(1);
  }

  if (!existingComment) {
    const { error: insertCommentError } = await supabase.from('comments').insert({
      group_id: groupId,
      review_id: reviewId,
      user_id: commenterId,
      body: cm.body,
    });

    if (insertCommentError) {
      console.error(`Failed to seed comment in "${cm.groupName}": ${insertCommentError.message}`);
      process.exit(1);
    }
  }
  syncedComments += 1;
}

// Ensure `voce` has a `round_opened` notification for open Round 5 if the round pre-dated M6 triggers.
const voceId = userIdByUsername.get('voce');
if (voceId && domingoRound5) {
  const { data: albumMeta } = await supabase
    .from('albums')
    .select('title, artist')
    .eq('id', domingoRound5.albumId)
    .maybeSingle();

  const { data: pickerMeta } = domingoRound5.pickerId
    ? await supabase
        .from('profiles')
        .select('display_name')
        .eq('id', domingoRound5.pickerId)
        .maybeSingle()
    : { data: null };

  if (albumMeta) {
    const { error: roundNotifError } = await supabase.from('notifications').upsert(
      {
        user_id: voceId,
        kind: 'round_opened',
        payload: {
          round_id: domingoRound5.id,
          round_number: domingoRound5.number,
          group_id: domingoRound5.groupId,
          group_name: 'Domingo de Disco',
          album_id: domingoRound5.albumId,
          album_title: albumMeta.title,
          album_artist: albumMeta.artist,
          picker_id: domingoRound5.pickerId,
          picker_display_name: pickerMeta?.display_name ?? null,
        },
        dedupe_key: `round:${domingoRound5.id}`,
      },
      { onConflict: 'user_id,kind,dedupe_key', ignoreDuplicates: true },
    );

    if (roundNotifError) {
      console.error(`Failed to seed round_opened notification for voce: ${roundNotifError.message}`);
      process.exit(1);
    }
  }
}

// 9. Generate M7 weekly_retro notifications by invoking the real scheduler function (idempotent).
const { data: weeklyRetroInserted, error: weeklyRetroError } = await supabase.rpc(
  'send_weekly_retro_notifications',
);

if (weeklyRetroError) {
  console.error(`Failed to run send_weekly_retro_notifications: ${weeklyRetroError.message}`);
  process.exit(1);
}

console.log(
  `Seed complete: ${createdUsers} users created, ${skippedUsers} skipped; ${importedAlbums} albums imported (${existingAlbumsCount} already in catalog); ${followRows.length} follows, ${syncedReviews} reviews, ${syncedTopAlbums} Top 4 pins, ${syncedQueueItems} queue items, ${syncedGroups} groups (${syncedGroupMembers} memberships, ${syncedGroupAlbums} group albums, ${syncedRounds} rounds), ${syncedReactions} reactions, ${syncedComments} comments synced; ${weeklyRetroInserted ?? 0} weekly_retro notifications generated.`,
);

# Arq F: view da página do disco — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A página do disco (`src/app/(app)/album/[id]/page.tsx`, 837 linhas) deixa de fazer papel de módulo de domínio e para de gravar no banco durante o render. Uma "view" pura e testável decide o que mostrar, e o JSX fica com uma linha de resenha só.

**Architecture:**

Duas funções puras em `src/lib/domain/album-view.ts`:
- `resolveAlbumComparison`: grupos comparáveis, grupo escolhido, comparação, rodada aberta e às cegas;
- `buildAlbumView`: tudo o que o JSX lê.

Um carregador fino em `src/lib/data/album-view.ts` (`server-only`, `cache()`) busca os dados, chama as duas funções e agenda os backfills de catálogo com `after()` do Next. O às cegas passa a usar a mesma regra da Rodada (`canSeeRoundScores` em `src/lib/domain/round-status.ts`).

As duas listas de resenhas (do grupo e "outras") são normalizadas num só formato e desenhadas por um componente `AlbumReviewRow`.

**Tech Stack:** Next.js 16 (App Router, Server Components, `after` de `next/server`), React `cache()`, Supabase, vitest.

**Spec:** `docs/superpowers/specs/2026-12-28-arquitetura-aprofundamentos.md`, onda 3, candidato 05 + parte de disco do 07. Texto do candidato no relatório de arquitetura:
- "A página faz o papel de módulo de domínio e ainda grava no banco durante o render. Ela deduz o 'às cegas' do que o RLS escondeu, enquanto a Rodada usa `canSeeScores`, e a linha de resenha está duplicada."
- "Uma view do disco reaproveita 01 e 03, os backfills saem do caminho do render e o JSX fica com uma linha de resenha só."

Depende de D (`round-status.ts`) e de A (`score-spread.ts`), os dois já no master.

## Global Constraints

- O comportamento visível **não muda**: mesmos textos, `data-testid`, ids (`review-<id>`, `album-group-comparison-heading`), classes CSS e ordem das seções em cada estado. A **única** exceção deliberada é a regra das cegas, descrita na Task 1.
- O render só lê. Nenhuma escrita no banco (`backfillAlbumDeezerArtistIds`, `update` em `tracks`) pode ser aguardada durante o render; as duas vão para callbacks de `after()`. Ler na Deezer o id do artista continua no render, porque é leitura e mantém o link do artista na primeira visita. Some o `Promise.race` de 400 ms.
- O RLS continua sendo a garantia das cegas; nenhum SQL muda. A view só decide a apresentação.
- `src/lib/domain/album-view.ts` não importa `server-only`, Supabase nem `next/*`. Pode importar **tipos** de `@/lib/data/*`.
- Next.js 16: leia `node_modules/next/dist/docs/app/api-reference/functions/after.md` antes de usar `after`. `after` é best-effort e roda mesmo com `notFound()`; envolva a chamada em `try/catch` como o código atual faz.
- pnpm, nunca npm ou yarn. Texto visível só via `src/lib/i18n`. Nenhuma chave nova é esperada; se surgir alguma, vai em pt-BR **e** en.
- Commits em pt-BR no formato `Área: descrição`.
- Pronto = `pnpm lint && pnpm typecheck && pnpm test` verdes, mais o e2e da Task 4 com `PLAYWRIGHT_PORT=3250`. Nunca ler `.env.prod.local` nem fazer deploy.

## Review Focus

1. **Grupo com Rodada aberta e viewer sem resenha, mas com notas de membros visíveis por outra via:** pela regra nova, a seção do grupo some e aparece o aviso de às cegas. As notas visíveis caem em "Outras resenhas", como já acontece hoje quando não há seção de grupo. Social do grupo não é buscado nesse caso. Testes nas Tasks 1 e 2.
2. **`?grupo=` de um grupo que não está entre os comparáveis:** cai no primeiro da lista ordenada (o que contém o disco vem antes; depois, nome por `localeCompare` com `intlLocale(locale)`). Teste na Task 1.
3. **`?faixa=` com uuid de outra faixa ou com dica de busca sem correspondência:** `highlightTrackId` é null e nenhum backfill é agendado. Com correspondência e `deezer_id` nulo, é agendado exatamente um backfill `{ trackId, deezerTrackId }`. Testes nas Tasks 1 e 2.
4. **Disco sem `deezer_artist_id` e com `deezer_id <= 0`, ou Deezer fora do ar:** o artista aparece como texto, sem link, e nada é agendado. Teste na Task 2.
5. **O viewer aparece na lista do grupo e na lista geral:** "(você)" e o tom `mine` nas duas. O tom dos outros é `contraponto` no grupo e `other` na lista geral. Teste na Task 1 (normalização) e conferência no e2e.

---

### Task 1: Regra das cegas compartilhada e montagem pura da view

**Files:**
- Modify: `src/lib/domain/round-status.ts` (+ `round-status.test.ts`)
- Modify: `src/lib/domain/match.ts` e `src/lib/data/match.ts`: mover `buildAlbumGroupComparisonFromReviews` (hoje em `src/lib/data/match.ts:646`, módulo `server-only`) para `src/lib/domain/match.ts`, junto com o que ela precisa. `data/match.ts` reexporta para que os outros chamadores não mudem.
- Create: `src/lib/domain/album-view.ts`
- Create: `src/lib/domain/album-view.test.ts`

**Interfaces:**
- Consumes (já existem):
  - `AlbumPageData` e `AlbumReviewItem` de `@/lib/data/albums`;
  - `ViewerGroupAlbumOption` de `@/lib/data/groups`;
  - `OpenAlbumRoundLink` de `@/lib/data/rounds`;
  - `AlbumGroupComparisonData`;
  - `computeGroupScore`, `toGroupScoreSummary`, `MIN_GROUP_SCORE_MEMBERS` e `GroupScoreSummary` de `@/lib/domain/group-score`;
  - `classifyScoreSpread` de `@/lib/domain/score-spread`;
  - `deriveViewerFavoriteTrack` de `@/lib/domain/track-rating`;
  - `matchTrackForHint` e `parseTrackHintParams` de `@/lib/domain/track-match`;
  - `buildStreamingLinks` e `StreamingLinks`;
  - `resolveAlbumYear`;
  - `formatAverageScore`;
  - `canManageGroup`;
  - `intlLocale` e `Locale` de `@/lib/i18n/config`;
  - `getTranslator` de `@/lib/i18n/messages`;
  - `ResolvedReviewMentions` e `ReviewSocialData`/`emptyReactionSummaries`.
- Produces:

```ts
// round-status.ts — resolveRoundStatus passa a usar esta função; nenhum outro resultado muda.
export function canSeeRoundScores(state: RoundState, hasReviewed: boolean | null): boolean;

// album-view.ts
export interface AlbumComparison {
  comparisonGroups: ViewerGroupAlbumOption[];      // filtrados e ordenados como hoje (page.tsx:126-136)
  selectedGroup: ViewerGroupAlbumOption | null;
  groupComparison: AlbumGroupComparisonData | null;
  selectedOpenRound: OpenAlbumRoundLink | null;
  isSelectedGroupBlind: boolean;                   // selectedOpenRound !== null && !canSeeRoundScores('open', viewerReview !== null)
  showGroupSection: boolean;                       // selectedGroup && groupComparison && !isSelectedGroupBlind
}

export function resolveAlbumComparison(input: {
  pageData: AlbumPageData;
  viewerGroups: ViewerGroupAlbumOption[];
  openRounds: OpenAlbumRoundLink[];
  requestedGroupId: string;                        // ?grupo= já com trim
  locale: Locale;
}): AlbumComparison;

export interface TrackHighlight {
  highlightTrackId: string | null;
  deezerIdBackfill: { trackId: string; deezerTrackId: number } | null; // só quando casou por dica com deezerTrackId e a faixa tem deezer_id null
}
export function resolveTrackHighlight(
  tracks: AlbumPageData['tracks'],
  query: { faixa: string; t: string; d: string },
): TrackHighlight;

export interface AlbumReviewRowData {
  reviewId: string; userId: string; username: string; displayName: string;
  avatarUrl: string | null; avatarColor: string; score: number; body: string | null;
  favoriteTrackTitle: string | null; tags: readonly ReviewQuickTag[]; createdAt: string;
  isViewer: boolean;
  tone: 'mine' | 'contraponto' | 'other';
  social: ReviewSocialData | null;                 // não nulo só nas linhas do grupo (com default vazio)
}

export interface AlbumViewExtras {
  groupSocialByReviewId: Record<string, ReviewSocialData>;
  resolvedMentions: ResolvedReviewMentions;
  artistDeezerId: number | null;
}

export interface AlbumView {
  pageData: AlbumPageData;
  viewerGroups: ViewerGroupAlbumOption[];
  openRounds: OpenAlbumRoundLink[];
  comparison: AlbumComparison;
  canModerateSelectedGroup: boolean;
  groupRows: AlbumReviewRowData[];                 // [] quando !showGroupSection
  otherRows: AlbumReviewRowData[];                 // regra de page.tsx:222-226
  groupStdDevText: string | null;
  groupScoreSummary: GroupScoreSummary | null;
  missingGroupScoreHint: string | null;
  streaming: StreamingLinks;
  derivedFavoriteTrack: ReturnType<typeof deriveViewerFavoriteTrack>;
  highlightTrackId: string | null;
  hasVisibleOtherRatings: boolean;
  gateRaters: GateRaterAvatar[];                   // tipo hoje em friends-scores-gate.tsx: mova o tipo para album-view.ts e reexporte de lá
  gateRatedCount: number;
  headerMetaLine: string;
  globalAverageInlineLabel: string | null;
  artistDeezerId: number | null;
  resolvedMentions: ResolvedReviewMentions;
}

export function buildAlbumView(input: {
  pageData: AlbumPageData;
  viewerGroups: ViewerGroupAlbumOption[];
  openRounds: OpenAlbumRoundLink[];
  comparison: AlbumComparison;
  highlight: TrackHighlight;
  extras: AlbumViewExtras;
  viewerId: string;
  locale: Locale;
}): AlbumView;
```

**Regra das cegas (exceção deliberada):** hoje a página só esconde a seção do grupo quando `groupComparison.ratingCount === 0`, ou seja, deduz a regra do que o RLS escondeu. A regra nova vem de `canSeeRoundScores`: o grupo tem Rodada aberta para este disco e o viewer não resenhou. Isso independe de quantas notas o RLS deixou passar. Em uso normal o resultado é o mesmo, porque o RLS já zera as notas. O comentário em `album-view.ts` deve citar `round-status.ts`.

- [ ] **Step 1: Escrever os testes que falham.**
  - `round-status.test.ts`, caso `canSeeRoundScores`: tabela com `closed`, que é sempre true; `open` com true, false e null, que dão true, false e false; e `awaiting_pick`, que é sempre false. Mais um caso garantindo que `resolveRoundStatus(...).canSeeScores` continua igual para as mesmas entradas.
  - `album-view.test.ts`, com fábricas `makePageData`, `makeGroup`, `makeReview` e `makeOpenRound`:
    - `orders comparison groups: album groups first, then by name`, incluindo um nome com acento em `pt-BR`;
    - `excludes groups without album and without member reviews`;
    - `falls back to first group when ?grupo= is unknown`;
    - `blind when open round and viewer has no review, even with visible member ratings` (Review Focus 1): `isSelectedGroupBlind === true`, `showGroupSection === false`, `groupRows` vazio, e a resenha visível do membro em `otherRows`;
    - `not blind once viewer reviewed`: `showGroupSection === true`;
    - `group rows normalize comparison items`: `tone` `mine` para o viewer e `contraponto` para os outros, e `social` igual ao do mapa ou ao default `{ reactions: emptyReactionSummaries(), comments: [] }`;
    - `other rows exclude group members only when group section shows`: com a seção, remove quem está na comparação; sem a seção, `[viewerReview, ...otherReviews]`; tom `mine` ou `other`, e `social === null`;
    - `missing group score hint only when incomplete, enough members and missing > 0`;
    - `resolveTrackHighlight`: uuid de faixa existente vira highlight sem backfill; uuid inexistente com dica que não casa dá `{ null, null }`; dica que casa com faixa `deezer_id === null` e `deezerTrackId` presente dá backfill `{ trackId, deezerTrackId }`; dica que casa com faixa que já tem `deezer_id` dá highlight sem backfill;
    - `headerMetaLine joins year, track count and primary genre, skipping nulls`;
    - `gate uses group raters when group section has ratings, else other reviews`.
- [ ] **Step 2:** `pnpm vitest run src/lib/domain/album-view.test.ts src/lib/domain/round-status.test.ts`. Esperado: FAIL.
- [ ] **Step 3:** implemente. Cada derivação é a de hoje em `page.tsx:121-356`, movida sem mudar regra (exceto a das cegas). Mova `buildAlbumGroupComparisonFromReviews` para `domain/match.ts` sem alterar o corpo.
- [ ] **Step 4:** `pnpm vitest run src/lib/domain src/lib/data`. Esperado: PASS.
- [ ] **Step 5: Commit** `Disco: montagem pura da view e regra de cegas da Rodada`.

### Task 2: Carregador `getAlbumView` com backfills fora do render

**Files:**
- Create: `src/lib/data/album-view.ts`
- Create: `src/lib/data/album-view.test.ts`

**Interfaces:**
- Consumes: Task 1; `getAlbumPageData` e `backfillAlbumDeezerArtistIds` (`@/lib/data/albums`); `getViewerGroupsForAlbum`; `getOpenRoundsForAlbum`; `getGroupReviewsSocial`; `resolveReviewMentionsForBodies`; `fetchDeezerAlbumSummary` (`@/lib/catalog/deezer`); `createCatalogAdminClient` (`@/lib/supabase/admin`); `after` (`next/server`).
- Produces:

```ts
// import 'server-only'
export const getAlbumView: (
  supabase: SupabaseClient<Database>,
  albumId: string,
  viewerId: string,
  locale: Locale,
  query: { grupo: string; faixa: string; t: string; d: string },
) => Promise<AlbumView | null>;                    // cache() do React; null quando getAlbumPageData é null

/** Lê na Deezer quando falta; agenda a gravação com after() e nunca a aguarda. */
export function resolveAlbumArtistDeezerId(
  album: Pick<AlbumRow, 'id' | 'deezer_id' | 'deezer_artist_id'>,
): Promise<number | null>;

/** Agenda com after() o update `tracks.deezer_id` (só onde ainda é null), pelo admin client. */
export function scheduleTrackDeezerIdBackfill(backfill: { trackId: string; deezerTrackId: number }): void;
```

Ordem de carga no `getAlbumView`:
1. `Promise.all` das 3 buscas, como hoje.
2. `resolveAlbumComparison`.
3. `Promise.all` de três coisas: o social, só quando `showGroupSection && groupComparison.ratings.length > 0`; as menções de todas as resenhas visíveis; e `resolveAlbumArtistDeezerId`.
4. `resolveTrackHighlight`, e então `scheduleTrackDeezerIdBackfill`, se houver backfill.
5. `buildAlbumView`.

Os helpers de `after` usam `try { after(cb) } catch { void cb() }`, com o callback já protegido por `.catch(() => undefined)`.

- [ ] **Step 1: Escrever os testes que falham**, com `vi.mock('server-only')`, `vi.mock('next/server', () => ({ after: afterMock }))` e mocks dos módulos de dados, Deezer e admin. Casos:
  - `returns null when album not found`;
  - `artist id from row skips Deezer`: `fetchDeezerAlbumSummary` não é chamado;
  - `missing artist id reads Deezer and schedules backfill without awaiting it`: `backfillAlbumDeezerArtistIds` devolve uma promise que nunca resolve; mesmo assim `getAlbumView` resolve, com `artistDeezerId` vindo da Deezer, e `afterMock` foi chamado uma vez;
  - `deezer_id <= 0 or Deezer failure gives null artist and schedules nothing`;
  - `track hint backfill is scheduled, not awaited`: o `update` do admin só roda quando o callback de `afterMock` é executado manualmente no teste;
  - `blind group skips social fetch` (Review Focus 1);
  - `group social is fetched with comparison review ids`.
- [ ] **Step 2:** `pnpm vitest run src/lib/data/album-view.test.ts`. Esperado: FAIL.
- [ ] **Step 3:** implemente `src/lib/data/album-view.ts`.
- [ ] **Step 4:** rode o mesmo comando. Esperado: PASS.
- [ ] **Step 5: Commit** `Disco: carregador da view e backfills de catálogo fora do render`.

### Task 3: Página consome a view; uma linha de resenha só

**Files:**
- Create: `src/app/(app)/album/[id]/album-review-row.tsx`
- Modify: `src/app/(app)/album/[id]/page.tsx`
- Modify: `src/app/(app)/album/[id]/friends-scores-gate.tsx` (só o tipo `GateRaterAvatar`, se for movido)

**Interfaces:**
- Consumes: `getAlbumView` (Task 2); `AlbumView` e `AlbumReviewRowData` (Task 1).
- Produces:

```tsx
// Server Component (sem 'use client'); ReviewSocialBar continua sendo o client component de hoje.
export function AlbumReviewRow(props: {
  row: AlbumReviewRowData;
  locale: Locale;
  now: Date;
  resolvedMentions: ResolvedReviewMentions;
  youSuffix: string; favoriteTrackLabel: string; tagsAria: string;
  social?: { groupId: string; viewerId: string; canModerate: boolean; albumId: string }; // presente só nas linhas do grupo
}): JSX.Element;
```

O `<li>` usa `key` e `id={`review-${row.reviewId}`}`, `className="space-y-2.5 py-4"` e o mesmo markup de hoje (`page.tsx:635-723` e `759-822`): `Score size="md" tone={row.tone}`. `ReviewSocialBar` só aparece com `social` e `row.social`, com `key={`${groupId}-${reviewId}`}`.

- [ ] **Step 1:** em `page.tsx`, troque as buscas e as linhas 103-356 por `const view = await getAlbumView(session.supabase, id, session.user.id, locale, { grupo: firstParam(query.grupo).trim(), faixa: firstParam(query.faixa).trim(), t: firstParam(query.t), d: firstParam(query.d) })`, seguido de `notFound()` se for null. Remova os imports de `after`, `fetchDeezerAlbumSummary`, `backfillAlbumDeezerArtistIds`, `createCatalogAdminClient`, `computeGroupScore` e dos outros que ficarem sem uso.
- [ ] **Step 2:** troque os dois `.map` de resenhas por `<AlbumReviewRow />` lendo `view.groupRows` e `view.otherRows`. O resto do JSX lê `view.*`.
- [ ] **Step 3:** confirme que o render não grava mais com `grep -nE "after\(|\.update\(|backfill|createCatalogAdminClient|Promise\.race|computeGroupScore|classifyScoreSpread" "src/app/(app)/album/[id]/page.tsx"`. Esperado: nenhuma linha.
- [ ] **Step 4:** `pnpm lint && pnpm typecheck && pnpm test:unit`. Esperado: 0 erros e todos passando.
- [ ] **Step 5: Commit** `Disco: página lê a view e desenha uma linha de resenha só`.

### Task 4: Verificação

- [ ] **Step 1:** `pnpm lint && pnpm typecheck && pnpm test`. Esperado: lint com 0 erros (avisos só em `.claude/`), typecheck limpo e tudo passando. Se algum teste de banco falhar por timeout, rode `pnpm vitest run --project db --maxWorkers=2 --testTimeout=30000` e relate os dois resultados.
- [ ] **Step 2:** `pnpm exec prettier --check --end-of-line auto <arquivos tocados>`.
- [ ] **Step 3:** e2e com `PLAYWRIGHT_PORT=3250` e `--workers=1`: `pnpm test:e2e tests/e2e/m5.spec.ts tests/e2e/m8b-group-score.spec.ts tests/e2e/m8g-blind-songs.spec.ts tests/e2e/rating-flow.spec.ts tests/e2e/artist-page.spec.ts tests/e2e/search.spec.ts tests/e2e/m8g-song-search.spec.ts tests/e2e/fila.spec.ts tests/e2e/share-link.spec.ts tests/e2e/m8a-a11y.spec.ts`. Esperado: todos passando. Se algum falhar, rode o mesmo spec no commit de partida para separar falha anterior de regressão, e relate.
- [ ] **Step 4:** relate os números reais de cada comando.

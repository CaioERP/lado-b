# Arq E: view da página da Rodada — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A página da Rodada, a coluna direita da Rodada e o card PNG passam a consumir uma "view" pronta da Rodada, montada numa função pura e testável sem banco. A página para de decidir regras.

**Architecture:** Hoje `getRoundPageData` (`src/lib/data/rounds.ts`) devolve dados crus e a página `src/app/(app)/grupos/[id]/rodadas/[number]/page.tsx` faz cerca de 15 derivações e 2 cargas condicionais. Ela também repassa 21 props, campo a campo, para `RoundReveal`. A faixa favorita está escrita duas vezes (na página e em `round-reveal.tsx`), e `RoundRail` e `getRoundCardData` repetem a guarda das notas e a média. O plano cria:
- `src/lib/domain/round-view.ts`: montagem pura `buildRoundView(input) → RoundView`, mais `buildRoundCardData(pageData) → RoundCardData | null`;
- `src/lib/data/round-view.ts`: carregador fino `getRoundView` (`server-only`, `cache()`), que chama `getRoundPageData`, faz as cargas extras e chama a montagem.

O padrão é o de `src/lib/data/profile-page.ts`.

**Tech Stack:** Next.js 16 (App Router, Server Components), React `cache()`, Supabase, vitest.

**Spec:** `docs/superpowers/specs/2026-12-28-arquitetura-aprofundamentos.md` (onda 2, candidato 02 + parte de rounds do 07). O texto do candidato está no relatório de arquitetura: "Um único carregador devolve a Rodada pronta para mostrar. A montagem fica numa parte pura testável, a busca fica fina, e página, rail e card consomem o mesmo resultado." Depende de D (`src/lib/domain/round-status.ts`, já no master) e de A (`src/lib/domain/score-spread.ts`, já no master).

## Global Constraints

- O comportamento visível **não muda**: mesmos textos, mesmos `data-testid`, mesmas classes CSS em cada estado da Rodada (aguardando escolha, aberta às cegas, aberta revelada, fechada, fechada sem resenhas).
- Defesa em profundidade: social, polêmica e menções só são buscadas quando `status.canSeeScores && comparison && comparison.ratings.length > 0`. As faixas da folha (`getRoundSheetTracks`) só são buscadas quando `!status.canSeeScores && round.album`. Nenhuma nota pode entrar na view quando `canSeeScores` é falso. O RLS continua sendo a garantia; nada de SQL muda.
- Next.js 16: antes de mexer em Server Component, `cache` ou parallel route, ler o guia correspondente em `node_modules/next/dist/docs/`.
- pnpm, nunca npm ou yarn. Texto visível só via `src/lib/i18n`. Nenhuma chave nova é esperada; se surgir alguma, ela vai em pt-BR **e** en.
- `src/lib/domain/round-view.ts` não importa `server-only`, Supabase nem `next/*`. Pode importar **tipos** de `@/lib/data/*`, como já faz `src/lib/domain/notifications.ts`.
- `RoundReveal` é Client Component: tudo o que a view entrega a ele precisa ser serializável (objetos simples, sem funções nem `Date`).
- Commits em pt-BR no formato `Área: descrição`.
- Pronto = `pnpm lint && pnpm typecheck && pnpm test` verdes, mais o e2e da Task 4, com `PLAYWRIGHT_PORT=3240`. Nunca ler `.env.prod.local` nem fazer deploy.

## Review Focus

1. **Rodada às cegas:** a view não pode carregar nota, média, faixa favorita, `trackGroupAverages` nem polêmica. `reveal` é `null`, e as médias e o destaque da favorita no rail somem. Teste na Task 1.
2. **Rodada fechada sem resenhas, mas com faixa favorita:** a página continua mostrando o bloco `round-favorite-track` no layout "empilhado" (tamanho `md`), e não o da revelação. Teste na Task 1 (`reveal === null` e `favoriteTrack !== null`) e conferência visual na Task 3.
3. **Viewer na lista de pendentes:** no texto de confirmação de encerrar antes, ele aparece como "você"/"you" e sempre em primeiro lugar. Teste na Task 1 com o viewer no meio da lista.
4. **Polêmica abaixo do limiar ou com Rodada aberta:** `reveal.roundPolemica` é `null` (usa `isRoundControversial` de `score-spread.ts`). Teste na Task 1.
5. **Falha da rodada no rail:** se `getRoundView` lançar erro, o rail continua devolvendo `null` em vez de derrubar a coluna (hoje há um `.catch(() => null)`). Mantido na Task 3.

---

### Task 1: Montagem pura da view (`buildRoundView`, `buildRoundCardData`)

**Files:**
- Create: `src/lib/domain/round-view.ts`
- Create: `src/lib/domain/round-view.test.ts`

**Interfaces:**
- Consumes (já existem):
  - `RoundPageData` e `RoundProgressMember` de `@/lib/data/rounds`;
  - `RoundSheetTracks` de `@/lib/data/albums`;
  - `ResolvedReviewMentions` de `@/lib/domain/mentions`;
  - `PolemicaData` e `ReviewSocialData`, `emptyReactionSummaries` de `@/lib/domain/social`;
  - `findNextPickerInRotation`, `resolveNextRoundNotice`, `NextRoundNotice`, `formatCloseRoundEarlyConfirmation`, `formatAllRatedCountdownLabel`, `formatClosedEarlyByLabel`, `formatMissingMembersLabel`, `formatRoundStatusChip` e `formatRoundClosesLabel` de `@/lib/domain/round`;
  - `toGroupScoreSummary`, `formatMissingForGroupScore` e `GroupScoreSummary` de `@/lib/domain/group-score`;
  - `isRoundControversial` de `@/lib/domain/score-spread`;
  - `buildStreamingLinks` e `StreamingLinks` de `@/lib/domain/streaming`;
  - `canShareRoundCard` de `@/lib/domain/round-card`;
  - `canManageGroup` de `@/lib/domain/group`;
  - `GroupFavoriteTrack` de `@/lib/domain/track-rating`;
  - `getTranslator` de `@/lib/i18n/messages`, só para `rounds.youWord`;
  - `Locale` de `@/lib/i18n/config`;
  - os tipos `RoundCardData` e `RoundCardRating` (hoje em `src/lib/data/rounds.ts:180-195`).
- Produces:

```ts
export interface RoundRevealEntry { /* mesmo formato de hoje, movido de round-reveal.tsx */ }
export interface PendingMemberSummary { userId: string; displayName: string }

export interface RoundViewExtras {
  socialByReviewId: Record<string, ReviewSocialData>;
  roundPolemica: PolemicaData | null;      // cru, como vem de getRoundPolemica
  resolvedMentions: ResolvedReviewMentions;
  sheetTracks: RoundSheetTracks | null;
}

export const EMPTY_ROUND_VIEW_EXTRAS: RoundViewExtras; // {}, null, { users:{}, albums:{}, deezerAlbums:{} }, null

export interface RoundRevealView {
  round: { id: string; number: number; state: RoundState };
  group: { id: string; name: string };
  album: { id: string; title: string };
  viewerId: string;
  canModerate: boolean;
  entries: RoundRevealEntry[];           // social já mesclado (vazio = emptyReactionSummaries() + [])
  pendingMembers: PendingMemberSummary[];
  totalMembers: number;                  // groupScore?.memberCount ?? progress.length
  mean: number | null;
  stdDev: number | null;
  ratingCount: number;
  groupScoreSummary: GroupScoreSummary | null;
  missingGroupScoreHint: string | null;
  roundPolemica: PolemicaData | null;    // só se closed && isRoundControversial(ratingCount, stdDev)
  favoriteTrack: GroupFavoriteTrack | null;
  resolvedMentions: ResolvedReviewMentions;
}

export interface RoundRailTrackRow {
  track: TrackRow;                       // de @/lib/data/albums
  groupAverage: GroupTrackAverage | null; // de @/lib/domain/round; null quando !canSeeScores
  isFavorite: boolean;                   // false quando !canSeeScores
}

export interface RoundRailView {
  showPendingSection: boolean;           // round.state === 'open'
  showTracksSection: boolean;            // round.album !== null && tracks.length > 0
  pendingMembers: RoundProgressMember[];
  closesLabel: string | null;
  trackCount: number;
  showDiscHeadings: boolean;
  discs: { discNumber: number; tracks: RoundRailTrackRow[] }[]; // disc_number crescente
}

export interface RoundView {
  data: RoundPageData;                   // cru, para o cabeçalho e o JSX que só lê
  canModerate: boolean;
  shouldOpenRatingSheet: boolean;        // pedido via ?avaliar=1 && status.canRate && album
  ratedMembers: RoundProgressMember[];
  pendingMembers: RoundProgressMember[];
  nextRoundNotice: NextRoundNotice;
  closeConfirmationText: string | null;
  allRatedNotice: string | null;
  closedEarlyLabel: string | null;
  blindMissingLabel: string | null;
  statusChip: { label: string; isOpen: boolean };
  streamingLinks: StreamingLinks | null;
  sheetTracks: RoundSheetTracks | null;
  favoriteTrack: GroupFavoriteTrack | null;   // null quando !canSeeScores
  reveal: RoundRevealView | null;             // não nulo só se canSeeScores && comparison && ratings.length > 0
  rail: RoundRailView;
}

export function buildRoundView(input: {
  data: RoundPageData;
  viewerId: string;
  locale: Locale;
  extras: RoundViewExtras;
  ratingSheetRequested: boolean;
}): RoundView;

export function buildRoundCardData(pageData: RoundPageData): RoundCardData | null;
```

Mova `RoundCardData` e `RoundCardRating` para `round-view.ts` se isso evitar um import circular. Nesse caso, `src/lib/data/rounds.ts` reexporta os tipos para que `src/app/api/cards/round/[roundId]/route.tsx` não precise mudar.

- [ ] **Step 1: Escrever os testes que falham** em `src/lib/domain/round-view.test.ts`. Use uma fábrica `makePageData(overrides)` que monte um `RoundPageData` completo (grupo com `roundsEnabled: true`, 4 membros, rodada aberta e revelada por padrão). Casos:
  - `blind round exposes no scores`: `status.canSeeScores=false`, `comparison=null`, `favoriteTrack=null`, `trackGroupAverages={}`. Espera `reveal === null`, `favoriteTrack === null`, todos os `rail.discs[*].tracks[*].groupAverage === null` e `isFavorite === false`, e `blindMissingLabel` igual ao de `formatMissingMembersLabel(pending, viewerId, 'pt-BR')`.
  - `blind guard holds even if raw data leaks`: igual ao anterior, mas com `trackGroupAverages` preenchido e `favoriteTrack` não nulo. O rail continua sem médias e sem favorita, e `view.favoriteTrack === null` (a guarda do rail sai do componente e vai para a view).
  - `revealed round merges social and fills defaults`: duas notas e `socialByReviewId` com só uma delas. A segunda recebe `{ reactions: emptyReactionSummaries(), comments: [] }`, e `reveal.totalMembers === groupScore.memberCount`.
  - `closed round without reviews keeps favorite track`: `comparison.ratings=[]` e `favoriteTrack` não nulo. Espera `reveal === null` e `view.favoriteTrack` igual ao de entrada.
  - `polemica only when closed and controversial`: (a) closed com `{ratingCount:3, stdDev:1.8}` mantém; (b) closed com `{ratingCount:3, stdDev:1.7}` vira null; (c) open com `{ratingCount:3, stdDev:2.5}` vira null.
  - `viewer reads "você" first in close confirmation`: `status.canCloseEarly=true` e pendentes `[ana, viewer, beto]`. O texto é igual ao de `formatCloseRoundEarlyConfirmation({ pendingMemberNames: ['você','Ana','Beto'], ... , locale:'pt-BR' })`. Com `locale:'en'`, a primeira posição é `'you'`.
  - `no close confirmation when viewer cannot close early`: `closeConfirmationText === null`.
  - `rail groups tracks by disc ascending`: faixas dos discos 2 e 1 misturadas. Espera `discs[0].discNumber===1`, `showDiscHeadings===true` e a ordem das faixas dentro do disco preservada.
  - `shouldOpenRatingSheet requires request, canRate and album`: tabela com as três condições.
  - `buildRoundCardData`: devolve `null` com rodada aberta, com `comparison` nulo ou com 1 nota. Com rodada fechada, 3 notas e `groupScore.isComplete && score!==null`, o `mean === groupScore.score`. Com `groupScore` incompleto, `mean === comparison.mean`. Com `comparison.mean===null`, usa a média simples das notas.
- [ ] **Step 2:** `pnpm vitest run src/lib/domain/round-view.test.ts`. Esperado: FAIL (módulo inexistente).
- [ ] **Step 3: Implementar `src/lib/domain/round-view.ts`.** Cada derivação é a de hoje em `page.tsx:121-256`, em `round-rail.tsx:42-60` e no seu trecho das faixas, e em `getRoundCardData` (`rounds.ts`, depois do lookup), movida sem mudar regra. `youWord` vem de `getTranslator(locale, 'rounds')('youWord')`.
- [ ] **Step 4:** rode o mesmo comando. Esperado: PASS.
- [ ] **Step 5: Commit** `Rodada: montagem pura da view da página`.

### Task 2: Carregador `getRoundView` e card pela montagem pura

**Files:**
- Create: `src/lib/data/round-view.ts`
- Create: `src/lib/data/round-view.test.ts`
- Modify: `src/lib/data/rounds.ts` (`getRoundCardData` passa a delegar o cálculo a `buildRoundCardData`)

**Interfaces:**
- Consumes: `buildRoundView`, `EMPTY_ROUND_VIEW_EXTRAS` e `buildRoundCardData` (Task 1); `getRoundPageData` (`@/lib/data/rounds`); `getGroupReviewsSocial` e `getRoundPolemica` (`@/lib/data/social`); `resolveReviewMentionsForBodies` (`@/lib/data/mentions`); `getRoundSheetTracks` (`@/lib/data/albums`).
- Produces:

```ts
// src/lib/data/round-view.ts — import 'server-only'
export const getRoundView: (
  supabase: SupabaseClient<Database>,
  groupId: string,
  roundNumber: number,
  viewerId: string,
  locale: Locale,
  ratingSheetRequested: boolean,
) => Promise<RoundView | null>; // envolvido em cache() do React
```

A página e o rail chamam com os mesmos argumentos primitivos e o mesmo `supabase` da sessão, então o `cache()` faz uma carga só por requisição. O rail passa `ratingSheetRequested=false`, mas isso muda a chave do cache. Por isso **separe**:
- `loadRoundViewParts(supabase, groupId, roundNumber, viewerId)`: com `cache()`, busca `RoundPageData` e os extras;
- `getRoundView`: sem `cache()`, chama `loadRoundViewParts` e depois `buildRoundView` com o locale e a flag.

Assim as buscas acontecem uma vez só, qualquer que seja a flag.

- [ ] **Step 1: Escrever os testes que falham** em `src/lib/data/round-view.test.ts`, com `vi.mock('server-only', () => ({}))` e mocks de `@/lib/data/rounds`, `@/lib/data/social`, `@/lib/data/mentions` e `@/lib/data/albums` (padrão de `src/lib/data/round-suggestions.test.ts`). Casos:
  - `returns null when page data is null`;
  - `blind round fetches sheet tracks only`: `getRoundSheetTracks` é chamado uma vez com `(supabase, album.id, viewerId)`, e `getGroupReviewsSocial`, `getRoundPolemica` e `resolveReviewMentionsForBodies` não são chamados;
  - `revealed open round skips polemica`: social e menções são chamados com os `reviewId`s e `body`s das notas, `getRoundPolemica` não é chamado e `getRoundSheetTracks` também não;
  - `revealed closed round loads polemica`: `getRoundPolemica` é chamado com `round.id`;
  - `revealed round with zero ratings loads no extras`.
- [ ] **Step 2:** `pnpm vitest run src/lib/data/round-view.test.ts`. Esperado: FAIL.
- [ ] **Step 3:** implementar `src/lib/data/round-view.ts` com as condições de carga copiadas de `page.tsx:200-235`. Os extras rodam em `Promise.all`, como hoje. Em `getRoundCardData`, mantenha o lookup de `rounds` por id e a chamada a `getRoundPageData`, e devolva `buildRoundCardData(pageData)`.
- [ ] **Step 4:** `pnpm vitest run src/lib/data/round-view.test.ts src/lib/domain/round-view.test.ts src/lib/domain/round-card.test.ts`. Esperado: PASS.
- [ ] **Step 5: Commit** `Rodada: carregador único da view`.

### Task 3: Página, revelação e rail consomem a view; faixa favorita num componente só

**Files:**
- Create: `src/components/rounds/round-favorite-track.tsx`
- Modify: `src/app/(app)/grupos/[id]/rodadas/[number]/page.tsx`
- Modify: `src/app/(app)/grupos/[id]/rodadas/[number]/round-reveal.tsx`
- Modify: `src/components/rounds/round-rail.tsx`
- Modify: `src/app/(app)/@rail/grupos/[id]/rodadas/[number]/page.tsx` (passar `locale`, se o rail deixar de chamar `getLocale` sozinho; opcional)

**Interfaces:**
- Consumes: `getRoundView` (Task 2); `RoundView`, `RoundRevealView`, `RoundRevealEntry` e `PendingMemberSummary` (Task 1).
- Produces:

```tsx
// Sem hooks e sem 'use client': serve tanto ao Server Component da página quanto ao RoundReveal (cliente).
export function RoundFavoriteTrack(props: {
  favoriteTrack: GroupFavoriteTrack;
  heading: string;        // t('groupFavoriteTrackHeading')
  countLabel: string;     // t('trackRatingsCount', { count })
  layout: 'inline' | 'stacked';
}): JSX.Element;
```

O layout `inline` reproduz exatamente o markup de hoje de `round-reveal.tsx:252-275`: heading com ": " em `<span>`, título em `font-semibold text-papel` na mesma linha, `pt-3.5` e `Score size="sm"`. O layout `stacked` reproduz `page.tsx:583-606`: heading em `font-semibold` numa linha, título `text-body` em outra, `pt-4` e `Score size="md"`. Os dois mantêm `data-testid="round-favorite-track"` e `Math.round(averageScore * 10) / 10`.

- [ ] **Step 1:** em `round-reveal.tsx`, as props passam a ser `{ view: RoundRevealView }`. Remova as interfaces locais (`RoundRevealEntry` e `PendingMemberSummary` vêm de `@/lib/domain/round-view`) e troque o bloco da faixa favorita por `<RoundFavoriteTrack layout="inline" ... />`. O resto do JSX lê `view.*`.
- [ ] **Step 2:** em `page.tsx`, troque `getRoundPageData` e as linhas 121-256 por `const view = await getRoundView(session.supabase, id, roundNumber, session.user.id, locale, firstParam(query.avaliar) === '1')`, seguido de `notFound()` se for null. O JSX lê `view.*` e `view.data.*`, e o ramo sem resenhas usa `<RoundFavoriteTrack layout="stacked" ... />`. `clientNamespaces` continua na página (é decisão de UI), mas lido de `view.data.status.canSeeScores`. Remova os imports que ficarem sem uso.
- [ ] **Step 3:** em `round-rail.tsx`, use `getRoundView(...).catch(() => null)` e leia `view.rail`. Saem dali o filtro de pendentes, a guarda `status.canSeeScores` das médias e da favorita, e o cálculo dos discos.
- [ ] **Step 4:** `pnpm lint && pnpm typecheck && pnpm test:unit`. Esperado: 0 erros e todos os testes passando.
- [ ] **Step 5:** confirme que não sobrou derivação na página com `grep -nE "findNextPickerInRotation|formatCloseRoundEarlyConfirmation|isRoundControversial|getGroupReviewsSocial|getRoundSheetTracks|toGroupScoreSummary" "src/app/(app)/grupos/[id]/rodadas/[number]/page.tsx" src/components/rounds/round-rail.tsx`. Esperado: nenhuma linha.
- [ ] **Step 6: Commit** `Rodada: página, revelação e coluna leem a view`.

### Task 4: Verificação

- [ ] **Step 1:** `pnpm lint && pnpm typecheck && pnpm test`. Esperado: lint com 0 erros (avisos só em `.claude/`), typecheck limpo e todos os testes unitários e de banco passando. Se algum teste de banco falhar por timeout, rode `pnpm vitest run --project db --maxWorkers=2 --testTimeout=30000` e relate os dois resultados.
- [ ] **Step 2:** `pnpm exec prettier --check --end-of-line auto <arquivos tocados>`.
- [ ] **Step 3:** e2e dos fluxos da Rodada, com `PLAYWRIGHT_PORT=3240` e `--workers=1`: `pnpm test:e2e tests/e2e/m5.spec.ts tests/e2e/m6.spec.ts tests/e2e/m7.spec.ts tests/e2e/m8b-group-score.spec.ts tests/e2e/m8g-blind-songs.spec.ts tests/e2e/round-close-early.spec.ts tests/e2e/rating-flow.spec.ts tests/e2e/share-link.spec.ts tests/e2e/retrospectiva.spec.ts tests/e2e/round-pick-suggestions.spec.ts`. Esperado: todos passando. Se um falhar, rode o mesmo spec em `master` (antes deste plano) para saber se a falha já existia, e relate.
- [ ] **Step 4:** relate os números reais (arquivos e testes) de cada comando.

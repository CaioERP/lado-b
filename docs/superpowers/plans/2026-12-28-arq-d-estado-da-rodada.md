# Estado da Rodada: um dono só (Plano D)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O que uma rodada "é" para quem está vendo (estado, quem escolhe, pode avaliar, pode ver notas, pode encerrar antes, perdeu o prazo, próxima ação) é resolvido por uma função pura. Os seis lugares que hoje remontam a entrada a partir de colunas snake_case e repetem as regras passam a consultá-la. O avanço lazy das rodadas roda no máximo uma vez por grupo por requisição.

**Architecture:** Novo módulo puro `src/lib/domain/round-status.ts` (sem i18n, sem Supabase), dono de `RoundRecord`, `toRoundRecord`, `deriveRoundState`, `isPickerDeadlineExpired` e `resolveRoundStatus`. `deriveRoundState`/`isPickerDeadlineExpired` saem de `round.ts` (que importa `getTranslator` e por isso arrasta o catálogo de i18n para quem só precisava do estado). Em `src/lib/data/rounds.ts`, `ensureGroupRoundsAdvanced` memoiza o RPC por requisição e `getRoundProgress` passa a ser `cache()`'d.

**Tech Stack:** TypeScript, React `cache()`, Next.js 16 server components, vitest.

**Spec:** `docs/superpowers/specs/2026-12-28-arquitetura-aprofundamentos.md` (seção D)

## Global Constraints

- Comportamento visível não muda, com uma convergência intencional: o card da rodada do grupo (`resolveFeaturedRoundView`) deixa de mostrar "sua vez de escolher" quando o prazo do escolhedor já expirou e o avanço ainda não rodou. Hoje a lista de rodadas ativas e o contexto de escolha já recusam esse caso; o card passa a concordar com eles.
- "Perdeu o prazo" só quando `hasReviewed === false` (viewer presente no progresso e sem nota). Progresso que falhou ou não contém o viewer → `hasReviewed: null` → nunca "perdeu".
- Valores públicos mantidos: `ViewerActiveRoundActionState` = `'needs_pick' | 'needs_rating' | 'already_rated'`; `FeaturedRoundStatus`/`FeaturedRoundCta` iguais.
- `actions/round.ts` continua chamando o RPC `advance_group_rounds` diretamente (action não é render; `cache()` não se aplica).
- Sem mudança de SQL. pnpm; commits pt-BR `Área: descrição`; pronto = `pnpm lint && pnpm typecheck && pnpm test`.

## Review Focus

- Página da Rodada com `round_progress` falhando (lista vazia) numa rodada fechada: não mostra "você perdeu esta rodada"; numa aberta, a folha de avaliação ainda abre com `?avaliar=1`.
- Relógio exatamente no `closesAt` → `closed`; exatamente no `pickerDeadline` → janela de escolha fechada (comportamento atual de `deriveRoundState`/`isPickerDeadlineExpired`).
- Rodada encerrada antes (`closedEarlyBy` preenchido) antes do `closesAt` → `closed`, ninguém pode avaliar, todos veem notas.
- Página do grupo: o RPC `advance_group_rounds` roda uma vez por requisição, não duas (hoje a página chama e depois passa `skipAdvance`).
- Escolhedor que não é admin numa rodada aberta pode encerrar antes; admin que não escolheu também; ninguém encerra rodada fechada ou esperando escolha.

---

### Task 1: Módulo `round-status`

**Files:**

- Create: `src/lib/domain/round-status.ts`
- Test: `src/lib/domain/round-status.test.ts`
- Modify: `src/lib/domain/round.ts:5-13,24-53,333-343` (remover `RoundState`, `RoundTimestamps`, `deriveRoundState`, `isPickerDeadlineExpired`, `canCloseRoundEarly`; onde `round.ts` ainda usa `RoundState`, importar do módulo novo)
- Modify: `src/lib/domain/round.test.ts:40-92,305-320` (casos de `deriveRoundState`, `isPickerDeadlineExpired` e `canCloseRoundEarly` migram para o teste novo)
- Modify: imports de `RoundState`/`isPickerDeadlineExpired` em `src/components/rounds/round-row.tsx:7`, `src/lib/domain/notifications.ts:3`, `src/lib/domain/group-page.ts` e onde mais o typecheck apontar

**Interfaces:**

- Produces (de `@/lib/domain/round-status`):
  - `export type RoundState = 'awaiting_pick' | 'open' | 'closed'`
  - `export interface RoundRecord { albumId: string | null; pickerId: string | null; pickerDeadline: string; opensAt: string | null; closesAt: string | null; closedEarlyBy: string | null }`
  - `export interface RoundRow { album_id: string | null; picker_id: string | null; picker_deadline: string; opens_at: string | null; closes_at: string | null; closed_early_by: string | null }`
  - `export function toRoundRecord(row: RoundRow): RoundRecord`
  - `export function deriveRoundState(round: Pick<RoundRecord, 'albumId' | 'opensAt' | 'closesAt' | 'closedEarlyBy'>, nowMs?: number): RoundState` (corpo atual, movido)
  - `export function isPickerDeadlineExpired(pickerDeadlineIso: string, nowMs?: number): boolean` (corpo atual, movido)
  - `export interface RoundViewer { userId: string; canManageGroup?: boolean; hasReviewed?: boolean | null }` (padrões `false` e `null`)
  - `export type RoundViewerAction = 'pick' | 'wait_pick' | 'rate' | 'rated' | 'reveal'`
  - `export interface RoundStatus { state: RoundState; isViewerPicker: boolean; pickWindowOpen: boolean; canRate: boolean; canSeeScores: boolean; canCloseEarly: boolean; missedDeadline: boolean; action: RoundViewerAction }`
  - `export function resolveRoundStatus(round: RoundRecord, viewer: RoundViewer, nowMs?: number): RoundStatus`

Regras de `resolveRoundStatus` (`nowMs` padrão `Date.now()`):

| Campo            | Regra                                                                                                                                         |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `isViewerPicker` | `round.pickerId === viewer.userId`                                                                                                            |
| `pickWindowOpen` | `state === 'awaiting_pick' && !isPickerDeadlineExpired(pickerDeadline, nowMs)`                                                                |
| `canRate`        | `state === 'open' && hasReviewed !== true`                                                                                                    |
| `canSeeScores`   | `state === 'closed' \|\| (state === 'open' && hasReviewed === true)`                                                                          |
| `canCloseEarly`  | `state === 'open' && (isViewerPicker \|\| canManageGroup)`                                                                                    |
| `missedDeadline` | `state === 'closed' && hasReviewed === false`                                                                                                 |
| `action`         | awaiting_pick: `pickWindowOpen && isViewerPicker ? 'pick' : 'wait_pick'`; open: `hasReviewed === true ? 'rated' : 'rate'`; closed: `'reveal'` |

- [ ] **Step 1: Teste que falha** (`round-status.test.ts`), com `BASE_MS = Date.parse('2026-12-13T12:00:00.000Z')` e um `record(overrides)` helper:
  - mover os casos atuais de `deriveRoundState`, `isPickerDeadlineExpired` e `canCloseRoundEarly` (este último reescrito como `resolveRoundStatus(...).canCloseEarly`).
  - `toRoundRecord` mapeia as seis colunas.
  - escolhedor com prazo no futuro → `{ state: 'awaiting_pick', pickWindowOpen: true, action: 'pick' }`; mesmo caso com prazo `=== BASE_MS` → `pickWindowOpen: false, action: 'wait_pick'`; não escolhedor → `action: 'wait_pick'`.
  - aberta com `hasReviewed: false` → `canRate: true, canSeeScores: false, action: 'rate'`; com `true` → `canRate: false, canSeeScores: true, action: 'rated'`; com `null` → `canRate: true, canSeeScores: false, action: 'rate'`.
  - fechada com `hasReviewed: false` → `missedDeadline: true, canSeeScores: true, canRate: false, action: 'reveal'`; com `null` → `missedDeadline: false`; com `true` → `missedDeadline: false`.
  - `closedEarlyBy` preenchido e `closesAt` no futuro → `state: 'closed'`.
- [ ] **Step 2:** `pnpm vitest run --project unit src/lib/domain/round-status.test.ts` → FAIL.
- [ ] **Step 3: Implementar** e mover os símbolos listados de `round.ts` (sem re-export). Corrigir imports até `pnpm typecheck` acusar só os chamadores da Task 2/3.
- [ ] **Step 4:** `pnpm vitest run --project unit src/lib/domain` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "Rodada: módulo único do estado da rodada"` (pode ir junto com a Task 2 se preferir typecheck verde a cada commit).

### Task 2: Loaders e card consultam `resolveRoundStatus`

**Files:**

- Modify: `src/lib/data/rounds.ts` — `getGroupRoundsOverview` (~296), `getRoundPageData` (~463 e onde calcula `viewerHasReviewed`/`canSeeScores`), próxima rodada (~582), `getRoundPickContext` (~815-835; incluir `opens_at, closes_at, closed_early_by` no select), `getViewerActiveRounds` (~882-950), `getRoundCardData` (~988)
- Modify: `src/lib/data/groups.ts:344-365`
- Modify: `src/lib/data/group-rail.ts:57` (`deriveRoundState(toRoundRecord(...))`; incluir `picker_id` no select)
- Modify: `src/lib/domain/group-page.ts:90-106` e `src/lib/domain/group-page.test.ts:107-145`
- Modify: `src/components/groups/featured-round-card.tsx:53` e quem passa as props dele (`src/app/(app)/grupos/[id]/page.tsx:~205-215`)
- Modify: `src/components/rounds/round-rail.tsx:43,137-139`
- Modify: `src/app/(app)/grupos/[id]/rodadas/[number]/page.tsx:17,121-150`

**Interfaces:**

- Consumes: Task 1.
- Produces:
  - `RoundPageData` ganha `status: RoundStatus` e perde `viewerHasReviewed` e `canSeeScores` (consumidores leem `status.canSeeScores`, `status.canRate`, `status.missedDeadline`, `status.canCloseEarly`).
  - `GroupRoundsOverview` ganha `featuredStatus: RoundStatus | null` e perde `viewerHasReviewedFeatured`.
  - `resolveFeaturedRoundView(input: { action: RoundViewerAction }): FeaturedRoundView` — `pick→your_pick/pick/primary`, `wait_pick→other_pick/null`, `rate→your_rating/rate/primary`, `rated→rated/view_progress`, `reveal→closed/view_reveal`.

- [ ] **Step 1: Atualizar `group-page.test.ts`** para a nova entrada (`{ action: 'pick' }` etc., um caso por ação, mesmos resultados esperados de hoje) → `pnpm vitest run --project unit src/lib/domain/group-page.test.ts` FAIL.
- [ ] **Step 2: Implementar `resolveFeaturedRoundView`** novo → PASS.
- [ ] **Step 3: `getRoundPageData`.** Depois de obter o progresso, `hasReviewed = progress.find(m => m.userId === viewerId)?.hasReviewed ?? null`; `status = resolveRoundStatus(toRoundRecord(row), { userId: viewerId, canManageGroup: canManageGroup(viewerRole), hasReviewed })`. Onde hoje o ramo aberto exige `album !== null` para `canSeeScores`, manter esse guard ao decidir carregar notas (`status.canSeeScores && row.album`). Não reorganizar os ramos fechado/aberto aqui; isso é do Plano E.
- [ ] **Step 4: Página da Rodada e `RoundRail`.** `shouldOpenRatingSheet = avaliar === '1' && status.canRate && round.album !== null`; `viewerMissedDeadline = status.missedDeadline`; `canCloseEarly = status.canCloseEarly`; `isViewerPicker = status.isViewerPicker`; remover o comentário "Read from the pending list…" e colocar a regra em uma linha no JSDoc de `missedDeadline`. `RoundRail` lê `status.canSeeScores`.
- [ ] **Step 5: `getViewerActiveRounds`.** Para cada linha, `status = resolveRoundStatus(toRoundRecord(row), { userId: viewerId, hasReviewed }, nowMs)`, com `hasReviewed` vindo do progresso como no Step 3 (para candidatos ainda sem progresso, `null`). Candidato se `status.state === 'open' && row.album` ou `status.action === 'pick'`. `actionState` mapeado de `status.action`: `pick→needs_pick`, `rate→needs_rating`, `rated→already_rated`.
- [ ] **Step 6: `getGroupRoundsOverview`, `groups.ts`, próxima rodada, `getRoundPickContext`, `getRoundCardData`, `group-rail.ts`.** Trocar a montagem manual por `toRoundRecord(row)`; em `groups.ts` a condição de "outro escolhendo" vira `status.pickWindowOpen && !status.isViewerPicker`; em `getRoundPickContext` devolver `null` se `resolveRoundStatus(...).action !== 'pick'`. `getGroupRoundsOverview` calcula `featuredStatus` com o progresso da rodada em destaque; a página do grupo passa `featuredStatus.action` ao `FeaturedRoundCard`.
- [ ] **Step 7: Verificar** — `grep -rn "deriveRoundState(" src/lib/data` só mostra chamadas com `toRoundRecord(`; `grep -rn "canCloseRoundEarly\|viewerHasReviewedFeatured" src` vazio. `pnpm test:unit && pnpm typecheck && pnpm lint` → PASS.
- [ ] **Step 8: Commit** — `git commit -m "Rodada: loaders e telas usam o estado único da rodada"`

### Task 3: Avanço e progresso memoizados por requisição

**Files:**

- Modify: `src/lib/data/rounds.ts:200-232,258-273,431-437,811`
- Modify: `src/app/(app)/grupos/[id]/page.tsx:18,105,129`
- Test: `src/lib/data/rounds-advance.test.ts`

**Interfaces:**

- Produces:
  - `export function ensureGroupRoundsAdvanced(supabase: SupabaseClient<Database>, groupId: string): Promise<void>` — memo por requisição chaveado **só por `groupId`**: `const advancedGroups = cache(() => new Map<string, Promise<void>>())`; reaproveita a promise existente ou cria uma com o RPC (id inválido → resolve sem RPC, como hoje).
  - `export const getRoundProgress = cache(async (supabase, roundId) => …)` (mesma assinatura e corpo de hoje).
  - `getGroupRoundsOverview(supabase, groupId, viewerId)` sem o parâmetro `options`.
  - `advanceGroupRounds` deixa de ser exportada (fica privada ou é absorvida por `ensureGroupRoundsAdvanced`).

- [ ] **Step 1: Teste que falha** (`rounds-advance.test.ts`): mockar `react` para que `cache` seja identidade-com-memo simples (`vi.mock('react', async (orig) => ({ ...(await orig()), cache: (fn) => { let v; let done = false; return (...a) => (done ? v : ((done = true), (v = fn(...a)))); } }))`) e um fake `supabase.rpc = vi.fn().mockResolvedValue({ data: null, error: null })`. Assertivas: duas chamadas `ensureGroupRoundsAdvanced(supabase, G)` → `rpc` chamado 1 vez com `('advance_group_rounds', { group_id: G })`; chamada com outro grupo → 2 vezes; com id inválido → nenhuma chamada.
- [ ] **Step 2:** `pnpm vitest run --project unit src/lib/data/rounds-advance.test.ts` → FAIL.
- [ ] **Step 3: Implementar**; trocar todas as chamadas a `advanceGroupRounds` em `rounds.ts` por `ensureGroupRoundsAdvanced`; remover `skipAdvance`. Na página do grupo, a wave 1 chama `ensureGroupRoundsAdvanced(session.supabase, id)` e `getGroupRoundsOverview` sem opções (o memo garante uma chamada só).
- [ ] **Step 4:** mesmo comando → PASS; `grep -rn "skipAdvance\|advanceGroupRounds" src` → vazio (exceto a função privada, se mantida).
- [ ] **Step 5: Verificação completa** — `pnpm lint && pnpm typecheck && pnpm test` → PASS.
- [ ] **Step 6: e2e das rodadas** — `PLAYWRIGHT_PORT=3170 pnpm test:e2e tests/e2e/m6.spec.ts tests/e2e/round-close-early.spec.ts tests/e2e/round-pick-suggestions.spec.ts tests/e2e/groups-list.spec.ts tests/e2e/notifications.spec.ts` → PASS (relate falhas com a saída).
- [ ] **Step 7: Commit** — `git commit -m "Rodada: avanço e progresso uma vez por requisição"`

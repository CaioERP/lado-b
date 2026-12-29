# Arq K: fontes únicas (tipos de notificação, rotas da coluna, coluna da Rodada) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Um tipo de notificação novo passa a exigir mudança em um lugar do TypeScript, e um teste acusa se o banco divergir. A tabela de rotas da coluna direita é conferida contra as pastas `@rail/*`. A coluna da Rodada deixa de depender das cargas extras da página.

**Architecture:** `NOTIFICATION_KINDS` em `src/lib/domain/social.ts` é a fonte do TypeScript. As opções de push passam a ser derivadas dela por um `Record<NotificationKind, ...>`, e o compilador acusa tipo faltando. Um teste de banco lê os dois `CHECK` (`notifications_kind_check` e `push_preferences_disabled_kinds_check`) e compara com a lista. A tabela de `right-rail-routes.ts` ganha as pastas de cada rota `slot`, e um teste unitário compara essas pastas com o disco. A view da coluna da Rodada vira uma função pura própria (`buildRoundRailView`), carregada só com `getRoundPageData`.

**Tech Stack:** Next.js 16 (App Router, rota paralela `@rail`), vitest 5 (projetos `unit` e `db`), `pg`.

**Spec:** `docs/ROADMAP.md` §10, "Dívida técnica e arquitetura (revisão de 28/12/2026)": itens "Tipos de notificação", "Tabela de rotas da coluna direita" e "Coluna da Rodada".

## Global Constraints

- pnpm, nunca npm/yarn. Commits pt-BR `Área: descrição`, terminando com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Branch `arq/k-fontes-unicas`. e2e com `PLAYWRIGHT_PORT=3300` (a 3000 está ocupada).
- Nenhuma migração e nenhuma política mudam neste plano. Nada muda na tela.
- Não imprimir `.env*`. Nunca ler `.env.prod.local`. Se o worktree não tiver `.env.local`, copie o do checkout principal (`C:/Users/Usuário/Documents/Caio/projects/Media group/.env.local`) sem mostrar o conteúdo. Rode `pnpm install` se faltar `node_modules`.
- Arquivos com CRLF: rode `pnpm exec prettier --write --end-of-line auto` só nos arquivos tocados.
- Pronto = `pnpm lint && pnpm typecheck && pnpm test:unit` verdes, mais o teste de banco novo e os e2e indicados.

## Review Focus

1. A ordem das opções dentro de cada grupo do push (`getPushKindGroups`) continua a mesma de hoje. A ordem aparece na tela de preferências.
2. O teste de banco falha com uma mensagem que diga qual tipo sobra ou falta, e não só "arrays diferentes".
3. Uma pasta `@rail/*` nova sem entrada na tabela, ou uma entrada `slot` sem pasta, faz o teste falhar.
4. A coluna da Rodada aparece mesmo quando `getGroupReviewsSocial`, `getRoundPolemica`, `resolveReviewMentionsForBodies` ou `getRoundSheetTracks` lançam erro.
5. Antes da revelação, a coluna nunca mostra média por faixa nem faixa favorita. A regra às cegas fica igual à de `buildRoundView`.

---

### Task 1: tipos de notificação com uma fonte só

**Files:**

- Modify: `src/lib/domain/push.ts` (`getPushKindOptions`)
- Modify: `src/lib/domain/push.test.ts`
- Create: `tests/db/notification-kinds.test.ts`

**Interfaces:**

- Consumes: `NOTIFICATION_KINDS` e `NotificationKind` de `src/lib/domain/social.ts` (sem mudar).
- Produces: `getPushKindOptions(locale)` com a mesma assinatura e o mesmo resultado de hoje.

- [ ] **Step 1: Teste unitário** em `push.test.ts`: `it('offers one push option per notification kind, in NOTIFICATION_KINDS order')`. As opções têm o mesmo conjunto de `kind` de `NOTIFICATION_KINDS`, sem repetição. `getPushKindGroups('pt-BR')` devolve, por grupo, os `kind` na ordem de hoje: rodadas = `round_opened, your_turn_to_pick, pick_deadline_soon, round_closing_soon, round_revealed`; social = `new_follower, reaction, comment, group_album_tag, review_mention`; resumo = `weekly_retro`.
- [ ] **Step 2: Rodar** `pnpm vitest run --project unit src/lib/domain/push.test.ts`. Esperado: PASS. É um teste de caracterização, que trava o comportamento antes da refatoração.
- [ ] **Step 3: Refatorar** `getPushKindOptions`. Crie uma constante `PUSH_KIND_META` com `satisfies Record<NotificationKind, { group: PushPreferenceGroupId; label: <chave do namespace push>; description: <chave> }>` e monte as opções com `NOTIFICATION_KINDS.map(...)`. Sem `as const` no array montado à mão. Tipo novo em `NOTIFICATION_KINDS` sem entrada no meta = erro de `pnpm typecheck`. `HIGH_URGENCY_KINDS` e os `switch` exaustivos de `push.ts` ficam como estão: o tipo de retorno `string` já força todos os casos.
- [ ] **Step 4: Teste de banco** `tests/db/notification-kinds.test.ts`, no padrão de conexão dos outros arquivos de `tests/db/` (carrega `.env.local`, `describe.skipIf(!DB_URL)`, um `Client`), sem escrita no banco:
  - `it('notifications_kind_check accepts exactly NOTIFICATION_KINDS')`: `select pg_get_constraintdef(oid) from pg_constraint where conname = 'notifications_kind_check'`. Extrai os literais com `/'([a-z_]+)'/g` e compara o conjunto com `NOTIFICATION_KINDS`. Na falha, a mensagem lista "só no banco: [...]" e "só no código: [...]".
  - `it('push_preferences_disabled_kinds_check accepts exactly NOTIFICATION_KINDS')`: o mesmo para o outro `CHECK`.
- [ ] **Step 5: Rodar** `pnpm vitest run --project db tests/db/notification-kinds.test.ts` (2 passed) e `pnpm vitest run --project unit src/lib/domain/push.test.ts` (PASS).
- [ ] **Step 6: Commit** `Notificações: tipos com uma fonte só e teste contra o banco`.

### Task 2: tabela de rotas da coluna conferida contra `@rail/*`

**Files:**

- Modify: `src/lib/ui/right-rail-routes.ts`
- Modify: `src/lib/ui/right-rail-routes.test.ts`

**Interfaces:**

- Produces: `export function listRightRailSlotPages(): readonly string[]`, com as pastas (relativas a `src/app/(app)/@rail`, separador `/`, ex.: `grupos/[id]/rodadas/[number]`) de todas as entradas com `content: 'slot'`. `resolveRightRailRoute` não muda.

- [ ] **Step 1: Testes** em `right-rail-routes.test.ts`:
  - `it('has a @rail page for every slot route and a slot route for every @rail page')`: percorre `src/app/(app)/@rail` com `node:fs` (a partir de `process.cwd()`). Junta as pastas que têm `page.tsx`, ignora `default.tsx` e `error.tsx`, e compara como conjunto com `listRightRailSlotPages()`. A mensagem lista o que sobra de cada lado.
  - `it('resolves a sample path of every slot page to the slot content')`: para cada pasta, troca `[id]`→`123`, `[number]`→`1` e `[username]`→`nina`, prefixa `/` e espera `resolveRightRailRoute(amostra).content === 'slot'`.
- [ ] **Step 2: Rodar** `pnpm vitest run --project unit src/lib/ui/right-rail-routes.test.ts`. Esperado: FAIL (`listRightRailSlotPages` não existe).
- [ ] **Step 3: Implementar.** `RightRailRouteEntry` vira uma união discriminada. Entradas com `content: 'slot'` exigem `railPages: readonly [string, ...string[]]`. A entrada da retrospectiva leva as duas pastas, `retrospectiva` e `grupos/[id]/retrospectiva`. As outras não têm o campo. `listRightRailSlotPages` achata os `railPages`.
- [ ] **Step 4: Rodar** o teste do Step 2. Esperado: PASS (2 testes novos e os antigos).
- [ ] **Step 5: Commit** `Coluna direita: tabela de rotas conferida contra as pastas @rail`.

### Task 3: carregador próprio para a coluna da Rodada

**Files:**

- Modify: `src/lib/domain/round-view.ts` (extrair a montagem de `rail`)
- Modify: `src/lib/domain/round-view.test.ts`
- Modify: `src/lib/data/round-view.ts`
- Modify: `src/lib/data/round-view.test.ts`
- Modify: `src/components/rounds/round-rail.tsx`

**Interfaces:**

- Produces: `export function buildRoundRailView(input: { data: RoundPageData; viewerId: string; locale: Locale }): RoundRailView` em `src/lib/domain/round-view.ts`. `buildRoundView` passa a chamá-la para preencher `rail`.
- Produces: `export async function getRoundRailView(supabase: SupabaseClient<Database>, groupId: string, roundNumber: number, viewerId: string, locale: Locale): Promise<RoundRailView | null>` em `src/lib/data/round-view.ts`. Usa só `getRoundPageData`, que já é memoizado por `cache()` e é dividido com a página.

- [ ] **Step 1: Testes de domínio** em `src/lib/domain/round-view.test.ts`: `it('builds the same rail as buildRoundView')`, com os fixtures do arquivo para rodada aberta, fechada e às cegas: `buildRoundRailView({ data, viewerId, locale })` é igual (`toEqual`) a `buildRoundView({...}).rail`, com qualquer `extras`. Mais `it('never exposes track averages or favorite while blind')`: num fixture com `status.canSeeScores === false`, todas as faixas têm `groupAverage: null` e `isFavorite: false`.
- [ ] **Step 2: Teste do carregador** em `src/lib/data/round-view.test.ts`, com os mocks do arquivo: `it('loads the rail from round data only, even when the page extras fail')`. Com `getGroupReviewsSocial`, `getRoundPolemica`, `resolveReviewMentionsForBodies` e `getRoundSheetTracks` mockados para rejeitar, `getRoundRailView` resolve com a view, e esses quatro mocks não são chamados. Mais `it('returns null when the round does not exist')`.
- [ ] **Step 3: Rodar** `pnpm vitest run --project unit src/lib/domain/round-view.test.ts src/lib/data/round-view.test.ts`. Esperado: FAIL (funções não existem).
- [ ] **Step 4: Implementar.** Mova para `buildRoundRailView` o cálculo de `rail` e o que ele usa: membros pendentes, faixas, médias por faixa, favorita visível e `status.canSeeScores`. Tudo isso já vem de `data`, sem `extras`. Se algum valor depender de `extras`, pare e relate. `buildRoundView` reaproveita o resultado em vez de calcular duas vezes. Em `round-rail.tsx`, troque `getRoundView(..., false)` por `getRoundRailView(...)`, mantendo o `.catch(() => null)`.
- [ ] **Step 5: Rodar** o Step 3 (PASS), `pnpm typecheck` e o e2e da coluna: `PLAYWRIGHT_PORT=3300 pnpm test:e2e tests/e2e/artist-page.spec.ts` e os specs que procuram `round-rail` (`grep -ln "round-rail" tests/e2e`). Esperado: PASS.
- [ ] **Step 6: Commit** `Rodada: coluna direita com carregador próprio`.

### Task 4: verificação final

- [ ] `pnpm lint && pnpm typecheck && pnpm test:unit` e `pnpm vitest run --project db tests/db/notification-kinds.test.ts`. Relatar números reais.
- [ ] `pnpm exec prettier --check --end-of-line auto` nos arquivos tocados.

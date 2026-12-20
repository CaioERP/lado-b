# Rework da página do Grupo — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implementar o desenho aprovado da página `/grupos/[id]`: cabeçalho enxuto, cartão de rodada compacto, quatro
abas (Rodadas · Indicações · Ranking · Membros), coluna da direita própria no PC e o campo "Mensagem para o grupo".

**Architecture:** A lógica testável (abas e links antigos, filtro de Indicações, estado do cartão, top matches) fica em
um módulo de domínio novo, `src/lib/domain/group-page.ts`, com testes em vitest. A página continua server component e
passa a compor componentes menores em `src/components/groups/`. A coluna da direita vem de um slot paralelo `@rail`
no layout `(app)`: `@rail/grupos/[id]/page.tsx` monta a coluna do grupo, `@rail/default.tsx` não monta nada, e um
componente cliente pequeno (`RouteRail`) escolhe pela rota entre o slot e o rail global (Em alta). Isso mexe no
`layout.tsx` em poucas linhas (prop `rail` e um wrapper).

**Tech Stack:** Next.js 16 (App Router, slots paralelos), React 19, Supabase, Tailwind, vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-19-grupo-rework-design.md`

## Global Constraints

- Textos em pt-BR e en (`src/lib/i18n/messages/{pt-BR,en}/*.ts`), com as mesmas chaves nos dois.
- No máximo um elemento grande em limão (Agulha) na tela: "Indicar disco" é sempre neutro; só "Avaliar" e "Escolher o disco" são limão.
- Rodadas às cegas: cartão, rostos e coluna da direita mostram só "avaliou"/"falta", nunca nota.
- Capas com 2px de raio, listas com divisória, alvos ≥ 44px, foco visível, de 360px a 1440px sem rolagem lateral.
- Não mexer na página da rodada, na do álbum nem no Início. Nenhuma migração.
- "Quem vai gostar?" (menções) fica de fora: deixar o lugar no formulário de indicar, sem construir.

## Review Focus

- `?aba=` com valor desconhecido, maiúsculo ou repetido (`?aba=x&aba=y`) → cai em Rodadas, sem erro.
- `?aba=premios&temporada=2026-Q3` (link antigo com temporada) → Ranking na seção Prêmios com a temporada mantida.
- Disco indicado que depois virou rodada (inclusive a aberta) → aparece só em Rodadas, nunca em Indicações; nada vaza nota às cegas.
- Visitante sem par de match → a coluna não mostra "Seu match aqui" vazio; sem rodada aberta, só o match.
- Rodada aguardando escolha em que o visitante não escolhe → cartão sem botão, mas tocável; o título diz de quem é a vez.

---

### Task 1: Domínio da página do grupo

**Files:**
- Create: `src/lib/domain/group-page.ts`
- Test: `src/lib/domain/group-page.test.ts`

**Interfaces (Produces):**
- `type GroupTab = 'rodadas' | 'indicacoes' | 'ranking' | 'membros'`
- `resolveGroupTab(raw: string | string[] | undefined): { tab: GroupTab; legacy: boolean; anchor: 'premios' | null }`:
  `albuns`→indicacoes, `match`→ranking, `premios`→ranking + anchor `premios`, `atividade`→rodadas, todos com `legacy: true`.
- `buildGroupTabHref(groupId: string, tab: GroupTab, options?: { temporada?: string | null; anchor?: 'premios' | null }): string`:
  sem `?aba` para rodadas; `#premios` no fim quando pedido.
- `filterIndications<T extends { albumId: string }>(albums: readonly T[], roundAlbumIds: Iterable<string | null | undefined>): T[]`
- `resolveFeaturedRoundView(input: { state: RoundState; isViewerPicker: boolean; viewerHasReviewed: boolean }): { status: 'your_pick' | 'other_pick' | 'your_rating' | 'rated' | 'closed'; cta: 'rate' | 'pick' | 'view_progress' | 'view_reveal' | null; ctaIsPrimary: boolean }`
- `topViewerMatches<T extends { userA: { id: string }; userB: { id: string }; finalMatch: number }>(pairs: readonly T[], viewerId: string, limit = 3): T[]`

- [ ] Testes: cada valor antigo e seu destino; desconhecido/vazio/array → rodadas; maiúsculas; href com temporada + âncora; filtro tira discos de rodada e mantém a ordem; cada estado → status/cta (`awaiting_pick` sem ser quem escolhe → `other_pick`, cta null); top matches em ordem decrescente, só pares do visitante, limite 3.
- [ ] `npx vitest run src/lib/domain/group-page.test.ts` → FAIL (módulo não existe).
- [ ] Implementar. Rodar de novo → PASS. Commit.

### Task 2: Cabeçalho, cartão da rodada, abas e Ranking

**Files:**
- Modify: `src/app/(app)/grupos/[id]/page.tsx`, `group-manage-menu.tsx` (gatilho "⋯" com rótulo "Gerenciar grupo")
- Create: `src/components/groups/featured-round-card.tsx`, `round-help-button.tsx` (cliente, `Sheet`), `group-tabs-nav.tsx`, `group-match-ranking.tsx` (a aba Match de hoje)
- Modify: `src/components/retention/group-awards-section.tsx` (links de temporada → `buildGroupTabHref(id, 'ranking', { temporada, anchor: 'premios' })`)
- Modify: i18n `groups.ts` (pt-BR, en)

- Cabeçalho: "Indicar disco" neutro → `/buscar?grupo={id}`; ⋯ só para quem gerencia; sai Retrospectiva.
- Legado: `legacy` → `redirect(buildGroupTabHref(...))` mantendo `temporada`.
- Cartão: link esticado (cartão inteiro → rodada); "Avaliar" → `/grupos/{id}/rodadas/{n}?avaliar=1`; "Escolher o disco" → `/buscar?grupo={id}&rodada={roundId}`; rostos com ponto limão, "N de M", nomes em `sr-only` e `title`; "?" abre a folha com `home.roundHowItWorksBody`.
- Saem `PolemicaBlock` e a aba Atividade (com as consultas dela).
- Ranking: `GroupMatchRanking`, depois `<div id="premios">` com `GroupAwardsSection`, depois "Ver retrospectiva".
- [ ] `npm run typecheck` e `npm run lint` passam. Commit.

### Task 3: Indicações

**Files:** `src/app/(app)/grupos/[id]/group-albums-list.tsx`, i18n `groups.ts`

- A página passa `filterIndications(detail.albums, rounds.map((r) => r.album?.id))`; saem as props de rodada aberta.
- Linha: "{nome} indicou"/"Você indicou" e a mensagem; nota do grupo, sua nota, selo Polêmica, editar/remover como hoje.
- Estado vazio convida a indicar o primeiro disco. [ ] typecheck/lint. Commit.

### Task 4: Coluna da direita do grupo

**Files:**
- Create: `src/app/(app)/@rail/default.tsx` (null), `src/app/(app)/@rail/grupos/[id]/page.tsx`, `src/components/groups/group-rail.tsx`, `src/components/app/route-rail.tsx` (cliente: `usePathname` casa `^/grupos/[^/]+/?$` → slot; senão children)
- Create: `getGroupRailData(supabase, groupId, viewerId)` em `src/lib/data/group-rail.ts` (última rodada; progresso se aberta; top 3 com `topViewerMatches`)
- Modify: `src/app/(app)/layout.tsx`: prop `rail`, `<RouteRail slot={rail}>…rail atual…</RouteRail>`
- [ ] typecheck/lint. Commit.

### Task 5: Indicar disco (busca)

**Files:** `src/app/(app)/buscar/group-add-album-button.tsx`, i18n `search.ts`

- "Mensagem para o grupo (opcional)", 280; "Indicar" / "Indicar a {grupo}" / "Indicar disco"; bloco marcado onde entra "Quem vai gostar?".
- A folha do álbum (`album-actions.tsx`) fica como está nesta sessão (página do álbum fora do escopo); ver relatório.
- [ ] typecheck/lint. Commit.

### Task 6: e2e e fechamento

- Ajustar specs que usam `?aba=albuns|match|premios|atividade`, `Álbuns`, `Prêmios`, `group-polemica` e "Gerenciar".
- Remover chaves de i18n que ficaram sem uso.
- [ ] `npm run typecheck`, `npm run lint`, `npm test`. Commit.

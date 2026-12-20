# Rework do Início: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Início com duas abas (Amigos e Descobrir), linha fina por rodada aberta, filtro do feed em pílulas, menu lateral com 6 itens e coluna da direita própria no Início.

**Architecture:** A lógica pura (leitura de `?aba=`, hrefs, corte de rodadas, itens/ativação do menu, escolha da coluna da direita) vai para `src/lib/domain/home.ts` e `src/lib/ui/app-nav.ts`, com testes unitários. A página `src/app/(app)/page.tsx` só orquestra: o feed sai para `src/components/home/home-feed.tsx`. A coluna da direita é escolhida por rota num componente cliente pequeno (`RightRail`), e no `layout.tsx` só troca o bloco `<aside>`.

**Tech Stack:** Next.js 16 (App Router, server components), React 19, Tailwind 4, Supabase, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-19-inicio-rework-design.md`

## Global Constraints

- `docs/DESIGN.md`: no máximo um elemento grande em limão (Agulha) por tela; listas antes de cards; capa com raio 2px; pílulas só para filtros.
- Alvos de toque ≥ 44px (`min-h-11`); abas com `aria-current="page"`.
- Todo texto em `src/lib/i18n/messages/pt-BR/*.ts` e `en/*.ts`.
- Links antigos continuam funcionando: `/?aba=grupos`, `/?aba=seguindo`, `/descobrir`, `/em-alta`, `/retrospectiva`.
- Sem migração e sem mudar cálculo de dados (só o limite da prévia do Em alta: 3 → 5).
- Não mexer em `src/app/(app)/grupos/**` (outro agente).

## Review Focus

- `?aba=` repetido ou em caixa alta (`?aba=DESCOBRIR`, `?aba=descobrir&aba=x`): abre Descobrir pelo primeiro valor, sem diferenciar caixa (teste em `parseHomeView`).
- `?aba=descobrir&cursor=...`: o cursor é ignorado na aba Descobrir; a paginação só existe em Amigos (teste em `homeFeedPageHref` e na página).
- Exatamente 3 rodadas → sem "+N"; 4 → 3 linhas e "+1 rodada" (teste em `splitOpenRounds`).
- Rodada que exige ação + onboarding ao mesmo tempo: nunca dois botões limão (o onboarding fica neutro); a rodada não some (anti-meta do spec).
- Caminhos com caixa diferente ou barra no fim (`/Descobrir`, `/em-alta/`) acendem Início (teste em `isNavItemActive`).

---

### Task 1: Lógica pura do Início (abas, filtro, rodadas)

**Files:**
- Create: `src/lib/domain/home.ts`, `src/lib/domain/home.test.ts`

**Interfaces:**
- Produces:
  - `type HomeTab = 'amigos' | 'descobrir'`
  - `parseHomeView(raw: string | string[] | undefined): { tab: HomeTab; filter: HomeFeedTab }`: `descobrir` → `{ tab: 'descobrir', filter: 'tudo' }`; qualquer outro valor → `{ tab: 'amigos', filter: parseHomeFeedTab(raw) }`.
  - `homeTabHref(tab: HomeTab): string`: `'/'` | `'/?aba=descobrir'`.
  - `homeFilterHref(filter: HomeFeedTab): string`: `'/'` | `'/?aba=grupos'` | `'/?aba=seguindo'`.
  - `homeFeedPageHref(filter: HomeFeedTab, cursor: string): string`: `/?aba=${filter}&cursor=${encodeURIComponent(cursor)}`.
  - `HOME_MAX_OPEN_ROUNDS = 3`; `splitOpenRounds<T>(rounds: readonly T[], max = HOME_MAX_OPEN_ROUNDS): { visible: T[]; hiddenCount: number }`.

- [ ] Escrever os testes (casos do Review Focus incluídos), ver falhar, implementar, ver passar, commitar.

### Task 2: Menu: itens e item ativo

**Files:**
- Create: `src/lib/ui/app-nav.ts`, `src/lib/ui/app-nav.test.ts`
- Modify: `src/components/app/app-nav.tsx` (usar o módulo; tirar Descobrir, Em alta e Retrospectiva)
- Modify: `src/lib/i18n/messages/{pt-BR,en}/shell.ts` (remover `navDiscover`, `navTrending`, `navRetro`)

**Interfaces:**
- Produces:
  - `type NavKey = 'home' | 'groups' | 'search' | 'queue' | 'notifications' | 'profile'`
  - `SIDEBAR_NAV_KEYS: readonly NavKey[]` = home, groups, search, queue, notifications, profile
  - `BOTTOM_NAV_KEYS: readonly NavKey[]` = home, groups, search, queue, profile
  - `isNavItemActive(pathname: string, key: NavKey, username: string): boolean`: `home` acende em `/`, `/descobrir*` e `/em-alta*`; `search` só em `/buscar*`; `profile` em `/perfil*`, `/u/{username}*` e `/retrospectiva*` (a Retrospectiva agora é aberta pelo Perfil).
  - `resolveRightRail(pathname: string): 'home' | 'trending' | 'none'`: `/` → home; `/em-alta*` → none; resto → trending.

- [ ] Testes, falha, implementação, passa, commit.

### Task 3: Abas, linha da rodada, filtro e feed do Início

**Files:**
- Create: `src/components/home/home-tabs.tsx` (nav "Seções do início": Amigos/Descobrir, links com `aria-current`)
- Create: `src/components/home/home-feed-filter.tsx` (nav "Filtro do início" com pílulas Tudo/Grupos/Seguindo)
- Create: `src/components/home/home-feed.tsx` (os 3 formatos de item do feed que estão hoje no `page.tsx`; no item agrupado, cada nota com o avatar de quem deu)
- Create: `src/components/home/home-onboarding.tsx` (bloco "Avalie 3 discos" de hoje, prop `primary: boolean` para o botão limão ou neutro)
- Create: `src/components/rounds/round-row.tsx` (`RoundRow({ round, primary, variant: 'feed' | 'rail' })`: capa xs, "Rodada N · disco", grupo + prazo + "4 de 6", botão da ação; a linha inteira abre a rodada; `data-testid="home-round-row"`, `data-round-state`)
- Modify: `src/components/rounds/home-open-rounds.tsx` (até 3 `RoundRow` + link "+N rodadas" → `/grupos`; sem "Como funciona a rodada"; props `variant`, `className`)
- Modify: `src/app/(app)/page.tsx` (sem saudação, botões e atalhos; `h1` só para leitor de tela; aba Amigos: rodadas `xl:hidden` + onboarding + filtro + feed; aba Descobrir: Task 4)
- Modify: i18n `home.ts` (pt-BR/en): remover `greeting`, `rateAlbumCta`, `findFriendsCta`, `shortcut*`; adicionar `tabsAria`, `tabFriends`, `tabDiscover`, `pageHeadingSr`, `roundRowProgress`, `roundRowPickTitle`, `moreRounds`, `openRoundsHeading`

**Regras:**
- O botão limão é só o da primeira rodada que exige ação (`needs_pick`/`needs_rating`). O onboarding fica limão só se não houver essa rodada.
- Com onboarding e rodadas ao mesmo tempo, mostrar as duas coisas (decisão: esconder a rodada iria contra a anti-meta).

- [ ] Implementar, conferir `typecheck`/`lint`, commitar.

### Task 4: Aba Descobrir

**Files:**
- Modify: `src/components/trending/home-trending-section.tsx` (5 capas em grade com a média embaixo; "Ver tudo" → `/em-alta`; sem `xl:hidden`)
- Modify: `src/lib/data/trending.ts` (`HOME_TRENDING_LIMIT = 5`; `getTrendingRailData` passa a usar `cache()` do React, para a coluna buscar uma vez só)
- Modify: `src/components/discovery/home-discovery-section.tsx` (título "Para você"; prop `needsOnboarding` mostra estado vazio com link para avaliar discos)
- Add: `getViewerReviewCount(supabase, viewerId): Promise<number>` em `src/lib/data/reviews.ts` (a aba Descobrir não carrega o feed)
- i18n `home.ts`: `discoverHeading` = "Para você"/"For you"; adicionar `discoverOnboardingEmpty`, `discoverOnboardingCta`, `trendingCoverAria`; remover `trendingMeta`

- [ ] Implementar, conferir, commitar.

### Task 5: Coluna da direita por rota

**Files:**
- Create: `src/components/app/right-rail.tsx` (cliente: `RightRail({ home, trending, homeLabel, trendingLabel })` renderiza o `<aside>` conforme `resolveRightRail(usePathname())`)
- Create: `src/components/home/home-rail.tsx` (servidor: `HomeOpenRounds variant="rail"` + Quem seguir; `data-testid="home-rail"`)
- Modify: `src/components/trending/trending-rail.tsx` (exportar `TrendingRailPeople` para reaproveitar)
- Delete: `src/components/trending/trending-rail-visibility.tsx`
- Modify: `src/app/(app)/layout.tsx` (só o bloco `<aside>` vira `<RightRail ... />`)

- [ ] Implementar, conferir, commitar.

### Task 6: Buscar só busca; páginas cheias com volta ao Início

**Files:**
- Delete: `src/components/discovery/explore-mobile-tabs.tsx`
- Modify: `src/app/(app)/buscar/page.tsx`, `descobrir/page.tsx`, `em-alta/page.tsx` (tirar as abas; em Descobrir e Em alta, link "Voltar ao Início" → `/?aba=descobrir`)
- i18n: remover `search.exploreNavAria`; adicionar `shell.backToHome`

- [ ] Implementar, conferir, commitar.

### Task 7: e2e e verificação final

- Logins nos e2e: trocar `heading 'Oi, X'`/`'Hi, X'` pelo `h1` "Início"/"Home".
- `m1`: ir direto a `/buscar?tipo=pessoas`.
- `p3-design-review`: linhas de rodada (`home-round-row` visível), sem "Como funciona" no Início, abas no lugar dos atalhos, menu com 6 itens.
- `m8a-discover`: "Para você" em `/?aba=descobrir`.
- `trending.spec`: coluna do Início (`home-rail`) e coluna nas outras páginas; capas em `/?aba=descobrir` no celular.
- Rodar `npm run typecheck`, `npm run lint`, `npm test` e os e2e do Início com `PLAYWRIGHT_PORT=3210`.

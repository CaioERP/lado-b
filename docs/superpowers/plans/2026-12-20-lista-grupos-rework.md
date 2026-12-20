# Rework da Lista de Grupos (`/grupos`): plano de implementação

**Goal:** Trocar a lista simples de `/grupos` por cartões com capa da rodada em destaque (ou fallbacks), frase de situação da rodada, barrinha de progresso por membro, rostos, ação direta com no máximo um limão na tela, ordem orientada ao que pede você, rodapé "N de 10 grupos" e estado vazio explicativo.

**Architecture:** Toda a lógica de combinação (`getViewerGroups` + `getViewerActiveRounds` + contexto extra por grupo), ordenação, frase de situação, cadeia de fontes da capa (incluindo fallback quando uma imagem falha), segmentos da barra de progresso e escolha do único botão limão fica em `src/lib/domain/groups-list.ts` com testes Vitest. Uma consulta leve e blind-safe em `src/lib/data/groups.ts` carrega `awaiting_pick` de terceiros, última rodada revelada (nota do grupo apenas em rodadas fechadas, via RLS) e até 4 capas recentes de `group_albums`. A tela `src/app/(app)/grupos/page.tsx` orquestra os dados e renderiza `GroupListCard` (com subcomponente cliente `GroupCardHero` para fallback de imagem quebrada), o estado vazio em 3 passos e o rodapé de limite.

**Tech Stack:** Next.js 16 (App Router, Server Components), React 19, Tailwind 4, Supabase (RLS), Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-20-lista-grupos-rework-design.md`

## Global Constraints

- `docs/DESIGN.md`: no máximo um elemento grande em limão (Agulha) por tela; Contraponto para outros; Archivo condensado nos títulos; raio 2px nas capas; alvos ≥ 44px (`min-h-11`); contraste WCAG AA; `prefers-reduced-motion` sem animação de entrada.
- Sem `<a>` dentro de `<a>`: link do cartão por overlay (`after:inset-0`) no título do grupo e ação direta como `<Link>` irmão acima (`z-20`).
- Blind-safety & RLS: nunca ler ou expor notas de rodadas abertas/às cegas; consultar `reviews` somente para a última rodada estritamente fechada (`state === 'closed'`) de grupos sem rodada ativa, sempre via cliente autenticado do viewer.
- Sem migração. Escopo restrito a `/grupos` e seus suportes (sem alterar `/grupos/[id]`, `/`, `/album/[id]`, `/grupos/[id]/rodadas/[n]`, nem a coluna da direita no desktop).
- Todo texto visível em `src/lib/i18n/messages/pt-BR/groups.ts` e `src/lib/i18n/messages/en/groups.ts`.

## Review Focus

- Ordem: `needs_pick` → `needs_rating` → `already_rated` (mesmo desempate por prazo de `getViewerActiveRounds`) → demais grupos por atividade mais recente (rodada ou indicação) → criação.
- Ação limão: só a primeira ação (`needs_pick` ou `needs_rating`) da página fica em limão; as seguintes são neutras; sem ação não há botão; no estado vazio o botão "Criar grupo" do cartão é o único limão (cabeçalho sempre neutro).
- Cadeia de capas e erro de carregamento: rodada aberta (opacidade cheia) → última rodada revelada (opacidade reduzida) → mosaico 2×2 de até 4 capas de `group_albums` (opacidade reduzida) → superfície Capa pura; URL quebrada em qualquer passo cai para o próximo.
- Barra de progresso: um segmento por membro (`viewer` em Agulha, `other` em Contraponto, `pending` em Linha), só em rodada aberta com disco, com `aria-label` "X de Y já avaliaram".
- Grupo único: cartão ocupa largura total também no PC (`grid-cols-1`); 2+ grupos usam `sm:grid-cols-2`.
- Compatibilidade com e2e existentes: link do grupo mantém o nome do grupo acessível (`getByRole('link', { name: /.../ })`), botão de criar grupo mantém nome acessível `"Criar grupo"` / `"Create group"` (com `+` `aria-hidden`), e `CreateGroupSheet` usa `useId()` para evitar IDs duplicados no estado vazio.

---

### Task 1: Domínio puro + i18n + testes Vitest (test-first)

**Files:**
- Modify: `src/lib/i18n/messages/pt-BR/groups.ts`, `src/lib/i18n/messages/en/groups.ts`
- Create: `src/lib/domain/groups-list.test.ts`
- Create: `src/lib/domain/groups-list.ts`

**Exports principais:**
- `formatPickDeadlineShort(pickerDeadlineIso, nowMs, locale)` — `"até hoje"`, `"até amanhã"`, `"em N dias"`, `"prazo encerrado"`.
- `resolveGroupCover(candidates, failedUrls)` — resolve a capa ativa seguindo a ordem 1→2→3→4 e pulando URLs com falha.
- `buildProgressSegments(ratedCount, memberCount, viewerRated)` — segmentos `'viewer' | 'other' | 'pending'`.
- `buildGroupListCards({ groups, activeRounds, extraByGroupId, nowMs, locale })` — combina dados, deriva status/capa/progresso/ação, ordena e marca apenas a primeira ação como `isPrimary: true`.

- [ ] Adicionar chaves i18n em `pt-BR/groups.ts` e `en/groups.ts`.
- [ ] Escrever testes em `src/lib/domain/groups-list.test.ts`, rodar Vitest (falha), implementar `src/lib/domain/groups-list.ts`, ver passar, commitar.

### Task 2: Consulta leve e blind-safe para o contexto da lista de grupos

**Files:**
- Modify: `src/lib/data/groups.ts`

**Changes:**
- Incluir `memberIds: string[]` em `ViewerGroupListItem` (já carregado em `getViewerGroups`, zero query extra).
- Adicionar `getViewerGroupsListContext(supabase, viewerId, groups, activeGroupIds)` que, em paralelo (para até 10 grupos):
  - busca `rounds` dos grupos (metadados + capa + picker) para encontrar `awaiting_pick` de outra pessoa e última rodada `closed` com álbum;
  - busca `group_albums` dos grupos (ordenado por `added_at desc`) para `latestIndicationAt` e até 4 URLs de capa do mosaico;
  - somente para grupos **sem rodada ativa** que possuam última rodada estritamente `closed`, consulta `reviews` (RLS `review_visible_to` ativo) apenas desses `album_id` e membros do grupo para calcular `toGroupScoreSummary(computeGroupScore(...))`.

- [ ] Implementar `getViewerGroupsListContext`, verificar `typecheck`, commitar.

### Task 3: Componentes de UI, página `/grupos` e skeleton

**Files:**
- Modify: `src/app/(app)/grupos/create-group-sheet.tsx` (prop `showPlus`, `useId()` para evitar colisão de IDs no estado vazio)
- Create: `src/components/groups/group-card-hero.tsx` (Client Component: faixa de capa ~96px mobile / ~80px desktop, mosaico 1–4 capas, degradê escuro + nome condensado max 2 linhas, fallback automático via `onError` + `resolveGroupCover`)
- Create: `src/components/groups/group-list-card.tsx` (Server Component: cartão `Surface`, link overlay no título sem `<a>` dentro de `<a>`, frase de situação em uma linha, barrinha de progresso por membro, rostos até 4 + `+N`, ação direta limão/neutra `min-h-11`)
- Modify: `src/app/(app)/grupos/page.tsx` (cabeçalho sem subtítulo com `+ Criar grupo` neutro, aviso de limite, estado vazio em 3 passos + botão limão + dica de convite, grade 1/2 colunas, rodapé "N de 10 grupos")
- Modify: `src/app/(app)/grupos/loading.tsx` (skeleton alinhado ao novo layout de cartões)

- [ ] Implementar componentes e página, rodar `next typegen`, `typecheck`, `lint`, `test:unit`, commitar.

### Task 4: Verificação E2E e ajustes finais

**Files:**
- Update e2e specs only if any assertion depended on old `/grupos` list markup (or add focused test coverage if appropriate).

- [ ] Rodar verificações finais obrigatórias (`npx.cmd next typegen`, `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run test:unit`) e testes e2e relevantes com `PLAYWRIGHT_PORT=3240`.

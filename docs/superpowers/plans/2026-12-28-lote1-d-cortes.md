# Lote 1D: Cortes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tirar o que se repete: rodapé em toda tela, "Em alta" em cinco lugares e o mesmo disco várias vezes no feed.

**Architecture:** O rodapé sai do layout e entra em duas páginas. A coluna padrão passa a usar `TrendingRailPeople`. O agrupamento do feed deixa de usar grupo e dia na chave e passa a aceitar faixas.

**Tech Stack:** Next.js 16, React 19, Tailwind 4, Vitest.

**Spec:** [2026-12-28-depois-da-nota-design](../specs/2026-12-28-depois-da-nota-design.md), parte D.

## Global Constraints

- Ler o guia em `node_modules/next/dist/docs/` antes de usar API do Next. pnpm, nunca npm. Sem dependência nova, sem migração.
- Todo texto visível no i18n, pt-BR e en, só nos namespaces `shell`, `trending`, `search`, `home` e `retrospective`. Alvos de 44 px. Direção em `docs/DESIGN.md`.
- Nunca ler `.env.prod.local`, nunca imprimir `.env*`, nunca fazer push.
- Outras frentes trabalham em paralelo. Não tocar em: páginas de grupo, rodada e álbum, componentes sociais, `rating-sheet`.
- Remover código, chaves de i18n e testes que ficarem sem uso. Um commit por tarefa, pt-BR, `Área: descrição`.

## Review Focus

- No celular, Privacidade e Admin só existiam no rodapé: continuam alcançáveis pelo próprio perfil. (Tarefa 1)
- Perfil de outra pessoa e visitante sem conta: sem rodapé do app. (Tarefa 1)
- Ninguém para seguir: a coluna da direita some, sem moldura vazia nem foco preso. (Tarefa 2)
- Mesma pessoa com nota e faixas do mesmo disco: aparece uma vez, com as duas informações. (Tarefa 3)
- Disco de rodada às cegas: o feed continua mostrando só o que o banco devolve. (Tarefa 3)

---

### Task 1: Rodapé no lugar certo

**Files:**

- Modify: `src/app/(app)/layout.tsx`, `src/app/(app)/u/[username]/page.tsx`, `src/app/como-funciona/page.tsx`, `src/components/app/app-footer.tsx`
- Test: `tests/e2e/m8e-tour.spec.ts`

- [ ] Tirar `AppFooter` do layout. Renderizar no fim do **próprio** perfil (com `isAdmin`) e em `/como-funciona`. Nesta última, sem o link para ela mesma: `AppFooterProps` ganha `showHowItWorks?: boolean`, padrão `true`.
- [ ] O e2e do tour abre "Como funciona" a partir de `/u/nina`. Conferir se `m8f-i18n.spec.ts` procura o rodapé em outra tela e ajustar. Não rodar e2e aqui: ele roda na integração.
- [ ] `pnpm lint && pnpm typecheck && pnpm test:unit`. Commit.

### Task 2: "Em alta" em um lugar só

**Files:**

- Modify: `src/app/(app)/layout.tsx`, `src/components/trending/trending-rail.tsx`, `src/components/app/right-rail.tsx`, `src/lib/ui/app-nav.ts`, `src/app/(app)/@rail/buscar/page.tsx`, `src/app/(app)/@rail/artista/[id]/page.tsx`, `src/app/(app)/buscar/page.tsx`, `src/components/search/search-sections.tsx`, `src/lib/data/trending.ts`
- Test: `src/lib/ui/app-nav.test.ts`, `tests/e2e/{trending,groups-list,search}.spec.ts`

**Interfaces:**

- Produces: `PeopleRail({ supabase, viewerId })` em `trending-rail.tsx`, com `data-testid="people-rail"`, que devolve `null` sem ninguém para seguir. Substitui `TrendingRail`, que é removido.

- [ ] Ficam: a seção de Início → Descobrir e a página `/em-alta` com a coluna dela.
- [ ] Coluna padrão: `PeopleRail`, com nome acessível correspondente (o `kind` padrão de `resolveRightRail` passa a usar o rótulo de pessoas). Se `'trending'` e `'trending-people'` ficarem iguais, unir num só `kind` e atualizar os testes.
- [ ] Buscar no modo grupo e artista sem amigos: `PeopleRail`. Busca com texto: buscas recentes e `PeopleRail`.
- [ ] Buscar vazia: buscas recentes e `initialEmptyHint`. Sem resultado: só a mensagem que já existe. Remover `SearchTrendingPreview`. A Buscar não consulta mais `getTrendingPageData`.
- [ ] E2e: `trending.spec.ts` deixa de esperar `trending-rail` em `/grupos` e chega a `/em-alta` por Início → Descobrir; `groups-list.spec.ts` espera `trending-rail` ausente; `search.spec.ts:198` deixa de esperar a prévia. Não rodar e2e aqui.
- [ ] `pnpm lint && pnpm typecheck && pnpm test:unit`. Commit.

### Task 3: Um item por disco no feed

**Files:**

- Modify: `src/lib/domain/match.ts` (`groupHomeFeedItems`, `HomeFeedEntry`), `src/components/home/home-feed.tsx`, i18n `home`
- Test: `src/lib/domain/match.test.ts`, `tests/e2e/m8g-feed-tracks.spec.ts`

**Interfaces:**

- Produces: a entrada `group` passa a ser `{ kind: 'group'; key: string; latestCreatedAt: string; items: TReview[]; tracks: TTracks[] }`, sem `dayKey`. A chave é `album.id`. `single` = uma nota e nenhuma faixa. `tracks` = um item de faixas e nenhuma nota. O resto é `group`. A posição é a do item mais recente do disco; dentro dela, a ordem do feed.

- [ ] Testes: dias diferentes juntam; grupos diferentes juntam; nota + faixas da mesma pessoa junta; faixas de duas pessoas sem nota juntam; discos diferentes não; `latestCreatedAt` é o mais recente entre notas e faixas; ordem entre discos preservada. Atualizar os testes que esperavam separar por dia ou não juntar faixas.
- [ ] Render do `group`: com notas, o texto atual "{n} notas para X"; só com faixas, "{n} pessoas avaliaram faixas de" / "{n} people rated tracks on", contando pessoas distintas. Singular correto quando há uma nota e faixas. O link do grupo aparece só se todos os itens forem do mesmo grupo; senão, cada linha do detalhe mostra o seu.
- [ ] No detalhe, cada item de faixas é uma linha com pessoa, "{n} faixas, destaque {track}" e a nota do destaque. Se a pessoa também deu nota ao disco, a linha fica junto da nota dela.
- [ ] Link do grupo no feed com alvo de 44 px nas três formas (hoje 28 px).
- [ ] `pnpm lint && pnpm typecheck && pnpm test:unit`. Commit.

### Task 4: Setas da Retrospectiva

**Files:**

- Modify: `src/components/retention/retro-header.tsx:156-182`

- [ ] Os dois `<span aria-disabled aria-label>` sem papel ganham `role="link"`, mantendo `aria-disabled="true"` e o nome acessível. O `m8a-a11y` confere na integração.
- [ ] `pnpm lint && pnpm typecheck && pnpm test:unit`. Commit.

**Pronto quando:** as quatro tarefas estão commitadas, com a saída real dos comandos no relato.

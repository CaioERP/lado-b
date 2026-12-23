# Plano: rework da Buscar (A)

Spec: [2026-12-23-buscar-rework-design](../specs/2026-12-23-buscar-rework-design.md). Em conflito, vale o spec.
Um commit por etapa, em pt-BR, `Buscar: descrição`. Antes de usar APIs do Next, ler o guia em `node_modules/next/dist/docs/`.
**Sem migração.** Nunca ler nem usar `.env.prod.local`, não imprimir `.env*`. Não fazer push.

**Base:** este trabalho depende do rework do Descobrir. Antes de tudo, `git merge t3/rework-descobrir-em-alta` no próprio
branch (traz `filter-chip.ts`, `added` na fila, `inQueue` no Em alta e o `@rail/em-alta`). Não editar aquele branch.

## 1. Regras puras + testes (`src/lib/domain/search.ts`, novo `recent-searches.ts`)

- `parseSearchTab(raw)` → `'tudo' | 'albuns' | 'musicas' | 'pessoas'` e `buildSearchHref(...)` (hoje dentro da página).
- `isSimilarResult(query, fields)`: `normalizeMatchText`; palavra casa por prefixo ou distância de edição ≤1 (4 a 7 letras) ou
  ≤2 (8 ou mais); também comparar sem espaços ("ac/dc" e "acdc"). Pelo menos metade das palavras. Texto ou resultado que
  normaliza para vazio conta como parecido.
  Casos: "gau costa", "acdc", "zzxqwv" contra "MONTAGEM BATIMENTO / DJ FRIZER", "кино", "discovery daft punk".
- `orderSearchSections(...)`: pessoas primeiro, músicas antes de álbuns, `@`. `dedupeSongs(...)`.
- `recent-searches.ts`: acrescentar, apagar, limitar a 5, ler JSON inválido como lista vazia. Tudo puro.

## 2. Dados e ação

- Novo `src/lib/data/search.ts` (server-only): `getSearchAlbumStates(supabase, viewerId, deezerIds)` com id local, nota, ano e
  `inQueue` (via `isQueueItemVisible`), em poucas consultas e sem N+1; pode estender `getViewerMatchesByDeezerIds`.
  `runUnifiedSearch(...)` faz as quatro buscas em paralelo e devolve um resultado ou erro **por fonte**.
- Ação de pôr na fila por id do Deezer: `addArtistDeezerAlbumToQueueAction` já faz isso. Reusar, com um nome neutro em
  `src/lib/actions/queue.ts` se ficar mais claro, sem duplicar o código. Para disco local, `toggleListenQueueAction(id, true)`.
- Em alta do estado inicial: `getTrendingPageData(..., 'avaliados')`, que já traz `viewerScore` e `inQueue`.

## 3. Componentes (`src/components/search/`)

- `search-controls.tsx` (cliente): campo, ×, filtros, espera de 350 ms e navegação em `useTransition`. O valor do campo é
  estado local; só sincroniza com a URL quando o `q` muda para algo que o próprio componente não pediu (voltar, avançar,
  busca recente). Uma navegação por filtro, × ou Enter cancela a espera. Limpar devolve o foco ao campo.
- O esmaecido precisa do `isPending` do campo: um provedor cliente pequeno em volta dos resultados.
- `search-album-tile.tsx` + `search-cover-action.tsx` (cliente): usados nos resultados e no Em alta. Conferir que
  `revalidatePath` depois do `+` não remonta a grade nem perde o foco.
- `recent-searches.tsx` (cliente): `useSyncExternalStore` sobre `localStorage`, chave `lado-b:buscas:<userId>`, instantâneo
  do servidor vazio (sem erro de hidratação), centro e coluna direita em sincronia. `localStorage` bloqueado não pode quebrar a tela.
- Registrar a busca: Enter e clique (captura) em link ou botão dentro dos resultados.
- `/login`: apagar as chaves `lado-b:buscas:*`, ao lado de `PushSignedOutCleanup`.
- Músicas, pessoas (com `FollowButton`) e artista em componentes próprios. Reusar `Cover`, `Avatar`, `List`, `ListRow`.

## 4. Página, coluna e esqueleto

- `src/app/(app)/buscar/page.tsx` só escolhe o modo e monta as seções; o modo grupo/rodada vai para um arquivo separado, com
  o comportamento de hoje.
- `src/app/(app)/@rail/buscar/page.tsx` no padrão de `@rail/em-alta`; `isSearchRailPath` em `app-nav.ts`, `RouteRail`,
  `resolveRightRail` e testes. Modos de grupo e rodada mostram a `TrendingRail` de sempre.
- `loading.tsx` no formato novo.
- Conferir os outros links para `/buscar` (grep): a chegada em Tudo precisa fazer sentido em cada um.

## 5. Textos

`messages/{pt-BR,en}/search.ts`. Apagar chaves sem uso, depois de um grep. Manter os rótulos das listas ("Resultados da busca de
álbuns", "Album search results" etc.), que os testes usam.

## 6. E2E

- Ajustar ao campo sem botão e ao Tudo: `m1`, `m2`, `m8f-phase-b-en`, `m8g-song-search`, `artist-page`, `round-close-early`.
- Novo `tests/e2e/search.spec.ts`: digitar mostra resultados sem Enter; tudo junto; `+` vira ✓ e aparece na fila (limpar no
  fim); recentes entram, repetem, apagam e somem ao sair; sem sentido mostra "Nada com"; `@theo` traz a pessoa primeiro; voltar do
  navegador restaura o campo; modo grupo só com álbuns; 375 px sem rolagem lateral.
- `m8a-a11y`: incluir o estado inicial, Tudo, cada filtro e "nada encontrado".

## Pronto quando

`pnpm lint && pnpm typecheck && pnpm test && pnpm build` passam, assim como os e2e acima mais `rating-flow`, `m3`, `m8a-tracks`,
`profile-top-picker`, `trending` e `p3-design-review`. `round-close-early` já falhava em `round-reveal` no master: basta não falhar antes
disso. Relatar os resultados reais e o que ficou de fora.

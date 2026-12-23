# Plano: rework do Match e dos Seguidores (A)

Spec: [2026-12-23-match-seguidores-rework-design](../specs/2026-12-23-match-seguidores-rework-design.md). Em conflito, vale o spec.
Um commit por etapa, em pt-BR, `Match: descrição` ou `Seguidores: descrição`. Antes de usar APIs do Next, ler o guia em
`node_modules/next/dist/docs/`. **Sem migração.** Nunca ler nem usar `.env.prod.local`, não imprimir `.env*`. Não fazer push.

**Base:** `git merge t3/rework-descobrir-em-alta` no próprio branch antes de tudo (estado da fila, `@rail`). Não editar aquele
branch. A Buscar está sendo feita em paralelo e também mexe em `app-nav.ts` e `route-rail.tsx`: mudanças pequenas e só de acréscimo ali.

## 1. Regras puras + testes (`src/lib/domain/match.ts`)

- `getMatchPhraseKey(finalMatch, maxClash)`: chave da frase; testar as bordas (49/50, 69/70, 84/85; 1,5 e 2,5; nulos).
- `pickMatchHighlight(agreements, clashes)`: `{ kind: 'clash' | 'shared' | null, item }`, mais as listas sem o item destacado.
- `splitMatchGenres(...)` e `getSuggestionTone(scores)` ("amou" ou "gostou").

## 2. Dados (`src/lib/data/match.ts`)

- `getSuggestedCommonAlbums`: aceitar nota mínima e devolver `inQueue` (`isQueueItemVisible`). O limite de 30 discos da outra pessoa
  pode esconder sugestões quando você já avaliou os 30: buscar até achar o suficiente ou acabar, com um teto razoável.
- Um carregador com `cache()` usado pela página e pela coluna, para não consultar duas vezes.
- `getMatchesWithPeople(supabase, viewerId, ids)`: até 24 `match_between`, em lotes de no máximo 6 por vez; falha de um vira `null`.

## 3. Match

- Componentes em `src/components/match/`; a página só monta. Botão de fila: reusar o do Em alta/Descobrir, não criar outro.
- `src/app/(app)/@rail/match/[username]/page.tsx` no padrão das outras colunas; `isMatchRailPath`, `resolveRightRail`, `RouteRail`, testes.
  Perfil inexistente ou o seu próprio: a coluna não quebra.
- `loading.tsx` no formato novo. Conferir `revalidatePath` do + Fila: não pode remontar a tela nem perder o foco.

## 4. Seguidores e Seguindo

- Um componente compartilhado para as duas rotas (cabeçalho, abas, lista); contagens de `getProfileFollowCounts`.
- `FollowButton`: propriedades novas e opcionais para o tom claro e o rótulo "Seguir de volta". Os outros usos não mudam.
- Match em `Suspense` por lista, com `@username` como provisório e sem pulo de layout.

## 5. Textos

`messages/{pt-BR,en}/{match,profile}.ts`, com plurais do catálogo. Apagar chaves sem uso, depois de um grep.

## 6. Testes

- E2E a ajustar: `m1` e `m8a-public-profile` (título da lista), `m4`, `m8f-i18n-phase-d`, `m8a-a11y`.
- Novo `tests/e2e/match-followers.spec.ts`: destaque antes de "Vocês concordam"; + Fila vira "Na fila" (limpar no fim); abas; seguir de
  volta e desfazer (restaurar o estado); número abre a comparação; visitante sem botões; 375 px sem rolagem lateral; coluna em 1440 px.
- `tests/db`: nota escondida numa rodada às cegas não sai em `match_details` nem nas sugestões (se ainda não estiver coberto).

## Pronto quando

`pnpm lint && pnpm typecheck && pnpm test && pnpm build` passam, assim como os e2e acima mais `m7` (cartão do match). Relatar os
resultados reais e o que ficou de fora.

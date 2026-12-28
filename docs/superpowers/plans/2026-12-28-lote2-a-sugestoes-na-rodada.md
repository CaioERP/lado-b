# Lote 2A: Sugestões na vez de escolher Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Quem está na vez de escolher vê discos da própria Fila e das indicações do grupo antes de buscar.

**Architecture:** Uma função pura decide o que entra em cada seção; um carregador lê Fila, indicações e discos já usados com a sessão do usuário; a tela reaproveita a linha de resultado da busca, extraída para um componente.

**Tech Stack:** Next.js 16, React 19, Supabase, Tailwind 4, Vitest, Playwright.

**Spec:** [2026-12-28-escolher-e-compartilhar-design](../specs/2026-12-28-escolher-e-compartilhar-design.md), parte A.

## Global Constraints

- Ler o guia em `node_modules/next/dist/docs/` antes de usar API do Next. pnpm, nunca npm. Sem dependência nova, sem migração.
- Todo texto visível no i18n, pt-BR e en, só no namespace `search`. Alvos de 44 px. Direção em `docs/DESIGN.md`.
- 5 linhas visíveis por seção, no máximo 30. Nunca mostrar notas de outras pessoas nas sugestões.
- Nunca ler `.env.prod.local`, nunca imprimir `.env*`, nunca fazer push.
- Outra frente trabalha em paralelo. Não tocar em: `round-reveal.tsx`, página da rodada, `lib/domain/round.ts`, `lib/domain/retention.ts`, `api/cards`, `tests/e2e/m7.spec.ts`, i18n `cards`/`rounds`/`social`.
- Um commit por tarefa, pt-BR, `Área: descrição`.

## Review Focus

- Disco já usado em rodada deste grupo está na Fila: não é sugerido. (Tarefa 1)
- Mesmo disco na Fila e nas indicações: aparece uma vez. (Tarefa 1)
- Uma das leituras falha: a outra seção aparece e a busca funciona. (Tarefa 2)
- Se falhar a leitura dos discos já usados: nenhuma sugestão, em vez de sugerir repetido. (Tarefa 2)
- Vez expirada ou de outra pessoa (contexto nulo): nenhuma sugestão. (Tarefa 3)

---

### Task 1: Regra das sugestões

**Files:**

- Create: `src/lib/domain/round-suggestions.ts`
- Test: `src/lib/domain/round-suggestions.test.ts`

**Interfaces (produces):**

```ts
export const ROUND_SUGGESTIONS_VISIBLE = 5;
export const ROUND_SUGGESTIONS_MAX = 30;
export interface RoundSuggestion {
  albumId: string;
  deezerId: number;
  title: string;
  artist: string;
  year: number | null;
  coverUrl: string | null;
  viewerScore: number | null;
  suggestedBy: string | null; // display name
}
export interface RoundIndicationCandidate extends RoundSuggestion {
  ratedCount: number;
  addedAt: string;
}
export function buildRoundSuggestions(input: {
  queue: readonly RoundSuggestion[];
  indications: readonly RoundIndicationCandidate[];
  playedAlbumIds: ReadonlySet<string>;
}): { queue: RoundSuggestion[]; indications: RoundSuggestion[] };
```

- [ ] **Step 1: Testes que falham.** Casos, cada um com `toEqual` nos `albumId`: tira os já usados das duas listas; disco nas duas fica só em `queue`; `queue` mantém a ordem recebida; `indications` ordena por `ratedCount` crescente e, no empate, `addedAt` decrescente; cada lista para em 30; entradas vazias devolvem listas vazias; não altera os arrays recebidos.
- [ ] **Step 2:** `pnpm test:unit src/lib/domain/round-suggestions.test.ts` → FAIL (módulo não existe).
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Rodar de novo → PASS.
- [ ] **Step 5:** Commit `Rodada: regra das sugestões de disco`.

### Task 2: Carregador

**Files:**

- Create: `src/lib/data/round-suggestions.ts`
- Modify: `src/lib/data/reviews.ts` (`ListenQueueItem.album` ganha `deezerId: number`; incluir `deezer_id` no select de `getViewerListenQueue`)
- Test: `src/lib/data/round-suggestions.test.ts` (cliente Supabase falso, como nos testes que já existem em `src/lib/data/`; se não houver nenhum, teste só a combinação dos resultados numa função exportada)

**Interfaces:**

- Consumes: `buildRoundSuggestions`, `getViewerListenQueue`.
- Produces: `getRoundPickSuggestions(supabase, groupId, viewerId): Promise<{ queue: RoundSuggestion[]; indications: RoundSuggestion[] }>`

- [ ] **Step 1:** Implementar com três leituras em paralelo: `getViewerListenQueue`; `group_album_stats` do grupo (`album_id, deezer_id, title, artist, year, cover_url, added_by_display_name, added_at, rated_count, viewer_score`); `rounds` do grupo com `album_id` não nulo. `suggestedBy` é `recommendedBy.displayName` na Fila e `added_by_display_name` nas indicações, ou null quando `added_by` é o próprio usuário. Não selecionar `average_score`.
- [ ] **Step 2:** Erro em `rounds` → devolve as duas listas vazias. Erro em `group_album_stats` → `indications` vazia e `queue` normal. Testar os dois casos.
- [ ] **Step 3:** `pnpm typecheck && pnpm test:unit` → PASS.
- [ ] **Step 4:** Commit `Rodada: carregar sugestões da fila e das indicações`.

### Task 3: Tela

**Files:**

- Create: `src/app/(app)/buscar/round-pick-suggestions.tsx`, `src/app/(app)/buscar/group-album-row.tsx`
- Modify: `src/app/(app)/buscar/group-round-search.tsx`, `src/lib/i18n/messages/{pt-BR,en}/search.ts`
- Test: `tests/e2e/round-pick-suggestions.spec.ts`

- [ ] **Step 1:** Extrair a `<li>` de resultado de `group-round-search.tsx` para `GroupAlbumRow` (componente de servidor; recebe os dados do disco, `membersRatedLabel`, `suggestedBy?: string | null` e `action: ReactNode`). A tela de resultados fica idêntica.
- [ ] **Step 2:** Em `GroupRoundSearchView`, quando `!query && roundPickContext`, carregar `getRoundPickSuggestions` e depois `getMembersWhoRatedByDeezerIds` com os ids sugeridos. Não carregar nada disso quando há busca nem no modo de só adicionar ao grupo.
- [ ] **Step 3:** `RoundPickSuggestions` mostra as duas seções com `h2` e `List` com `aria-label` igual ao título; 5 linhas e o resto num `<details>` (padrão visual de `src/components/home/home-feed.tsx`). `data-testid="round-pick-suggestions"`. Acima das seções, o texto de instrução de hoje continua. Com as duas vazias, a tela fica como hoje.
- [ ] **Step 4:** Textos:

| Chave                                  | pt-BR               | en                  |
| -------------------------------------- | ------------------- | ------------------- |
| `suggestionsQueueHeading`              | Da sua fila         | From your queue     |
| `suggestionsIndicationsHeading`        | Indicações do grupo | Group suggestions   |
| `suggestedByName`                      | Indicado por {name} | Suggested by {name} |
| `suggestionsShowMore` (plural `count`) | Ver mais {count}    | Show {count} more   |

- [ ] **Step 5:** E2e, usando grupo temporário com rodadas ligadas criado pela interface (copiar o jeito de `tests/e2e/p3-design-review.spec.ts`, inclusive a exclusão do grupo no `finally`): indicar "Rumours" no grupo; abrir a escolha pelo link da rodada 1; ver "Indicações do grupo" com Rumours; buscar "Blonde" esconde `round-pick-suggestions`; limpar traz de volta; escolher Rumours pela sugestão e confirmar leva a `/grupos/<id>/rodadas/1` com Rumours no título.
- [ ] **Step 6:** `pnpm lint && pnpm typecheck && pnpm test:unit` → sem erros. Se não der para rodar o e2e no seu worktree (falta `.env.local`), diga isso no relatório; não invente resultado.
- [ ] **Step 7:** Commit `Rodada: sugestões da fila e das indicações na escolha`.

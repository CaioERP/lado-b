# Lote 2B: Card da rodada Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Compartilhar o resultado de uma rodada encerrada como imagem.

**Architecture:** Funções puras montam o conteúdo do card; a rota `GET /api/cards/round/[roundId]` usa a sessão de quem pede e desenha com `next/og`, como o card de avaliação; o botão é o `ShareCardButton` que já existe.

**Tech Stack:** Next.js 16 (`ImageResponse`), Supabase, Vitest, Playwright.

**Spec:** [2026-12-28-escolher-e-compartilhar-design](../specs/2026-12-28-escolher-e-compartilhar-design.md), parte B.

## Global Constraints

- Ler o guia em `node_modules/next/dist/docs/` antes de usar API do Next. pnpm, nunca npm. Sem dependência nova, sem migração.
- Todo texto visível no i18n, pt-BR e en: textos da imagem em `cards`, textos do botão em `rounds`. Direção em `docs/DESIGN.md`.
- Só rodada `closed` com 2 notas ou mais. Aberta, sem disco, inexistente ou de grupo alheio: 404, sempre a mesma resposta. Nunca usar a service role nesta rota.
- Nota do grupo em `CARD_COLORS.contraponto`; lima não aparece em nota.
- Nunca ler `.env.prod.local`, nunca imprimir `.env*`, nunca fazer push.
- Outra frente trabalha em paralelo. Não tocar em: `src/app/(app)/buscar/`, `lib/data/reviews.ts`, i18n `search`.
- Um commit por tarefa, pt-BR, `Área: descrição`.

## Review Focus

- Rodada aberta pedida por quem já avaliou: 404, para não vazar notas. (Tarefa 2)
- Só 2 notas, ou empate de três: sem "quem mais discordou". (Tarefa 1)
- Alguém saiu do grupo depois da rodada: contam as mesmas notas que a página da rodada mostra. (Tarefa 2)
- Nome de grupo, de pessoa ou título muito longos: cortados, sem estourar a imagem. (Tarefa 2)
- Capa fora do ar: card sai com o disco desenhado, sem erro. (Tarefa 2)

---

### Task 1: Conteúdo do card

**Files:**

- Create: `src/lib/domain/round-card.ts`
- Modify: `src/lib/domain/retention.ts` (`buildCardDownloadFilename` aceita `'rodada'`)
- Test: `src/lib/domain/round-card.test.ts`

**Interfaces (produces):**

```ts
export const ROUND_CARD_MIN_RATINGS = 2;
export const ROUND_OUTLIER_MIN_RATINGS = 3;
export const ROUND_OUTLIER_MIN_DISTANCE = 1;
export function findRoundOutliers<T extends { score: number }>(ratings: readonly T[]): T[];
export type RoundCardHighlight<T> =
  | { kind: 'outliers'; people: T[] }
  | { kind: 'range'; min: number; max: number }
  | { kind: 'unanimous'; score: number };
export function resolveRoundCardHighlight<T extends { score: number }>(
  ratings: readonly T[],
): RoundCardHighlight<T> | null;
export function canShareRoundCard(state: RoundState, ratingCount: number): boolean;
```

- [ ] **Step 1: Testes que falham.** `findRoundOutliers` (média exata, tolerância de 1e-9 nas comparações): `[8,8,8,4]` → a nota 4; `[5,7,9]` → 5 e 9; `[9,4]` → vazio; `[7,7.5,8]` → vazio (distância menor que 1); `[2,2,2,8,8,8]` → vazio (empate de mais de dois); `[7,7,8.5]` → 8,5 (distância exatamente 1). `resolveRoundCardHighlight`: `[]` → null; `[8,8]` → unanimous 8; `[7,8]` → range 7 a 8; `[8,8,8,4]` → outliers. `canShareRoundCard`: `closed` com 2 → true; `closed` com 1, `open` com 5 e `awaiting_pick` com 0 → false.
- [ ] **Step 2:** `pnpm test:unit src/lib/domain/round-card.test.ts` → FAIL.
- [ ] **Step 3:** Implementar. **Step 4:** Rodar de novo → PASS.
- [ ] **Step 5:** Commit `Cards: conteúdo do card da rodada`.

### Task 2: Rota da imagem

**Files:**

- Create: `src/app/api/cards/round/[roundId]/route.tsx`
- Modify: `src/lib/data/rounds.ts` (nova `getRoundCardData(supabase, roundId, viewerId)`), `src/lib/i18n/messages/{pt-BR,en}/cards.ts`
- Test: `tests/e2e/m7.spec.ts`

- [ ] **Step 1:** `getRoundCardData`: valida o uuid, lê `group_id` e `number` da rodada pela sessão, chama `getRoundPageData` (mesma fonte da página, já checa se é membro) e devolve null se `!canShareRoundCard(state, comparison.ratingCount)`. Retorno: `{ roundNumber, groupName, album: { title, artist, year, coverUrl }, mean, ratedCount, memberCount, ratings: { displayName, avatarColor, score }[] }`. `mean` é a nota do grupo quando completa; senão, `comparison.mean`.
- [ ] **Step 2:** Rota no molde de `src/app/api/cards/review/[reviewId]/route.tsx`: mesmas respostas 503/401/404, `CARD_WIDTH`×`CARD_HEIGHT`, fontes, capa com reserva, `Cache-Control: private, no-store`. Conteúdo e ordem conforme a spec, parte B. Cortes: título 64, artista 52, pessoa 28, grupo 40 caracteres. No Satori, todo `div` com mais de um filho precisa de `display: 'flex'`.
- [ ] **Step 3:** Textos em `cards`:

| Chave                 | pt-BR                        | en                         |
| --------------------- | ---------------------------- | -------------------------- |
| `roundBadge`          | Rodada {number}              | Round {number}             |
| `roundGroupAverage`   | média do grupo               | group average              |
| `roundRatedOfTotal`   | {rated} de {total} avaliaram | {rated} of {total} rated   |
| `roundOutlierHeading` | Quem mais discordou          | Furthest from the group    |
| `roundScoreRange`     | Notas de {min} a {max}       | Scores from {min} to {max} |
| `roundUnanimous`      | Todo mundo deu {score}       | Everyone gave it {score}   |
| `errRoundNotFound`    | Rodada não encontrada        | Round not found            |

- [ ] **Step 4:** E2e em `m7.spec.ts`, no teste dos cards: Você pede o card da Rodada 1 de Domingo de Disco → 200 e PNG; Nina, que já avaliou a Rodada 5 aberta, pede o card dela → 404; Theo, fora do Clube do vinil, pede o card de uma rodada encerrada desse grupo → 404 (se o grupo não tiver rodada encerrada na demonstração, use um grupo do qual Theo não faça parte e que tenha). O id da rodada vem de `data-round-id`, que a Tarefa 3 põe no resumo da rodada.
- [ ] **Step 5:** `pnpm typecheck && pnpm lint` → sem erros. Commit `Cards: imagem do resultado da rodada`.

### Task 3: Botão na rodada

**Files:**

- Modify: `src/app/(app)/grupos/[id]/rodadas/[number]/round-reveal.tsx`, `src/app/(app)/grupos/[id]/rodadas/[number]/page.tsx`, `src/lib/i18n/messages/{pt-BR,en}/rounds.ts`

- [ ] **Step 1:** `RoundReveal` recebe `roundId`, `albumTitle`; `data-round-id={roundId}` em `round-group-card`. Quando `canShareRoundCard(roundState, ratingCount)`, mostra `ShareCardButton` (`variant="secondary"`, `compactOnMobile`) no fim do cartão de resumo, alinhado à direita, com linha divisória igual à da faixa favorita. `cardUrl` = `/api/cards/round/<roundId>`; arquivo por `buildCardDownloadFilename('rodada', `${groupName}-${roundNumber}`)`.
- [ ] **Step 2:** Incluir `cards` nos namespaces do cliente quando as notas estão visíveis.
- [ ] **Step 3:** Textos em `rounds`: `shareCardTitle` = "Rodada {number} · {groupName}" / "Round {number} · {groupName}"; `shareCardText` = "{groupName} ouviu {albumTitle} na rodada {number}. Olha o resultado:" / "{groupName} listened to {albumTitle} in round {number}. Here's how it went:".
- [ ] **Step 4:** `pnpm lint && pnpm typecheck && pnpm test:unit` → sem erros. Se não der para rodar o e2e no seu worktree (falta `.env.local`), diga isso no relatório; não invente resultado.
- [ ] **Step 5:** Commit `Rodada: compartilhar o resultado`.

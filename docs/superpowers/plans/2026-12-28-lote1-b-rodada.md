# Lote 1B: Rodada e Avaliação Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dizer o que vem depois da rodada, confirmar a nota e não perder o que a pessoa escreveu.

**Architecture:** A decisão sobre a próxima rodada é uma função pura alimentada pela rodada `number + 1`. O rascunho fica num módulo de domínio (formato e validação) e num hook que lê e grava no `localStorage`. A confirmação atravessa a troca de tela pelo `sessionStorage`.

**Tech Stack:** Next.js 16, React 19, Tailwind 4, Supabase, Vitest.

**Spec:** [2026-12-28-depois-da-nota-design](../specs/2026-12-28-depois-da-nota-design.md), parte B.

## Global Constraints

- Ler o guia em `node_modules/next/dist/docs/` antes de usar API do Next. pnpm, nunca npm. Sem dependência nova, sem migração.
- Todo texto visível no i18n, pt-BR e en, só nos namespaces `rounds`, `reveal` e `review`. Alvos de 44 px. Direção em `docs/DESIGN.md`: uma única ação lima por tela.
- O "às cegas" não muda: nada de nota, média ou contagem nova antes de `canSeeScores`.
- Nunca ler `.env.prod.local`, nunca imprimir `.env*`, nunca fazer push.
- Outras frentes trabalham em paralelo. Não tocar em: `review-social-bar.tsx`, `lib/domain/social.ts`, página do grupo, feed, layout.
- Um commit por tarefa, pt-BR, `Área: descrição`.

## Review Focus

- Rodada antiga encerrada: aponta para a rodada seguinte real, nunca para "vez de" alguém calculado. (Tarefa 1)
- Rascunho gravado e nota publicada em outro aparelho: o rascunho velho não sobrescreve a nota nova. (Tarefa 3)
- `localStorage` bloqueado, cheio ou com conteúdo inválido: a ficha funciona como hoje. (Tarefa 3)
- Duas contas no mesmo navegador: uma nunca vê o rascunho da outra. (Tarefa 3)
- Recarregar depois de publicar: a confirmação não aparece de novo. (Tarefa 2)

---

### Task 1: Próxima rodada e prazo perdido

**Files:**

- Modify: `src/lib/domain/round.ts`, `src/lib/data/rounds.ts` (`getRoundPageData`), `src/app/(app)/grupos/[id]/rodadas/[number]/page.tsx`, i18n `rounds`
- Create: `src/components/rounds/round-next-notice.tsx`
- Test: `src/lib/domain/round.test.ts`

**Interfaces:**

- Produces:

```ts
export type NextRoundNotice =
  | { kind: 'your_turn'; roundNumber: number }
  | { kind: 'other_turn'; roundNumber: number; pickerName: string }
  | { kind: 'waiting_pick'; roundNumber: number } // rodada existe, sem picker conhecido
  | { kind: 'started'; roundNumber: number } // já tem disco (aberta ou encerrada)
  | { kind: 'predicted'; pickerName: string; isViewer: boolean }; // rodada ainda não existe
export function resolveNextRoundNotice(input: {
  state: RoundState;
  viewerId: string;
  roundsEnabled: boolean;
  nextRound: {
    number: number;
    state: RoundState;
    pickerId: string | null;
    pickerName: string | null;
  } | null;
  predictedPicker: { userId: string; displayName: string } | null;
}): NextRoundNotice | null;
```

- `RoundPageData` ganha `nextRound` (o formato acima), buscado por `group_id` + `number + 1` só quando a rodada está encerrada.

- [ ] Testes: um por `kind`; `null` quando a rodada não está encerrada e quando não há próxima nem previsão ou `roundsEnabled` é falso.
- [ ] Mostrar `RoundNextNotice` (`data-testid="round-next-notice"`) logo abaixo do cabeçalho da rodada encerrada, com ou sem avaliações. Uma linha, ação neutra, link para `/grupos/<id>/rodadas/<n>`; `predicted` não tem link. Textos:

| kind         | pt-BR                                                      | en                                                         |
| ------------ | ---------------------------------------------------------- | ---------------------------------------------------------- |
| your_turn    | Sua vez de escolher o disco da rodada {n} · Escolher disco | Your turn to pick the record for round {n} · Pick a record |
| other_turn   | Próxima: vez de {name} · Ver rodada {n}                    | Next: {name}'s turn · See round {n}                        |
| waiting_pick | Próxima rodada esperando a escolha · Ver rodada {n}        | Next round is waiting for a pick · See round {n}           |
| started      | A rodada {n} já começou · Ver rodada {n}                   | Round {n} has already started · See round {n}              |
| predicted    | Próxima: vez de {name} / Próxima: sua vez                  | Next: {name}'s turn / Next: your turn                      |

- [ ] Rodada encerrada e `!viewerHasReviewed`: mostrar "Você não deu nota nesta rodada. Ainda dá para avaliar o disco." / "You didn't rate this round. You can still rate the record." com o `rateAlbumCta` que já existe, também quando há avaliações de outros. Link `/album/<id>?avaliar=1`, que já abre a ficha. Essa é a ação lima da tela nesse caso.
- [ ] `pnpm lint && pnpm typecheck && pnpm test:unit`. Commit.

### Task 2: Confirmação ao publicar

**Files:**

- Create: `src/lib/ui/round-published-flag.ts`, `src/components/rounds/round-published-notice.tsx`
- Modify: `round-rating-sheet.tsx`, `round-reveal.tsx`, `src/app/(app)/album/[id]/album-rating-context.tsx` (quando publicar leva à rodada), i18n `reveal`
- Test: `src/lib/ui/round-published-flag.test.ts`

**Interfaces:**

- Produces: `markRoundPublished(groupId: string, roundNumber: number): void`; `consumeRoundPublished(groupId: string, roundNumber: number): boolean` (lê e apaga). Falha de storage: não faz nada / `false`.

- [ ] Testes: marcar e consumir → `true`, depois `false`; outra rodada → `false`; storage que lança → `false`.
- [ ] No topo do resultado, `role="status"`: "Nota publicada. Agora você vê as notas do grupo." / "Rating published. Now you can see the group's ratings." A região `status` existe vazia antes do texto entrar, para ser anunciada. Só na primeira publicação, não na edição.
- [ ] `pnpm lint && pnpm typecheck && pnpm test:unit`. Commit.

### Task 3: Rascunho que não se perde

**Files:**

- Create: `src/lib/domain/review-draft-storage.ts`, `src/components/reviews/use-review-draft.ts`, `src/components/reviews/review-drafts-cleanup.tsx`
- Modify: `rating-sheet.tsx`, `round-rating-sheet.tsx`, `album-rating-context.tsx`, `fila/queue-shelf.tsx` e as páginas que os renderizam (só para passar `viewerId`), página de login (ao lado de `RecentSearchesSignedOutCleanup`), i18n `review`
- Test: `src/lib/domain/review-draft-storage.test.ts`

**Interfaces:**

- Consumes: `ReviewDraft`, `ReviewDraftBaseline`, `createReviewDraft`, `isReviewDraftDirty` de `src/lib/domain/rating-sheet.ts`.
- Produces:
  - `REVIEW_DRAFT_STORAGE_PREFIX = 'lado-b:rascunho:'`; `reviewDraftStorageKey(userId, albumId)`.
  - `serializeReviewDraft(draft, baseline, nowMs): string`; `parseReviewDraft(raw: string | null, baseline, nowMs): ReviewDraft | null`. Devolve `null` se o JSON ou algum campo for inválido (nota fora da escala, marcação desconhecida, texto acima do limite do app), se a avaliação salva mudou desde o rascunho, ou se tem mais de 30 dias.
  - `useReviewDraft({ viewerId, albumId, baseline }): { draft; setDraft; resetDraft(baseline) }`.

- [ ] Testes de ida e volta e de cada motivo de `null`.
- [ ] Hook: primeira renderização igual à do servidor (`createReviewDraft(baseline)`); lê o storage em efeito; grava com espera curta e também em `pagehide`; apaga quando o rascunho deixa de estar sujo, ao publicar e ao apagar a avaliação. Troca de `albumId` não mistura rascunhos.
- [ ] Usar o hook nos três lugares. O selo de rascunho do álbum aparece também depois de recarregar.
- [ ] `unsavedConfirmBody`: "Seu rascunho fica guardado neste aparelho." / "Your draft stays saved on this device."
- [ ] A limpeza na tela de login apaga todas as chaves com o prefixo.
- [ ] `pnpm lint && pnpm typecheck && pnpm test:unit`. Commit.
- [ ] Acrescentar ao `tests/e2e/rating-flow.spec.ts`: escrever, recarregar, reabrir e ver o texto. Não rodar e2e aqui: ele roda na integração.

**Pronto quando:** as três tarefas estão commitadas, com a saída real dos comandos no relato.

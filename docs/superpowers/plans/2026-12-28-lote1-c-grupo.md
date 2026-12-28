# Lote 1C: Página do Grupo Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mostrar a ordem de escolha a todos, guiar o grupo novo e tirar repetição da página do grupo.

**Architecture:** A ordem é uma função pura sobre `detail.members`, que já chega a qualquer membro. Os blocos novos são componentes de servidor na aba Rodadas.

**Tech Stack:** Next.js 16, React 19, Tailwind 4, Vitest.

**Spec:** [2026-12-28-depois-da-nota-design](../specs/2026-12-28-depois-da-nota-design.md), parte C.

## Global Constraints

- Ler o guia em `node_modules/next/dist/docs/` antes de usar API do Next. pnpm, nunca npm. Sem dependência nova, sem migração.
- Todo texto visível no i18n, pt-BR e en, só no namespace `groups`. Alvos de 44 px. Direção em `docs/DESIGN.md`: uma única ação lima por tela.
- Nunca ler `.env.prod.local`, nunca imprimir `.env*`, nunca fazer push.
- Outras frentes trabalham em paralelo. Não tocar em: `lib/domain/round.ts`, página da rodada, componentes sociais, feed, layout.
- Um commit por tarefa, pt-BR, `Área: descrição`.

## Review Focus

- Quem escolheu a rodada atual saiu do grupo: o próximo continua certo, sem erro. (Tarefa 1)
- Membro novo entra no meio do rodízio: aparece no lugar dele. (Tarefa 1)
- Grupo com as rodadas desligadas ou com uma só pessoa: nada de "próximo" enganoso. (Tarefa 1)
- Membro comum num grupo novo: não vê passo que não pode fazer. (Tarefa 2)
- Dupla do próprio usuário abaixo da 5ª posição: continua em "Seus matches" e na lista completa, com o número certo. (Tarefa 3)

---

### Task 1: Ordem de escolha para todos

**Files:**

- Modify: `src/lib/domain/group-page.ts`, `src/app/(app)/grupos/[id]/page.tsx`, i18n `groups`
- Create: `src/components/groups/group-picker-order.tsx`
- Test: `src/lib/domain/group-page.test.ts`

**Interfaces:**

- Consumes: `findNextPickerInRotation(membersInRotationOrder, currentPickerId, currentPickerRotationOrder)` de `src/lib/domain/round.ts`, sem alterar.
- Produces:

```ts
export type PickerOrderStatus = 'picking' | 'picked' | 'next' | null;
export function buildPickerOrder<
  T extends { userId: string; displayName: string; rotationOrder: number },
>(
  members: readonly T[],
  current: {
    state: RoundState;
    pickerId: string | null;
    pickerRotationOrder: number | null;
  } | null,
): Array<{ member: T; position: number; status: PickerOrderStatus }>;
```

`picking`: rodada mais recente esperando a escolha dessa pessoa. `picked`: rodada aberta com disco dessa pessoa. `next`: quem vem depois. Sem rodada, `next` é o primeiro. Com um membro só, ninguém é `next`. Se `GroupRoundListItem` não trouxer `pickerRotationOrder`, incluir o campo no select existente de `getGroupRoundsOverview`.

- [ ] Testes: cada status; volta ao começo da lista; picker que saiu do grupo (usa `pickerRotationOrder`); entrada fora de ordem sai ordenada; um membro; sem rodada.
- [ ] `GroupPickerOrder` (`data-testid="group-picker-order"`) na aba Rodadas, entre o card da rodada e o histórico, para qualquer papel, quando as rodadas estão ligadas e há 2 ou mais membros. `<details>` fechado: o resumo diz "Ordem de escolha" e "Próxima: {name}" (ou "Próxima: você"). Aberto: `<ol>` com posição, avatar, nome com link para o perfil, "você" no próprio e o status em texto: "Escolhendo agora", "Escolheu esta rodada", "Próxima vez". Inglês: "Picking order", "Next: {name}", "Next: you", "Picking now", "Picked this round", "Up next".
- [ ] `pnpm lint && pnpm typecheck && pnpm test:unit`. Commit.

### Task 2: Primeiros passos e card só na aba Rodadas

**Files:**

- Modify: `src/app/(app)/grupos/[id]/page.tsx`, i18n `groups`
- Create: `src/components/groups/group-first-steps.tsx`

- [ ] `FeaturedRoundCard` passa para dentro da aba Rodadas, no topo. As outras abas não o mostram. `getGroupRoundsOverview` continua sendo chamado, porque as indicações dependem dele.
- [ ] Sem nenhuma rodada e com `canManage`: `GroupFirstSteps` (`data-testid="group-first-steps"`) no lugar do texto vazio. Título "Primeiros passos" / "First steps" e lista numerada:
  1. "Convide a turma" / "Invite your friends" → `/grupos/<id>/configuracoes#convites`. Feito quando há 2 ou mais membros.
  2. "Comece a primeira rodada" / "Start the first round" → `/grupos/<id>/configuracoes#rodadas`. Feito quando as rodadas estão ligadas.
     Cada passo tem uma linha de explicação. O primeiro passo por fazer é a ação lima; o feito mostra "Feito" / "Done" em texto e perde o botão. Membro comum continua com o texto vazio atual.
- [ ] Corrigir `emptyStep3`: "Sua nota libera as dos outros. Quando a rodada fecha, todo mundo vê e a conversa começa." / "Your rating unlocks everyone else's. When the round closes, everyone sees them and the conversation starts."
- [ ] Rever `tests/e2e/m5.spec.ts` e `p3-design-review.spec.ts` (`featured-round-card`) e ajustar se dependem do card em outra aba. Não rodar e2e aqui: ele roda na integração.
- [ ] `pnpm lint && pnpm typecheck && pnpm test:unit`. Commit.

### Task 3: Ranking curto

**Files:**

- Modify: `src/components/groups/group-match-ranking.tsx`, i18n `groups`

- [ ] Mostrar 5 duplas. Com 6 ou mais, um `<details>` "Ver todas as {count} duplas" / "See all {count} pairs" traz as demais, num segundo `<ol start={6}>` com nome acessível próprio. A linha da dupla vira um componente único, usado nas duas listas. Com 5 ou menos, nada muda.
- [ ] `pnpm lint && pnpm typecheck && pnpm test:unit`. Commit.

**Pronto quando:** as três tarefas estão commitadas, com a saída real dos comandos no relato.

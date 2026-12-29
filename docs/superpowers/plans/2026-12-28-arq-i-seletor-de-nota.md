# Um seletor de nota só (Plano I)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A grade de notas 0–10 com ajuste de meio ponto passa a ser um componente só, usado pela folha de avaliação do disco e pelo seletor de cada faixa. Hoje o código está copiado nos dois lugares e a acessibilidade diverge: na folha é um `radiogroup` com setas; na faixa são botões `aria-pressed`, sem setas. As duas passam a ser `radiogroup` com setas.

**Architecture:** A lógica de teclado é pura e fica em `src/lib/domain/score.ts`, com teste unitário. O repositório não tem testes de componente. `src/components/ui/score-picker.tsx` (client) renderiza a grade, o foco itinerante e os botões −0.5/+0.5. Os rótulos vêm por props, já traduzidos por quem usa. A folha (`rating-sheet.tsx`) e a lista de faixas (`tracklist-section.tsx`) passam a usar o componente. Na faixa, cada mudança salva na hora; por isso o salvamento ganha a regra "a última escolha vence", e o seletor deixa de ser desativado enquanto salva.

**Tech Stack:** React 19 client components, Tailwind, vitest, Playwright.

**Origem:** achado da investigação de arquitetura de 28/12, escolhido pelo usuário.

## Global Constraints

- Visual igual ao de hoje em cada lugar: copie as classes atuais das células (exata / meio ponto / inativa) e dos botões de passo de cada variante, sem "unificar" estilo.
- Mudanças visíveis permitidas, e só estas:
  - na faixa, setas, Home e End passam a escolher a nota;
  - o grupo vira `radiogroup` com `role="radio"` e `aria-checked`;
  - o seletor fica habilitado enquanto salva, com `aria-busy` no grupo.
- Rótulos continuam os de hoje: folha `review.scoreRadiogroupAria` / `scoreOptionAria` / `decreaseHalfAria` / `increaseHalfAria`; faixa `album.trackPickerGroupAria` / `trackScoreOptionAria` / `trackDecreaseAria` / `trackIncreaseAria`.
- `data-testid="track-picker-<id>"` continua no contêiner da faixa, e o Escape continua fechando o seletor.
- pnpm; commits pt-BR `Área: descrição`; pronto = `pnpm lint && pnpm typecheck && pnpm test` + e2e listado.

## Review Focus

- Setas rápidas numa faixa (8 → 9 → 10): o valor salvo e mostrado no fim é 10. Se uma resposta intermediária falhar depois que a seguinte já deu certo, a nota não volta para um valor velho.
- Faixa sem nota: Tab entra na célula 0, e seta para a direita escolhe 1 e salva.
- Nota 9.5: a célula 9 fica marcada no estilo de meio ponto; seta para a direita vai a 10, e para a esquerda vai a 8 (inteiros, como a folha faz hoje).
- Nos limites 0 e 10, o botão de passo do lado correspondente fica desativado; sem nota, os dois ficam desativados.
- A folha embute a lista de faixas (`mode="embedded"`): dois `radiogroup` na mesma tela, cada um com o seu rótulo e o seu foco itinerante.

---

### Task 1: Teclado puro + componente `ScorePicker`

**Files:**

- Modify: `src/lib/domain/score.ts`
- Test: `src/lib/domain/score.test.ts`
- Create: `src/components/ui/score-picker.tsx`

**Interfaces:**

- Produces:
  - `export function integerScoreForKey(key: string, focusedInteger: number): number | null` em `score.ts`: `ArrowRight`/`ArrowUp` → `min(MAX_SCORE, focusedInteger + 1)`; `ArrowLeft`/`ArrowDown` → `max(MIN_SCORE, focusedInteger - 1)`; `Home` → `MIN_SCORE`; `End` → `MAX_SCORE`; qualquer outra tecla → `null`.
  - `export function scorePickerState(value: number | null): { activeInteger: number | null; hasHalfStep: boolean; tabbableInteger: number; canDecrease: boolean; canIncrease: boolean }` em `score.ts`. Regras:
    - `activeInteger = floor(value)`;
    - `hasHalfStep = value % 1 !== 0`;
    - `tabbableInteger = activeInteger ?? 0`;
    - `canDecrease = value !== null && value > MIN_SCORE`;
    - `canIncrease = value !== null && value < MAX_SCORE`.
  - `ScorePicker` em `src/components/ui/score-picker.tsx` (`'use client'`):
    ```ts
    interface ScorePickerProps {
      value: number | null;
      onChange: (next: number) => void;
      variant: 'sheet' | 'track';
      compact?: boolean; // 6 colunas (faixa na coluna lateral); padrão 11
      busy?: boolean; // aria-busy no grupo
      labels: {
        group: string;
        option: (value: number) => string;
        decrease: string;
        increase: string;
      };
      stepRowContent?: ReactNode; // 'sheet': entre −0.5 e +0.5; 'track': depois deles
    }
    ```
    Grupo `role="radiogroup"`, `aria-label={labels.group}`; células `role="radio"`, `aria-checked`, foco itinerante (`tabIndex` 0 só em `tabbableInteger`), clique → `onChange(value)`, tecla → `integerScoreForKey` + `onChange` + foco na célula nova. Botões de passo → `onChange(stepScore(value, ±1))`, desativados por `canDecrease`/`canIncrease`. Variante `sheet` usa `Button variant="secondary"` com as classes atuais da folha (`rating-sheet.tsx:468-508`); variante `track` usa os `<button>` com as classes atuais da faixa (`tracklist-section.tsx:605-636`).

- [ ] **Step 1: Teste que falha** em `score.test.ts`: `describe('integerScoreForKey')` com `('ArrowRight', 9) → 10`, `('ArrowRight', 10) → 10`, `('ArrowUp', 0) → 1`, `('ArrowLeft', 0) → 0`, `('ArrowDown', 5) → 4`, `('Home', 7) → 0`, `('End', 2) → 10`, `('Enter', 3) → null`; `describe('scorePickerState')` com `null → { activeInteger: null, hasHalfStep: false, tabbableInteger: 0, canDecrease: false, canIncrease: false }`, `9.5 → { 9, true, 9, true, true }`, `0 → canDecrease false`, `10 → canIncrease false`.
- [ ] **Step 2:** `pnpm vitest run --project unit src/lib/domain/score.test.ts` → FAIL.
- [ ] **Step 3: Implementar** as duas funções e o componente.
- [ ] **Step 4:** mesmo comando → PASS; `pnpm typecheck` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "Notas: seletor de nota compartilhado"`

### Task 2: Folha e faixas usam o `ScorePicker`

**Files:**

- Modify: `src/components/reviews/rating-sheet.tsx:53,198-223,315-316,429-509` (remover `INTEGER_SCORES`, `handleRadioKeyDown`, `radioRefs`, `activeInteger`/`hasHalfStep` locais)
- Modify: `src/app/(app)/album/[id]/tracklist-section.tsx:30,202-236,431-437,565-636`
- Modify: `tests/e2e/m8a-tracks.spec.ts:58`, `tests/e2e/m8g-blind-songs.spec.ts:73`, `tests/e2e/m8g-feed-tracks.spec.ts:68,75`, `tests/e2e/m8g-top-tracks.spec.ts:80` (trocar `getByRole('button', { name: /^Nota N para /i })` por `getByRole('radio', …)`)
- Modify: `tests/e2e/m8a-tracks.spec.ts` (teste novo de teclado)

**Interfaces:**

- Consumes: `ScorePicker`, `scorePickerState` (Task 1).

- [ ] **Step 1: e2e que falha** em `m8a-tracks.spec.ts`: depois de abrir o seletor de uma faixa sem nota, focar a célula `Nota 0 para …`, apertar `ArrowRight` três vezes e afirmar:
  - `getByRole('radio', { name: /^Nota 3 para /i })` com `aria-checked="true"`;
  - depois de recarregar a página, a nota exibida da faixa é 3.
    Atualizar também os seletores `button` → `radio` dos quatro specs listados.
- [ ] **Step 2:** `PLAYWRIGHT_PORT=3200 pnpm test:e2e tests/e2e/m8a-tracks.spec.ts` → FAIL.
- [ ] **Step 3: Folha.** Trocar o bloco das linhas 429-509 por `<ScorePicker variant="sheet" value={currentDraft.score} onChange={…} labels={…} stepRowContent={<span …>{fineTune ou halfStepsHint}</span>} />`. O `onChange` faz o que `selectIntegerScore` e os botões de passo fazem hoje: limpa o erro, desfaz a confirmação de fechar e atualiza o rascunho.
- [ ] **Step 4: Faixa: "a última escolha vence".** Em `handleSaveScore`, guardar por faixa um número de pedido crescente (`useRef<Record<string, number>>`) e a última nota confirmada pelo servidor (`useRef<Record<string, number | null>>`, iniciada com `initialRatings`).
  - Quando a resposta chega e o pedido não é mais o último, ela é ignorada (não mexe em nota, feedback nem erro).
  - Falha do último pedido: volta para a última nota confirmada, não para o `previousScore` local.
  - Sucesso: atualiza a confirmada.
  - `handleRemove` também incrementa o número de pedido da faixa, para que uma resposta de salvar que chegue atrasada não traga a nota de volta.
- [ ] **Step 5: Faixa: componente.** Trocar o bloco das linhas 565-636 por `<ScorePicker variant="track" compact={isRail} busy={isPending} value={viewerScore} onChange={(next) => handleSaveScore(track, next)} labels={…} stepRowContent={<botões de fixar/remover atuais>} />`, mantendo o `div` com `data-testid` e o `onKeyDown` do Escape por fora. As células e os botões de passo não ficam mais `disabled={isPending}`. Fixar e remover continuam como estão.
- [ ] **Step 6:** `PLAYWRIGHT_PORT=3200 pnpm test:e2e tests/e2e/m8a-tracks.spec.ts tests/e2e/m8g-blind-songs.spec.ts tests/e2e/m8g-feed-tracks.spec.ts tests/e2e/m8g-top-tracks.spec.ts tests/e2e/m2.spec.ts tests/e2e/m5.spec.ts tests/e2e/fila.spec.ts tests/e2e/m8a-a11y.spec.ts` → PASS.
- [ ] **Step 7: Verificação** — `pnpm lint && pnpm typecheck && pnpm test` → PASS; `grep -n "INTEGER_SCORES" -r src` → só em `score-picker.tsx`, ou em nenhum lugar se o componente gerar a lista a partir de `MIN_SCORE`/`MAX_SCORE`.
- [ ] **Step 8: Commit** — `git commit -m "Notas: folha e faixas usam o mesmo seletor"`

# Dispersão das notas: uma regra só (Plano A)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Os limiares de "notas parecidas / variadas / grupo dividido" e de polêmica passam a viver num único módulo de domínio, consultado pelas seis telas que hoje copiam a regra.

**Architecture:** Novo módulo puro `src/lib/domain/score-spread.ts` (sem i18n, sem React). Ele classifica o desvio padrão num `ScoreSpread` e decide polêmica. Cada tela só mapeia `ScoreSpread` para a própria chave de i18n. `round.ts` e `group-score.ts` importam deste módulo, o que elimina o risco de import circular entre os dois.

**Tech Stack:** TypeScript, vitest (projeto `unit`).

**Spec:** `docs/superpowers/specs/2026-12-28-arquitetura-aprofundamentos.md` (seção A)

## Global Constraints

- Limiar dividido/polêmica `1.8`; limiar variada `1.0`; mínimo para classificar `2` notas; mínimo para polêmica `3` notas.
- Comparações com o limiar 1.8 usam tolerância `1e-9` (`stdDev + 1e-9 >= 1.8`). O limiar 1.0 continua `stdDev < 1.0` → parecidas, como hoje.
- Nenhum texto visível muda; nenhuma chave i18n nova. Sem mudança de SQL.
- pnpm; commits pt-BR `Área: descrição`; pronto = `pnpm lint && pnpm typecheck && pnpm test`.

## Review Focus

- `stdDev` de ponto flutuante no limite (ex.: `1.7999999999999998`) deve contar como dividido em **todas** as telas, inclusive polêmica (hoje `isRoundControversial` não conta).
- Desvio `0` com 2+ notas iguais é "parecidas", não `null`.
- `stdDev` negativo, `NaN` ou `Infinity` nunca gera rótulo nem polêmica.
- Badge da nota do grupo com 1 nota (stdDev `null`) não mostra rótulo.
- Nenhum import circular novo (`pnpm typecheck` + `pnpm test:unit` carregando `group-score.test.ts`).

---

### Task 1: Módulo `score-spread`

**Files:**

- Create: `src/lib/domain/score-spread.ts`
- Test: `src/lib/domain/score-spread.test.ts`
- Modify: `src/lib/domain/round.ts:19-20,290-317` (remover constantes de polêmica e `isRoundControversial`; `isScoreStrongDisagreement` passa a importar o limiar)
- Modify: `src/lib/domain/round.test.ts:220-236` (mover os casos de `isRoundControversial` para o teste novo; ajustar import de `POLEMICA_STDDEV_THRESHOLD`)
- Modify: `src/lib/domain/group-score.ts:1` (importar `isRoundControversial` do módulo novo)

**Interfaces:**

- Produces (todos exportados de `@/lib/domain/score-spread`):
  - `export const POLEMICA_MIN_RATINGS = 3`
  - `export const POLEMICA_STDDEV_THRESHOLD = 1.8`
  - `export const MIXED_STDDEV_THRESHOLD = 1.0`
  - `export const MIN_RATINGS_FOR_SPREAD = 2`
  - `export type ScoreSpread = 'similar' | 'mixed' | 'divided'`
  - `export function classifyScoreSpread(stdDev: number | null, ratingCount: number): ScoreSpread | null`
  - `export function isRoundControversial(ratingCount: number, stdDev: number | null): boolean` — `ratingCount >= 3 && classifyScoreSpread(stdDev, ratingCount) === 'divided'`

- [ ] **Step 1: Escrever o teste que falha** em `score-spread.test.ts`:

```ts
describe('classifyScoreSpread', () => {
  it('returns null below two ratings or for invalid values', () => {
    expect(classifyScoreSpread(0.5, 1)).toBeNull();
    expect(classifyScoreSpread(null, 4)).toBeNull();
    expect(classifyScoreSpread(-0.1, 4)).toBeNull();
    expect(classifyScoreSpread(Number.NaN, 4)).toBeNull();
    expect(classifyScoreSpread(Number.POSITIVE_INFINITY, 4)).toBeNull();
  });
  it('classifies by the 1.0 and 1.8 thresholds', () => {
    expect(classifyScoreSpread(0, 2)).toBe('similar');
    expect(classifyScoreSpread(0.99, 3)).toBe('similar');
    expect(classifyScoreSpread(1.0, 3)).toBe('mixed');
    expect(classifyScoreSpread(1.79, 3)).toBe('mixed');
    expect(classifyScoreSpread(1.8, 3)).toBe('divided');
    expect(classifyScoreSpread(2.5, 3)).toBe('divided');
  });
  it('treats floating point values just under 1.8 as divided', () => {
    expect(classifyScoreSpread(1.7999999999999998, 2)).toBe('divided');
  });
});
describe('isRoundControversial', () => {
  it('needs three ratings and a divided spread', () => {
    expect(isRoundControversial(2, 3.0)).toBe(false);
    expect(isRoundControversial(4, 1.2)).toBe(false);
    expect(isRoundControversial(4, null)).toBe(false);
    expect(isRoundControversial(4, 2.1)).toBe(true);
    expect(isRoundControversial(3, 1.7999999999999998)).toBe(true);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar** — `pnpm vitest run --project unit src/lib/domain/score-spread.test.ts` → FAIL (módulo não existe).
- [ ] **Step 3: Implementar** `score-spread.ts` com as assinaturas acima. Mover `isRoundControversial` e as duas constantes de `round.ts` para cá (apagar de `round.ts`, sem re-export). `isScoreStrongDisagreement` em `round.ts` importa `POLEMICA_MIN_RATINGS`/`POLEMICA_STDDEV_THRESHOLD` daqui. Atualizar imports em `group-score.ts` e `round.test.ts`.
- [ ] **Step 4: Rodar** `pnpm vitest run --project unit src/lib/domain` → PASS. `pnpm typecheck` vai acusar os consumidores da Task 2; isso é esperado só se a Task 2 for feita no mesmo commit. Faça as duas tasks e commite juntas se preferir manter o typecheck verde entre commits.
- [ ] **Step 5: Commit** — `git add src/lib/domain && git commit -m "Domínio: módulo único da dispersão das notas"`

### Task 2: As seis telas consultam o módulo

**Files:**

- Modify: `src/app/(app)/album/[id]/page.tsx:34,226-245` (`groupStdDevText`)
- Modify: `src/app/(app)/grupos/[id]/rodadas/[number]/round-reveal.tsx:20,145-151` (`stdDevText`)
- Modify: `src/app/(app)/grupos/[id]/rodadas/[number]/page.tsx:27,234` (import de `isRoundControversial`)
- Modify: `src/components/social/group-score-badge.tsx:5,35-41`
- Modify: `src/lib/domain/match.ts:1,280-300,421` (`formatStdDev`)
- Modify: `src/lib/domain/match.test.ts:70-77,172-174`
- Modify: `src/lib/domain/round.ts:~754` (régua de rostos: `stdText`)

**Interfaces:**

- Consumes: `classifyScoreSpread`, `isRoundControversial`, `ScoreSpread` (Task 1).
- Produces: `formatStdDev(value: number | null, ratingCount: number, locale?: Locale): string | null` em `match.ts` (novo parâmetro obrigatório `ratingCount`).

- [ ] **Step 1: Atualizar `match.test.ts` primeiro** — todas as chamadas `formatStdDev(x)` viram `formatStdDev(x, 2)` e `formatStdDev(x, 'en')` vira `formatStdDev(x, 2, 'en')`. Adicionar: `expect(formatStdDev(0.5, 1)).toBeNull();` e `expect(formatStdDev(1.7999999999999998, 2)).toBe('grupo dividido');`.
- [ ] **Step 2: Rodar e ver falhar** — `pnpm vitest run --project unit src/lib/domain/match.test.ts` → FAIL (assinatura antiga).
- [ ] **Step 3: Migrar as seis telas.** Em cada uma, trocar o ternário por `classifyScoreSpread(stdDev, count)` e um mapa `Record<ScoreSpread, string>` para as chaves que a tela já usa:
  - disco: `similar→stdDevClose`, `mixed→stdDevVaried`, `divided→stdDevSplit`; count = `groupComparison.ratingCount`.
  - revelação: namespace `social` (`stdDevSimilar/Mixed/Divided`); count = `ratingCount`.
  - badge: namespace `social`; count = `groupScore.ratedCount`.
  - `formatStdDev`: namespace `match`; count = novo parâmetro; em `match.ts:421` passar `points.length` e remover o guard `points.length >= 2` redundante.
  - régua de rostos em `round.ts`: namespace `match`; count = `points.length`.
  - página da Rodada: só o import de `isRoundControversial` muda.
    Nenhuma tela pode mais importar `POLEMICA_STDDEV_THRESHOLD` ou escrever `1e-9`/`1.0` para dispersão.
- [ ] **Step 4: Verificar** — `pnpm test:unit` PASS; `pnpm typecheck` PASS; `pnpm lint` PASS; e `grep -rn "POLEMICA_STDDEV_THRESHOLD" src --include=*.tsx` não retorna nada.
- [ ] **Step 5: Commit** — `git commit -am "Domínio: telas usam a classificação única da dispersão"`

### Task 3: Verificação final

- [ ] `pnpm lint && pnpm typecheck && pnpm test` → tudo verde (testes de banco podem ser pulados se o `.env.local` não existir no worktree; relate).
- [ ] e2e de revelação da Rodada e página do disco: `PLAYWRIGHT_PORT=3140 pnpm test:e2e tests/e2e/rounds*.spec.ts tests/e2e/album*.spec.ts` (ajuste os globs aos arquivos que existirem em `tests/e2e/`) → PASS.

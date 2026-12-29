# Arq M: testes de banco, `save_review` e ordem de escolha Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Os testes de banco passam a usar fábricas e sessões compartilhadas em vez de 24 cópias. `withRollback` ganha um teto de tempo e testes para os seus caminhos de falha. `save_review` passa a aceitar argumentos omitidos sem `as string`. A ordem de quem escolhe o disco tem um desempate só, igual ao do SQL, e um teste de contrato que compara o SQL com o TypeScript.

**Architecture:** `tests/db/support/` ganha três módulos:

- `env.ts`: carrega o `.env.local` e expõe `DB_URL`.
- `session.ts`: `impersonateAuthenticated`, `impersonateAnon`, `resetRole` e `expectQueryError`.
- `factories.ts`: usuário, grupo com membros, rodada e disco.

Cada arquivo de teste troca as cópias locais por imports. O prefixo de cada arquivo continua o mesmo, porque vira parâmetro.

Uma migração nova recria `save_review` com `default` nos parâmetros opcionais. A ordem canônica de rotação (rotation_order, joined_at, user_id) vira um comparador exportado em `domain/round.ts`, que `buildPickerOrder` passa a usar. O SQL continua decidindo, e um teste em `tests/db/` garante que os dois concordam.

**Tech Stack:** Postgres (Supabase dev), `pg`, vitest 5 (projetos `db` e `unit`), TypeScript.

**Spec:** `docs/ROADMAP.md` §10, "Dívida técnica e arquitetura (revisão de 28/12/2026)": itens "Testes de banco", "`save_review`" e "Desempate da ordem de escolha".

## Global Constraints

- pnpm, nunca npm/yarn. Sem dependência nova. Commits pt-BR `Área: descrição`, terminando com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Branch `arq/m-testes-de-banco`. e2e com `PLAYWRIGHT_PORT=3320`.
- `pnpm db:push` aplica só no projeto **dev** (do `.env.local`). Nunca leia, carregue ou use `.env.prod.local`, nem imprima o conteúdo de nenhum `.env*`. Se o worktree não tiver `.env.local`, copie o do checkout principal (`C:/Users/Usuário/Documents/Caio/projects/Media group/.env.local`) sem mostrar o conteúdo. Rode `pnpm install` se faltar `node_modules`.
- Este é o único plano da leva que roda a suíte de banco inteira. Rode `pnpm vitest run --project db` sem paralelismo extra.
- Refatorar os testes **não muda o que eles testam**: mesmos `describe`/`it`, mesmas asserções, mesma contagem de testes antes e depois (anote o número no Step 1 da Task 1).
- Teste de banco que estoura o tempo pode deixar linhas no dev. Se acontecer, apague as linhas com o prefixo do arquivo antes de seguir.
- Arquivos com CRLF: rode `pnpm exec prettier --write --end-of-line auto` só nos arquivos tocados.
- Pronto = `pnpm lint && pnpm typecheck && pnpm test` verdes, mais o e2e indicado na Task 3.

## Review Focus

1. Um usuário criado pela fábrica precisa ter o mesmo e-mail, username (com o corte em 20 caracteres) e metadados que a cópia local gerava. Testes de busca e de menção dependem do username.
2. `statement_timeout` precisa ser `set local`: vale só dentro da transação e some no rollback, sem vazar para o próximo teste no mesmo client.
3. Se o corpo e o rollback falham juntos, o erro que sobe é o do corpo. Se só o rollback falha, o erro sobe.
4. `save_review` sem `p_body` ou sem `p_favorite_track_id` guarda `null`, sem `p_tags` guarda lista vazia, e as regras de validação da função continuam valendo.
5. Com dois membros de mesmo `rotation_order`, a interface mostra como "próximo" quem o SQL vai de fato escolher.

---

### Task 1: suporte compartilhado dos testes de banco

**Files:**

- Create: `tests/db/support/env.ts`, `tests/db/support/session.ts`, `tests/db/support/factories.ts`
- Modify: `tests/db/support/transaction.ts`
- Create: `tests/db/support/transaction.test.ts`
- Modify: os 24 arquivos `tests/db/*.test.ts` (trocam cópias locais por imports)

**Interfaces:**

- Produces em `env.ts`: `export const DB_URL: string`. Carrega `.env.local` com `process.loadEnvFile` só se o arquivo existir (mesma lógica dos arquivos de hoje) e lança um erro claro se `SUPABASE_DB_URL` faltar.
- Produces em `session.ts`, com as mesmas assinaturas e o mesmo SQL das cópias atuais (confira as variações antes de unificar):
  - `impersonateAuthenticated(db: Client, userId: string): Promise<void>`
  - `impersonateAnon(db: Client): Promise<void>`
  - `resetRole(db: Client): Promise<void>`
  - `expectQueryError(promise: Promise<unknown>, pattern?: RegExp | string): Promise<void>`
- Produces em `factories.ts`:
  - `createThrowawayUser(db: Client, options: { prefix: string; label: string; username?: string; displayName?: string }): Promise<string>`. E-mail `${prefix}-test-${label}-${suffix}@ladob.dev`, username `${prefix}_${label}_${suffix}`.slice(0, 20). Se algum arquivo usa outro formato, adicione uma opção para ele em vez de mudar o formato.
  - `createGroupWithMembers(db: Client, options: { ownerId: string; memberIds: readonly string[]; name?: string }): Promise<string>`
  - `createRound(db: Client, options: { groupId: string; pickerId: string; albumId?: string | null; status?: string; number?: number }): Promise<string>`. Os padrões vêm do uso mais comum nos arquivos atuais.
  - `createThrowawayAlbum(db: Client, options: { prefix: string; label?: string; trackCount?: number }): Promise<string>`
  - Qualquer outro helper repetido em **3 ou mais** arquivos vai para `factories.ts` com a assinatura da cópia mais geral. Helper usado em 1 ou 2 arquivos fica onde está.
- Produces em `transaction.ts`: `withRollback` executa `set local statement_timeout = '20s'` logo depois do `begin`. A assinatura não muda.

- [ ] **Step 1: Linha de base.** Rode `pnpm vitest run --project db` e anote o total de testes e de arquivos. Rode também `grep -c "^async function\|^function" tests/db/*.test.ts` e liste quais helpers aparecem em 3 ou mais arquivos e com que variações.
- [ ] **Step 2: Testes do `withRollback`** em `tests/db/support/transaction.test.ts`, com um `pg.Client` real em `DB_URL`:
  - `it('rolls back the body writes')`: cria uma temp table antes, insere dentro do `withRollback`, e depois a contagem é 0.
  - `it('applies a statement timeout only inside the transaction')`: dentro, `show statement_timeout` → `'20s'`; depois, outro `show statement_timeout` devolve o valor de antes.
  - `it('rethrows the rollback error when the body succeeded')`: um `Client` falso cujo `query('rollback')` rejeita com `Error('rollback failed')` e o resto resolve. Espera rejeição com `'rollback failed'`.
  - `it('keeps the body error when body and rollback both fail')`: corpo lança `Error('body failed')` e o rollback também falha. Espera `'body failed'`.
  - `it('serializes transactions on the same client')`: duas chamadas simultâneas no mesmo client falso. A ordem registrada de `query` é `begin, …, rollback, begin, …, rollback`.
- [ ] **Step 3: Rodar** `pnpm vitest run --project db tests/db/support/transaction.test.ts`. Esperado: FAIL só no teste do timeout.
- [ ] **Step 4: Implementar** o `set local statement_timeout` e criar `env.ts`, `session.ts` e `factories.ts`.
- [ ] **Step 5: Rodar** o Step 3. Esperado: PASS.
- [ ] **Step 6: Migrar os arquivos** em lotes de uns 6. Troque o boilerplate de env, as cópias de sessão e as fábricas por imports. Depois de cada lote, rode `pnpm vitest run --project db <arquivos do lote>`. Esperado: PASS e o mesmo número de testes por arquivo.
- [ ] **Step 7: Rodar a suíte inteira** `pnpm vitest run --project db`. Esperado: o mesmo total do Step 1 mais os 5 testes novos, tudo verde. Rode `pnpm typecheck`.
- [ ] **Step 8: Commit** `Testes de banco: fábricas e sessões compartilhadas` (pode ser dividido por lote, desde que cada commit passe).

### Task 2: `save_review` aceita argumentos omitidos

**Files:**

- Create: `supabase/migrations/20270105000000_save_review_optional_args.sql`
- Modify: `src/lib/supabase/database.types.ts` (gerado por `pnpm db:types`, não editar à mão)
- Modify: `src/lib/actions/review.ts` (chamada da RPC, em torno da linha 148)
- Modify: `tests/db/save-review.test.ts`
- Test: o teste unitário existente da action de review (`src/lib/actions/review.test.ts` ou equivalente; procure com `grep -rl "save_review" src`)

**Interfaces:**

- Produces: `public.save_review(p_album_id uuid, p_score numeric, p_body text default null, p_favorite_track_id uuid default null, p_tags text[] default '{}'::text[]) returns table(review_id uuid, is_first boolean)`, com a mesma ordem de parâmetros, o mesmo `security invoker`, o mesmo corpo copiado de `20270103000000_save_review_rpc.sql` e os mesmos `grant`/`revoke`/`comment` reaplicados. Use `create or replace function`, que permite acrescentar defaults.
- Produces em `database.types.ts`: `p_body?: string`, `p_favorite_track_id?: string`, `p_tags?: string[]`.

- [ ] **Step 1: Teste de banco** em `save-review.test.ts`: `it('accepts omitted optional arguments')`. Como usuário autenticado com acesso ao disco, chama `select * from public.save_review(p_album_id => $1, p_score => $2)`. Espera `is_first === true` e a review gravada com `body is null`, `favorite_track_id is null` e nenhuma tag.
- [ ] **Step 2: Rodar** `pnpm vitest run --project db tests/db/save-review.test.ts`. Esperado: FAIL com "function public.save_review(...) does not exist".
- [ ] **Step 3: Criar a migração**, rodar `pnpm db:push` (dev) e depois `pnpm db:types`.
- [ ] **Step 4: Rodar** o Step 2. Esperado: PASS, incluindo os testes antigos do arquivo.
- [ ] **Step 5: Teste unitário da action:** `it('omits empty optional review fields from the RPC call')`. Com body vazio e sem faixa favorita, o objeto passado a `rpc('save_review', …)` tem `p_body === undefined` e `p_favorite_track_id === undefined`. Rode e veja falhar.
- [ ] **Step 6: Trocar** em `review.ts` os `as string` por `?? undefined` e remover o comentário que justificava o cast.
- [ ] **Step 7: Rodar** o Step 5, `pnpm typecheck` e `PLAYWRIGHT_PORT=3320 pnpm test:e2e tests/e2e/rating-flow.spec.ts`. Esperado: PASS.
- [ ] **Step 8: Commit** `Review: save_review aceita campos opcionais omitidos`. No corpo do commit: "Em produção, aplicar a migração 20270105000000 antes de publicar o código."

### Task 3: desempate da ordem de escolha igual ao do SQL

**Files:**

- Modify: `src/lib/domain/round.ts` (comparador novo e doc de `findNextPickerInRotation`)
- Modify: `src/lib/domain/group-page.ts:144` (`buildPickerOrder` usa o comparador)
- Modify: `src/lib/data/groups.ts` (a consulta de membros perto da linha 538 passa a ordenar como o SQL; confira se `joinedAt` já chega até `group-picker-order.tsx`)
- Modify: os testes unitários existentes de `round.ts` e `group-page.ts`
- Create: `tests/db/picker-rotation.test.ts`

**Interfaces:**

- Produces em `src/lib/domain/round.ts`:
  - `export function compareRotationOrder(a: { rotationOrder: number; joinedAt: string; userId: string }, b: same): number`. A ordem é `rotationOrder` asc, depois `joinedAt` asc (comparando instantes, não strings) e depois `userId` asc (comparação de string simples, como o `uuid` no Postgres para valores em minúsculas). A doc cita `_advance_group_rounds_locked` (`supabase/migrations/20261216000000_m6_social.sql`), `order by gm.rotation_order asc, gm.joined_at asc, gm.user_id asc`, e diz que o SQL é quem decide.
  - `buildPickerOrder` e `findNextPickerInRotation` passam a exigir `joinedAt: string` no tipo genérico dos membros.

- [ ] **Step 1: Testes unitários:**
  - `it('breaks rotation ties by join date and then by user id')`: três membros com `rotationOrder` 1, 1, 2. A saída de `[...].sort(compareRotationOrder)` segue a regra.
  - Em `group-page.test.ts`: `it('orders tied members like the database')`. Membros com o mesmo `rotationOrder` passados em ordem invertida. As posições saem por `joinedAt`.
- [ ] **Step 2: Rodar** `pnpm vitest run --project unit src/lib/domain/round.test.ts src/lib/domain/group-page.test.ts`. Esperado: FAIL.
- [ ] **Step 3: Implementar** o comparador, usá-lo em `buildPickerOrder` e acrescentar `joinedAt` onde o tipo pedir.
- [ ] **Step 4: Rodar** o Step 2 e `pnpm typecheck`. Esperado: PASS.
- [ ] **Step 5: Teste de contrato** `tests/db/picker-rotation.test.ts`, usando as fábricas da Task 1:
  - `it('advances the picker the same way as findNextPickerInRotation, including ties')`: grupo com 4 membros, dois deles com o mesmo `rotation_order` (via `update` em `group_members`) e `joined_at` diferentes. Feche rodadas seguidas pelo caminho que o próprio SQL usa (`close_round_early` como o escolhedor, ou o fluxo que `round-close-early.test.ts` já usa) por pelo menos uma volta completa. A cada avanço, compare o `picker_id` da nova rodada com `findNextPickerInRotation(membrosOrdenadosPorCompareRotationOrder, pickerAnterior, rotationOrderAnterior)`.
- [ ] **Step 6: Rodar** `pnpm vitest run --project db tests/db/picker-rotation.test.ts`. Esperado: PASS. Se falhar porque o SQL difere da regra ">" do TS (por exemplo, o caso 4c que avança por índice), **não mude o SQL**. Documente a diferença no teste e registre-a no relatório.
- [ ] **Step 7: Commit** `Rodada: ordem de escolha com o mesmo desempate do banco`.

### Task 4: verificação final

- [ ] `pnpm lint && pnpm typecheck && pnpm test`. Relatar números reais e comparar com o total do Step 1 da Task 1.
- [ ] Conferir que não sobraram linhas de teste no dev: nenhum `auth.users` com e-mail `%-test-%@ladob.dev` criado nesta sessão.

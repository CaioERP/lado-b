# Arq J: acabamentos (testes de banco robustos, menções, exportação) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Os testes de banco param de deixar lixo no Supabase de dev quando dão timeout; as políticas de M9 ganham os testes que faltam; a exportação LGPD inclui o snapshot do Descobrir e os convites criados pela pessoa.

**Architecture:** Um helper compartilhado `tests/db/support/transaction.ts` substitui as 24 cópias de `withRollback` e serializa as transações por conexão, então um teste que estourou o tempo nunca divide a transação com o seguinte. A exportação ganha duas consultas e duas chaves no payload, pelo mesmo caminho das existentes (`fetchAllPages` na rota, builder puro em `src/lib/account/export.ts`).

**Tech Stack:** vitest 5 (projetos `unit` e `db`), `pg`, Next.js 16 route handler, Supabase.

**Spec:** origem nas revisões de 28/12 (G e banco). Sem spec separado; este plano é a fonte.

## Global Constraints

- pnpm, nunca npm/yarn. Commits pt-BR `Área: descrição`.
- Nenhuma migração e nenhuma política muda neste plano.
- Não imprimir `.env*`. Nunca ler `.env.prod.local`.
- Testes de banco rodam contra o dev remoto: rode com `pnpm vitest run --project db --maxWorkers=2` se a config ainda não limitar.
- e2e com `PLAYWRIGHT_PORT=3230`.
- Pronto = `pnpm lint && pnpm typecheck && pnpm test` verdes.

## Review Focus

1. Um teste que estoura o tempo enquanto ainda roda queries: o teste seguinte na mesma conexão só começa depois do `rollback` dele (nunca em autocommit).
2. Um `fn` que lança: `rollback` acontece e o erro original sobe (não um erro do rollback).
3. Exportação de quem nunca abriu o Descobrir: `discovery_snapshot` é `null`, sem erro.
4. O token do convite nunca aparece na exportação (é credencial viva).
5. Arquivos de teste com `withRollback` de assinatura diferente da padrão: adaptar a chamada, não manter cópia local.

---

### Task 1: transação de teste serializada e config do projeto db

**Files:**

- Create: `tests/db/support/transaction.ts`
- Create: `tests/db/support/transaction.test.ts`
- Modify: os 24 arquivos `tests/db/*.test.ts` que definem `async function withRollback` (remover a cópia local, importar do helper)
- Modify: `vitest.config.ts` (projeto `db`)

**Interfaces:**

- Produces: `export async function withRollback<T>(client: Client, fn: (db: Client) => Promise<T>): Promise<T>` em `tests/db/support/transaction.ts` (`Client` de `pg`).

- [ ] **Step 1: Escrever os testes do helper com um cliente falso** (sem banco; objeto com `query(sql)` que registra a ordem das chamadas):
  - `it('runs begin, the body and rollback in order')`: log `['begin', 'body', 'rollback']`.
  - `it('rolls back and rethrows the original error when the body throws')`: `await expect(withRollback(fake, () => Promise.reject(new Error('boom')))).rejects.toThrow('boom')` e log termina em `'rollback'`.
  - `it('starts the next transaction on the same client only after the previous one rolled back')`: dispara `withRollback(fake, corpo que espera um promise controlado)` sem `await`, depois `withRollback(fake, corpo2)`; resolve o primeiro; log esperado `['begin','body1','rollback','begin','body2','rollback']`.
  - `it('does not serialize different clients')`: dois clientes falsos, o segundo termina enquanto o primeiro ainda espera.
- [ ] **Step 2: Rodar** `pnpm vitest run --project db tests/db/support/transaction.test.ts`. Esperado: FAIL (módulo não existe).
- [ ] **Step 3: Implementar** com uma `WeakMap<Client, Promise<unknown>>` guardando a cauda da fila por cliente: cada chamada encadeia na cauda anterior (ignorando a rejeição dela), roda `begin` / `fn` / `rollback` em `try/finally` e grava a nova cauda. Comentário de topo: um teste que estoura o tempo continua rodando; sem a fila, o `begin` do teste seguinte cai na transação dele e o `rollback` dele deixa o seguinte em autocommit, gravando dados de teste no dev.
- [ ] **Step 4: Rodar** o teste do Step 2. Esperado: 4 passed.
- [ ] **Step 5: Trocar as cópias locais.** Em cada `tests/db/*.test.ts` que define `withRollback`, apagar a função local e importar `{ withRollback } from './support/transaction'`. Se alguma cópia tiver comportamento extra (ex.: `reset role`), mantenha o extra no próprio teste, antes de retornar do `fn`. Conferir com `grep -n "function withRollback" tests/db/*.test.ts`: só `support/transaction.ts` define.
- [ ] **Step 6: Config do projeto db** em `vitest.config.ts`: `testTimeout: 30_000`, `hookTimeout: 30_000` e limite de 2 workers para o projeto `db` (ler `node_modules/vitest` para a opção por projeto desta versão: `maxWorkers` no projeto ou `poolOptions`; se não houver opção por projeto, usar `fileParallelism: false` só no `db`). Projeto `unit` inalterado.
- [ ] **Step 7: Rodar** `pnpm vitest run --project db`. Esperado: todos passam (137+ testes). Depois, conferir no dev que nada vazou: nenhum `public.profiles.username like 'm7\_%'` com `created_at` desta execução (script node lendo `SUPABASE_DB_URL` do `.env.local` sem imprimir).
- [ ] **Step 8: Commit** `Testes de banco: transação serializada por conexão`.

### Task 2: testes de M9 que faltam

**Files:**

- Modify: `tests/db/m9.mentions.test.ts`

Políticas em `supabase/migrations/20261229000000_m9_mentions.sql` (insert de tag exige `tagged_by = auth.uid()`; delete de tag: membro e (`tagged_by = auth.uid()` ou admin); `review_mentions` select segue `review_visible_to`, insert/delete só pelo autor da resenha).

- [ ] **Step 1: Escrever, reaproveitando os helpers do arquivo:**
  - `it('rejects a recommender tagging on behalf of someone else (spoofed tagged_by)')`: o indicador insere com `tagged_by` = outro membro → erro `/row-level security/`; nenhuma linha gravada.
  - `it('lets the recommender who tagged remove their own tag even without admin role')`: indicador membro comum marca e depois apaga → `rowCount` 1.
  - `it('lets only the review author delete review mentions')`: outro membro tenta `delete` da menção → `rowCount` 0 e a linha continua; o autor apaga → `rowCount` 1.
  - `it('hides review mentions of a review the viewer cannot see')`: não membro do grupo faz `select` em `review_mentions` da resenha → 0 linhas (fora de rodada às cegas, perfil privado ou não membro, conforme os helpers do arquivo permitirem montar).
- [ ] **Step 2: Rodar** `pnpm vitest run --project db tests/db/m9.mentions.test.ts`. Esperado: todos passam (as políticas já existem; se algum falhar, é bug real: pare e relate, não mude política).
- [ ] **Step 3: Commit** `Testes de banco: menções e tags, casos de autoria`.

### Task 3: exportação com snapshot do Descobrir e convites

**Files:**

- Modify: `src/lib/account/export.ts` (tipos de entrada, payload, builder)
- Modify: `src/lib/account/export.test.ts`
- Modify: `src/app/api/conta/exportar/route.ts`

**Interfaces:**

- Produces no payload: `discovery_snapshot: { computed_at: string; review_count: number; candidates: unknown } | null` e `group_invites_created: Array<{ group: { id: string; name: string } | null; created_at: string; expires_at: string | null; max_uses: number | null; uses: number; revoked_at: string | null }>` (sem `token`, sem `id` do convite).

- [ ] **Step 1: Testes do builder** em `export.test.ts`:
  - `it('exports the discovery snapshot or null')`: entrada com snapshot → objeto com os três campos; sem snapshot → `null`.
  - `it('exports created invites without the token')`: entrada com linha que tem `token: 'segredo'` → saída sem nenhuma chave `token` e `JSON.stringify(payload)` não contém `'segredo'`.
- [ ] **Step 2: Rodar** `pnpm vitest run --project unit src/lib/account/export.test.ts`. Esperado: FAIL.
- [ ] **Step 3: Implementar** no builder seguindo o padrão das chaves existentes (`firstRelation` para o grupo embutido). Na rota: `discovery_snapshots` com `.eq('user_id', user.id).maybeSingle()` e `group_invites` com `select('created_at, expires_at, max_uses, uses, revoked_at, group:groups!group_invites_group_id_fkey(id, name)')`, `.eq('created_by', user.id)`, ordem `created_at desc` + desempate, dentro de `fetchAllPages`. Conferir o nome da FK em `database.types.ts`. Os erros das duas entram em `queryErrors` como as demais.
- [ ] **Step 4: Rodar** o teste do Step 2 (PASS), `pnpm typecheck`, e o e2e `PLAYWRIGHT_PORT=3230 pnpm test:e2e tests/e2e/m8a-export.spec.ts` (PASS).
- [ ] **Step 5: Commit** `Conta: exportação inclui snapshot do Descobrir e convites`.

### Task 4: verificação final

- [ ] `pnpm lint && pnpm typecheck && pnpm test` (o `pnpm test` inclui o projeto db). Relatar números reais.
- [ ] `pnpm exec prettier --check --end-of-line auto` nos arquivos tocados.

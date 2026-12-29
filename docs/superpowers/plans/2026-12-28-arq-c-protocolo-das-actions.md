# Protocolo das server actions (Plano C)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** As server actions param de repetir a mesma cerimônia: um helper entrega cliente + usuário verificado, `isUuid` valida ids, revalidações repetidas viram funções nomeadas por evento, e salvar resenha passa a ser atômico.

**Architecture:** Dois módulos server-only novos em `src/lib/actions/` (sem `'use server'`, porque arquivos `'use server'` só podem exportar funções async de action): `session.ts` (autenticação) e `revalidate.ts` (caminhos por evento). Uma migração cria a RPC `save_review` (`security invoker`, RLS continua valendo) que grava nota e tags numa transação; `saveReviewAction` passa a chamá-la.

**Tech Stack:** Next.js 16 Server Actions, `@supabase/ssr`, Postgres/plpgsql, vitest (unit + db).

**Spec:** `docs/superpowers/specs/2026-12-28-arquitetura-aprofundamentos.md` (seção C)

## Global Constraints

- Autenticação nas actions continua usando `supabase.auth.getUser()`, que confere o token no servidor. Não troque por `getClaims`/`getSessionIdentity`.
- Cada action mantém a **própria** mensagem de sessão expirada (`errSaveSession`, `errSessionExpired`, etc.); serviço indisponível usa `common.serviceUnavailable` quando a action já usava isso.
- Escopo: só `src/lib/actions/*`. Rotas de API e páginas ficam como estão.
- Migração nova: `supabase/migrations/20270103000000_save_review_rpc.sql`, com teste em `tests/db/save-review.test.ts`. Aplicar só no Supabase de **dev** (`pnpm db:push`, depois `pnpm db:types`). Nunca ler `.env.prod.local`.
- pnpm; commits pt-BR `Área: descrição`; pronto = `pnpm lint && pnpm typecheck && pnpm test`.

## Review Focus

- Action chamada com sessão expirada devolve a mesma mensagem de antes (não uma genérica).
- `createClient()` devolvendo `null` (env ausente) devolve a mesma mensagem de antes, sem exceção.
- Tag inválida ao salvar resenha: nenhuma linha de `reviews` nova fica gravada (rollback) e a action devolve erro.
- Editar resenha existente não remove o disco da fila (só a primeira avaliação remove), como hoje.
- `revalidatePath` com `'layout'` (ex.: `/grupos`) preserva o segundo argumento.

---

### Task 1: Helper de autenticação das actions

**Files:**

- Create: `src/lib/actions/session.ts` (começa com `import 'server-only';`)
- Test: `src/lib/actions/session.test.ts`
- Modify: todas as actions com `auth.getUser()` em `src/lib/actions/`: account, auth, discovery, group, locale, profile-appearance, profile, push, queue, review, round (remover `getAuthenticatedClient` local), social, top-albums, top-tracks, track-rating
- Modify: testes existentes de actions só se o mock precisar mudar (`review.test.ts`, `queue.test.ts`, `queue-insert.test.ts`, `discovery.test.ts`, `profile-appearance.test.ts` mockam `@/lib/supabase/server`; o helper usa o mesmo `createClient`, então em princípio não mudam)

**Interfaces:**

- Produces:
  - `export type ActionUserResult = { ok: true; supabase: SupabaseClient<Database>; user: User } | { ok: false; reason: 'unavailable' | 'unauthenticated' }`
  - `export async function getActionUser(): Promise<ActionUserResult>` — `createClient()` null → `unavailable`; `getUser()` com erro ou sem usuário → `unauthenticated`.
  - `export async function requireActionUser(locale: Locale, sessionExpiredMessage: string): Promise<{ ok: true; supabase: SupabaseClient<Database>; user: User } | { ok: false; error: string }>` — `unavailable` → `getTranslator(locale, 'common')('serviceUnavailable')`; `unauthenticated` → `sessionExpiredMessage`.

- [ ] **Step 1: Teste que falha** (`session.test.ts`, mockando `@/lib/supabase/server` como em `review.test.ts`):
  - `getActionUser` devolve `{ ok: false, reason: 'unavailable' }` quando `createClient` resolve `null`.
  - devolve `{ ok: false, reason: 'unauthenticated' }` quando `getUser` resolve `{ data: { user: null }, error: null }` e quando resolve `{ data: { user: null }, error: { message: 'x' } }`.
  - devolve `{ ok: true, supabase, user }` com o usuário.
  - `requireActionUser('pt-BR', 'expirou')` devolve `{ ok: false, error: 'expirou' }` no caso sem usuário e a string pt-BR de `common.serviceUnavailable` no caso `null`.
- [ ] **Step 2:** `pnpm vitest run --project unit src/lib/actions/session.test.ts` → FAIL.
- [ ] **Step 3: Implementar** `session.ts`.
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5: Migrar as actions**, um arquivo por vez. Onde a action devolve `{ ok: false, error }`, use `requireActionUser(locale, t('<chave que já usa>'))`. Onde a ausência de sessão tem outro tratamento (redirect, retorno silencioso), use `getActionUser()` e trate o `reason`. Ao final: `grep -n "auth.getUser" src/lib/actions/*.ts` só retorna `session.ts`.
- [ ] **Step 6:** `pnpm test:unit && pnpm typecheck && pnpm lint` → PASS.
- [ ] **Step 7: Commit** — `git commit -m "Actions: helper único de sessão"`

### Task 2: `isUuid` em vez de `UUID_REGEX`

**Files:**

- Modify: `src/lib/actions/profile.ts`, `queue.ts`, `review.ts`, `top-albums.ts`, `top-tracks.ts`, `track-rating.ts` (apagar `UUID_REGEX`, usar `isUuid` de `@/lib/data/albums`)

**Interfaces:**

- Consumes: `isUuid(value: string): boolean` de `src/lib/data/albums.ts:71` (conferir que aceita maiúsculas como o regex `/i` atual; se não aceitar, ajustar `isUuid` e cobrir em `src/lib/data/albums.test.ts` ou teste equivalente).

- [ ] **Step 1:** Ler `isUuid`; se divergir do regex `/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i`, escrever teste com um UUID maiúsculo e um não-UUID e ajustar.
- [ ] **Step 2:** Substituir nos seis arquivos. `grep -rn "UUID_REGEX" src/lib/actions` → vazio.
- [ ] **Step 3:** `pnpm test:unit && pnpm typecheck` → PASS.
- [ ] **Step 4: Commit** — `git commit -m "Actions: validar ids com isUuid"`

### Task 3: Revalidação por evento

**Files:**

- Create: `src/lib/actions/revalidate.ts` (`import 'server-only';`)
- Test: `src/lib/actions/revalidate.test.ts`
- Modify: as actions cujos conjuntos de `revalidatePath` aparecem repetidos

**Interfaces:**

- Produces: uma função `revalidateAfter<Evento>(…)` por conjunto repetido. Uma é fixa: `revalidateAfterReviewChange(input: { albumId: string; username: string | null }): void`, que chama exatamente `'/'`, `` `/album/${albumId}` ``, `'/buscar'`, `'/fila'`, `('/grupos', 'layout')` e, se houver username, `` `/u/${username}` `` (hoje copiado em `review.ts:274-280` e `:333-339`). As demais saem do inventário do Step 1.

- [ ] **Step 1: Inventário.** Rodar `grep -n "revalidatePath" src/lib/actions/*.ts` e agrupar por action. Regra: um conjunto de 2+ caminhos que aparece em 2+ actions vira função nomeada pelo evento (ex.: `revalidateAfterGroupSettingsChange(groupId)`). Chamadas únicas ficam inline. Registrar a lista de funções no topo de `revalidate.ts` como comentário curto.
- [ ] **Step 2: Teste que falha** — mock de `next/cache`; para `revalidateAfterReviewChange({ albumId: 'a', username: 'nina' })`, `expect(revalidatePath.mock.calls).toEqual([['/'], ['/album/a'], ['/buscar'], ['/fila'], ['/grupos', 'layout'], ['/u/nina']])`; com `username: null` a última chamada não existe. Um teste equivalente por função criada no Step 1.
- [ ] **Step 3:** `pnpm vitest run --project unit src/lib/actions/revalidate.test.ts` → FAIL.
- [ ] **Step 4: Implementar** e substituir nas actions.
- [ ] **Step 5:** `pnpm test:unit && pnpm typecheck && pnpm lint` → PASS (os testes de action que conferem `revalidatePath` continuam verdes sem mudança de expectativa).
- [ ] **Step 6: Commit** — `git commit -m "Actions: revalidação nomeada por evento"`

### Task 4: Salvar resenha numa transação

**Files:**

- Create: `supabase/migrations/20270103000000_save_review_rpc.sql`
- Create: `tests/db/save-review.test.ts` (seguir o padrão de `tests/db/round-close-early.test.ts`: `withRollback`, impersonação de usuário autenticado)
- Modify: `src/lib/supabase/database.types.ts` (gerado por `pnpm db:types`)
- Modify: `src/lib/actions/review.ts:~162-230` (lookup + upsert + sync de tags viram uma chamada RPC)
- Modify: `src/lib/actions/review.test.ts` (fake passa a responder `rpc('save_review')`)

**Interfaces:**

- Produces (SQL): `public.save_review(p_album_id uuid, p_score numeric, p_body text, p_favorite_track_id uuid, p_tags text[]) returns table (review_id uuid, is_first boolean)`, `language plpgsql`, `security invoker`, `set search_path = ''`. Usa `auth.uid()` como autor (erro `not_authenticated` se nulo). Dentro: verifica se já existe resenha do autor para o disco (`is_first`), faz upsert em `public.reviews` (`on conflict (user_id, album_id)`), apaga e reinsere `public.review_tags` com `unnest(p_tags)`. `grant execute … to authenticated`; `revoke … from public, anon`.
- Consumes (TS): `supabase.rpc('save_review', { p_album_id, p_score, p_body, p_favorite_track_id, p_tags })` → `data[0].review_id`, `data[0].is_first`.

- [ ] **Step 1: Teste de banco que falha** (`tests/db/save-review.test.ts`):
  - autenticado como A, `save_review` com 2 tags válidas → 1 linha em `reviews` com o score e 2 em `review_tags`; `is_first = true`.
  - segunda chamada com 1 tag → mesma `review_id`, `is_first = false`, 1 linha em `review_tags`.
  - chamada com uma tag fora de `review_tags_allowed_check` → erro; nenhuma linha em `reviews` para (A, disco) se não existia antes; se existia, score antigo intacto.
  - `anon` não consegue executar (`expectQueryError`).
- [ ] **Step 2:** `pnpm vitest run --project db tests/db/save-review.test.ts` → FAIL (função não existe).
- [ ] **Step 3: Escrever a migração**, `pnpm db:push` (dev), `pnpm db:types`.
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5: Atualizar `saveReviewAction`.** Remover lookup, upsert, delete/insert de tags; chamar a RPC. Erro da RPC → `mapReviewDbError(error.code, error.message, locale)`. Remoção da fila continua em TS, só quando `is_first`, não fatal. Sync de menções continua depois, não fatal; remover o `if` vazio (`insertMentionsError` sem corpo) e o `else if` vazio, deixando um comentário de uma linha dizendo que falha de menção é ignorada de propósito. Ajustar o fake de `review.test.ts`: `rpc` devolve `{ data: [{ review_id, is_first }], error: null }`; os casos atuais (primeira avaliação remove da fila, edição não remove, falha de lookup não remove) passam a ser dirigidos por `is_first` e por erro da RPC.
- [ ] **Step 6:** `pnpm test && pnpm typecheck && pnpm lint` → PASS.
- [ ] **Step 7: e2e de avaliação** — `PLAYWRIGHT_PORT=3160 pnpm test:e2e tests/e2e/rating-flow.spec.ts tests/e2e/fila.spec.ts` → PASS.
- [ ] **Step 8: Commit** — `git add supabase/migrations tests/db src && git commit -m "Resenhas: salvar nota e tags numa transação"`

# Menções testadas no banco e exportação completa (Plano G)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** As regras de menções (M9) ganham testes de banco, incluindo a garantia de que uma menção numa rodada às cegas não vaza antes da hora. A exportação de dados da conta (LGPD) passa a incluir tudo o que é do usuário.

**Architecture:** Um teste de banco novo (`tests/db/m9.mentions.test.ts`) no mesmo formato dos existentes (transação com rollback, `impersonateAuthenticated`), exercitando `group_album_tags`, `review_mentions` e os triggers de `supabase/migrations/20261229000000_m9_mentions.sql`. A exportação continua com o cliente RLS do próprio usuário: a rota `src/app/api/conta/exportar/route.ts` ganha as consultas que faltam e `src/lib/account/export.ts` ganha as seções novas, com versão de esquema 2.

**Tech Stack:** vitest (projetos `db` e `unit`), `pg`, Supabase JS, Playwright.

**Origem:** achados verificados da investigação de arquitetura de 28/12 (sem spec próprio; o usuário escolheu estes dois itens).

## Global Constraints

- Sem migração neste plano. Se um teste de banco revelar um bug real nas regras de M9, **pare e relate** com o teste que falha (marque-o com `it.fails` e um comentário); não altere SQL sem decisão.
- A exportação usa só o cliente RLS do usuário (nunca o admin) e nunca inclui segredos: de `push_subscriptions` não sai `endpoint`, `p256dh` nem `auth`; convites de grupo não entram (o token é segredo e só admins leem a tabela).
- Dados de outras pessoas entram só como referência já visível ao usuário (username/display_name, título do disco, nome do grupo), como as seções existentes já fazem.
- pnpm; commits pt-BR `Área: descrição`; pronto = `pnpm lint && pnpm typecheck && pnpm test`.

## Review Focus

- Menção a alguém que ainda não avaliou o disco da rodada aberta: a pessoa não vê a linha em `review_mentions`, não recebe notificação, e `notified_at` fica nulo; recebe quando avaliar ou quando a rodada revelar, uma vez só.
- Quem foi marcado em "Quem vai gostar?" e sai do grupo: a marcação some (cascata) e ninguém consegue marcar um não membro.
- Exportação de quem nunca ativou push nem foi mencionado: as seções novas vêm como listas vazias / `null`, não quebram.
- O JSON exportado não contém as chaves `p256dh`, `auth`, `endpoint` nem `token` em lugar nenhum.
- Usuário que menciona alguém na própria resenha vê a menção exportada; menções a ele em resenhas de outros só entram se a resenha for visível para ele (RLS decide).

---

### Task 1: Testes de banco de M9

**Files:**

- Create: `tests/db/m9.mentions.test.ts`

**Interfaces:**

- Consumes: helpers copiados de `tests/db/round-close-early.test.ts:1-100` (`withRollback`, `impersonateAuthenticated`, `resetRole`, `expectQueryError`, `createThrowawayUser`, `createThrowawayAlbum`). Para montar grupo, membros e rodada aberta, siga o mesmo arquivo e `tests/db/m5.blind.test.ts`. Copiar os helpers é o padrão atual do repo; não crie um harness compartilhado aqui.

Casos (um `it` cada, tudo dentro de `withRollback`):

- [ ] **Step 1: `group_album_tags`**
  1. quem indicou o disco (`group_albums.added_by`) marca outro membro → insert ok e o marcado recebe uma notificação `group_album_tag` com `payload.group_id`, `payload.album_id` e `dedupe_key = 'group:<g>:album:<a>'`; marcar o mesmo de novo não cria segunda notificação.
  2. outro membro que não indicou tenta marcar → erro de RLS (`/row-level security/`).
  3. indicador tenta marcar a si mesmo → erro.
  4. marcar alguém que não é membro → erro de FK (`/group_album_tags_member_fkey/`).
  5. não membro faz `select` → zero linhas; membro → vê a marcação.
  6. membro comum (não indicador, não admin) tenta `delete` → 0 linhas afetadas; admin consegue.
  7. o marcado sai do grupo (`delete from group_members`) → a marcação desaparece.
- [ ] **Step 2: `review_mentions` fora de rodada** — autor com resenha visível ao mencionado (sem rodada às cegas: ambos já avaliaram o disco, ou o disco não está em rodada aberta do grupo; use o que `review_visible_to` considerar visível): insert → notificação `review_mention` imediata com `dedupe_key = 'review:<id>'` e `notified_at` preenchido. Autor mencionando a si mesmo → erro. Outro usuário inserindo menção na resenha alheia → erro de RLS.
- [ ] **Step 3: `review_mentions` às cegas** — rodada aberta com o disco; A avalia e menciona B, que ainda não avaliou:
  1. nenhuma notificação para B; `notified_at` nulo; como B, `select` em `review_mentions` → zero linhas.
  2. B publica a própria resenha → B recebe exatamente uma notificação `review_mention`; `notified_at` preenchido.
  3. variante: C mencionado e sem avaliar; a rodada fecha (`update rounds set closes_at = now() - interval '1 minute'` como superuser) e roda `select public._notify_round_revealed(<round>)` → C recebe uma notificação; rodar de novo, ou `select public.send_round_reminders()`, não duplica.
- [ ] **Step 4:** `pnpm vitest run --project db tests/db/m9.mentions.test.ts` → PASS. Se algum caso falhar por bug real, siga a regra das Global Constraints.
- [ ] **Step 5: Commit** — `git commit -m "Testes de banco: menções e marcações de M9"`

### Task 2: Exportação completa

**Files:**

- Modify: `src/lib/account/export.ts`
- Modify: `src/lib/account/export.test.ts`
- Modify: `src/app/api/conta/exportar/route.ts`
- Modify: `tests/e2e/m8a-export.spec.ts`

**Interfaces:**

- Produces (em `export.ts`):
  - `ACCOUNT_EXPORT_SCHEMA_VERSION = 2`.
  - `ExportProfileInput` e `payload.profile` ganham: `locale`, `is_public`, `top_albums_mode`, `section_order`, `hidden_sections`, `pinned_review_id`, `now_playing_album_id`, `now_playing_set_at`, `banner_mode`, `banner_pattern`, `banner_color`, `banner_album_id`, `banner_photo_path` (todas as colunas de `profiles` em `database.types.ts`).
  - `AccountExportInput` ganha campos opcionais (padrão `[]`/`null`): `groupAlbums` (indicações feitas: grupo, disco, `note`, `added_at`), `albumTagsGiven` e `albumTagsReceived` (grupo, disco, pessoa, `created_at`), `mentionsMade` (resenha/disco, pessoa mencionada, `created_at`), `mentionsReceived` (resenha/disco, autor, `created_at`, `notified_at`), `notifications` (`kind`, `payload`, `created_at`, `read_at`), `pushPreferences` (`disabled_kinds`, `updated_at` ou `null`), `pushDevices` (`user_agent`, `created_at`, `last_success_at`).
  - Payload com as chaves snake_case correspondentes: `group_albums`, `album_tags: { given, received }`, `mentions: { made, received }`, `notifications`, `push: { preferences, devices }`.

- [ ] **Step 1: Teste que falha** em `export.test.ts`: estender o caso "shapes all user export sections…" com uma linha de cada seção nova e afirmar o formato exato; novo caso `it('never exports push keys, endpoints or invite tokens')` que passa linhas de `pushDevices` contendo `endpoint`, `p256dh`, `auth` e `token` extras e afirma que `JSON.stringify(payload)` não contém nenhuma dessas chaves; novo caso com as seções novas omitidas → listas vazias e `push.preferences === null`.
- [ ] **Step 2:** `pnpm vitest run --project unit src/lib/account/export.test.ts` → FAIL.
- [ ] **Step 3: Implementar** os tipos e o mapeamento em `export.ts`, copiando campo a campo (nunca espalhar a linha inteira), como as seções existentes.
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5: Rota.** Ampliar o select de `profiles` e acrescentar ao `Promise.all` (cada erro entra em `queryErrors`):
  - `group_albums` com `added_by = user.id` (grupo id/nome, disco resumido, `note`, `added_at`);
  - `group_album_tags` com `tagged_by = user.id` e outra com `user_id = user.id` (grupo, disco, perfil da outra pessoa);
  - `review_mentions` das próprias resenhas (filtrar pela resenha do usuário: `reviews!inner(user_id)` com `.eq('review.user_id', user.id)` ou equivalente) e outra com `mentioned_user_id = user.id`;
  - `notifications`, `push_preferences` (`maybeSingle`) e `push_subscriptions` selecionando só `user_agent, created_at, last_success_at`, todas por `user_id = user.id`.
    Use os nomes de FK reais de `database.types.ts` (Relationships) nos embeds.
- [ ] **Step 6: e2e.** Em `m8a-export.spec.ts`, no teste do usuário logado, afirmar `schema_version === 2`, que existem as chaves `group_albums`, `album_tags`, `mentions`, `notifications`, `push`, e que o texto baixado não contém `"p256dh"`, `"endpoint"` nem `"token"`.
- [ ] **Step 7: Verificação** — `pnpm lint && pnpm typecheck && pnpm test` e `PLAYWRIGHT_PORT=3180 pnpm test:e2e tests/e2e/m8a-export.spec.ts` → PASS.
- [ ] **Step 8: Commit** — `git commit -m "Conta: exportação inclui menções, indicações, notificações e push"`

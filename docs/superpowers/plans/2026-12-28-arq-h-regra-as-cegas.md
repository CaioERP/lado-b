# Regra das notas às cegas escrita uma vez (Plano H)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A pergunta "este disco está numa rodada aberta que esconde a nota?" passa a ter uma resposta só no banco. Hoje ela está copiada em `review_visible_to` (dois ramos), `_is_review_visible_to_internal` e `track_rating_visible_to`. Uma correção futura na regra às cegas deixa de precisar de três edições sincronizadas.

**Architecture:** Migração nova cria `public._album_in_open_round(album, author, reader)`, privada. `_is_review_visible_to_internal` vira a regra dos usuários logados e usa o helper. `review_visible_to` delega a ela no ramo logado e usa o helper no ramo anônimo. `track_rating_visible_to` usa o helper no ramo anônimo. Antes da migração, um teste de banco fixa a tabela-verdade atual das três funções; ele tem de passar igual antes e depois.

**Tech Stack:** Postgres (Supabase), vitest projeto `db`, `pg`.

**Origem:** achado da investigação de arquitetura de 28/12, escolhido pelo usuário.

## Global Constraints

- Regra do projeto: o "às cegas" é garantido no banco; toda mudança de visibilidade exige migração em `supabase/migrations/` **e** teste em `tests/db/`. Este plano não muda o resultado de nenhuma chamada.
- Assinaturas, `security definer`, `stable`, `set search_path = ''`, grants e comentários públicos de `review_visible_to(uuid, uuid, uuid)` e `track_rating_visible_to(uuid, uuid, uuid)` ficam iguais. O helper novo e `_is_review_visible_to_internal` ficam com `revoke all ... from public, anon, authenticated`.
- Migração: `supabase/migrations/20270104000000_blind_visibility_single_rule.sql`. Aplicar só no dev (`pnpm db:push`, depois `pnpm db:types`). Produção só com confirmação do usuário.
- Fora do escopo: o mesmo predicado de rodada aberta em gatilhos de notificação (m6, round_close_early). Não mexa neles.
- pnpm; commits pt-BR `Área: descrição`; pronto = `pnpm lint && pnpm typecheck && pnpm test`.

## Review Focus

- Leitor logado num grupo diferente do da rodada aberta do autor: continua vendo a nota (a regra logada exige grupo em comum; a anônima não).
- Rodada encerrada antes do prazo: as notas aparecem para todos, logados e anônimos.
- Chamada direta `review_visible_to(autor, disco, outro_id)` por um usuário logado com `outro_id` diferente do próprio: continua `false` (proteção contra sondagem).
- Visitante anônimo e disco que o autor nunca avaliou: `false` em `review_visible_to`, e `track_rating_visible_to` exige uma nota de faixa existente, não uma resenha.
- Desempenho: a política de `reviews` chama `review_visible_to` por linha, e agora há uma chamada aninhada. Medir antes e depois (Task 2, Step 4).

---

### Task 1: Tabela-verdade da visibilidade (antes da migração)

**Files:**

- Create: `tests/db/blind-visibility.test.ts`

**Interfaces:**

- Consumes: helpers copiados de `tests/db/round-close-early.test.ts:1-100` (`withRollback`, `impersonateAuthenticated`, `impersonateAnon`, `resetRole`, `createThrowawayUser`, `createThrowawayAlbum`); montagem de grupo/rodada como em `tests/db/m5.blind.test.ts`.

Montagem (dentro de `withRollback`): autor A e leitor R no grupo G1; leitor de fora O, que está em G2 junto com A; disco X. A avalia X (resenha e uma nota de faixa). Para cada cenário, ajuste `rounds` como superuser e consulte as três funções impersonando quem lê.

- [ ] **Step 1: Escrever o teste** com um `it.each` (ou laço) sobre esta tabela. `rv` = `review_visible_to(A, X, leitor)` chamado como o próprio leitor; `int` = `_is_review_visible_to_internal(A, X, leitor)` como superuser; `trv` = `track_rating_visible_to(A, X, leitor)` como o próprio leitor.

| #   | Cenário                                                                             | Leitor          | rv    | int   | trv   |
| --- | ----------------------------------------------------------------------------------- | --------------- | ----- | ----- | ----- |
| 1   | sem rodada                                                                          | R (não avaliou) | true  | true  | true  |
| 2   | rodada aberta de X em G1                                                            | R (não avaliou) | false | false | false |
| 3   | idem, R avaliou X                                                                   | R               | true  | true  | true  |
| 4   | idem 2                                                                              | A (o autor)     | true  | true  | true  |
| 5   | rodada aberta de X só em G2                                                         | R (não avaliou) | true  | true  | true  |
| 6   | idem 5                                                                              | O (não avaliou) | false | false | false |
| 7   | rodada de X em G1 com `closes_at` no passado                                        | R               | true  | true  | true  |
| 8   | rodada encerrada antes (`closed_early_by` preenchido e `closes_at = now() - 1 min`) | R               | true  | true  | true  |
| 9   | rodada aberta em G1, perfil público                                                 | anônimo         | false | —     | false |
| 10  | sem rodada, perfil público                                                          | anônimo         | true  | —     | true  |
| 11  | sem rodada, perfil privado (`is_public = false`)                                    | anônimo         | false | —     | false |
| 12  | sem rodada, perfil público, disco Y que A não avaliou                               | anônimo         | false | —     | false |
| 13  | sem rodada, perfil público, A tem resenha de Y e nenhuma nota de faixa em Y         | anônimo         | true  | —     | false |
| 14  | sem rodada; R chama `rv`/`trv` passando o id de O                                   | R               | false | —     | false |
| 15  | `int` com leitor nulo                                                               | —               | —     | false | —     |

- [ ] **Step 2:** `pnpm vitest run --project db tests/db/blind-visibility.test.ts` → PASS contra o banco atual. Se algum valor esperado divergir, a tabela está errada (o banco atual é a referência): corrija a tabela e registre no relatório.
- [ ] **Step 3: Commit** — `git commit -m "Testes de banco: tabela-verdade da visibilidade às cegas"`

### Task 2: Migração com a regra única

**Files:**

- Create: `supabase/migrations/20270104000000_blind_visibility_single_rule.sql`
- Modify: `src/lib/supabase/database.types.ts` (gerado por `pnpm db:types`; pode não mudar)

**Interfaces:**

- Produces:
  - `public._album_in_open_round(p_album_id uuid, p_author_id uuid, p_reader_id uuid) returns boolean`, `language sql stable security definer set search_path = ''`: `true` quando existe rodada de `p_album_id` com `opens_at is not null and closes_at is not null and opens_at <= pg_catalog.now() and pg_catalog.now() < closes_at` num grupo onde `p_author_id` é membro e, se `p_reader_id` não for nulo, onde `p_reader_id` também é membro. Argumento nulo de álbum ou autor → `false`.
  - `_is_review_visible_to_internal(p_author_id, p_album_id, p_reader_id)`, mesmo contrato de hoje, com o corpo: nulos → false; leitor = autor → true; `not _album_in_open_round(album, autor, leitor)` → true; senão, o leitor tem resenha do disco.
  - `review_visible_to`: os dois primeiros `when` iguais; ramo anônimo = resenha existente de perfil público com username `and not public._album_in_open_round(album_id, author_id, null)`; o restante = `public._is_review_visible_to_internal(author_id, album_id, reader_id)`.
  - `track_rating_visible_to`: ramo anônimo = nota de faixa existente de perfil público com username `and not public._album_in_open_round(album_id, author_id, null)`; ramo logado continua chamando `review_visible_to`.
  - Recriar com `create or replace` e repetir os `comment on function`, `revoke` e `grant` atuais (copiar de `20261221010000_m8a_public_profiles_hardening.sql`, `20261216000000_m6_social.sql:261-300` e `20261228000000_m8g_songs_and_tops.sql:104-150`). Criar o helper antes das funções que o usam.

- [ ] **Step 1: Medir antes.** Como um usuário de seed autenticado no dev (`set local role authenticated` + claims, dentro de transação com rollback), rodar `explain analyze select count(*) from public.reviews;` três vezes e anotar o tempo médio.
- [ ] **Step 2: Escrever a migração** conforme as Interfaces.
- [ ] **Step 3: Aplicar no dev** — `pnpm db:push` e depois `pnpm db:types`.
- [ ] **Step 4: Verificar** — `pnpm vitest run --project db tests/db/blind-visibility.test.ts tests/db/m5.blind.test.ts tests/db/m8a.public.test.ts tests/db/m8a.track-ratings.test.ts` → PASS; repetir a medição do Step 1 e relatar as duas médias. Se ficar mais de 2× mais lento, pare e relate.
- [ ] **Step 5:** `grep -c "pg_catalog.now() < rnd.closes_at" supabase/migrations/20270104000000_blind_visibility_single_rule.sql` → `1`.
- [ ] **Step 6: Verificação completa** — `pnpm lint && pnpm typecheck && pnpm test` → PASS; e2e às cegas `PLAYWRIGHT_PORT=3190 pnpm test:e2e tests/e2e/m5.spec.ts tests/e2e/m8g-blind-songs.spec.ts` → PASS.
- [ ] **Step 7: Commit** — `git commit -m "Banco: regra das notas às cegas em um lugar só"`

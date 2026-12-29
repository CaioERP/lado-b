# Arq L: adaptadores (service role, JSON das RPCs, catálogo externo) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O cliente service role passa a ser criado num só módulo. O JSON devolvido pelas RPCs é validado por um decodificador compartilhado, no lugar das conversões manuais copiadas. Deezer, MusicBrainz e Last.fm ganham uma costura de transporte que os testes podem simular sem rede.

**Architecture:** `src/lib/supabase/admin.ts` concentra as quatro fábricas nomeadas: catálogo, estatísticas do admin, conta e push. Cada uma mantém o seu bloco de "SECURITY BOUNDARY". Um decodificador pequeno, sem dependência nova, em `src/lib/supabase/json-decode.ts` substitui `isRecord`/`parseNumber`/`parseString`/`asRecord`/`toNumber` e os parsers escritos campo a campo em `retention.ts`, `match.ts` e `domain/admin.ts`. Os clientes de catálogo recebem um `fetchImpl` injetável, com o `fetch` global como padrão, e os nomes exportados hoje continuam os mesmos.

**Tech Stack:** TypeScript 5.9, `@supabase/supabase-js`, vitest 5 (projeto `unit`), Next.js 16 (`fetch` com `next.revalidate`).

**Spec:** `docs/ROADMAP.md` §10, "Dívida técnica e arquitetura (revisão de 28/12/2026)": itens "Acesso com a chave service role", "RPCs devolvem JSON sem tipo" e "Deezer e MusicBrainz".

## Global Constraints

- pnpm, nunca npm/yarn. **Nenhuma dependência nova** em `package.json`. Commits pt-BR `Área: descrição`, terminando com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Branch `arq/l-adaptadores`. e2e com `PLAYWRIGHT_PORT=3310` (a 3000 está ocupada).
- Nenhuma migração. Nada muda na tela, e os parsers devolvem exatamente o que devolvem hoje.
- A chave service role só aparece em código server-only (`import 'server-only'`). Não imprimir `.env*`. Nunca ler `.env.prod.local`. Se o worktree não tiver `.env.local`, copie o do checkout principal (`C:/Users/Usuário/Documents/Caio/projects/Media group/.env.local`) sem mostrar o conteúdo. Rode `pnpm install` se faltar `node_modules`.
- Não rode o projeto `db` do vitest neste plano. Outro plano mexe em `tests/db/` em paralelo e o banco de dev é compartilhado. Use `pnpm test:unit`.
- Arquivos com CRLF: rode `pnpm exec prettier --write --end-of-line auto` só nos arquivos tocados.
- Pronto = `pnpm lint && pnpm typecheck && pnpm test:unit` verdes e os e2e indicados.

## Review Focus

1. Número que chega como string numérica (`"7.5"`, que o Postgres manda para `numeric`) continua aceito, e string vazia ou só espaços continua inválida, como em `parseNumber`/`parseString` hoje.
2. Numa lista, um item inválido some sozinho. O resto da lista continua.
3. `parseAdminUsageStats` mantém os padrões atuais: `0` para número ausente, truncamento e mínimo 0 onde há `Math.max(0, Math.trunc(...))`, e `null` quando falta um bloco obrigatório.
4. Os testes de catálogo nunca chegam à rede. Uma URL sem rota no `fetch` falso lança erro com a URL.
5. O cache do Next (`next: { revalidate }` / `cache: 'no-store'`) continua indo no `init` de cada chamada da Deezer, também pelo `fetchImpl` injetado.

---

### Task 1: um módulo só para o cliente service role

**Files:**

- Modify: `src/lib/supabase/admin.ts` (ganha `createAccountAdminClient` e `createPushAdminClient`)
- Delete: `src/lib/account/admin.ts`
- Modify: `src/lib/push/server.ts` (remove a fábrica local)
- Modify: `src/lib/actions/account.ts`, `src/app/api/push/dispatch/route.ts`, `src/app/api/push/dispatch/route.test.ts` (imports e mock)
- Create: `src/lib/supabase/service-role-boundary.test.ts`

**Interfaces:**

- Produces em `src/lib/supabase/admin.ts`: `createCatalogAdminClient`, `createAdminStatsClient`, `createAccountAdminClient` e `createPushAdminClient`, todas `(): SupabaseClient<Database> | null` e implementadas pelo `createServiceRoleClient` privado do arquivo. Os blocos de comentário "SECURITY BOUNDARY" das cópias apagadas vão junto, sem mudança.

- [ ] **Step 1: Teste de fronteira** `src/lib/supabase/service-role-boundary.test.ts`: `it('reads SUPABASE_SERVICE_ROLE_KEY only in the service-role module and the proxy signer')`. Percorre `src/**/*.{ts,tsx}` com `node:fs`, ignorando `*.test.ts(x)`, e espera que o texto `SUPABASE_SERVICE_ROLE_KEY` apareça só em `src/lib/supabase/admin.ts` e `src/lib/auth/proxy-headers.ts`. O segundo tem um comentário no teste: segredo próprio pendente no ROADMAP. Mais `it('keeps the service-role module server-only')`: `admin.ts` começa com `import 'server-only'`.
- [ ] **Step 2: Rodar** `pnpm vitest run --project unit src/lib/supabase/service-role-boundary.test.ts`. Esperado: FAIL, listando `account/admin.ts` e `push/server.ts`.
- [ ] **Step 3: Mover** as duas fábricas, apagar `src/lib/account/admin.ts`, trocar os imports e o `vi.mock` do teste da rota para `@/lib/supabase/admin`. Na rota de dispatch, o restante de `@/lib/push/server` continua vindo de lá.
- [ ] **Step 4: Rodar** `pnpm vitest run --project unit src/lib/supabase src/app/api/push src/lib/actions` e `pnpm typecheck`. Esperado: PASS.
- [ ] **Step 5: Commit** `Supabase: cliente service role num módulo só`.

### Task 2: decodificador de JSON das RPCs

**Files:**

- Create: `src/lib/supabase/json-decode.ts`
- Create: `src/lib/supabase/json-decode.test.ts`
- Modify: `src/lib/data/retention.ts` (`parseAlbumHighlight`, `parseDistribution`, `parseTopGenres`, `parseTopMatch`, `parseActiveMember`, `parseRoundResults`, `parsePolemicaJson`)
- Modify: `src/lib/data/match.ts` (`parseMatchAlbumsJson`, `parseMatchGenresJson` e qualquer outro leitor de `Json` do arquivo)
- Modify: `src/lib/domain/admin.ts` (`parseAdminUsageStats`)
- Test: `src/lib/data/retention.test.ts`, `src/lib/data/match.test.ts`, `src/lib/domain/admin.test.ts` (já existem)

**Interfaces:**

- Produces em `src/lib/supabase/json-decode.ts` (sem `server-only`, sem dependência; `domain/admin.ts` também importa):
  - `type Decoder<T> = (raw: unknown) => T | null`. `null` significa inválido.
  - `str: Decoder<string>`: string com algum caractere que não seja espaço. Devolve o valor original, sem trim.
  - `num: Decoder<number>`: número finito, ou string não vazia que `Number()` converte em número finito.
  - `optional<T>(d: Decoder<T>)`: vira `T | null` e nunca invalida o objeto pai.
  - `withDefault<T>(d: Decoder<T>, fallback: T)`: vira `T` e nunca invalida o pai.
  - `field<T>(key: string, d: Decoder<T>)`: lê a chave `key` da origem. Serve para o snake_case → camelCase.
  - `object(shape)`: as chaves do `shape` são as da saída, e os valores são decoders ou `field(...)`. Devolve `null` se `raw` não for objeto simples (array não conta) ou se algum campo obrigatório der `null`. O tipo de saída é inferido do `shape`: obrigatório → `T`, `optional` → `T | null`, `withDefault` → `T`.
  - `arrayOf<T>(d: Decoder<T>): (raw: unknown) => T[]`: não array → `[]`. Itens `null` saem.

- [ ] **Step 1: Testes do módulo** em `json-decode.test.ts`:
  - `it('accepts finite numbers and numeric strings')`: `num(7)` → 7, `num('7.5')` → 7.5, `num('')`, `num('  ')`, `num('abc')`, `num(NaN)`, `num(Infinity)` e `num(null)` → `null`.
  - `it('rejects blank strings without trimming valid ones')`: `str(' a ')` → `' a '`, `str('   ')` → `null`, `str(3)` → `null`.
  - `it('maps fields and invalidates the object when a required field is missing')`: `object({ albumId: field('album_id', str), year: optional(num) })` com `{ album_id: 'x' }` → `{ albumId: 'x', year: null }`; com `{}` → `null`; com `[]` → `null`.
  - `it('applies defaults without invalidating the parent')`: `object({ n: withDefault(num, 0) })({})` → `{ n: 0 }`.
  - `it('drops invalid array items and keeps the rest')`: `arrayOf(object({ a: str }))([{ a: 'x' }, { a: '' }, 3, { a: 'y' }])` → `[{ a: 'x' }, { a: 'y' }]`; `arrayOf(str)('x')` → `[]`.
  - Checagem de tipo com `expectTypeOf`: a saída de `object({ a: str, b: optional(num) })` é `{ a: string; b: number | null } | null`.
- [ ] **Step 2: Rodar** `pnpm vitest run --project unit src/lib/supabase/json-decode.test.ts`. Esperado: FAIL (módulo não existe).
- [ ] **Step 3: Implementar** `json-decode.ts`. Para `optional`/`withDefault` serem reconhecidos em `object`, eles podem carregar uma marca. A forma da marca fica a seu critério, desde que os tipos inferidos batam com o Step 1.
- [ ] **Step 4: Rodar** o Step 2. Esperado: PASS.
- [ ] **Step 5: Caracterizar antes de trocar.** Confira se `retention.test.ts`, `match.test.ts` e `admin.test.ts` cobrem cada parser listado em **Files**, passando pela função pública que o usa. Para cada um sem cobertura, escreva um teste com uma entrada válida completa, uma com campo obrigatório faltando e, nas listas, um item inválido no meio. Rode e confirme que **passa com o código atual**.
- [ ] **Step 6: Reescrever os parsers** com o decodificador. Cada parser vira uma constante `object(...)`/`arrayOf(...)`, mais o pós-processamento que já existe: `buildScoreDistribution`, `?? '#B9A6FF'` para `avatarColor`, `Math.max(0, Math.trunc(...))` no admin. Apague os helpers locais (`isRecord`, `parseNumber`, `parseString`, `asRecord`, `toNumber`, `toNullableNumber`, `toNonEmptyString`) que ficarem sem uso. Os tipos de saída exportados (`RetroAlbumHighlight` etc.) não mudam.
- [ ] **Step 7: Rodar** `pnpm vitest run --project unit src/lib/data src/lib/domain/admin.test.ts src/lib/supabase` e `pnpm typecheck`. Esperado: PASS, sem mudar nenhuma asserção dos testes antigos. Informe no relatório quantas linhas saíram (`git diff --stat`).
- [ ] **Step 8: e2e** `PLAYWRIGHT_PORT=3310 pnpm test:e2e tests/e2e/retrospectiva.spec.ts tests/e2e/match-followers.spec.ts`. Esperado: PASS.
- [ ] **Step 9: Commit** `Dados: JSON das RPCs validado por um decodificador só`.

### Task 3: costura de transporte para Deezer, MusicBrainz e Last.fm

**Files:**

- Modify: `src/lib/catalog/deezer.ts`
- Modify: `src/lib/catalog/musicbrainz-core.mjs` (`lookupMusicBrainzReleaseGroup`)
- Modify: `src/lib/catalog/musicbrainz.ts` (repassa as opções)
- Modify: `src/lib/catalog/lastfm.ts`
- Create: `src/lib/catalog/testing/fake-fetch.ts`
- Create: `src/lib/catalog/deezer.test.ts`
- Modify: `src/lib/catalog/musicbrainz-artist.test.ts` ou crie `src/lib/catalog/musicbrainz.test.ts` (release group)

**Interfaces:**

- Produces em `deezer.ts`:
  - `export interface DeezerCatalog`, com os métodos equivalentes às 11 funções exportadas hoje, de mesmas assinaturas.
  - `export function createDeezerCatalog(fetchImpl?: typeof fetch): DeezerCatalog`. O padrão resolve `globalThis.fetch` **na hora da chamada**, porque o Next substitui o `fetch` global.
  - Os nomes exportados hoje (`searchDeezerAlbums`, `fetchDeezerAlbumWithTracks` etc.) continuam como funções do catálogo padrão. Consumidores e os `vi.mock('@/lib/catalog/deezer')` existentes não mudam.
- Produces: `lookupMusicBrainzReleaseGroup(artist, title, options?: { fetchImpl?: typeof fetch })`, e os wrappers de `musicbrainz.ts` (`lookupMusicBrainzOriginalYear`, `lookupMusicBrainzOriginalYearWithStatus`) aceitam e repassam o mesmo `options` opcional. `lookupMusicBrainzArtistCatalog` já aceita `fetchImpl`.
- Produces: `fetchLastfmCuratedGenres(..., options?: { fetchImpl?: typeof fetch })` como último parâmetro.
- Produces em `src/lib/catalog/testing/fake-fetch.ts`: `createFakeFetch(routes: ReadonlyArray<{ match: RegExp; respond: { status?: number; json?: unknown } | 'timeout' | 'network-error' }>): typeof fetch & { calls: Array<{ url: string; init?: RequestInit }> }`. `'timeout'` rejeita com um erro de `name === 'TimeoutError'`. URL sem rota lança `Error('fake fetch: no route for <url>')`.

- [ ] **Step 1: Testes da Deezer** em `deezer.test.ts`, com `createDeezerCatalog(createFakeFetch([...]))`:
  - `it('maps HTTP 404 and API error 800 to not_found')`
  - `it('maps HTTP 429 and API error 4 to rate_limited')`
  - `it('maps other API errors and non-2xx to upstream_error')`
  - `it('maps a timeout to timeout and a network failure to upstream_error')`
  - `it('fetches an album with its tracks')`: siga os caminhos que `fetchDeezerAlbumWithTracks` usa hoje e confira os campos mapeados principais.
  - `it('passes the cache policy to fetch')`: uma busca leva `next.revalidate === 300` no `init`, e uma chamada sem revalidate leva `cache: 'no-store'`.
- [ ] **Step 2: Teste do MusicBrainz:** `it('looks up a release group through the injected fetch')`. Uma resposta com um release group que casa com artista e título devolve o ano. Uma resposta 503 devolve o resultado de falha que o código já tem. Para não esperar de verdade, use as opções de `sleep`/intervalo que o `.mjs` já aceita.
- [ ] **Step 3: Rodar** `pnpm vitest run --project unit src/lib/catalog`. Esperado: FAIL (fábrica e opções não existem).
- [ ] **Step 4: Implementar** a fábrica da Deezer (o `fetchDeezerJson` vira interno a ela), as opções do MusicBrainz e do Last.fm e o `fake-fetch.ts`. A tradução das mensagens de erro (`getCatalogTranslator`) continua igual.
- [ ] **Step 5: Rodar** o Step 3 (PASS), `pnpm typecheck` e `pnpm test:unit` (todos os testes que mockam `@/lib/catalog/deezer` continuam verdes).
- [ ] **Step 6: e2e** `PLAYWRIGHT_PORT=3310 pnpm test:e2e tests/e2e/search.spec.ts tests/e2e/artist-page.spec.ts`. Esperado: PASS.
- [ ] **Step 7: Commit** `Catálogo: transporte injetável para Deezer, MusicBrainz e Last.fm`.

### Task 4: verificação final

- [ ] `pnpm lint && pnpm typecheck && pnpm test:unit`. Relatar números reais.
- [ ] `pnpm exec prettier --check --end-of-line auto` nos arquivos tocados.

# Plano: rework do Artista (opção A, Comece por este)

Spec: [2026-12-22-artista-rework-design](../specs/2026-12-22-artista-rework-design.md). Em conflito, vale o spec.
Um commit por etapa, em pt-BR, `Artista: descrição`. Antes de usar APIs do Next, ler o guia em `node_modules/next/dist/docs/`.

## 1. Regras puras + testes unitários

`src/lib/domain/artist.ts` (dividir em arquivos se crescer demais) e testes:

- casamento Deezer × releases (um, vários, nenhum candidato; desempate pelo ano) e tipo do disco;
- deduplicação que preserva homônimos com anos de candidatos diferentes, e preferência pela edição local avaliada;
- discografia: contagens, filtro, ordens (sem ano no fim), tipo inicial;
- escolha da sugestão, com todos os desempates e os dois modos (com e sem tipos);
- resumo por disco dos amigos (média sem o usuário) e frase de nomes; estatística do usuário no cabeçalho;
- regra "precisa buscar de novo?" por status e datas.
  Apagar as funções antigas que ficarem sem uso.

## 2. Migração

`supabase/migrations/20270101000000_artist_catalogs.sql` (a última é `20261231000000`): tabela, checks, RLS, grants
explícitos e a função de reserva atômica da tentativa, se ela precisar de SQL (`security definer`, `search_path = ''`,
execução só para `service_role`). `pnpm db:push` (dev), `pnpm db:types`. `tests/db/artist-catalogs.test.ts`: autenticado
lê e não escreve; anon não lê; duas reservas seguidas, só a primeira passa; reserva não apaga dados `ready`.
**Só o banco de dev. Nunca ler nem usar `.env.prod.local`.**

## 3. MusicBrainz por artista

`src/lib/catalog/musicbrainz-core.mjs` + wrapper: resolver artista pela URL do Deezer, desempatar, paginar, repetir em
503, sem mudar a busca por disco que já existe. Testes com `fetch` simulado: 503 e depois 200, 404, dois artistas, duas
páginas, página que falha. `src/lib/data/artist-catalog.ts` (server-only): ler pelo cliente do usuário, reservar e gravar
pelo `createCatalogAdminClient` dentro de `after()`; atualizar o comentário de segurança em `supabase/admin.ts`.
Conferir na documentação do Next/Vercel o limite de duração da função e definir `maxDuration` na rota se preciso.

## 4. Dados da página

`getArtistPageData` em `src/lib/data/artists.ts`, com `cache()` para a página e a coluna direita dividirem a mesma
leitura. Notas com perfil (nome, @, avatar) pelo cliente do usuário; fila do usuário com `isQueueItemVisible`.
`getArtistMetadataInfo` continua igual.

## 5. Tela

- `artista/[id]/page.tsx` e componentes em `src/components/artist/`: sugestão (cliente), lista de amigos (servidor, usada
  na coluna central e na direita), discografia (cliente), atualização automática (cliente).
- `@rail/artista/[id]/page.tsx`, no padrão de `@rail/u/[username]`; sem notas de amigos, renderizar o padrão da coluna.
  A lista da coluna central some no mesmo breakpoint em que a direita aparece.
- "Quero ouvir": `toggleListenQueueAction` para disco local; para disco do Deezer, reusar o fluxo de
  `addDiscoveryAlbumToQueueAction` (extrair a parte comum se precisar). Nunca mostrar um `recommended_by` indevido.
- Reusar `Cover`, `Avatar`, `Score`, `ListRow` e o estilo de chips de `fila/queue-shelf.tsx`.
- `loading.tsx` no novo formato. Textos em `messages/{pt-BR,en}/artist.ts`; apagar chaves sem uso.
- Conferir em 360, 768, 1280 e 1440px, em pt-BR e inglês.

## 6. E2E

Atualizar `tests/e2e/artist-page.spec.ts` ("No Lado B" deixa de existir) e outros testes que passem pela página (grep por
`artista`). Cobrir: sugestão e "Quero ouvir" (desfazer no fim), chips, ordem, "Ver mais", lista de amigos na coluna
direita em 1440px. Os testes não podem depender de o MusicBrainz responder: semear a linha de `artist_catalogs` do artista
no banco de dev e restaurar depois.

## Verificação

`pnpm lint && pnpm typecheck && pnpm test`, `prettier --end-of-line auto --check` nos arquivos tocados, `pnpm build` e os
e2e `artist-page` e os que a busca da etapa 6 apontar. Relatar o resultado real, com o que não foi testado.

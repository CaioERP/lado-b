# Plano: rework do Descobrir e do Em alta (B + A)

Spec: [2026-12-23-descobrir-rework-design](../specs/2026-12-23-descobrir-rework-design.md). Em conflito, vale o spec.
Um commit por etapa, em pt-BR, `Descobrir: descrição` ou `Em alta: descrição`. Antes de usar APIs do Next, ler o guia em
`node_modules/next/dist/docs/`. **Sem migração:** `discovery_feedback` já permite `delete` ao dono. Nunca ler nem usar
`.env.prod.local`. Não fazer push.

## 1. Regras puras + testes

Arquivo novo `src/lib/domain/discovery-shelves.ts` (o `discovery.ts` já é grande demais) e testes:

- `buildDiscoveryView(items, { answeredIds, featuredId })` → `{ featured, shelves, rest }`: destaque pedido ou o primeiro
  sem resposta; grupos por semente (`seedArtistId` + `seedAlbumTitle`) ou `friendId`; grupo de um vai para `rest`; ordem
  do ranking; o destaque nunca se repete. Casos: vazio, um item, `featuredId` já respondido ou inexistente, grupo que cai
  para um depois de uma resposta, nota da semente 9 e 8.9 (amou/gostou).
- `src/lib/domain/trending.ts`: reusar o que existe; só acrescentar o que faltar.

## 2. Ações e dados

- `insertListenQueueRow` passa a devolver `added: boolean` (falso se o disco já estava visível na fila; verdadeiro se
  inseriu ou reativou uma linha escondida; o caso de corrida em que o segundo insert dá 23505 é falso). Repassar por
  `importAndQueueDeezerAlbum` e `addDiscoveryAlbumToQueueAction`. Conferir os outros usos; testes unitários dos três casos.
- Desfazer da fila: `toggleListenQueueAction(albumId, false)`, oferecido só quando `added` for verdadeiro.
- `undoDiscoveryFeedbackAction(deezerAlbumId, kind)` em `src/lib/actions/discovery.ts`: valida, exige sessão, apaga a
  linha do próprio usuário só se o `kind` for o mesmo; mesmas `revalidatePath` do envio. Mensagens de erro nos dois idiomas.
- Teste em `tests/db/m8a.discovery.test.ts`: o dono apaga a própria linha; outro usuário e anon não.
- `getTrendingPageData`: `inQueue` por disco (com `isQueueItemVisible`) e `reviewers` só com quem não é seguido (buscar
  candidatos suficientes antes de filtrar, como em `getTrendingRailData`), até 6. Envolver em `cache()` para a página e a
  coluna direita dividirem a leitura; `searchParams` também existe na rota do `@rail`. As pessoas não dependem da ordem.

## 3. Tela do Descobrir

- `src/components/discovery/`: `discovery-board.tsx` (cliente, estado do lote), `discovery-feature.tsx`,
  `discovery-shelf.tsx`, `discovery-notice.tsx`. Apagar `discovery-list.tsx`.
- **O lote fica preso no estado do cliente.** `revalidatePath` dentro de uma Server Action já devolve a página nova na
  resposta, então as props mudam depois de cada resposta: ignorá-las. Adotar as novas só quando a pessoa pediu ("Novas
  sugestões" ou "Ver mais sugestões") ou o nível mudou. O botão do cabeçalho precisa avisar o quadro (por exemplo, um
  provedor cliente pequeno em volta da página). Tirar os `router.refresh()` que ficarem sobrando.
- Respostas otimistas, com reversão em caso de erro. Desfazer uma resposta ainda sendo gravada não pode deixar o banco
  diferente da tela: só oferecer Desfazer depois de confirmada.
- Foco: depois de responder no destaque, foco no título do novo destaque; depois do `+`, no próximo `+` da prateleira ou,
  se não houver, no Desfazer; depois de Desfazer, no disco que voltou. Respeitar `prefers-reduced-motion` ao rolar.
- Manter `data-testid="discovery-item"` e `data-deezer-album-id` em cada capa das prateleiras, `data-testid="discovery-feature"`
  com `data-deezer-album-id` no destaque, e os `data-cold-*` no quadro.
- Reusar `Cover`, `Button`, e o estilo de chips de `src/app/(app)/fila/queue-shelf.tsx` (extrair se ficar igual nas três
  telas). `loading.tsx` e o esqueleto no novo formato.

## 4. Tela do Em alta

- `src/components/trending/`: `trending-feature.tsx`, `trending-row.tsx`, `trending-queue-button.tsx` (cliente, sobre
  `toggleListenQueueAction`), `trending-people.tsx` (usado no fim da página com `xl:hidden` e na coluna direita).
- `src/app/(app)/@rail/em-alta/page.tsx`, no padrão de `@rail/artista/[id]`. `resolveRightRail('/em-alta')` deixa de ser
  `'none'` (atualizar `app-nav.test.ts`, comentários e o rótulo da coluna). Se `'none'` ficar sem uso, apagar. Sem pessoas,
  a coluna não aparece nem recebe foco.
- O mesmo `FollowButton` existe duas vezes na página (centro e direita), mas só um é visível por largura.
- Menções no comentário do primeiro lugar continuam por `resolveReviewMentionsForBodies` (só para esse texto).

## 5. Textos

`messages/{pt-BR,en}/{discover,trending}.ts`. Apagar chaves sem uso (grep antes: o Início também usa esses arquivos).

## 6. E2E

- `m8a-discover`: destaque, prateleira, `+`, capa que vai para o destaque, Já ouvi + Desfazer (conferir a linha no banco),
  Quero ouvir + Desfazer (conferir a fila), níveis, fim do lote. O retrato sintético tem de ter dois discos na mesma
  semente para haver prateleira. Manter a limpeza no `finally`.
- `trending`: título novo, primeiro lugar, "+ Fila" e a volta ao estado anterior, "Quem mais avaliou" na coluna direita em
  1280px e no fim da página em 390px. O usuário do teste pode já seguir a Nina: guardar, ajustar e restaurar.
- Rodar também `m8a-a11y`, `m8f-phase-b-en` e `p3-design-review`, que passam pelas duas telas.

## Verificação

`pnpm lint && pnpm typecheck && pnpm test`, `prettier --end-of-line auto --check` nos arquivos tocados, `pnpm build` e os e2e
da etapa 6. Conferir 360, 768, 1280 e 1440px, em pt-BR e inglês. Relatar o resultado real, com o que não foi testado.

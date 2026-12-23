# Plano: rework da Fila (opção B, Estante)

Spec: [2026-12-22-fila-rework-design](../specs/2026-12-22-fila-rework-design.md). Em conflito, vale o spec.
Um commit por etapa, em pt-BR, `Fila: descrição`.

## 1. Regras puras + testes unitários
`src/lib/domain/listen-queue.ts` e `.test.ts`:
- soma da duração: `null` se não houver faixas ou se alguma `duration_s` for nula;
- `isQueueItemVisible(addedAt, reviewCreatedAt)`: esconde quando a nota foi criada depois de `addedAt` (comparar instantes,
  não strings);
- filtro (`all` | `recommended` | `short`, até 45 min inclusive), contagens e quando mostrar a fileira de chips.

## 2. Dados
`getViewerListenQueue` em `src/lib/data/reviews.ts`: acrescentar duração, `deezer_url` (para `buildStreamingLinks`),
`created_at` da nota do usuário, e de quem indicou id, avatar e nota. A nota de quem indicou vem de `reviews` pelo
cliente do usuário (RLS). Aplicar a regra do legado. Conferir outros usos da função e do tipo.

## 3. Nota tira da fila
`saveReviewAction` em `src/lib/actions/review.ts`: antes do upsert, consultar se já existe nota do usuário para o
disco. Se não existia e o upsert deu certo, apagar a linha de `listen_queue` do usuário. Se a consulta falhar, não
apagar. Conferir com teste (seguir o padrão de testes existente) que a primeira nota remove e a edição não.

## 4. Tela
- `fila/page.tsx`: cabeçalho, estado vazio, sem recomendados. `queue-list.tsx` dá lugar a `queue-shelf.tsx` (grade e
  chips) e `queue-album-sheet.tsx` (painel). Atualizar `loading.tsx` para a grade.
- Extrair de `round-listen-button.tsx` os três links de streaming para um componente compartilhado, sem mudar a Rodada.
- `RatingSheet` com `initialReview={null}`; `key` por disco para o rascunho não vazar de um para outro. Conferir quais
  namespaces de i18n ele precisa no `TranslationsProvider`.
- Dois `<dialog>` nunca abertos ao mesmo tempo. Foco conforme o spec.
- Textos em `messages/pt-BR/queue.ts` e `messages/en/queue.ts`; apagar chaves sem uso.
- Apagar `RecommendationsSection*` e o que ficar sem uso por causa disso, depois de confirmar com grep. Não apagar
  `getMatchRecommendations`: Descobrir usa.
- Acessibilidade: alvos de 44px, nome acessível no botão da capa, chips com `aria-pressed`, lista com o nome
  "Sua fila para ouvir". Conferir em 360px, 768px e 1440px.

## 5. E2E
Atualizar `m7.spec.ts` (recomendados saem da Fila), `m8a-discover`, `m8a-a11y` e `m8f-phase-b-en`. Novo
`tests/e2e/fila.spec.ts`: abrir painel, Ouvir, filtrar, tirar da fila, dar nota remove da fila, e disco reavaliado e
salvo de novo continua. Todo teste desfaz o que criou no banco de dev.

## Verificação
`pnpm lint && pnpm format:check && pnpm typecheck && pnpm test`, `pnpm build` e os e2e acima.

# Plano: rework da Retrospectiva (A)

Spec: [2026-12-23-retrospectiva-rework-design](../specs/2026-12-23-retrospectiva-rework-design.md). Em conflito, vale o spec.
Um commit por etapa, em pt-BR, `Retrospectiva: descrição`. Antes de usar APIs do Next, ler o guia em `node_modules/next/dist/docs/`.
**Sem migração.** Nunca ler nem usar `.env.prod.local`, não imprimir `.env*`. Não fazer push.

## 1. Períodos + testes (`src/lib/domain/retention.ts`)

- `parseRetroRef(period, raw, now)`: valida `em` e devolve `{ refDate, key, isCurrent }`. `refDate` ao meio-dia de São Paulo de um dia
  dentro do período, para não cair na borda do fuso.
- `getRetroNeighbors(period, ref, now)`: chaves anterior e seguinte, `null` no limite. `buildRetroHref(basePath, { period, em, todos })`.
- `formatRetroPeriodLabel` já recebe `refDate`; a semana passada precisa das datas, nos dois idiomas. Conferir os outros usos.
- Testar: virada de ano e de mês, 23h em São Paulo (dia seguinte em UTC), semana entre dois meses, `em` inválido, futuro, de outro
  formato e repetido na URL, ano bissexto.

## 2. Dados (`src/lib/data/retention.ts`)

- `getPersonalRetrospective` e `getGroupRetrospective`: conferir e, se faltar, aceitar `refTime` e repassar como `ref_time` (as duas
  funções do banco já têm o parâmetro).
- `getRetrospectiveWall(supabase, viewerId, bounds, limit)`: as próprias avaliações do período, por `created_at` (início incluso, fim
  exclusivo, igual ao SQL), na ordem do spec. A ordem tem de concordar com o `best_album` da função: testar com empate.
- Carregadores com `cache()` usados pela página e pela coluna, para não consultar duas vezes.

## 3. Telas (`src/components/retention/`)

- Dividir `retrospective-view.tsx` em peças pequenas (cabeçalho com períodos, frase, destaque, parede, rodadas, laterais). As páginas só montam.
- Frases com partes em destaque: seguir o jeito que o catálogo já usa em outras telas; não colar pedaços traduzidos.
- `src/app/(app)/@rail/retrospectiva/page.tsx` e a do grupo, no padrão de `@rail/match`; registrar em `resolveRightRail` e
  `RouteRail`, com testes. A coluna do grupo hoje pode já responder nessa rota: conferir. A coluna não pode quebrar com grupo inexistente.
- Capas grandes com `sizes` corretos; a parede carrega sob demanda. `loading.tsx` no formato novo.
- `PolemicaBlock` é usado em outras telas: não mudar o visual delas.

## 4. Imagem (`src/app/api/cards/retrospectiva/route.tsx`)

Aceitar `em` com o mesmo `parseRetroRef`. O botão passa `em` quando o período não é o atual. As checagens de 401 e 404 não mudam.

## 5. Textos

`messages/{pt-BR,en}/retrospective.ts`, com plurais do catálogo. Apagar chaves sem uso, depois de um grep.

## 6. Testes

- Ajustar `tests/e2e/m7.spec.ts` ("Distribuição de notas", título do grupo) e os testes de componente que quebrarem.
- Novo `tests/e2e/retrospectiva.spec.ts`: destaque fora da parede e ordem das notas; setas do ano e do mês (ida, volta, próximo
  desativado); `em` inválido abre o atual; aba volta ao atual; período vazio; rodada abre a página certa; 375 px sem rolagem lateral;
  coluna em 1440 px sem conteúdo duplicado para leitor de tela.
- `tests/db`: nota escondida em rodada aberta não sai em `group_retrospective`, inclusive com `ref_time` passado (se ainda não
  estiver coberto).

## Pronto quando

`pnpm lint && pnpm typecheck && pnpm test && pnpm build` passam, assim como os e2e acima e `share-link`. Relatar os resultados
reais e o que ficou de fora.

# Plano de implementação — Rework da página da Rodada

Referência: [docs/superpowers/specs/2026-12-19-rodada-rework-design.md](../specs/2026-12-19-rodada-rework-design.md)

## Resumo

Redesenhar `/grupos/[id]/rodadas/[number]` no modelo **A (Palco único, sem animação de virar cartas)**:

1. **Domínio (TDD):**
   - `src/lib/domain/round.ts`: adicionar `isRoundDetailRailPath`, `sortRoundReviewsDescending`, `formatMissingMembersLabel`, `computeFaceRulerLayout`, `getRoundPreviewTracks` (3 faixas quando > 6, todas quando ≤ 6), `summarizeGroupTrackAverages` e `formatRoundStatusChip`.
   - `src/lib/domain/round.ts`: remover helpers sem uso ligados apenas à animação da rodada (`REVEAL_FINALE_DELAY_MS`, `REVEAL_LIST_DELAY_MS`, `sortRevealEntriesAscending`, `getRevealStorageKey`), mantendo `computeRevealStagger` / `computeRevealTotalDurationMs` usados pela demo da landing (`reveal-demo.tsx`).
   - `src/lib/domain/social.ts`: adicionar `pickPolemicaOutlier` para o selo `"Polêmica: {name}"`.
2. **Camada de dados e i18n:**
   - `src/lib/data/rounds.ts`: memoizar `getRoundPageData` com React `cache()` para compartilhar o carregamento entre `page.tsx` e `@rail`; incluir `deezerUrl` em `RoundAlbumSummary`, `tracks` (sem notas no estado às cegas) e `trackGroupAverages` (apenas quando `canSeeScores === true`).
   - `src/lib/i18n/messages/{pt-BR,en}/{rounds,reveal,social}.ts`: adicionar novas chaves e remover chaves órfãs da animação mantendo paridade total (`i18n.test.ts`).
3. **Componentes:**
   - `PolemicaBlock`: adicionar variante `badge` (`"Polêmica: {name}"` em Atrito) que abre o detalhe numa `Sheet`.
   - `GroupScoreBadge`: remover a animação `animateCountUp`.
   - `CloseRoundEarlyButton` / `CloseRoundEarlySheet`: extrair a folha de confirmação para ser reutilizada pelo menu `"⋯"` e pelo botão `"Revelar agora"`.
   - `RoundHeaderMenu`: menu `"⋯"` com _Página do disco_, _Como funciona a rodada_ (em `Sheet`) e _Encerrar rodada agora_ (em Atrito, quando `canCloseEarly`).
   - `RoundListenButton` e `RoundTracksPreview`: botão neutro _Ouvir_ (links de streaming) e prévia de 3 faixas (≤ 6 inteiras, sem notas, `xl:hidden`).
   - `FaceRuler`: régua com eixo dinâmico (min–max arredondado), avatares posicionados (anel Agulha no viewer), linha vertical Contraponto na média, rótulo acessível por rosto e lista `sr-only`.
   - `RoundReveal`: componente estático (cartão do grupo + lista `Avaliações completas` ordenada da maior nota para a menor, com a nota do viewer destacada em Agulha).
   - `RoundRatingSheet`: suportar largura total (`w-full`) no botão primário _Avaliar_.
4. **Página da rodada e coluna direita (`@rail`):**
   - `src/app/(app)/grupos/[id]/rodadas/[number]/page.tsx` e `loading.tsx`: novo cabeçalho unificado (capa encolhe para 48 px após revelação), linha compacta de `allRatedNotice` + `"Revelar agora"`, cartão de espera, cartão de progresso único antes da revelação e visualização estática depois da revelação (removendo "Resumo da rodada", `DotPlot` duplicado e seção separada "Quem falta").
   - `src/components/app/route-rail.tsx` + `src/app/(app)/@rail/grupos/[id]/rodadas/[number]/page.tsx` + `src/components/rounds/round-rail.tsx`: coluna direita no desktop (`xl+`) com **Quem falta** (rodada aberta) e **Faixas** (com média do grupo e favorita apenas após revelação; zero notas antes de revelar).
5. **Limpeza e testes:**
   - Remover classes CSS não usadas (`round-reveal-*`, `vinyl-flip-card--facedown`, `vinyl-flip-climax-sheen`, `lado-b-climax-land`) de `src/app/globals.css`, mantendo o que `reveal-demo.tsx` usa.
   - Atualizar `tests/e2e/support/round-reveal.ts` e specs e2e afetados para a visualização estática e novo menu/selo.
   - Validar com `npx next typegen`, `npm run typecheck`, `npm run lint`, `npm run test:unit` e `npm run build`.

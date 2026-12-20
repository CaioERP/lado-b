# Plano de implementação — Rework da página do Álbum

Data: 19/12/2026 · Spec: [2026-12-19-album-rework-design.md](../specs/2026-12-19-album-rework-design.md)

## Escopo
Redesenhar `/album/[id]` conforme a spec aprovada, extrair o componente compartilhado de folha de avaliação para Álbum e Rodada, e exibir a lista completa de faixas na coluna da direita do desktop (`xl+`) apenas na rota do álbum.

Fora do escopo: menções (`@`/`#`, botões "Citar disco"/"Marcar pessoa", "Quem vai gostar?"), migrações de banco, e alterações na página Início, página do Grupo ou layout da página da Rodada além da extração da folha compartilhada.

## Etapas e arquivos

### 1. Regras de domínio (TDD com Vitest)
- `src/lib/domain/rating-sheet.ts` + `src/lib/domain/rating-sheet.test.ts`
  - Parsing de `?avaliar=1` (`shouldAutoOpenRatingSheet`) e remoção limpa da query preservando outros parâmetros (`stripAvaliarFromSearch`).
  - Rascunho e detecção de alterações não salvas (`createReviewDraft`, `isReviewDraftDirty`, `shouldConfirmSheetClose`).
  - Seleção de tags visíveis: 3 iniciais + quaisquer tags já selecionadas + contagem de ocultas (`getVisibleQuickTags`).
- `src/lib/domain/tracklist-preview.ts` + `src/lib/domain/tracklist-preview.test.ts`
  - Prévia de 5 faixas quando `tracks.length > 6`; exibição completa quando `tracks.length <= 6`.
  - Auto-expansão quando `highlightTrackId` está fora das 5 primeiras faixas.
  - Reconhecimento da rota `/album/[uuid]` para a coluna da direita (`isAlbumDetailPath`).

### 2. Textos i18n (`pt-BR` e `en`)
- `src/lib/i18n/messages/pt-BR/album.ts`, `src/lib/i18n/messages/en/album.ts`
- `src/lib/i18n/messages/pt-BR/review.ts`, `src/lib/i18n/messages/en/review.ts`
  - Ações do cabeçalho (`Ouvir`, `Mais ações`, `Indicar ao grupo`, `Mensagem para o grupo (opcional)`).
  - Barra fixa e cabeçalho desktop (`Sua nota`, `Avaliar`, `Editar`, `Rascunho`).
  - Folha de avaliação (`+ tags`, `Menos tags`, `Apagar avaliação`, confirmação de alterações não salvas).
  - Trava com contagem de quem avaliou (`{count} já avaliaram`), média geral compacta (`média geral {score} ({count})`), prévia de faixas (`Ver todas as {count}`, `Mostrar menos`).

### 3. `Sheet` com suporte a gaveta lateral e folha compartilhada `RatingSheet`
- `src/components/ui/sheet.tsx`
  - Novo `variant?: 'modal' | 'drawer'` (padrão `'modal'`, mantendo todas as folhas existentes intactas).
  - No `drawer`: folha inferior em `< lg` com gesto de arrastar para fechar; gaveta à direita em `lg+`.
- `src/components/reviews/rating-sheet.tsx`
  - Componente único usado pelo Álbum e por `RoundRatingSheet`.
  - Aviso opcional da rodada aberta no topo da folha, `TracklistSection` recolhível (`embedded`), seletor de nota (0–10 e ±0.5), tags (3 visíveis + `+ tags`), faixa favorita derivada, campo de review extensível para menções futuras, Publicar / Salvar + Compartilhar + Apagar avaliação (com confirmação).
  - Confirmação ao fechar com alterações não salvas, preservando rascunho enquanto a página estiver aberta.
- `src/app/(app)/grupos/[id]/rodadas/[number]/round-rating-sheet.tsx`
  - Passa a ser um wrapper fino sobre `RatingSheet`, mantendo `/grupos/{id}/rodadas/{n}?avaliar=1` e o comportamento às cegas inalterados.
- `src/app/(app)/album/[id]/review-composer.tsx`
  - Reutilizado/refatorado como base do formulário interno do `RatingSheet` sem duplicação.

### 4. Página do Álbum e coluna da direita contextual
- `src/components/app/album-right-rail-host.tsx` + alteração mínima em `src/app/(app)/layout.tsx`
  - Wrapper de rota mínimo em `layout.tsx`: em `/album/[uuid]` renderiza o slot `#album-right-rail-slot` (ocultando o `TrendingRail`); nas demais rotas renderiza `children` normalmente.
- `src/app/(app)/album/[id]/album-rating-context.tsx`
  - Sincroniza nota salva, abertura da folha (`?avaliar=1`), rascunho, faixa favorita derivada e aviso entre:
    - `AlbumHeaderScore` (cabeçalho desktop `lg+`),
    - `AlbumStickyRatingBar` (barra fixa mobile `lg:hidden`, respeitando `env(safe-area-inset-bottom)`),
    - `RatingSheet` compartilhado.
- `src/app/(app)/album/[id]/album-actions.tsx`
  - Botões: **Ouvir**, **Quero ouvir / Na sua fila**, e menu **⋯** com **Fixar no Top** (quando avaliado) e **Indicar ao grupo**.
- `src/app/(app)/album/[id]/friends-scores-gate.tsx`
  - Mostra rostos (avatares) de quem já avaliou + contagem ("N já avaliaram"), sem nenhuma nota, acima do botão "Ver notas dos amigos (pode influenciar)".
- `src/app/(app)/album/[id]/tracklist-section.tsx` + `src/app/(app)/album/[id]/album-tracklist-placement.tsx`
  - Modos `preview` (5 faixas + "Ver todas as N", ou inteiro até 6 faixas, botão "—"), `rail` (lista completa na coluna da direita `xl+` via portal, grade compacta com alvos ≥ 44px) e `embedded` (recolhível na folha).
  - Instância única ativa conforme viewport (`< 1280px` inline, `>= 1280px` na coluna da direita).
- `src/app/(app)/album/[id]/page.tsx` (+ `src/app/(app)/album/deezer/[deezerId]/page.tsx`)
  - Cabeçalho com `ano · N faixas · gênero principal` (sem lista de gêneros extras) e `AlbumHeaderScore` no desktop.
  - Aviso de rodada aberta logo abaixo do cabeçalho quando o visitante ainda não avaliou.
  - Faixas abaixo do cabeçalho antes de avaliar; abaixo de Notas no grupo (antes de Outras avaliações) depois de avaliar.
  - Bloco do grupo primeiro, com "média geral X.X (N notas)" pequeno ao lado da nota do grupo; sem bloco separado de média geral. Sem grupo, média geral no topo de Avaliações e review do visitante listada marcada "(você)".

### 5. Verificação e commits
- `npm run test` (unitários + DB), `npm run typecheck`, `npm run lint`.
- Atualizar e2e afetados em `tests/e2e/` (`rating-flow.spec.ts`, `m8a-tracks.spec.ts`, etc.) se necessário e verificar em `PLAYWRIGHT_PORT=3230` (sem deixar servidor rodando).
- Commits pequenos e lógicos em pt-BR com `Co-Authored-By: Gemini <noreply@google.com>`.

# Aprofundamentos de arquitetura (28/12/2026)

Origem: revisão `improve-codebase-architecture` de 28/12. Sete candidatos: regras do domínio espalhadas por loaders, páginas e componentes. Objetivo: cada regra ganha **um dono** com interface pequena e testável. Comportamento visível ao usuário **não muda** em nenhum plano; isso é refatoração. Quando um plano descobrir divergência de comportamento entre cópias, a regra abaixo diz qual versão vence.

## Ondas

| Onda | Plano | Candidato | Depende de |
|---|---|---|---|
| 1 | A `2026-12-28-arq-a-dispersao-das-notas.md` | 03 dispersão das notas | — |
| 1 | B `2026-12-28-arq-b-rotas-da-coluna.md` | 04 tabela de rotas da coluna direita | — |
| 1 | C `2026-12-28-arq-c-protocolo-das-actions.md` | 06 protocolo das server actions | — |
| 1 | D `2026-12-28-arq-d-estado-da-rodada.md` | 01 dono do estado da Rodada | — |
| 2 | E `2026-12-28-arq-e-view-da-rodada.md` | 02 view da página da Rodada + parte de rounds do 07 | D, A |
| 3 | F `2026-12-28-arq-f-view-do-disco.md` | 05 view da página do disco + parte de disco do 07 | D, A |

Os quatro planos da onda 1 tocam arquivos majoritariamente disjuntos. Sobreposições conhecidas (resolver no merge, não evitar): A e D editam `src/lib/domain/round.ts` (A remove `isRoundControversial` e constantes de polêmica; D remove `canCloseRoundEarly`); B remove `isRoundDetailRailPath` de `round.ts`, `isGroupDetailRailPath` de `group-page.ts` e `isNotificationsRailPath` de `notifications.ts`.

## Requisitos por candidato

### A. Dispersão das notas (03)
- Um módulo `src/lib/domain/score-spread.ts` é o único lugar com os limiares: polêmica/dividida `1.8`, variada `1.0`, mínimo para classificar `2` notas, mínimo para polêmica `3` notas.
- Comparações usam a tolerância `1e-9` em todos os lugares (vence a versão das telas; `isRoundControversial` hoje compara sem tolerância e passa a usar).
- As seis telas (página do disco, revelação da Rodada, badge da nota do grupo, `formatStdDev` do match, régua de rostos da Rodada, polêmica da Rodada) consultam o módulo; cada tela mantém as próprias chaves de i18n.
- `isScoreStrongDisagreement` (distância de uma nota à média) é outra regra; continua existindo mas lê o limiar do módulo.
- Sem mudança de SQL.

### B. Rotas da coluna direita (04)
- Uma tabela em `src/lib/ui/right-rail-routes.ts` decide, para cada pathname: o tipo da coluna (`home`, `context`, `notifications`, `profile`, `trending-people`, `people`) e qual conteúdo ocupa a coluna (`home`, `album` = host do disco, `slot` = página do `@rail`, `people` = quem seguir).
- `RightRail`, `RouteRail` e `AlbumRightRailHost` consultam só essa tabela. As regex hoje em `round.ts`, `group-page.ts`, `notifications.ts`, `tracklist-preview.ts` e `app-nav.ts` passam a morar nela.
- Resultado para cada rota existente fica idêntico ao de hoje (tabela de casos no teste).

### C. Protocolo das server actions (06)
- Um helper server-only devolve cliente + usuário verificado (`auth.getUser`, que confere no servidor) ou um motivo de falha; as ~39 cópias em `src/lib/actions` passam a usá-lo. Rotas de API e páginas ficam fora.
- Validação de UUID usa `isUuid` de `src/lib/data/albums.ts`; nenhuma action redefine `UUID_REGEX`.
- Conjuntos de `revalidatePath` repetidos em mais de uma action viram funções nomeadas por evento num módulo único.
- Salvar resenha é atômico: nota e tags gravam numa transação (RPC `save_review`, `security invoker`, RLS continua valendo). Fila e menções continuam não fatais.

### D. Estado da Rodada (01)
- Um módulo `src/lib/domain/round-status.ts` resolve, a partir da linha da rodada e de quem está vendo, tudo o que hoje é derivado em seis lugares: estado, janela de escolha aberta, se o viewer escolhe, pode avaliar, pode ver notas, pode encerrar antes, perdeu o prazo e a próxima ação.
- "Perdeu o prazo" só é verdade quando se sabe que o viewer não avaliou (progresso carregado e viewer presente nele). Falha ao carregar progresso nunca diz a alguém que perdeu a rodada.
- O avanço das rodadas (`advance_group_rounds`) roda no máximo uma vez por grupo por requisição, memoizado com `cache()`; some o parâmetro `skipAdvance`.
- Nomes públicos que componentes já usam (`ViewerActiveRoundActionState`, `FeaturedRoundStatus`) continuam com os mesmos valores.

## Restrições globais
- Next.js 16: ler o guia em `node_modules/next/dist/docs/` antes de usar uma API do Next.
- pnpm, nunca npm/yarn. Node 24+.
- Texto visível só via `src/lib/i18n`; nenhuma chave nova é necessária nesses planos (se for, adicionar em pt-BR **e** en).
- Visibilidade de notas é RLS; nenhum plano relaxa política. Migração nova exige teste em `tests/db/`.
- Commits pt-BR no formato `Área: descrição`.
- Pronto = `pnpm lint && pnpm typecheck && pnpm test` verdes; e2e do fluxo afetado com `PLAYWRIGHT_PORT` diferente de 3100.
- Nunca ler `.env.prod.local`, nunca deploy de produção.

# Rework das Notificações — desenho

Data: 20/12/2026 · Rework de telas, sessão 7 · Artefato: https://claude.ai/artifact/2boZUhTHb3WS2ajhcVt872
Relacionado: [Menções](2026-12-19-mencoes-design.md) · [Lista de Grupos](2026-12-20-lista-grupos-rework-design.md)

## Por quê

`/notificacoes` lista tudo como frase com ícone, sem rosto nem capa. Cada não lida acende borda, ícone e ponto em
limão. "Sua vez de escolher" e "falta a sua nota" ficam iguais depois de feitos. A mesma rodada vira até três linhas
soltas (abriu, fecha em breve, revelada), e comentários na mesma review não se juntam. Não há atalho para as
preferências de push (em `/perfil/editar#notificacoes`). No PC, a coluna da direita mostra o Em alta.

## Metas, não-metas e anti-metas

- **Metas:** o que pede ação no topo, sempre atual e com o botão certo; histórico fácil de ler (rostos, capas, linhas
  juntas por assunto); um limão só por tela.
- **Não-metas:** mudar quando cada notificação é criada, os tipos existentes, o push ou a Retrospectiva semanal.
- **Anti-metas:** tarefa que já foi feita aparecendo como pendente; mostrar nota ou texto de rodada às cegas;
  perder notificações ao juntar linhas.

## Abordagens consideradas

| | Ideia | Troca |
|---|---|---|
| **A · Para fazer + Atividade (escolhida)** | Tarefas vindas do estado atual no topo; histórico com rostos e capas, agrupado por assunto | Repete um pouco o Início; regra de agrupamento nova |
| B · Filtros por tipo | Uma lista com chips Tudo/Rodadas/Reações/Menções/Seguidores | Ação misturada com novidade |
| C · Só arrumar | Rostos, ponto de não lida, "feito" | Rodada continua em três linhas, sem ação |

O usuário escolheu a **A**.

## O desenho

### Cabeçalho

"Notificações" (condensado) e, à direita, um botão de engrenagem (rótulo acessível "Preferências de avisos") que leva a
`/perfil/editar#notificacoes`.

### Para fazer

Não vem da tabela `notifications`: é calculado do **estado atual** a cada carregamento, então nunca fica velho.

1. **Sua vez de escolher** (`getViewerActiveRounds`, `needs_pick`): capa do grupo ou da última rodada, "Sua vez de
   escolher em {grupo} · {prazo}", botão **Escolher** → `/buscar?grupo=…&rodada=…`.
2. **Falta a sua nota** (`needs_rating`): capa do disco, "Falta a sua nota · {disco} · fecha em {prazo}", botão
   **Avaliar** → `/grupos/{id}/rodadas/{n}?avaliar=1`.
3. **Indicações para você** (`group_album_tags` onde `user_id` = você, dos últimos 30 dias, cujo disco você ainda não
   avaliou e não está na sua Fila): capa, "{nome} acha que você vai gostar de {disco}", botão **Quero ouvir** (põe na
   Fila e o item some). No máximo 3, as mais recentes.

Ordem: 1, 2 (prazo mais próximo primeiro), 3. Só o **primeiro botão** do bloco é limão; os outros são neutros. Sem
tarefas, o bloco não aparece. No celular e abaixo de `xl`, fica no topo da coluna principal; em `xl+`, vai para a
coluna da direita (ver PC).

### Atividade

A lista de `notifications`, por tempo (Hoje · Esta semana · Antes, como hoje), com estas mudanças:

- **Fora da Atividade:** `your_turn_to_pick`, `pick_deadline_soon` e `round_closing_soon` são tarefas e já aparecem
  no Para fazer enquanto valem. Elas não aparecem na lista e são marcadas como lidas quando a página abre. O push delas
  continua como hoje.
- **Rosto ou capa** no lugar do ícone: rosto do ator (`actor_id` do payload) para seguidor, reação, comentário,
  indicação e menção; capa do disco (`album_id`) para rodada aberta/revelada; ícone de barras para a Retrospectiva.
  Buscar perfis e capas em lote, junto com a lista.
- **Agrupamento por assunto** (uma linha, com o horário do evento mais recente):
  - mesma rodada (`round_id`): `round_opened` + `round_revealed` viram uma linha, com o estado mais recente
    ("Rodada 12 · Quinta do vinil · notas reveladas") e uma linha menor com o resto ("abriu na seg");
  - mesma review (`review_id`): comentários juntam os atores ("Nina e Léo comentaram na sua avaliação de …");
    reações já são agregadas pelo banco (`other_actors_count`) e mostram até dois rostos sobrepostos;
  - uma linha agrupada é não lida se qualquer notificação dela for não lida; tocar marca todas como lidas.
- **Menção:** abaixo do texto, um trecho curto da review (até ~80 caracteres em torno da menção, com `@nome` em
  destaque), buscado pelo cliente do usuário (RLS). Se a review não estiver visível, sem trecho.
- **Novo seguidor:** botão neutro "Seguir de volta" quando você ainda não segue a pessoa.
- **Indicação para você** (`group_album_tag`): aparece na Atividade só depois de sair do Para fazer (avaliou, pôs na
  Fila ou passou de 30 dias), para não duplicar.
- **Não lida:** só um ponto pequeno em Agulha à direita, com texto para leitor de tela "Não lida". Saem a borda e o
  ícone em limão.
- **"Marcar como lidas"** vira um botão de texto discreto no título da Atividade (só quando há não lidas).
- **Mais antigas:** botão "Ver mais" no fim carrega as próximas 60 (cursor por `created_at, id`).

### Lista vazia

Sem tarefas e sem atividade: "Aqui chegam a sua vez de escolher, as rodadas que esperam a sua nota, reações,
comentários, menções e indicações dos seus grupos." e o botão "Ver grupos" (neutro).

### PC (`xl+`)

- Coluna principal: cabeçalho e Atividade.
- Coluna da direita da rota `/notificacoes` (no lugar do Em alta): **Para fazer** (mesmos itens, compactos) e, embaixo,
  "Avisos no celular" com um resumo e o link "Ajustar" para `/perfil/editar#notificacoes`. Seguir o padrão de coluna
  por rota já usado em Início, Álbum, Grupo e Rodada (`resolveRightRail` com rótulo próprio).

## Dados

- `getViewerActiveRounds` (já existe) para as tarefas de rodada.
- Indicações para você: `group_album_tags` (RLS: membros do grupo) com `group_albums` e `albums`, filtrando por
  reviews e Fila do viewer.
- `getNotificationsList`: incluir `actor_id`, `album_id`, `round_id`, `review_id` lidos do payload na saída, mais
  perfis (nome, avatar, cor) e capas em lote; o agrupamento é uma função de domínio pura e testável.
- Marcar como lidas as de tarefa ao abrir a página: ação de servidor nova ou extensão de
  `markAllNotificationsReadAction` com filtro por tipo.
- Sem migração.

## Estados e bordas

- Rodada às cegas: nenhum texto ou nota de review aparece em linhas de rodada; trechos de menção só via RLS.
- Ator apagado ou sem perfil: cai para as iniciais/ícone de hoje.
- Indicação cujo disco já está na Fila ou avaliado: não entra no Para fazer.
- `prefers-reduced-motion`: sem animação ao remover um item do Para fazer.
- Textos em `pt-BR` e `en`.

## Fora de escopo

- Novos tipos de notificação (ver a lista de lacunas na conversa de 20/12).
- Silenciar um grupo ou uma conversa.
- Notificações em tempo real na página aberta (continua carregando ao abrir).

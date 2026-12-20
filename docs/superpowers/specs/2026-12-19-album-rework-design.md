# Rework da página do Álbum — desenho

Data: 19/12/2026 · Rework de telas, sessão 3 · Artefato: https://claude.ai/artifact/1h5TnwjddoK9tTofJJPtB1
Relacionado: [Início](2026-12-19-inicio-rework-design.md) · [Grupo](2026-12-19-grupo-rework-design.md) ·
[Menções](2026-12-19-mencoes-design.md)

## Por quê

Hoje o formulário de nota fica sempre aberto no meio da página (aviso da rodada, 11 botões de 0 a 10, meio ponto,
tags, comentário, Publicar), e as menções vão acrescentar mais botões. As quatro ações do cabeçalho têm o mesmo peso.
Depois de avaliar, aparecem duas médias concorrentes (geral e do grupo), e o que os amigos acharam, que é o assunto da
conversa, fica no fim. No PC as faixas ficam escondidas e a coluna da direita mostra o Em alta.

## Metas, não-metas e anti-metas

- **Metas:** dar a nota a um toque de qualquer ponto da página; notas do grupo e reviews logo abaixo do cabeçalho;
  uma média principal (a do grupo); faixas à vista sem alongar demais a página.
- **Não-metas:** mudar a escala de notas, as tags, a regra das rodadas às cegas ou a trava "ver notas dos amigos";
  mudar a página `/album/deezer/[deezerId]` além do necessário para manter coerência.
- **Anti-metas:** mostrar nota de amigo antes da hora (rodada às cegas ou trava); perder texto de review ao fechar o
  formulário sem querer; mais de um elemento grande em limão na tela.

## Abordagens consideradas

| | Ideia | Troca |
|---|---|---|
| **A · Nota numa folha (escolhida)** | Barra fixa "Sua nota — Avaliar" abre o formulário numa folha; a página fica com disco, grupo e reviews | Review longa numa folha é menos confortável |
| B · Três abas | Sua nota · Amigos · Faixas | Comparar exige trocar de aba; terceiro conjunto de abas |
| C · Mesma ordem, mais curta | Formulário fecha até tocar num número | Formulário ainda empurra o grupo para baixo |

O usuário escolheu a **A**, com **prévia de 5 faixas** no celular.

## O desenho

### Cabeçalho

- Capa, título (condensado), artista (link para `/artista/…`), "ano · N faixas · gênero principal". Os gêneros extras
  saem do cabeçalho. *(decisão minha)*
- Ações: **Ouvir** (abre os serviços de streaming como hoje), **Quero ouvir / Na sua fila** e **"⋯"** com **Fixar no
  Top** e **Indicar ao grupo** (o fluxo de indicação descrito no documento do Grupo, com mensagem e "Quem vai gostar?").

### Aviso da rodada

Quando o disco conta para uma rodada aberta em que você ainda não avaliou, aparece logo abaixo do cabeçalho: "Conta
para a Rodada 13 · Quinta do vinil. As notas dos amigos viram quando você publicar." O mesmo aviso aparece no topo da
folha. O aviso de rodada às cegas para grupos (`blindRoundNotice`) continua no lugar da seção do grupo.

### Barra "Sua nota" e folha de nota (celular)

- **Barra fixa** logo acima da navegação de baixo: sem nota, "Sua nota —" e o botão limão **Avaliar**; com nota,
  "Sua nota 8.5" em Agulha e **Editar** (neutro).
- **Folha** (sheet que sobe de baixo, com foco preso e Esc ou arrastar para fechar):
  - nota grande, 11 botões de 0 a 10 e − / + de meio ponto (como hoje);
  - tags: 3 visíveis e "+ tags" para as demais;
  - dica de música favorita derivada (como hoje);
  - campo de review com **"# Citar disco"** e **"@ Marcar pessoa"** (ver [Menções](2026-12-19-mencoes-design.md));
  - **Publicar nota** (limão). Na edição: Salvar, **Compartilhar** e **Apagar avaliação**, que hoje ficam no resumo.
- **Abre sozinha** quando a página é aberta com `?avaliar=1`, como a folha da página da rodada já faz hoje
  (`RoundRatingSheet`). Os botões "Avaliar" de rodada continuam levando para a página da rodada com a folha aberta
  (`/grupos/{id}/rodadas/{n}?avaliar=1`, como o Início já faz); o do Grupo, que hoje leva ao álbum, passa a fazer o
  mesmo. A folha do álbum e a da rodada usam o **mesmo componente** (formulário + faixas). *(decisão minha)*
- Fechar com alterações não salvas pede confirmação, e o texto fica guardado como rascunho enquanto a página estiver
  aberta. *(decisão minha)*
- O resumo da sua review que hoje fica no meio da página sai: sua nota vai para a barra, e sua review aparece na lista
  do grupo (marcada "você", como hoje) ou em Avaliações.

### Notas do grupo

- **Antes de avaliar:** a trava continua ("Ver notas dos amigos, pode influenciar"), agora com os rostos de quem já
  avaliou e "4 já avaliaram", sem notas.
- **Depois de avaliar (ou de abrir a trava):** "Notas no grupo" com troca de grupo (chips, como hoje), a **nota do
  grupo** em destaque (`GroupScoreBadge`) e, ao lado, pequeno, **"média geral 8.2 (31 notas)"**. O bloco separado de
  média geral sai. Depois vêm o gráfico de pontos e as reviews do grupo com reações e comentários (como hoje).
- **Outras avaliações** continuam depois, como hoje. Sem grupo, a média geral aparece no topo dessa seção.

### Faixas

- **Celular:** prévia das **5 primeiras faixas** na ordem do disco, com sua nota por faixa (ou "—"), e **"Ver todas
  as N"**, que abre o resto ali mesmo. Discos com até 6 faixas aparecem inteiros. Avaliar uma faixa funciona como hoje.
- **Posição:** antes de você avaliar o disco, logo abaixo do cabeçalho (e do aviso da rodada); depois de avaliar,
  logo abaixo das notas do grupo, antes de Outras avaliações. *(decisão minha)*
- **PC (a partir de 1280px):** lista completa na coluna da direita, com rolagem própria, no lugar do Em alta. Entre
  1024 e 1279px, comporta-se como no celular.
- A música vinda da busca continua destacada (`highlightTrackId`); se estiver fora das 5, a lista abre inteira.

### PC

- Sua nota fica no cabeçalho, à direita ("sua nota 8.5 · editar" ou o botão Avaliar), em vez da barra fixa.
- O formulário abre num painel lateral (gaveta à direita) com o mesmo conteúdo da folha. *(decisão minha)*
- Coluna central: cabeçalho, aviso da rodada, notas do grupo, outras avaliações. Coluna da direita: faixas.

## Restrições

- Ler `node_modules/next/dist/docs/` antes de codar; seguir `docs/DESIGN.md` (sua nota em Agulha, amigos em
  Contraponto, um elemento grande em limão por tela).
- A trava e as regras de rodada às cegas continuam no servidor; nada da folha ou da barra pode adiantar notas.
- A barra fixa respeita `env(safe-area-inset-bottom)` e não cobre o último item da página.
- Textos em pt-BR e en.
- Outra sessão trabalha no mesmo checkout: implementar em worktree e commitar só os próprios arquivos.

## Fica para o builder

- Componente de folha/gaveta (reaproveitar o `Sheet` existente, se houver) e a divisão do `review-composer.tsx` entre
  barra, folha e gaveta.
- A coluna da direita contextual por rota (mesma peça do Grupo).
- Atualizar o link "Avaliar" do Grupo para a página da rodada com `?avaliar=1` e os e2e de avaliação, trava e faixas.

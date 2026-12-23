# Rework do Descobrir e do Em alta — desenho

Data: 23/12/2026 · Artefato: https://claude.ai/artifact/GByYfBLqthAtbns7FTS2kv (versão B + A, aprovada pelo usuário)
Plano: [2026-12-23-descobrir-rework](../plans/2026-12-23-descobrir-rework.md)
Desenhos: [Descobrir](assets/2026-12-23-descobrir.png) · [Em alta](assets/2026-12-23-em-alta.png)

## Por quê

O Descobrir são 12 blocos iguais com 36 botões, capas pequenas e o limão gasto no filtro. "Não curti" confunde quem nunca
ouviu o disco, e nenhuma resposta pode ser desfeita. No Em alta não dá para pôr nada na fila, e a coluna direita do PC
fica vazia.

## Metas, não-metas e anti-metas

- **Metas:** responder a uma sugestão com um toque e poder voltar atrás; passear pelas capas sabendo de onde vem cada
  sugestão; ir do Em alta direto para a fila.
- **Não-metas:** mudar o cálculo das sugestões ou do ranking; gestos de arrastar; mudar a aba Descobrir do Início.
- **Anti-metas:** as sugestões se reorganizarem sozinhas durante a visita; "Desfazer" apagar algo que já estava na fila;
  revelar nota que o RLS esconde.

## Abordagens consideradas

|                                | Ideia                                      | Troca                 |
| ------------------------------ | ------------------------------------------ | --------------------- |
| A · Um de cada vez             | Só o disco em destaque, com três respostas | Não mostra o conjunto |
| B · Prateleiras                | Capas agrupadas pelo motivo                | Respostas escondidas  |
| **B + A (escolha do usuário)** | Destaque no topo e prateleiras embaixo     | Página mais longa     |
| C · Só arrumar                 | Lista de hoje, corrigida                   | Continua repetitiva   |

## Descobrir

**Cabeçalho.** Voltar ao Início, título e "Novas sugestões" como link de texto à direita (alvo de 44px). Níveis como chips
de contorno; o ativo tem borda e texto papel, sem limão. `?nivel=` continua igual. O subtítulo sai.

**Destaque.** Capa grande, título e artista · ano, motivo e respostas. Celular: tudo empilhado. A partir de `md`: capa à
esquerda, texto e respostas à direita, centralizados na altura. Capa e título abrem `/album/deezer/{id}`.

- Motivo: "Porque você deu **10** pro Clube da Esquina" (nota em limão; mantém ", via {artista}"). De amigo, em lilás:
  "Nina (88% de match) deu 9.5" (reusar `formatFriendDiscoveryReason`). Se for a aposta, selo "Aposta" em lilás.
- **Quero ouvir** (único elemento grande em limão) põe na fila. **Já ouvi** grava `known`. **Não é pra mim** grava
  `dislike`. Os dois últimos são secundários, lado a lado.
- Começa pela primeira sugestão do ranking. Ao responder, sobe a próxima do ranking ainda sem resposta.

**Aviso com Desfazer.** Depois de cada resposta: "A Pele do Futuro entrou na fila", "… marcado como já ouvido", "… saiu das
sugestões", com o botão **Desfazer**. Um aviso por vez, o da última resposta; não some sozinho; `role="status"`. Fica visível onde quer que a
pessoa esteja na página (o `+` é usado lá embaixo), sem cobrir a barra de navegação do celular.
Desfazer devolve o disco: se a resposta veio do destaque, ele volta ao destaque; se veio do `+`, volta à prateleira.

**Prateleiras.** As outras sugestões ainda sem resposta, sem a do destaque, na ordem do ranking.

- Agrupadas pela semente ("Porque você amou **Acabou Chorare**", título em limão; se a nota da semente for menor que 9,
  "Porque você gostou de …") ou pelo amigo ("**Nina** recomenda", em lilás).
- Grupo com um disco só não vira prateleira: vai para "Mais para você", no fim. Sem nenhum, essa seção some.
- Ordem das prateleiras: posição do melhor disco de cada uma no ranking.
- Grade de 3 colunas no celular e 4 no PC. Cada item: capa, selo "Aposta" se for o caso, título (até 2 linhas) e artista.
- Tocar na capa ou no título leva o disco ao destaque, rola até ele e põe o foco no título do destaque. O que estava no
  destaque volta para as prateleiras, sem contar como resposta.
- **+** sobre a capa (alvo de 44px, nome acessível "Pôr na fila: {título}") põe na fila, tira da prateleira e mostra o aviso.

**A lista não muda sozinha.** O lote que chegou com a página vale durante a visita: gravar uma resposta ou atualizar o
retrato em segundo plano não reordena nada nem apaga o aviso. O lote só muda ao trocar de nível, recarregar a página, ou
tocar em "Novas sugestões" / "Ver mais sugestões".

**Fim do lote.** Quando todas foram respondidas: "Você respondeu todas as sugestões deste lote." e o botão "Ver mais
sugestões", que recarrega o ranking (sem recalcular o retrato e sem a espera de 10 minutos). Se não vier nada novo, vale o
estado vazio que já existe para o nível. O aviso com Desfazer continua disponível.

**Erros.** A resposta aparece na hora; se a gravação falhar, o disco volta para onde estava e o erro aparece em
`role="alert"`. Um toque duplo não grava duas vezes.

Estados mantidos: menos de 3 notas, erro do Deezer, vazio por nível (Lado B oferece Equilibrado), esqueleto.
Saem: fãs no Deezer nesta tela e os botões repetidos em cada disco.

## Em alta

**Cabeçalho.** Voltar, "Em alta na semana" e chips de contorno (Mais avaliados, Melhor nota), sem limão. O subtítulo sai.

**Primeiro lugar.** Capa grande, título, artista · ano, média grande em papel com "você 9.0" em limão embaixo ("média" em
encarte se a pessoa não avaliou), rostos (até 5, com link para o perfil) e "6 avaliações", e o comentário: “…” e
"**Theo** deu 8.5" em lilás, com link para o perfil. Se o comentário for do próprio usuário, "Você deu 8.5" em limão. Sem
comentário, o trecho some. Se a pessoa não avaliou, botão **Quero ouvir** em limão. A partir de `md`: capa e texto lado a
lado.

**Os outros.** Linhas com capa, título, artista, rostos (até 3) + "4 avaliações", média com "você 9.5" ou "média", e
**+ Fila** só nos discos que a pessoa não avaliou. A lista continua sendo uma lista ordenada de posição 2 em diante, com a
posição legível por leitor de tela. No celular de 360px nada corta nem encosta.

**Fila.** Depois de salvar, ou se o disco já estava na fila, o botão vira "Na fila" (link para `/fila`), sem limão. A
fila visível segue `isQueueItemVisible`.

**Quem mais avaliou.** Só quem a pessoa ainda não segue, até 6, com "3 discos na semana" e Seguir. No PC (`xl`) vai para a
coluna direita; abaixo disso, no fim da página. Quem acabou de ser seguido fica na lista com "Seguindo" até a próxima
visita. Sem ninguém, a seção some e a coluna direita não vira uma área focável vazia.

Estados vazios continuam. Notas de rodada às cegas continuam fora: tudo é lido pelo cliente do usuário (RLS).

## Regras que valem para as duas telas

Um elemento grande em limão por tela. Limão para o usuário, lilás para os outros. Textos em pt-BR e inglês. Alvos de
44px. Títulos em hierarquia (h1, h2), um só h1. Sem rolagem lateral de 360 a 1440px.

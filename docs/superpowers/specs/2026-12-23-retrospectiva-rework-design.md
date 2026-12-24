# Rework da Retrospectiva: a parede (A)

Desenhos aprovados: [a sua](assets/2026-12-23-retrospectiva.png) e [a do grupo](assets/2026-12-23-retrospectiva-grupo.png).
Os desenhos mandam no arranjo; este texto manda no comportamento.

## Por quê

A tela parece um relatório: o disco do ano aparece com 48 px, depois de um gráfico quase vazio, e dos oito discos ouvidos só dois
aparecem. Também não dá para rever um período que já passou.

## Opções consideradas

- **A · A parede (escolhida):** uma frase, o melhor disco grande e todas as outras capas em seguida. Serve para a semana e para o ano.
- **B · Em cartões:** sequência em tela cheia. Divertida no fim do ano, vazia numa semana de um disco. Pode voltar depois.
- **C · Só arrumar:** a menor mudança, mas os discos continuam fora da tela.

## Períodos

- Abas Semana, Mês, Ano e Até agora, como links. `?periodo=` continua valendo com os mesmos valores (a notificação da semana usa) e
  sem parâmetro continua abrindo o mês.
- Abaixo das abas, `‹ 2026 ›`: links para o período anterior e o seguinte. Até agora não tem setas.
- O período vai em `&em=`: `2025` (ano), `2026-11` (mês), `2026-12-16` (último dia de uma janela de 7 dias). Sem `em`, o atual, e o
  link que volta ao atual não leva `em`. Valor inválido, futuro ou anterior a 2020: o atual, sem erro.
- Semana anda de 7 em 7 dias e mostra as datas ("10 a 16 de dezembro"; quando muda o mês, "28 de nov. a 4 de dez."). A atual mostra
  "Últimos 7 dias".
- "Próximo" fica desativado no período atual; "anterior", em 2020. Trocar de aba volta ao período atual.
- Tudo em horário de São Paulo, como hoje.

## A sua (`/retrospectiva`)

1. Voltar ao perfil, "Sua retrospectiva" com Compartilhar ao lado, abas e setas.
2. Frase: "Em 2026 você ouviu **8 discos** e deu média **9.0**." Uma frase inteira traduzida por tipo de período, com plural.
3. O melhor disco: capa grande, "Seu disco do ano" (da semana, do mês; "Seu disco favorito" em Até agora), título, artista e a nota
   grande em limão. A capa e o título abrem o disco.
4. "Os outros discos do ano": o resto, da maior nota para a menor (empate: a avaliação mais recente, depois título), 3 colunas no
   celular e 4 no PC, com nota e título. O disco do topo não se repete. Mostra 24 no total da parede e, se houver mais, "Ver todos"
   (`&todos=1`). Com um disco só, a seção não aparece.
5. "Quem mais ouviu como você": foto, nome, discos em comum e o match em lilás, com "Ver match". Sem ninguém, a seção não aparece.
6. "O que tocou": etiquetas de gênero com a quantidade de discos. Não são links.

Saem o gráfico de notas e a "menor nota" em destaque. O gráfico do perfil não muda.

## A do grupo (`/grupos/[id]/retrospectiva`)

1. Nome do grupo (link de volta), "Retrospectiva", Compartilhar, abas e setas.
2. Frase: "O grupo fez **43 avaliações**, com média **8.2**." nos termos do período.
3. "O disco do grupo": capa grande, quantas avaliações e a média, em papel (limão é só você).
4. "O que mais dividiu": a capa, as duas notas com os nomes e "6 pontos entre os dois". Sem polêmica, não aparece.
5. "Rodadas encerradas": capas com a média, o título e "por {nome}"; 2 colunas no celular, 4 no PC. Cada uma abre a sua rodada.
   Sem média, "Sem notas". Sem rodadas, a seção não aparece.
6. "Quem mais avaliou", com "Ver ranking".
7. "O que tocou".

## PC (`xl`)

Vão para a coluna da direita, no lugar do Em alta: na sua, os itens 5 e 6; na do grupo, 4, 6 e 7. Abaixo de `xl`, ficam no centro na
ordem acima. O conteúdo escondido não pode ficar no leitor de tela nem receber foco. A coluna segue o período da URL. Sem
conteúdo, a coluna não existe.

## Vazio

Período sem avaliações: abas e setas continuam, com "Nada por aqui em novembro" e o botão de hoje (buscar disco) só no período
atual; num período passado, um link para o atual. Sem Compartilhar e sem coluna da direita.

## Compartilhar

Nesta entrega o botão continua gerando a imagem de hoje, que passa a respeitar o período aberto (`em`) em vez de sempre o atual. A
colagem de capas é outra entrega e vai entrar nesse mesmo botão.

## Privacidade

Nada muda no banco. Tudo passa pelas políticas de RLS com a sessão de quem está vendo: nota escondida numa rodada às cegas não aparece
em nenhuma seção, em nenhum período. Quem não é do grupo continua recebendo 404, na página e na imagem. Sem migração.

## Fora do escopo

Colagem, cartões em tela cheia, discos mais ouvidos de serviços externos, mudar os cálculos, a notificação da semana.

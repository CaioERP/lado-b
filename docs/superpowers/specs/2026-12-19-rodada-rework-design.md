# Rework da página da Rodada — desenho

Data: 19/12/2026 · Rework de telas, sessão 4 · Artefato: https://claude.ai/artifact/N6eWR4M6GY1BNYnTSxhH7h
Relacionado: [Grupo](2026-12-19-grupo-rework-design.md) · [Álbum](2026-12-19-album-rework-design.md) ·
[Menções](2026-12-19-mencoes-design.md)

## Por quê

A página da rodada (`grupos/[id]/rodadas/[number]`) tem dois momentos: antes de revelar ("quem falta, quando eu dou a
minha nota") e depois ("qual foi a nota do grupo, o que cada um escreveu"). Hoje:

- o cabeçalho fala três vezes do grupo (voltar, nome embaixo do título, estado solto) e o disco vem depois;
- antes de revelar, o progresso aparece duas vezes ("4 de 6" e "Quem já avaliou" com legenda);
- "Encerrar rodada agora" tem caixa própria, com o peso do Avaliar, antes e depois da revelação;
- depois de revelar, cada nota aparece três vezes (cartas grandes, reviews e gráfico de pontos do Resumo), e a nota do
  grupo duas (fim das cartas e Resumo);
- as reviews, que são a conversa, começam depois de mais de uma tela;
- no PC, a coluna da direita mostra o Em alta, sem nada da rodada.

## Metas, não-metas e anti-metas

- **Metas:** cada informação uma vez; reviews na primeira tela depois da revelação; um botão Avaliar claro antes;
  coluna da direita no PC a serviço da rodada.
- **Não-metas:** mudar as regras da rodada (às cegas, encerramento antecipado, prazo, escolha do disco), as notificações
  ou o cálculo da nota do grupo e da polêmica.
- **Anti-metas:** mostrar nota de alguém antes da hora; mais de um elemento grande em limão na tela; esconder
  "Encerrar rodada" de quem pode usar.

## Abordagens consideradas

| | Ideia | Troca |
|---|---|---|
| **A · Palco único (escolhida)** | Uma página sem repetição: disco como cabeçalho, cartão de progresso, nota do grupo com régua de rostos, reviews logo abaixo | Some o placar de cartas grandes |
| B · Placar e Conversa | Duas abas depois da revelação | Reviews escondidas atrás de uma aba; abas sobre abas |
| C · Só arrumar | Mesma ordem com cortes | Notas ainda repetidas, reviews abaixo da dobra |

O usuário escolheu a **A sem a animação das cartas virando** ("depois pensamos em uma feature melhor"). A revelação
vira visualização normal: quando as notas ficam visíveis, a página já mostra o resultado, sem cartas, sem "Virar o
disco", "Virar tudo" ou "Ver de novo".

## O desenho

### Cabeçalho (todos os estados)

- Linha de cima: **"← Quinta do vinil · Rodada 13"** (link para o grupo, mín. 44 px de toque) e **"⋯"** à direita.
- Disco como herói: capa (link para `/album/{id}`), título condensado, artista e, embaixo, o **chip de estado**
  ("aberta · fecha em 2 dias" em Agulha; "fechada" neutro; "esperando escolha" neutro) e "escolha da Nina" /
  "sua escolha". O aviso de encerramento antecipado (`closedEarlyLabel`) vira texto pequeno nessa mesma linha.
- O título da aba do navegador continua "Rodada N · Grupo" (metadados de hoje).
- Depois da revelação, o cabeçalho encolhe (capa 48 px) para o resultado subir.

### Menu "⋯"

- **Página do disco**, **Como funciona a rodada** (abre o conteúdo de `round-how-it-works.tsx` numa folha) e, só para
  quem pode (`canCloseEarly`), **Encerrar rodada agora** em Atrito, com a confirmação que já existe
  (`CloseRoundEarlyButton`).
- Quando todo mundo já avaliou e a rodada segue aberta (`allRatedNotice`), aparece **uma linha** logo abaixo do
  cabeçalho com o texto de hoje e, para quem pode, um botão neutro "Revelar agora" que dispara a mesma confirmação.
  Some a caixa atual de encerramento.

### Esperando escolha

Igual a hoje no conteúdo (frase da vez, prazo, dica), num cartão. Quem tem a vez vê **Escolher disco** (limão), que
continua levando para `/buscar?grupo=…&rodada=…`.

### Antes de revelar (às cegas, você ainda não avaliou)

- **Cartão de progresso único:** "4 de 6 já avaliaram" + "faltam você e Rafa" e a **fileira de rostos** (avatar com
  ponto Agulha para quem avaliou, avatar apagado para quem falta, "você" no lugar do seu nome). Substitui a caixa
  "4 de 6" e a seção "Quem já avaliou" com legenda; a legenda sai (o ponto e o rótulo acessível bastam:
  rótulo por rosto, "Nina, já avaliou" / "Rafa, ainda não avaliou").
- **Avaliar** (limão, largura total) abre a folha de nota compartilhada com a página do disco (ver
  [Álbum](2026-12-19-album-rework-design.md): `RoundRatingSheet` vira o mesmo componente da folha do álbum). Continua
  abrindo sozinha com `?avaliar=1`.
- Texto pequeno: "As notas ficam viradas até você publicar a sua." (`blindNotice`).
- Abaixo: **Ouvir** e **Página do disco** (neutros) e a **prévia de 3 faixas** com "Ver todas as N" (discos com até 6
  faixas aparecem inteiros; aqui a prévia é de 3 porque a página é sobre a rodada).

### Depois de revelar (você avaliou, ou a rodada fechou)

Sem animação. A ordem é:

1. **Cartão do grupo** (Capa, borda Contraponto sutil):
   - "Nota do grupo" e o número grande em Contraponto (`GroupScoreBadge` sem a contagem animada);
   - à direita, **selo "Polêmica: Gus"** em Atrito quando houver polêmica (substitui o `PolemicaBlock` grande; o
     toque abre numa folha ou popover o detalhe que o bloco mostra hoje) e "5 de 6 · falta Rafa" em texto pequeno;
   - **régua de notas com rostos**: eixo do menor ao maior valor relevante (ex.: 5 a 10, arredondando a partir das
     notas), um avatar por pessoa na posição da sua nota, o seu com anel Agulha, e uma marca vertical Contraponto na
     média. Substitui as cartas grandes e o gráfico de pontos do Resumo (`DotPlot`), reaproveitando o que der do
     `DotPlot`. Cada avatar tem rótulo acessível ("Nina, 9.0") e a régua tem uma alternativa em lista para leitores de
     tela;
   - "Faixa favorita do grupo: O trem azul" (a faixa com melhor média, como hoje, com a contagem de notas em texto
     pequeno).
2. **Reviews**: a lista de hoje ("Avaliações completas") com nota, texto, tags, faixa favorita, reações e comentários,
   ordenada por nota (maior primeiro) com a sua marcada em Agulha. É o único lugar onde aparece a nota de cada pessoa
   além da régua. As menções (`@pessoa`, `#disco`) aparecem como links quando o spec de Menções entrar.
3. **Quem falta** (rodada aberta): no celular, já está no cartão do grupo ("falta Rafa"); some a seção separada.
4. Rodada sem reviews: a mensagem vazia de hoje (`noReviewsEmpty`) e o botão para avaliar o disco.

Some: seção **Resumo da rodada** (contagem e média entram no cartão do grupo), cartas grandes, "Virar o disco",
"Virar tudo", "Ver de novo", disco de vinil das cartas viradas, anúncio de leitor de tela da animação e a gravação
"já vi a revelação" no `localStorage`.

### PC (≥ 1280 px)

- Coluna principal: cabeçalho, cartão do grupo (ou cartão de progresso antes de revelar) e reviews.
- **Coluna da direita da rota da rodada** (no lugar do Em alta): **Quem falta** (rostos e prazo, rodada aberta) e
  **Faixas** (lista completa; depois da revelação, com a média do grupo por faixa e a favorita marcada). Antes de
  revelar, só as faixas, sem notas. Abaixo de 1280 px, sem coluna: tudo na principal, como no celular.

## O que muda no código (guia, não plano)

- `rodadas/[number]/page.tsx`: novo cabeçalho, cartão de progresso único, ordem de depois da revelação, remoção do
  Resumo e da caixa de encerramento.
- `round-reveal.tsx`: vira a lista estática (cartão do grupo + reviews); sai toda a coreografia de cartas, fases,
  `localStorage` e as classes `round-reveal-*` de `globals.css`. Funções de domínio que só servem à animação (chave de
  `localStorage`, ordenação para a virada) saem se ficarem sem uso; as que servem à ordem das reviews ficam.
- `PolemicaBlock` ganha uma variante selo (o Grupo também usa selo, ver o spec do Grupo).
- Coluna da direita por rota no `layout.tsx`, no mesmo padrão escolhido para Início, Grupo e Álbum.
- Testes e2e que dependem da animação (`tests/e2e/support/round-reveal.ts` e os specs que usam
  `scrollRevealIntoView`, `round-reveal-cards`, "Virar tudo") passam a esperar a visualização estática. A notificação
  `round_revealed` e os textos de push não mudam.
- Textos novos em `pt-BR` e `en`; textos da animação (`startButton`, `skipButton`, `replayButton`, `status*`,
  `announcement*`) saem se ficarem sem uso.

## Estados e bordas

- Você é a única nota: cartão do grupo mostra "Só a sua nota até agora" (`onlyOneScoreSoFar`) e a régua com um rosto.
- Rodada fechada sem notas: cabeçalho, chip "fechada" e a mensagem vazia.
- Moderador vê "Encerrar rodada agora" só no "⋯" e na linha de "todo mundo avaliou".
- Rodada às cegas com você já avaliado mas rodada aberta: já é "depois de revelar" (regra de hoje).
- Folhas e menus continuam respeitando `prefers-reduced-motion`.

## Fora de escopo

- Uma nova forma de revelação ("depois pensamos em uma feature melhor").
- Comentários com menções (como no spec de Menções).

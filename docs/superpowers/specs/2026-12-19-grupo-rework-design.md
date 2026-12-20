# Rework da página do Grupo — desenho

Data: 19/12/2026 · Rework de telas, sessão 2 · Artefato: https://claude.ai/artifact/1wqe9fBZEAz42SAPWrkpA1
Relacionado: [Início](2026-12-19-inicio-rework-design.md) · [Menções](2026-12-19-mencoes-design.md)

## Por quê

Com o novo Início, a rodada aparece só numa linha fina e quem toca nela cai no Grupo. Hoje a página empilha
cabeçalho com três botões, um cartão de rodada que ocupa a primeira tela inteira (um chip com nome por membro),
o bloco Polêmica e seis abas. No celular, Match, Prêmios e Membros ficam fora da tela, sem sinal de que existem. A
aba Álbuns mistura discos de rodada com indicações avulsas, e o campo "Nota para o grupo" quase não é visto (e
"nota" já quer dizer a nota de 0 a 10).

## Metas, não-metas e anti-metas

- **Metas:** todas as abas visíveis no celular; a rodada ocupa bem menos espaço sem perder a ação; deixar claro o que
  é rodada e o que é indicação avulsa; indicar um disco "pra alguém" do grupo.
- **Não-metas:** mudar regras de rodada, cálculo de match ou de prêmios; redesenhar a página da rodada
  (`/rodadas/[n]`) e a Retrospectiva, que têm sessões próprias.
- **Anti-metas:** quebrar links antigos (`?aba=albuns|atividade|match|premios|membros`, `&temporada=`); vazar notas
  de rodada às cegas; mais de um elemento grande em limão na tela.

## Abordagens consideradas

| | Ideia | Troca |
|---|---|---|
| **A · Quatro abas (escolhida)** | Mesmo modelo de hoje com menos peças: 4 abas visíveis, rodada com rostos | Ranking junta match e prêmios |
| B · Mural | Sem abas; resumo que rola com "Ver tudo" | Página longa e 4 páginas novas |
| C · Rodadas e O grupo | Duas abas, como o Início | "O grupo" vira gaveta com quatro assuntos |

O usuário escolheu a **A**, renomeando a aba de discos para deixar claro que são indicações avulsas e pedindo
mensagem com marcação de pessoas.

## O desenho

### Cabeçalho

- "← Grupos", nome do grupo (condensado), pilha de avatares e "N membros", como hoje.
- Botão **"Indicar disco"** (neutro, nunca limão) → `/buscar?grupo={id}` (mesmo fluxo de hoje, com os campos novos).
- Menu **"⋯"** com Convidar e Configurações para quem gerencia (o `GroupManageMenu` atual). Sem itens, não aparece.
- Sai o botão Retrospectiva (vai para a aba Ranking).

### Cartão da rodada (superfície Capa)

Mantém os três estados atuais (aguardando escolha, aberta, fechada), mais compacto:

- Título com o estado para você: "Rodada 13 · sua vez de avaliar", "Rodada 13 · vez do Léo escolher",
  "Rodada 13 · você já avaliou". Prazo à direita.
- Capa, disco e "escolhido por Léo · fecha em 2 dias".
- **Progresso por rostos:** avatares com um ponto limão em quem já avaliou e opacos para quem falta, seguidos de
  "4 de 6". Nome de cada um no texto para leitor de tela (e no `title`). Substitui os chips com nome.
- **Um botão só:** "Avaliar", "Escolher o disco", "Ver como está" ou "Ver revelação", conforme o estado. Só
  "Avaliar" e "Escolher o disco" são limão.
- O cartão inteiro é tocável e abre a rodada; sai o botão "Ver rodada".
- "Como funciona a rodada" vira um botão "?" que abre o mesmo texto numa folha (sheet). *(decisão minha)*

### Polêmica

O bloco solto `PolemicaBlock` sai do topo do Grupo. A polêmica vira **selo "Polêmica"** na linha do disco, em Rodadas
(já existe o `polemicaPill`) ou em Indicações, conforme onde o disco está. O detalhe (quem deu a menor e a maior nota)
continua na página da rodada/álbum. *(decisão minha)*

### Abas

`Rodadas · Indicações · Ranking · Membros`, todas visíveis em 360px, sem rolagem lateral.

1. **Rodadas** (padrão): o histórico de hoje (capa, "Rodada N · disco", quem escolheu, nota do grupo, selos Aberta e
   Polêmica). Estado vazio e CTA de configurar rodadas como hoje.
2. **Indicações:** discos indicados ao grupo **fora das rodadas**.
   - Mostra `group_albums` cujo disco não é o disco de nenhuma rodada deste grupo. Um disco indicado que depois vira
     rodada sai de Indicações e passa a aparecer só em Rodadas. *(decisão minha)*
   - Cada linha: capa, disco/artista, "Léo indicou" e a mensagem, rostos de quem foi marcado, selo **"pra você"** se o
     visitante foi marcado, nota do grupo e sua nota (como hoje), selo Polêmica quando couber.
   - Editar/remover como hoje (`GroupAlbumsList`).
   - Estado vazio: convite para indicar o primeiro disco.
3. **Ranking:** duas seções na mesma aba: **Match** (seus matches e todos os pares, como a aba Match de hoje) e
   **Prêmios** (seletor de temporada e vencedores, como a aba Prêmios de hoje), mais um link **"Ver retrospectiva"**
   → `/grupos/{id}/retrospectiva`. Ordem: Match, depois Prêmios. *(decisão minha)*
4. **Membros:** igual a hoje.

**Sai a aba Atividade.** As linhas de Rodadas e Indicações já mostram nota do grupo e quantos avaliaram, e o feed do
Início com o filtro "Grupos" mostra as avaliações recentes. (Alternativa recusada por ora: virar filtro em Indicações.)

### Endereços (URL)

- `?aba=rodadas` (padrão), `?aba=indicacoes`, `?aba=ranking`, `?aba=membros`.
- Links antigos: `albuns` → `indicacoes`; `match` e `premios` → `ranking` (com `premios` levando à seção Prêmios);
  `atividade` → Rodadas. `&temporada=` continua funcionando dentro de Ranking (atualizar o link em
  `group-awards-section.tsx`).

### PC

- Mesmo conteúdo na coluna central (até 680px).
- **Coluna da direita (a partir de 1280px), só nesta página:** "Rodada N" com a lista de membros e o estado de cada
  um (avaliou / falta / você), e "Seu match aqui" com os 3 maiores matches do visitante no grupo. Substitui, nesta
  rota, o Em alta + Quem seguir global. Sem rodada ativa, mostra só o match. *(decisão minha)*

### Indicar disco (fluxo)

Nos dois lugares onde se indica (`/buscar?grupo=` e a folha "Adicionar ao grupo" da página do álbum):

- O campo "Nota para o grupo" passa a se chamar **"Mensagem para o grupo (opcional)"**, mesmo limite de 280.
- Novo: **"Quem vai gostar?"**, rostos dos membros (sem você) para marcar, opcional, vários.
- Os marcados recebem notificação. Regras de dados e notificação no documento de [Menções](2026-12-19-mencoes-design.md).
- Textos "Adicionar disco/ao grupo" passam a "Indicar disco/ao grupo".

## Restrições

- Ler `node_modules/next/dist/docs/` antes de codar (AGENTS.md); seguir `docs/DESIGN.md`.
- Textos em pt-BR e en.
- Regra das rodadas às cegas: nada no cartão, nos rostos ou na coluna da direita pode mostrar nota de quem ainda não
  é visível para o visitante (só "avaliou"/"falta").
- Outra sessão trabalha no mesmo checkout: implementar em worktree e commitar só os próprios arquivos.

## Fica para o builder

- Componentes (cartão da rodada, linha de indicação, coluna da direita contextual por rota).
- Filtrar discos de rodada em Indicações na consulta (view/RPC) ou no servidor.
- A folha do "?" pode reaproveitar `RoundHowItWorks`.
- Ajustar e2e do grupo (abas, links antigos, prêmios por temporada).

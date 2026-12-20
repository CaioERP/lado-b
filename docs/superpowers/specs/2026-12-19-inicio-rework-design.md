# Rework do Início — desenho

Data: 19/12/2026 · Parte do rework de telas, sessão 1 · Artefato de planejamento: https://claude.ai/artifact/ERPVkzM8K35GKm2vvo47jR

## Por quê

O Início está com informação demais. Com uma rodada aberta, o celular mostra cinco blocos antes da primeira
avaliação de um amigo: saudação com dois botões, cartão da rodada, atalhos (Descobrir e Retrospectiva), Para
descobrir e Em alta. A navegação também é diferente entre celular e PC. O objetivo é deixar a tela mais agradável e
fácil de usar, sem perder recursos, e dar um lugar claro para o Em alta (top da semana, que acabou de entrar).

## Metas, não-metas e anti-metas

- **Metas:** o feed aparece na primeira tela do celular; cada destino mora num lugar só; celular e PC com o mesmo
  mapa; o Em alta continua visível e a um toque.
- **Não-metas:** mudar dados, regras de rodada, cálculo do Em alta ou das recomendações; redesenhar o Perfil (tem
  rework próprio, direção "Banner livre"); melhorias maiores na busca (ficam para depois).
- **Anti-metas:** esconder a rodada a ponto de alguém perder o prazo; quebrar links antigos (`/?aba=grupos`,
  `/descobrir`, `/em-alta`, `/retrospectiva`); mais de um elemento grande em limão na tela.

## Abordagens consideradas

| | Ideia | Troca |
|---|---|---|
| A · Uma coisa por vez | Cartão "Sua vez" + faixa de capas do Em alta + feed; Descobrir sai para Explorar | Mais enxuta, mas o Descobrir some da vista no celular |
| **B · Amigos e Descobrir (escolhida)** | Início com duas abas: Amigos (rodada + feed) e Descobrir (Em alta + Para você) | Cada aba curta e clara; risco de a aba Descobrir ser pouco aberta |
| C · Prateleiras | Tudo no Início, em fileiras de capas que rolam para o lado | Nada some, mas continua a mais cheia |

O usuário escolheu a **B**.

## O desenho

### Aba Amigos (padrão)

1. **Rodada(s) abertas em linha fina** (superfície Capa): capa pequena, "Rodada 13 · Clube da Esquina", prazo e
   progresso ("fecha em 2 dias · 4 de 6") e o botão da ação do momento. É o único botão em limão da tela.
   - Ações mantidas como hoje: `needs_pick` → "Escolher o disco"; `needs_rating` → "Avaliar"; já avaliou → "Ver como
     está" (botão neutro). Tocar na linha abre a rodada.
   - Mais de uma rodada: uma linha por rodada, até 3; acima disso, "+N rodadas" leva a Grupos. *(decisão minha)*
   - O texto "Como funciona a rodada" sai do Início (continua na página da rodada/grupo). *(decisão minha)*
2. **Onboarding:** quem tem menos de 3 notas vê "Avalie 3 discos" no lugar da rodada (mesmo conteúdo de hoje).
3. **Filtro Tudo · Grupos · Seguindo** como pílulas (chips), não mais como abas, para não ter aba dentro de aba.
4. **Feed**, com os mesmos três formatos de hoje. Mudança: no item agrupado ("3 notas em Brat"), cada nota aparece
   com o avatar de quem deu, visível sem abrir a lista.
5. Feed vazio mantém os CTAs de hoje ("Buscar pessoas", "Ver meus grupos"); é o novo lugar do "Encontre amigos".

### Aba Descobrir

1. **Em alta na semana:** 5 capas com a média abaixo e "Ver tudo" → `/em-alta`.
2. **Para você:** a prévia de recomendações que hoje é o bloco "Para descobrir", com o motivo de cada uma, e
   "Ver mais" → `/descobrir`.
3. Para quem ainda está no onboarding, Para você mostra um estado vazio que leva a avaliar discos; o Em alta aparece
   normalmente. *(decisão minha)*

### O que sai do Início

- Saudação "Oi, {nome}", avatar e os botões "Avaliar disco" e "Encontre amigos".
- Bloco de atalhos Descobrir/Retrospectiva (só celular).
- Blocos soltos "Para descobrir" e "Em alta" (viram a aba Descobrir).

### Navegação

- **Celular, barra de baixo:** Início · Grupos · Buscar · Fila · Perfil (sem mudança). Sino no topo (sem mudança).
- **PC, menu lateral:** de 9 para 6 itens: Início, Grupos, Buscar, Fila, Notificações, Perfil. Saem Descobrir,
  Em alta e Retrospectiva.
- **Buscar volta a ser só busca** (discos, pessoas, músicas): sai o `ExploreMobileTabs` (Buscar · Descobrir · Em alta)
  de `/buscar`, `/descobrir` e `/em-alta`. Decidido com o usuário; outras melhorias da busca ficam para depois.
- `/descobrir` e `/em-alta` continuam existindo como páginas completas, abertas pelos "Ver tudo/Ver mais" da aba
  Descobrir, com um link de volta ao Início. No menu, essas páginas acendem **Início**. *(decisão minha)*
- **Retrospectiva:** continua acessível pelo botão que o Perfil próprio já tem (`/u/[username]`). Se o rework do
  Perfil mexer nesse botão, ele precisa manter um caminho para a Retrospectiva.

### PC

- Layout de 3 colunas que já existe (menu 240px · conteúdo até 680px · coluna da direita 300px a partir de 1280px).
- **Coluna da direita no Início:** Rodadas abertas + Quem seguir. Com a coluna visível, a linha da rodada sai do
  centro para não repetir. Abaixo de 1280px a coluna some e a linha da rodada volta para a aba Amigos.
- **Coluna da direita nas outras páginas:** continua como hoje (Em alta na semana + Quem seguir). *(decisão minha;
  revisar ao desenhar as próximas telas)*

### Endereços (URL)

- A aba Descobrir usa `/?aba=descobrir`. O filtro do feed continua em `?aba=tudo|grupos|seguindo` para não quebrar
  links: `aba=descobrir` abre a aba Descobrir e qualquer outro valor abre Amigos com aquele filtro. *(decisão minha;
  o builder pode separar em dois parâmetros se mantiver os links antigos funcionando)*
- Paginação ("Ver mais") continua por cursor dentro da aba Amigos.

## Restrições

- Next.js desta versão tem mudanças: ler `node_modules/next/dist/docs/` antes de codar (AGENTS.md).
- Seguir `docs/DESIGN.md`: listas antes de cards, um elemento grande em limão por tela, Archivo condensado nas notas.
- Textos em pt-BR e en (i18n em `src/lib/i18n/messages/`).
- Alvos de toque de 44px; abas acessíveis (`aria-current` ou `role="tab"` coerente).
- Outra sessão trabalha no mesmo checkout: implementar em worktree e commitar só os próprios arquivos.

## Fica para o builder

- Componentização das abas e da linha da rodada (pode reaproveitar `HomeOpenRounds`, `HomeDiscoverySection`,
  `HomeTrendingSection`).
- Se a troca de aba recarrega a página (link) ou é no cliente; recomendação: link com `?aba=`, como hoje.
- Ajustar os e2e do Início, da navegação, de Descobrir e de Em alta.

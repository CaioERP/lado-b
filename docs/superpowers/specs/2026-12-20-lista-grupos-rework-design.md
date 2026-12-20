# Rework da Lista de Grupos — desenho

Data: 20/12/2026 · Rework de telas, sessão 5 · Artefato: https://claude.ai/artifact/MsPFy34TKkoXEs4Fb8P8mc
Relacionado: [Início](2026-12-19-inicio-rework-design.md) · [Grupo](2026-12-19-grupo-rework-design.md) ·
[Rodada](2026-12-19-rodada-rework-design.md)

## Por quê

`/grupos` mostra, por grupo, só nome, número de membros, número de discos e rostos, em ordem de criação. O que muda
toda semana (a rodada: disco atual, quem falta, se é a sua vez) não aparece, então é preciso abrir grupo por grupo.
"Criar grupo" é o único destaque em limão, mesmo sendo a ação mais rara. A lista vazia é uma frase só. O Início (aba
Amigos) mostra no máximo 3 rodadas e manda o resto ("+N rodadas") para cá.

## Metas, não-metas e anti-metas

- **Metas:** ver em uma olhada onde a sua nota ou a sua escolha falta; cada grupo com a cara do disco da semana;
  ação direta no cartão; lista vazia que explica e convida.
- **Não-metas:** mudar criação de grupo, convites, limite de 10 grupos ou a página do grupo.
- **Anti-metas:** mais de um elemento grande em limão na tela; mostrar nota de alguém de rodada às cegas; cartão
  quebrado quando o grupo não tem capa.

## Abordagens consideradas

| | Ideia | Troca |
|---|---|---|
| A · Lista com a rodada | Linhas com capa pequena, frase da rodada e barrinha | Menos visual |
| **B · Cartões com capa (escolhida)** | Um cartão por grupo com a capa do disco da rodada em destaque | Menos grupos por tela; exceção ao "listas antes de cartões" |
| C · Duas seções | "Precisa de você" em cima, lista fixa embaixo | Repete o Início; grupo aparece duas vezes |

O usuário escolheu a **B**. É uma exceção consciente à regra "listas antes de cartões" do `docs/DESIGN.md`: aqui
cada item é um lugar (o grupo), e a capa da semana é a identidade dele.

## O desenho

### Cabeçalho

- "Grupos" (título condensado) e **"+ Criar grupo"** neutro (abre o `CreateGroupSheet` de hoje). Sai o subtítulo.
- No limite (10), o botão fica desabilitado como hoje e o aviso de limite continua.

### Cartão de grupo

- **Capa em destaque** (faixa de ~96 px no celular, `object-fit: cover`, sem distorcer), com um degradê escuro embaixo
  e o **nome do grupo** em branco, condensado, sobre ela. O cartão inteiro é link para `/grupos/{id}`.
- **Fonte da capa**, em ordem:
  1. disco da rodada aberta (`getViewerActiveRounds`);
  2. disco da última rodada revelada;
  3. mosaico 2×2 das capas das últimas indicações do grupo (`group_albums`), com 1 a 4 capas;
  4. sem nenhuma capa: superfície Capa com o nome do grupo e os rostos, sem imagem.
  Quando a capa não é da rodada aberta (casos 2 a 4), ela aparece com opacidade reduzida, para o olho ir primeiro aos
  grupos com rodada ativa.
- **Corpo do cartão** (abaixo da capa):
  - frase de situação, em uma linha:
    - `needs_pick`: "**Sua vez de escolher** · até amanhã" (em Agulha);
    - `needs_rating`: "Rodada 13 · **Clube da Esquina** · falta a sua nota";
    - `already_rated`: "Rodada 13 · você já avaliou · 3 de 5";
    - rodada esperando a escolha de outra pessoa: "Esperando a escolha do Léo";
    - grupo sem rodada ativa: "Última: Kind of Blue · 7.9" (nota do grupo da última rodada revelada) ou, sem rodadas,
      "N indicações" / "Sem rodadas ainda";
  - **barrinha de progresso** (um segmento por membro: Contraponto para quem já avaliou, Agulha para você, Linha para
    quem falta) só quando há rodada aberta com disco; com rótulo acessível "3 de 5 já avaliaram";
  - **rostos** dos membros (até 4 + "+N"), como hoje;
  - **ação**: "Escolher disco" (`/buscar?grupo=…&rodada=…`) ou "Avaliar" (`/grupos/{id}/rodadas/{n}?avaliar=1`).
    Só a **primeira** ação da página é limão; as demais são neutras. Sem ação, não há botão (o cartão já é link).
- Tocar no botão não pode disparar o link do cartão (botão e link separados, sem `<a>` dentro de `<a>`).

### Ordem

1. `needs_pick`, 2. `needs_rating`, 3. `already_rated` (desempate pelo prazo mais próximo, a mesma ordem de
`getViewerActiveRounds`), 4. demais grupos por atividade mais recente (última rodada ou indicação), e por fim por
criação.

### Rodapé

"5 de 10 grupos" em texto pequeno (Encarte), sempre visível.

### Lista vazia

Cartão com "Como um grupo funciona" em três passos (criar e mandar o link; a cada rodada alguém escolhe um disco e
todo mundo dá nota às cegas; quando todos avaliam, as notas aparecem e a conversa começa), **Criar grupo** em limão (o
único limão da tela nesse estado) e, abaixo, "Recebeu um link de convite? Abra o link para entrar no grupo."

### PC

- Coluna principal (até 680 px): grade de **2 cartões por linha** a partir de `sm`; capa ~80 px.
- Coluna da direita (xl): a de hoje (Em alta), sem mudança.

## Dados

- `getViewerGroups` (nome, papel, membros, rostos) + `getViewerActiveRounds` (estado, disco, progresso, prazos),
  ambos já usados no Início; juntar por `groupId` numa função de domínio pura e testável (ordem, frase, fonte da capa,
  qual ação é limão).
- Para "esperando a escolha de X", "Última: … · nota" e o mosaico, uma consulta leve para os grupos do viewer (até
  10): rodada `awaiting_pick` com o nome de quem escolhe, última rodada revelada com capa e nota do grupo, e as últimas
  4 capas de `group_albums`. Respeitar RLS e não expor nota de rodada às cegas (só rodadas reveladas).
- Sem migração.

## Estados e bordas

- Capa que falha ao carregar: cai para o próximo caso da lista de fontes (ou superfície Capa).
- Nome de grupo longo: duas linhas no máximo sobre a capa, com reticências.
- Um único grupo: cartão em largura total também no PC.
- `prefers-reduced-motion`: sem animação de entrada dos cartões.
- Textos em `pt-BR` e `en`.

## Fora de escopo

- Reordenar grupos manualmente, fixar grupo, arquivar grupo.
- Entrar em grupo colando o link (continua abrindo o link do convite).

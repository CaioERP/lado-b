# Rework da Fila — desenho

Data: 22/12/2026 · Artefato: https://claude.ai/artifact/JqZheWXgh1taFW1rwtB2Cu (opção B)
Plano: [2026-12-22-fila-rework](../plans/2026-12-22-fila-rework.md)

## Por quê

A Fila guarda o que a pessoa quer ouvir, mas não ajuda a escolher nem a agir. Disco avaliado continua na lista até ser
removido à mão, a linha não tem ação de ouvir nem de dar nota, e quem indicou aparece só como um @.

## Metas, não-metas e anti-metas

- **Metas:** reconhecer o disco pela capa; ouvir ou dar nota sem sair da Fila; fila que se limpa sozinha.
- **Não-metas:** ordenar à mão, sortear, busca dentro da fila, mudar o "Em alta" da coluna direita do PC.
- **Anti-metas:** mais de um elemento grande em limão; mostrar nota de quem indicou quando o RLS a esconde.

## Abordagens consideradas

| | Ideia | Troca |
|---|---|---|
| A · Próximo disco | Um disco em destaque, resto em lista | Só um disco aparece grande; exige coluna nova no banco |
| **B · Estante (escolhida pelo usuário)** | Grade de capas, filtros e painel de ações | Toda ação custa um toque a mais |
| C · Só arrumar | Lista atual com "Dar nota" na linha | Não ajuda a escolher |

## Desenho

**Cabeçalho.** Título "Fila" e, à direita, a contagem ("6 discos"). O subtítulo vira "Só você vê esta lista."

**Filtros** (chips de seleção única): `Todos`, `Indicados · N`, `Até 45 min · N`. A contagem é da fila inteira. Um chip
com N = 0 não aparece. Com menos de 4 discos, ou sem nenhum filtro útil além de Todos, a fileira inteira some. Se o
filtro ativo ficar sem discos (por remoção ou nota), a tela volta para Todos. O filtro é estado local, fora da URL.

**Grade.** 2 colunas no celular; no PC, quantas couberem na coluna central com capa de cerca de 150px ou mais. Cada
item é um botão: capa quadrada, título, artista e duração. Rosto de quem indicou no canto inferior direito da capa.
Ordem: adicionado mais recente primeiro. Duração desconhecida (sem faixas, ou alguma faixa sem duração) não aparece e
não entra em "Até 45 min".

**Painel** (o `Sheet` existente, variante modal), aberto ao tocar na capa: capa, título, artista, ano e duração;
"{Nome} indicou · deu 9.0" com rosto (sem a nota se o RLS não a devolver); **Ouvir** (limão), que abre os três links de
streaming no próprio painel; **Já ouvi, dar nota**; "Abrir página do disco"; "Tirar da fila" (texto em atrito, sem
confirmação, porque dá para salvar de novo). Se a pessoa já avaliou o disco e o salvou outra vez, o painel mostra
"Você já deu 9.0" e o botão de nota vira link para a página do disco, "Rever minha nota".

**Dar nota** fecha o painel e abre o `RatingSheet` na própria Fila, sem a lista de faixas. Ao publicar: fecha, avisa
"Nota publicada. {título} saiu da fila." (região `role="status"`) e o disco some da grade. O foco vai para o título da
página, porque a capa que abriu o painel não existe mais. O mesmo vale para "Tirar da fila".

**Fila vazia.** O texto de hoje, "Buscar discos" (limão) e um link secundário "Ver sugestões" para Início → Descobrir.

**Recomendados** saem da Fila: Início → Descobrir já usa as indicações por match. O componente fica sem uso e é apagado.

## Quando o disco sai da fila

1. Publicar a **primeira** nota de um disco, em qualquer tela, apaga o disco da fila. O servidor decide se é a primeira
   consultando o banco, sem confiar no `isEditing` do cliente. Falha ao apagar não derruba a nota já salva.
2. Editar uma nota existente não mexe na fila: salvar de novo um disco avaliado é o jeito de marcar "quero reouvir".
3. **Legado:** discos avaliados antes desta mudança ainda têm linha em `listen_queue`. A leitura da Fila esconde os que
   têm nota criada depois de `added_at`. Sem migração. Mostrar (nota anterior a `added_at`) = reouvir.

## Segurança

Sem migração nem mudança de RLS. A nota de quem indicou é lida com o cliente do usuário, então o "às cegas" continua
garantido pelo banco.

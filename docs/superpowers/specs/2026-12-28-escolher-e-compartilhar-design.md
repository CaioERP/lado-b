# Escolher o disco e compartilhar a rodada (lote 2)

Aprovado por Caio em 28/12/2026 ("pode fazer todo resto conforme sua recomendação"). Os detalhes abaixo são decisões minhas dentro desse pedido.

## Por quê

- Quem está na vez de escolher cai numa busca vazia, mesmo tendo uma Fila cheia e indicações do grupo esperando.
- A rodada revelada é o melhor momento do app, mas não dá para mandar o resultado no grupo de mensagens.

## A. Sugestões na vez de escolher

Em `/buscar?grupo=<id>&rodada=<id>`, só para quem está na vez (contexto da rodada válido) e só enquanto nada foi buscado:

- Seção **"Da sua fila"**: discos da Fila do usuário, na ordem da Fila (mais recente primeiro).
- Seção **"Indicações do grupo"**: discos indicados no grupo. Primeiro os que menos gente avaliou; empate, o mais recente.
- Saem das duas: discos que já foram de alguma rodada deste grupo. Disco que está nas duas aparece só em "Da sua fila".
- Cada linha é igual à de resultado da busca (capa, título, artista, ano, "Você já avaliou", quem do grupo já avaliou) e tem o mesmo botão "Escolher disco", com a mesma confirmação. Quando houver, mostra "Indicado por Fulano".
- 5 linhas por seção; o resto, até 30, abre em "Ver mais N".
- Seção vazia, ou que falhou ao carregar, não aparece. Com as duas vazias, fica o texto de hoje.
- Digitar uma busca troca as sugestões pelos resultados; limpar a busca traz as sugestões de volta.
- As notas dos outros não aparecem, só os nomes de quem já avaliou, como na busca de hoje.

## B. Card da rodada

Imagem 1080×1350 no padrão dos cards de hoje, só para rodada **encerrada** com pelo menos 2 notas:

- Topo: marca e "Rodada N".
- Meio: capa, título, artista, ano e a média do grupo. A nota usa a cor do grupo (`contraponto`), nunca a lima, que é a nota de quem vê.
- Se alguém do grupo não avaliou: "3 de 5 avaliaram".
- Bloco **"Quem mais discordou"**: nome e nota de quem ficou mais longe da média. Vale com 3 notas ou mais e distância de pelo menos 1,0. Empate entre dois mostra os dois; empate entre três ou mais não mostra ninguém.
- Sem ninguém para mostrar no bloco: "Notas de X a Y"; se todas forem iguais, "Todo mundo deu X".
- Rodapé: nome do grupo e endereço do app.

Botão "Compartilhar" no cartão de resumo da rodada encerrada, com o mesmo comportamento dos outros cards (compartilhar no celular, baixar e copiar texto no computador).

**Às cegas:** a rota usa a sessão de quem pede (RLS) e responde 404 para quem não é do grupo e para rodada aberta ou sem disco, mesmo que a pessoa já tenha avaliado. Assim a imagem nunca vaza nota de rodada em andamento. Sem mudança no banco.

## Fora

Trocar disco, passar a vez, cutucar, responder comentário, página "Suas avaliações", card para rodada aberta, preferência para esconder o próprio nome do card.

## Abordagens consideradas

- **Sugestões dentro da busca (escolhida):** todos os botões "Escolher disco" já levam para lá. Colocar um "Escolher para a rodada" em cada linha da Fila encheria a Fila de botões que valem poucos dias.
- **Card gerado no servidor (escolhida):** reaproveita rota, fontes e botão dos outros três cards. Gerar no navegador daria resultado diferente por aparelho.

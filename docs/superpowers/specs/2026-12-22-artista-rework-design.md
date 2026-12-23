# Rework do Artista — desenho

Data: 22/12/2026 · Artefato: https://claude.ai/artifact/FbETPuz9bWKMtKQDVbdPHi (opção A, "Comece por este")
Plano: [2026-12-22-artista-rework](../plans/2026-12-22-artista-rework.md)

## Por quê

A página é uma lista comprida de linhas iguais. Os anos são os do relançamento digital ("Qualquer Coisa" aparece como
2024, é de 1975), estúdio, ao vivo e coletânea vêm misturados, "1 avaliação" não diz de quem, e nada ajuda quem não
conhece o artista a escolher um disco.

## Metas, não-metas e anti-metas

- **Metas:** responder "por onde eu começo?"; mostrar quem avaliou; discografia em capas, com ano e tipo corretos.
- **Não-metas:** linha do tempo, progresso da obra, botão de fila em cada disco, singles e EPs, mudar a Busca.
- **Anti-metas:** mostrar ano errado; página lenta ou quebrada por causa do MusicBrainz; revelar nota que o RLS esconde.

## Abordagens consideradas

|                                                  | Ideia                                      | Troca                                         |
| ------------------------------------------------ | ------------------------------------------ | --------------------------------------------- |
| **A · Comece por este (escolhida pelo usuário)** | Sugestão, notas dos amigos, capas por tipo | Com poucas notas, a sugestão usa popularidade |
| B · Linha do tempo                               | Capas por década e progresso               | Não sugere; vazia com poucos discos           |
| C · Só arrumar                                   | Listas de hoje, corrigidas                 | Continua longa                                |

## Tela

Celular, de cima para baixo: cabeçalho, Comece por este, Avaliados por amigos, Discografia. No PC (`xl`, quando a coluna
direita existe), "Avaliados por amigos" sai da coluna central e vai para a direita, no lugar do Em alta. Sem disco
avaliado por amigos, a coluna direita mantém o conteúdo padrão.

**Cabeçalho.** Foto, nome e uma linha: "Você ouviu 3 discos · média 8.7" (primeira parte em limão). Sem nota do usuário,
a linha não aparece. Substitui o bloco "Você e {artista}".

**Comece por este.** Capa grande, título, ano e, se houver, rostos (até 3) + "3 amigos · média 9.2" em lilás. Botões:
"Quero ouvir" (o único elemento grande em limão) e "Abrir disco". Depois de salvar, "Quero ouvir" vira "Na sua fila"
(secundário, link para `/fila`), com aviso em `role="status"`; o disco continua no lugar até a próxima visita.
Escolha, nesta ordem, sempre entre discos que o usuário não avaliou e que não estão na fila dele:

1. maior média entre amigos; empate: mais notas, depois mais fãs no Deezer, depois título;
2. disco de estúdio com mais fãs no Deezer. Com os tipos conhecidos, só os classificados como estúdio. Sem os tipos,
   ficam de fora os que o título denuncia (ao vivo, live, acústico, unplugged, coletânea, best of, greatest hits etc.).
   Sem candidato, a seção some.

**Avaliados por amigos.** Uma linha por disco com nota de pelo menos um amigo: capa, título, rostos (até 3) e nomes
("Nina, Léo e Bia"; acima de 3, "Nina, Léo e mais 4"), nota do usuário ("você", limão) se houver e média ("média",
lilás). Ordem: média maior primeiro, depois mais notas, depois título. Mostra 5 e "Ver mais N discos". Sem nenhum, a
seção some.

**Discografia.** Grade de capas com título e ano: 2 colunas no celular, 4 no PC (3 no intermediário se necessário).
Inclui todos os discos, também os que aparecem acima; nota do usuário num selo pequeno em limão sobre a capa.

- Chips de seleção única com contagem: Estúdio, Ao vivo, Coletâneas, Outros. Chip com zero não aparece; com um só tipo, a
  fileira some. Começa em Estúdio, ou no primeiro que houver.
- Ordem num `<select>` com rótulo acessível: Mais novos (padrão), Mais antigos, Mais populares. Sem ano vai para o fim nas
  duas ordens por ano.
- Mostra 12 e "Ver mais N discos" revela o resto; o foco vai para o primeiro disco revelado. Trocar chip ou ordem volta
  a 12. Estado local, fora da URL.

"Amigos" segue o que a página do disco já usa: qualquer outra pessoa cuja nota o RLS deixa o usuário ver. A média dos
amigos não inclui a nota do próprio usuário. Toda leitura de nota usa o cliente do usuário, nunca o de serviço.

## Ano e tipo dos discos

**Tabela nova `artist_catalogs`**, uma linha por artista do Deezer: `deezer_artist_id bigint` (PK),
`musicbrainz_artist_id uuid`, `releases jsonb` (lista de `{id, title, year, primaryType, secondaryTypes}`), `status`
(`pending` | `ready` | `not_found`), `attempted_at`, `fetched_at`. RLS ligado; `select` para `authenticated`; nenhum acesso
para `anon`; escrita só pelo service role. É dado público de catálogo.

**Busca, depois da resposta** (`after()`), nunca no caminho do render:

1. `GET /url?resource=https://www.deezer.com/artist/{id}&inc=artist-rels` dá o artista do MusicBrainz sem depender do nome.
2. Um artista: usa ele. Nenhum (404) ou vários (o Deezer 415, Nirvana, aponta para dois): busca release-groups por
   `artistname` exato e fica com o artista (entre os apontados, se houver) cujos títulos mais batem com os discos do
   Deezer. Precisa de pelo menos 2 acertos, ou 1 se o artista tem um só disco no Deezer, e de vantagem sobre o segundo.
   Senão, `not_found`.
3. `arid:{id} AND (primarytype:album OR primarytype:ep)`, 100 por página, até 5 páginas. Página que falha descarta a
   tentativa: nunca guardar lista parcial como `ready`.

O MusicBrainz responde 503 com frequência. Cada chamada tenta até 4 vezes, esperando 3, 6 e 9 segundos, pela fila de
1 requisição por 1,1s que já existe, com teto total de 60s. Falha mantém o que estava guardado.

**Quando buscar:** sem linha; `pending` com `attempted_at` há mais de 10 min; `ready` há mais de 30 dias; `not_found` há
mais de 7 dias. Antes de buscar, a tentativa é reservada de forma atômica por `attempted_at`, para duas visitas
simultâneas não dispararem duas buscas. Atualização de linha `ready` mantém `ready` e os dados antigos até a nova chegar.

**Casamento com o Deezer** (função pura, a cada render, reusando `normalizeCatalogText`/`matchReleaseGroupTitle`):

- título sem sufixo de edição igual; um candidato: ano e tipo dele;
- vários candidatos: se o ano do Deezer é igual ao de exatamente um, é ele; senão, sem ano, e o tipo só se todos
  concordarem ("Caetano Veloso" é título de quatro discos);
- sem candidato: vale `albums.original_year` se existir. **O ano do Deezer nunca é exibido nesta página.**
- hoje, discos de mesmo título viram um só. Isso continua valendo, exceto quando os anos do Deezer batem com candidatos
  diferentes: aí são discos diferentes e ficam os dois.

**Tipo:** `Live` → Ao vivo; `Compilation` → Coletâneas; primário Album sem tipo secundário → Estúdio; o resto (EP, trilha,
remix, demo) → Outros. Sem candidato, o título decide entre Ao vivo e Coletâneas; sem pista, Outros.

**Enquanto não há dados** (primeira visita, ou `not_found`): grade única com todos os discos, sem chips e sem opções por
ano, ordem Mais populares. Na primeira visita, uma linha discreta "Buscando o ano e o tipo dos discos." e a página se
atualiza sozinha até 3 vezes (aos 8, 20 e 45s, só com a aba visível). Depois disso, ou em `not_found`, a linha some. A
sugestão mostrada na chegada não troca durante a visita.

## Falhas

- Deezer fora: cabeçalho e amigos com os dados locais; a Discografia mostra a mensagem atual e os discos locais.
- Tabela ausente ou consulta com erro: a página se comporta como "sem dados", sem quebrar. Isso também permite publicar o
  código antes da migração de produção.
- Discos locais do artista que o Deezer não lista entram na discografia. Se uma edição local já avaliada tem o mesmo
  título de um disco do Deezer, o link vai para a local.

## Acessibilidade e textos

Alvos de 44px, chips com `aria-pressed`, nomes de quem avaliou legíveis por leitor de tela (rostos decorativos), notas com
rótulo. Todo texto em pt-BR e inglês.

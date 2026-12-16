# M8g: notas por música, Top 5 músicas e Top de álbuns em grade

Pedido em 15/12. Combinado na conversa e aprovado na opção **A** (a busca de música leva para a página do disco).

## Por que

A nota por faixa já existe desde o M8a. Na página do disco, cada faixa da lista "Faixas" tem o botão "Nota", que funciona sem avaliar o álbum. Mas:

- é difícil chegar nela, porque a busca só encontra **álbuns**;
- essa nota não aparece fora da página do disco: nem na home, nem no perfil.

Além disso, quem visita o perfil vê um Top 4 de discos fixo. A pessoa quer poder mostrar mais e ter algo parecido com o perfil do Last.fm.

**Sucesso:** a pessoa ouve uma música solta, busca pelo nome, dá a nota em poucos toques, e essa nota aparece para os amigos na home e no perfil (Top 5 músicas). O perfil mostra o Top de álbuns numa grade de capas, com 4, 8 ou 10 discos.

## Metas

1. **Busca de músicas:** a página `/buscar` ganha a aba **Músicas**, ao lado de **Álbuns** e **Pessoas** (`?tipo=musicas`). A aba Músicas busca faixas no Deezer. Tocar numa faixa importa o disco (como hoje) e abre `/album/[id]` com aquela faixa em destaque, rolada até ela e com o seletor de nota aberto.
2. **Notas por faixa na home:** um novo tipo de item no feed (abas Tudo, Grupos e Seguindo, com as mesmas regras de quem aparece em cada uma). As notas de **uma pessoa em faixas do mesmo disco no mesmo dia** viram **uma linha só**:
   `Nina deu nota a 3 faixas de Clube da Esquina · "Tudo Que Você Podia Ser" 9.5`
   A linha mostra a faixa de maior nota e leva à página do disco. Se for uma faixa só: `Nina deu 9.5 para "Nights" · Blonde`.
3. **Top 5 músicas no perfil:** padrão **automático** (as 5 maiores notas por faixa que quem está vendo pode ver), com opção de **escolher à mão**, igual ao Top 4 de discos. Lista numerada estilo Last.fm: posição, capa pequena, nome da faixa, artista e uma barra proporcional à nota, com a nota no fim da barra.
4. **Top de álbuns em grade estilo Last.fm:** capas com o nome do disco, o artista e a nota escritos sobre a capa, embaixo, com degradê escuro para dar leitura. O dono do perfil escolhe **4, 8 ou 10**. No computador: 4 = 1×4, 8 = 2×4, 10 = 2×5. No celular: 2 colunas (o 4 continua em 2×2). Continua valendo automático ou escolhido à mão.

## Não metas

- Página própria da música (`/musica/...`). Fica para depois (opção B descartada por agora).
- Busca de músicas em outros lugares (escolher disco de rodada, adicionar ao grupo, fila). Lá continua só álbum.
- Músicas no match, no Descobrir, na retrospectiva e nos cards de compartilhar.
- Contagem de plays ou scrobble (o Last.fm usa plays; aqui é sempre a nota).

## Anti-metas (falha mesmo se "funcionar")

- **Vazar nota às cegas:** uma faixa de um disco que está numa rodada aberta não pode aparecer, para quem não pode ver, na home, no Top 5 automático nem no Top 5 escolhido à mão. A visibilidade usa `review_visible_to()`, a mesma regra que já protege `track_ratings`.
- **Feed poluído:** avaliar as 12 faixas de um disco não pode gerar 12 linhas.
- **Paginação quebrada:** o "Carregar mais" da home não pode repetir nem pular itens quando houver notas por faixa misturadas com avaliações.
- **Cadastro quebrado para quem já tem dados:** perfis com Top 4 escolhido à mão continuam iguais, com tamanho 4.

## Restrições

- Next.js 16 do projeto (ler `node_modules/next/dist/docs/` antes de mexer em rotas). Supabase com RLS, migrações por `scripts/db/push.mjs`, nunca `migration repair`.
- **Visitante sem conta (anon)** vê perfis públicos. Hoje `track_ratings` não tem acesso para anon, e o ramo anon de `review_visible_to()` (endurecido em `20261221010000_m8a_public_profiles_hardening.sql`) só libera um disco se existir **avaliação do disco** daquele autor, para impedir sondar quais discos estão em rodada aberta. Como a nota por música não exige avaliar o disco, **decisão minha:** uma função nova `track_rating_visible_to(author, album, reader)`, que libera para anon se o perfil for público, se existir uma linha em `track_ratings` daquele autor naquele disco e se o disco não estiver em rodada aberta de algum grupo do autor. Para quem está logado, vale a mesma regra de `review_visible_to()`. Sondar continua inútil: sem nota, não aparece nada; com nota em rodada aberta, também não aparece nada, igual às avaliações. A política de leitura de `track_ratings` e a de `profile_top_tracks` passam a usar essa função (anon ganha `grant select`). Precisa de testes de RLS para os casos de sondagem.
- Todos os textos novos em `pt-BR` e `en`, nos namespaces existentes (`search`, `home`, `profile`, `album`), com o teste de paridade passando.
- Nota com ponto decimal nos dois idiomas, passo 0.5.
- Free tier: sem chamadas novas ao Deezer além da busca de faixas que a pessoa faz.

## Abordagens consideradas

- **A. Busca de música abre a página do disco com a faixa em destaque** (escolhida). Reaproveita a lista de faixas, a regra às cegas e a faixa favorita. Ponto fraco: a música não tem link próprio.
- **B. Página nova da música.** Mais completa (notas dos amigos naquela faixa), mas é uma tela inteira nova, parecida com a lista de faixas. Pode vir depois.

## Decisões de como construir (minhas, podem ser revistas)

- **Achar a faixa depois de importar:** nova coluna `tracks.deezer_id bigint null`, preenchida na importação (os dados do Deezer já trazem o id de cada faixa). A busca manda para `/album/deezer/<albumDeezerId>?faixa=<trackDeezerId>`, rota que já importa o disco. O mapeador do Deezer (`src/lib/catalog/deezer-mapper.mjs`) hoje descarta o id da faixa e precisa passar a guardá-lo. Discos que já estão no app não são reimportados (`importOrGetAlbumByDeezerId` retorna cedo), então **decisão minha:** o link da busca também leva o título e a duração da faixa (`&t=<título>&d=<segundos>`), que já vêm no resultado da busca. Sem `deezer_id` que bata, a página procura pelo título normalizado (sem acento, minúsculo, sem "(Remastered)" etc., que já existe para os títulos das faixas) e, no empate, pela duração mais próxima. Se não achar, abre o disco normalmente, sem destaque. Quando o casamento por título funciona, a página grava o `deezer_id` nessa faixa (sem nenhuma chamada nova ao Deezer). Não há backfill em massa.
- **Faixa em destaque:** o parâmetro de URL `faixa` vira o id interno da faixa depois do redirecionamento (`/album/[id]?faixa=<track uuid>`). A lista de faixas **se expande** (outra sessão está deixando a lista "Faixas" recolhida por padrão, ainda sem commit; esta obra entra **depois** dela e se apoia nela), rola até a faixa, destaca a linha e abre o seletor de nota.
- **Top de álbuns:** `profile_top_albums.position` passa a aceitar 1 a 10. Nova coluna `profiles.top_albums_size smallint not null default 4 check in (4, 8, 10)`. O automático usa o tamanho como limite. No manual, se a pessoa reduzir o tamanho, os discos além dele ficam guardados mas não aparecem (voltam se ela aumentar de novo). Há duas constantes: `TOP_ALBUMS_MAX` (`src/lib/domain/review.ts`) e `TOP_ALBUMS_LIMIT` (`src/lib/domain/top-albums.ts`, limite do automático), e a ação de fixar usa as posições 1 a 4 escritas no código. As três passam a seguir o máximo de 10 e o tamanho escolhido.
- **Top 5 músicas:** nova tabela `profile_top_tracks (user_id, position 1..5, track_id, album_id)`, em que só o dono escreve. **Diferente** de `profile_top_albums`, que qualquer pessoa logada lê sem condição, a leitura usa `track_rating_visible_to()` no disco da faixa, para o Top 5 escolhido à mão não vazar uma faixa de uma rodada aberta. Nova coluna `profiles.top_tracks_mode text not null default 'auto' check in ('auto', 'manual')`. No automático, a ordem é nota maior primeiro e, no empate, a mais recente; **decisão minha:** pode ter mais de uma faixa do mesmo disco, porque é o top dela. No modo manual, a pessoa fixa uma faixa por um botão "Fixar no Top 5" no menu de nota de cada faixa (só para faixas que ela mesma avaliou, como o Top 4 exige avaliação do disco) e remove pelo perfil, no modo de edição.
- **Feed:** a função `home_feed` ganha uma coluna `kind` (`'review'` ou `'tracks'`). Para `tracks`, uma linha por (pessoa, disco, dia em Brasília) com a quantidade de faixas, a de maior nota, a nota dela e o horário mais recente, que é usado na ordem. **Decisões minhas:** o dia e a ordem usam `created_at` (a primeira nota), para que mudar uma nota não puxe a linha de volta para o topo nem atrapalhe a paginação. Se a pessoa avaliou o disco e deu nota a faixas dele no mesmo dia, saem duas linhas, a da avaliação e a das faixas. Na aba Grupos, a linha de faixas aparece pela mesma regra das avaliações (o disco precisa estar na lista de um grupo em comum). O cursor continua `(created_at, id)`. Para os grupos de faixas, o `id` é um uuid determinístico, derivado de pessoa, disco e dia (por exemplo `md5(...)::uuid`), para a paginação continuar estável. Rodadas abertas e as regras de cada aba valem igual às avaliações. O agrupamento por disco, grupo e dia que já existe (`groupHomeFeedItems`) continua só para avaliações; os itens de faixa entram como itens próprios.
- **Exportar dados:** `profile_top_tracks` e o tamanho do Top entram no export da conta.
- **Testes:** unitários para o agrupamento e a normalização usada para casar faixas; RLS (vitest db) para `profile_top_tracks` e para o acesso anon a `track_ratings`; e2e para buscar uma música e dar nota, para a linha na home e para o Top 5 automático e manual. Também e2e para trocar o Top de álbuns entre 4, 8 e 10, e um caso de rodada aberta escondendo a faixa.

## Fica para quem constrói

- Visual exato dos componentes, seguindo `docs/DESIGN.md` (cores, tipografia, cantos). As referências são o perfil do Last.fm (grade de capas com texto em cima; lista de músicas com barra).
- Onde fica o seletor 4/8/10: junto do "Editar" do Top de álbuns, visível só para o dono.
- Estados vazios (sem faixas avaliadas, poucas faixas, busca sem resultado).

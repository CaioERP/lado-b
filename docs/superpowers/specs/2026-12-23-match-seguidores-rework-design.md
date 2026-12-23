# Rework do Match e dos Seguidores: a maior briga (A)

Desenhos aprovados: [Match](assets/2026-12-23-match.png) e [Seguidores e início do match](assets/2026-12-23-seguidores.png).
Os desenhos mandam no arranjo; este texto manda no comportamento.

## Por quê

No Match, as brigas (o que rende conversa) vêm depois de cinco discos com notas quase iguais, a mesma frase se repete em cada
gênero e, para quem já tem match, nada diz o que ouvir. Nas listas de seguidores não dá para seguir ninguém.

## Opções consideradas

- **A · A maior briga (escolhida):** o disco que mais divide abre a tela, e ela termina com algo para ouvir.
- **B · A régua:** todos os discos em comum numa linha de 0 a 10. Mais completa, mas parece um gráfico.
- **C · Só arrumar:** a menor mudança, sem destaque nem sugestão.

## Match (`/match/[username]`)

Limão é sempre você; lilás é sempre a outra pessoa.

**Topo.** Voltar ao perfil, os dois avatares, "Você e {nome}", Compartilhar, o número em lilás, a frase, os discos em comum e
"como é calculado", que abre a explicação de hoje com a diferença média e o selo de confiança dentro. Sem JavaScript, continua abrindo.

**Frase**, pelo match arredondado: 85 ou mais, "Quase o mesmo gosto"; 70 a 84, "Gostos parecidos"; 50 a 69, "Gostos diferentes";
menos de 50, "Gostos bem diferentes". Complemento, pela maior briga: 2,5 pontos ou mais, "com uma briga feia"; de 1,5 a menos de
2,5, "com uma briga leve"; nenhuma, sem complemento. Cada combinação é uma frase inteira traduzida, sem colar pedaços.

**A maior briga.** O primeiro de `clashes`: capa grande, título, artista, as duas notas com o nome embaixo e a diferença. Toca e abre
o disco. Embaixo, até 4 outras brigas em linhas ("Outras brigas" só para leitores de tela).

Sem nenhuma briga, o destaque vira **"O disco de vocês dois"**: entre as concordâncias em que os dois deram 8 ou mais, o de maior soma
(empate: menor diferença, depois título), sem a linha de diferença e sem repetir em "Vocês concordam". Se não houver, não há destaque.

**Vocês concordam.** Até 5 capas com as duas notas: 3 colunas no celular, 5 no PC. Vazio, a seção não aparece.

**{nome} amou, você não avaliou.** Até 3 discos com nota 8 ou mais que você não avaliou, da maior para a menor, com a nota e

- Fila; se já está na fila, "Na fila", que leva a `/fila`. "Amou" só quando todos têm 9 ou mais; senão "{nome} gostou, você não avaliou".
  Vazio, a seção não aparece.

**Gêneros.** Etiquetas em três linhas: "Os dois gostam", "Mais você" (limão), "Mais {nome}" (lilás). Linha vazia não aparece; sem
nenhuma, a seção não aparece. As etiquetas não são links.

**PC (`xl`).** Sugestões e gêneros ficam na coluna da direita, no lugar do Em alta e do Quem seguir. Abaixo de `xl`, no centro,
depois de "Vocês concordam". O conteúdo escondido não pode ficar no leitor de tela nem receber foco. Sem conteúdo, a coluna não existe.

### Menos de 3 discos em comum

- "Falta 1 disco" / "Faltam {n} discos", "Com 3 discos em comum, o match de vocês aparece" e uma barra de 3 partes (decorativa; o texto
  já diz tudo). Se só houver afinidade de gênero, ela aparece menor, com o nome "Afinidade de gênero" e nunca como match.
- "{nome} já avaliou estes": até 3 discos, qualquer nota, com **Avaliar**, que abre o disco. Vazio, "Buscar discos".
- Brigas e concordâncias que já existirem continuam aparecendo, sem destaque grande.

## Seguidores e Seguindo

- As duas rotas continuam, com o mesmo cabeçalho (voltar, nome da pessoa como título) e duas abas com contagem, que são links com
  `aria-current`.
- Cada linha: foto, nome, segunda linha e botão. Tocar na foto ou no nome abre o perfil. O botão fica fora do link.
- Segunda linha: "{n}% de match", link para a comparação; sem match, "{n} discos em comum"; sem nenhum, `@username`.
  Afinidade de gênero não aparece aqui.
- Botão: "Seguindo" (com a confirmação de hoje) ou "Seguir". Nos **seus** seguidores, quem você não segue mostra "Seguir de volta". Botões
  claros (papel), não limão, porque são vários. Na sua linha, "Você", sem botão.
- Deixar de seguir em "Seguindo" troca o botão para "Seguir" e mantém a pessoa na lista até sair da tela, para dar para desfazer.
- Visitante sem conta: sem match e sem botões, com `@username`, como hoje.
- O match chega depois da lista (não atrasa a tela) e só para as 24 primeiras pessoas; as demais mostram `@username`. Uma falha no match
  mostra `@username`, sem erro.
- Os estados vazios de hoje continuam.

## Privacidade

Nada muda no banco. As notas continuam passando pelas políticas de RLS: nota escondida numa rodada às cegas não pode aparecer em
nenhuma seção. Sem migração.

## Fora do escopo

Lista completa dos discos em comum, régua, mudar o cálculo do match, o cartão de compartilhar, buscar dentro das listas, outras telas.

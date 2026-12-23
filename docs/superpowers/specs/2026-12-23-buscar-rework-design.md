# Rework da Buscar: uma busca só (A)

Desenhos aprovados: [celular e PC](assets/2026-12-23-buscar.png) e [outros estados](assets/2026-12-23-buscar-estados.png).
Os desenhos mandam no arranjo; este texto manda no comportamento.

## Por quê

Hoje a tela começa vazia, separa álbuns, músicas e pessoas em três buscas, exige apertar um botão, promete a fila sem ter
botão para ela e mostra 15 discos aleatórios para qualquer texto sem sentido. Quem busca está com pressa: qualquer nome
deve funcionar no mesmo campo.

## Opções consideradas

- **A · Uma busca só (escolhida):** um campo, tudo junto, filtros para ver mais de um tipo. Dá mais trabalho.
- **B · Parede de capas:** mais bonita, mas mantém as abas e mostra só 4 discos por vez no celular.
- **C · Só arrumar:** menor mudança, mas continua exigindo escolher a aba.

## Endereços

- `/buscar?q=` abre em **Tudo**. `?tipo=albuns` (novo), `?tipo=musicas` e `?tipo=pessoas` são os filtros. Um `tipo`
  desconhecido vira Tudo. Todos os links atuais do app para `/buscar` continuam funcionando.
- `?grupo=` e `?grupo=&rodada=` continuam sendo os modos de indicar ao grupo e escolher o disco da rodada.

## Campo e filtros

- Um campo "Disco, artista, música ou pessoa", com lupa e × para limpar. O botão Buscar sai; Enter busca na hora.
- Os resultados chegam enquanto a pessoa digita: 350 ms depois da última tecla e a partir de 2 caracteres. Enter vale com
  qualquer tamanho. Apagar tudo volta ao estado inicial.
- A busca ao vivo troca o endereço com `replace` (não enche o histórico); escolher um filtro ou uma busca recente usa `push`.
- O que a pessoa digita nunca é sobrescrito por uma resposta atrasada. Voltar e avançar no navegador atualizam o campo.
- Enquanto busca, os resultados anteriores ficam na tela, esmaecidos, com `aria-busy`. Uma região `aria-live="polite"`
  anuncia o total ou "nada encontrado", só quando a resposta chega.
- Sem JavaScript, o formulário GET com Enter continua funcionando.
- Filtros Tudo, Álbuns, Músicas, Pessoas em `filterChipClasses`, como links com `aria-current`. Aparecem só com texto
  buscado ou com um `tipo` escolhido. Trocar de filtro leva o texto que está no campo e cancela a espera pendente.

## Tudo

Ordem normal: artista, álbuns, músicas, pessoas. Seção sem resultado não aparece.

- **Pessoas primeiro** se o nome ou o @ de alguém for igual ao texto buscado (sem acento e sem maiúsculas). Texto que
  começa com `@` busca só pessoas.
- **Músicas antes de álbuns** se alguma das 3 primeiras músicas tiver título igual ao texto e nenhum dos álbuns tiver.
- **Artista:** as regras atuais de `pickSearchArtistMatches`, foto maior, leva à página do artista.
- **Álbuns:** capas em 3 colunas no celular (6 discos) e 5 no PC (5 discos), "Ver todos" para o filtro.
- **Músicas:** 3, sem repetir a mesma música do mesmo artista, com capa, artista · disco e duração. Tocar abre o disco
  na música, como hoje. "Ver todas" para o filtro.
- **Pessoas:** 3, com o botão de seguir do app. "Ver todas" só se houver mais.

Filtro Álbuns: até 15 capas na mesma grade. Músicas: até 15 linhas. Pessoas: até 20 linhas. Nos três, a contagem no topo.

### Canto da capa

Um só elemento por disco, no canto inferior direito, com área de toque de 44 px:

1. sua nota em limão, se você já avaliou;
2. ✓, se está na fila (link para `/fila`);
3. `+`, que põe na fila. Depois de tocar vira ✓, com o foco nele. Um erro aparece embaixo do disco e o `+` volta.

O `+` não fica dentro do link do disco. Nome acessível: "Pôr {título} na fila". Pôr na fila não muda de tela.

## Nada parecido

O Deezer devolve discos sem relação para textos sem sentido. Um resultado é **parecido** quando pelo menos metade das
palavras buscadas aparece no título ou no artista, aceitando começo de palavra e pequenos erros de digitação. Se não der para
comparar (outro alfabeto, só símbolos), conta como parecido.

- Se um tipo não tem nenhum resultado parecido, a seção não aparece em Tudo. Se tem ao menos um, mostra todos, na ordem do Deezer.
- Nada em nenhuma seção: "Nada com “{texto}”", dica de conferir a grafia, e o Em alta. Se o Deezer trouxe álbuns, um link
  "Ver os álbuns mais próximos" leva ao filtro Álbuns, para um erro da regra nunca esconder um disco de vez.
- Nos filtros Álbuns e Músicas sem nada parecido, a lista continua, com o aviso "Nada com “{texto}”. O mais próximo:".
- Nos modos de grupo e rodada nada é escondido.

## Antes de digitar

- **Buscas recentes:** até 5, tocar busca de novo, × apaga uma, "Limpar" apaga todas. Guardadas só no aparelho, separadas
  por conta, e apagadas ao sair da conta (na tela de login). Sem buscas, a seção não aparece.
- Uma busca entra na lista quando a pessoa aperta Enter ou toca em algo dos resultados (não a cada letra). Repetida sobe
  para o topo. Não entram as buscas dos modos de grupo e rodada.
- **Em alta na semana:** 3 capas no celular, 5 no PC, com o mesmo canto da capa e "Ver tudo". Sem nada em alta, a tela mostra
  uma frase dizendo o que dá para buscar.
- Com um filtro escolhido e sem texto, vale o mesmo estado inicial.

## Coluna da direita (PC, a partir de `xl`)

- Com busca: buscas recentes e, embaixo, o Em alta e Quem seguir de hoje.
- Sem busca: só Quem seguir, porque recentes e Em alta já estão no centro. Sem conteúdo, a coluna não aparece nem recebe foco.
- Modos de grupo e rodada: a coluna de hoje.

## Modos de grupo e rodada

Só álbuns, em lista, com o mesmo campo ao vivo; sem filtros, artista, recentes ou `+`. Voltar, prazo, "já está no grupo" e
quem já avaliou continuam. O botão "Escolher disco" deixa de ser limão em todas as linhas: vira secundário, e o limão fica na
confirmação.

## Erros

Cada fonte falha sozinha: a seção mostra o erro com "Tentar novamente" e as outras seguem. Se todas falharem, um aviso só. Uma
falha nunca aparece como "nada encontrado".

## Fora do escopo

Buscar grupos, resenhas ou letras; guardar recentes no banco; mudar o ranking do Deezer; outras telas. Sem migração.

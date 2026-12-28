# Depois da nota: lote 1

## Por quê

O check de design de 28/12 mostrou que o app cuida bem do caminho até a nota e pouco do que vem depois: a rodada fecha e a tela não diz o que acontece em seguida, a conversa fica escondida e um grupo novo começa numa tela vazia. O usuário aprovou o lote 1, pediu três acréscimos (ordem de escolha para todos, nomes de quem reagiu, mais emojis) e deixou o resto por nossa conta.

## O que muda

### A. Reações e conversa

- **12 reações**, nesta ordem: fogo 🔥, coracao ❤️, risada 😂, concordo 🤝, discordo 👎, aplauso 👏, pirei 🤯, chorei 😭, duvida 🤔, olhos 👀, sono 😴, joia 💎. As cinco antigas não mudam.
- **Quem reagiu:** passar o mouse ou focar uma reação mostra os nomes. Como toque não tem hover, o botão "Quem reagiu" abre uma folha com todos, separados por emoji. Vale também para teclado.
- **Aviso de comentário abre a conversa:** o link leva à avaliação com os comentários já abertos. O aviso de reação continua levando só à avaliação.

### B. Rodada e avaliação

- **Próxima rodada:** a rodada encerrada diz de quem é a vez e leva à próxima.
- **Perdeu o prazo:** quem não avaliou continua vendo "Avaliar disco" na rodada encerrada, mesmo com notas de outros.
- **Rascunho salvo:** nota, texto e marcações sobrevivem a recarregar e fechar a página, no mesmo aparelho.
- **Confirmação:** ao publicar na rodada, a tela revelada diz que a nota foi publicada.

### C. Página do grupo

- **Ordem de escolha** visível a todos os membros, na aba Rodadas, com quem está na vez e quem é o próximo.
- **Primeiros passos** no grupo sem rodadas: "Convide a turma" e "Comece a primeira rodada".
- **Card da rodada** só na aba Rodadas (hoje aparece acima das quatro).
- **Ranking** mostra 5 duplas e "ver todas".

### D. Cortes

- **Rodapé do GitHub** só no próprio perfil e em "Como funciona".
- **"Em alta"** só em Início → Descobrir e na página `/em-alta`. Sai da Buscar e das colunas da direita. A coluna padrão passa a mostrar só quem seguir, e some quando não há ninguém.
- **Feed do Início:** um item por disco em cada página do feed, juntando notas e faixas de pessoas, grupos e dias diferentes.
- **Retrospectiva:** as setas desativadas de período ganham papel válido para leitor de tela.

## Fora

Trocar o disco, passar a vez, cutucar, página "Suas avaliações", responder comentário. O lote 2 (Fila e Indicações → Rodada; card do resultado) tem plano próprio, depois deste.

## Limites

- O "às cegas" não muda. Os nomes de quem reagiu usam a RLS que já existe em `reactions`; nenhuma política é afrouxada.
- A única migração é a que amplia `reactions_kind_check`. Em produção ela entra **antes** do código, com OK explícito do usuário.
- O rascunho fica só no aparelho, separado por usuário, e é apagado na tela de login, como as buscas recentes.

## Abordagens

- **Nomes por emoji:** só hover (não funciona no toque), só folha (esconde o que o usuário pediu) ou os dois. Escolhido: os dois.
- **Rascunho:** no banco (migração e sincronização) ou no aparelho. Escolhido: no aparelho.
- **Próxima vez:** calcular pelo rodízio ou ler a próxima rodada. Numa rodada antiga o cálculo engana. Escolhido: ler a rodada seguinte e calcular só quando ela não existe.

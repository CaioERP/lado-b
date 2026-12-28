# Performance e pequenas vitórias

Proposta aprovada em 28/12 ("pode escrever os planos e fazer"). Sem migração, sem push antes de o Caio ver no localhost.
Dois planos: [performance](../plans/2026-12-28-performance.md) e [pequenas vitórias](../plans/2026-12-28-pequenas-vitorias.md).

## Por quê

Toda capa é baixada em 1000 × 1000 (média de 247 KB), mesmo desenhada com 40 px. No celular (390 px, DPR 3), três capas de 48 px
em Descobrir somaram 643 KB, e `/grupos`, com cinco capas, 986 KB. Além disso, o celular pede a coluna da direita, que nunca aparece
nele, e a casca do app espera as rodadas ativas antes de mostrar qualquer coisa.

## Lote 1: performance

- **Capas:** o CDN do Deezer entrega qualquer tamanho trocando `1000x1000` na URL (medido: 120 = 6,7 KB, 160 = 10,9, 250 = 22,2,
  400 = 49,3, 600 = 99,8, 1000 = 246,7). Usar `srcset` + `sizes`; o navegador escolhe conforme a tela, sem perda visível. A URL no
  banco não muda, e o `src` original fica para navegadores sem `srcset` (não é reserva se uma variante falhar). URL que não seja do Deezer passa intacta.
- **Coluna da direita:** telefone não gera nenhuma. A detecção é no servidor, pelo pedido; na dúvida, gera (o CSS continua decidindo
  o que aparece).
- **Em alta/Descobrir:** uma busca das avaliações da semana por requisição, compartilhada pela página e pela coluna.
- **Rodadas ativas:** o ponto de "falta avaliar" no menu e a coluna da home chegam depois, sem segurar a casca.

### Mudança em relação à proposta

A proposta dizia "montar só a lateral necessária". As duas colunas gerais (home e padrão) já dividem a mesma consulta na requisição e ficam
prontas ao navegar entre telas. Uma por rota refaria a consulta e piscaria o esqueleto a cada troca de tela. Ficam como estão no computador.

O banner do perfil fica de fora: ocupa a largura toda, e o tamanho escolhido seria 1000 de qualquer jeito.

## Lote 2: pequenas vitórias

- **Idioma**, com o mesmo botão de hoje ("English" / "Português"), sai de todos os rodapés:
  - computador: no bloco da conta da barra lateral, entre "Privacidade e termos" e "Sair";
  - celular: numa linha no topo do próprio perfil, à direita, junto com "Sair". O "Sair" de Editar perfil continua lá;
  - visitante, landing e login: no canto superior direito.
  - O seletor de Editar perfil não muda.
- **Esqueleto da home** com o desenho atual: abas, três filtros e feed.
- **Tela de erro** própria nos dois idiomas, com "Tentar de novo" e "Voltar ao início". Dentro do app, o menu continua na tela. Erro na coluna
  da direita só some com a coluna.
- **iPhone (app instalado):** o topo pode ficar sob a barra de status. Só mexer depois de confirmar num aparelho; fora dos planos.

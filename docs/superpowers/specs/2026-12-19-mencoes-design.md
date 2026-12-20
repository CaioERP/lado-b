# Menções: marcar pessoas e citar discos — desenho

Data: 19/12/2026 · Recurso novo, planejado junto com o rework de telas
Relacionado: [Grupo](2026-12-19-grupo-rework-design.md)

## Por quê

Os amigos indicam discos e escrevem reviews pensando em alguém ("acho que a Nina e o Gustavo gostariam desse") e
comparando com outros discos ("me lembrou Rodeo do Travis Scott"). Hoje isso é texto solto: a pessoa citada não fica
sabendo e o disco citado não vira link. O objetivo é fazer a indicação chegar em quem foi lembrado e deixar o disco
citado a um toque.

## Escopo

1. **Marcar membros numa indicação ao grupo** (decidido: marcação com aviso, não só texto).
2. **`@pessoa` em reviews:** citar qualquer perfil no texto da review; a pessoa é avisada.
3. **`#disco` em reviews:** citar um disco no texto; vira link para a página do disco.

**Fora do escopo:** menções em comentários e na mensagem da indicação (a marcação da indicação é pelos rostos);
detectar nomes de discos automaticamente no texto.

## Metas e anti-metas

- **Metas:** quem foi marcado ou citado fica sabendo; o disco citado abre com um toque em qualquer lugar onde a review
  aparece; inserir é fácil no celular.
- **Anti-metas:** mostrar código cru (`@[...](...)`) para quem escreve ou lê; notificação que revele uma review ou nota
  de rodada às cegas antes da hora; avisar a mesma pessoa várias vezes pela mesma coisa.

## Abordagens para inserir a menção (review)

| | Como | Troca |
|---|---|---|
| Só botão | "Citar disco" / "Marcar pessoa" abaixo do campo abrem uma busca | Fácil de achar, mais toques |
| Só atalho | Digitar `#rod` ou `@le` abre sugestões | Rápido, invisível para quem não conhece |
| **Os dois (escolhida)** | Botões mostram que existe; `#` e `@` são o caminho rápido | Um pouco mais de interface |

## O desenho

### 1. Marcar membros na indicação

- No fluxo "Indicar disco" (página do grupo via `/buscar?grupo=` e folha da página do álbum): abaixo de "Mensagem
  para o grupo (opcional)", **"Quem vai gostar?"** com os rostos dos membros do grupo (sem você), multisseleção,
  opcional.
- Na aba Indicações do grupo: rostos dos marcados na linha e selo **"pra você"** para o visitante marcado.
- Cada marcado recebe a notificação **"Léo acha que você vai gostar de GNX"**, que abre a aba Indicações do grupo.
- Dados: tabela nova de marcações ligada à indicação (`group_id`, `album_id`, `user_id`); só membros do grupo podem
  ser marcados; leitura para membros do grupo; gravada por quem indicou, no momento da indicação. Quem sai do grupo
  perde a marcação. *(forma exata da tabela fica para o builder)*

### 2 e 3. Menções no texto da review

**Escrevendo** (`review-composer.tsx`):

- Dois botões discretos abaixo do campo: **"Citar disco"** e **"Marcar pessoa"**. Cada um abre uma busca numa folha;
  escolher insere a menção onde está o cursor.
- Atalhos: digitar **`#`** abre sugestões de discos (busca do app, incluindo Deezer); **`@`** abre sugestões de
  pessoas. Setas ou toque escolhem; Esc, ou espaço sem escolher, deixa o texto como foi digitado.
- Sugestões de pessoas: primeiro quem você segue e os membros dos seus grupos, depois qualquer perfil pelo nome ou
  @username. *(decisão minha)*
- No campo, a menção aparece como o nome legível (`Rodeo`, `@leo`) destacado, nunca como código.
- O limite de 5000 caracteres continua valendo.

**Lendo:** em todo lugar onde o texto da review aparece (feed do Início, página do álbum, perfil, aba do grupo,
revelação da rodada e cartão de compartilhar):

- `#disco` vira link com o título do disco → `/album/{id}`, ou `/album/deezer/{deezerId}` para disco ainda não
  importado. No cartão de compartilhar (imagem), vira só o título, sem link.
- `@pessoa` vira link para `/u/{username}`, mostrando o nome.
- Se o alvo sumir (conta apagada, disco removido), mostra o texto que estava, sem link.

**Avisos:**

- Quem for citado com `@` recebe **"Léo citou você numa review de Brat"**, que abre a review na página do álbum.
- **Rodada às cegas:** se a review ainda não é visível para a pessoa citada (`review_visible_to` falso), o aviso só é
  criado quando ela passar a ser visível (na revelação, ou quando a pessoa publicar a própria nota). *(decisão minha;
  é a regra que evita vazar nota)*
- Editar a review e adicionar uma menção nova avisa só a pessoa nova; remover não desfaz o aviso. Citar a si mesmo
  não avisa. Um aviso por pessoa por review (usar `dedupe_key`).
- Os dois tipos novos de notificação (`group_album_tag`, `review_mention`) entram no `notifications_kind_check`, na
  tela de notificações e no push, se o push já cobre os outros tipos.

### Formato salvo

Recomendação: guardar a menção **dentro do texto**, com um marcador estável que leve o id e o texto de exibição (algo
como `@[Léo](user:uuid)` e `#[Rodeo](album:uuid)` ou `deezer:id`), e renderizar isso em todo lugar. Assim a menção
sobrevive a edições e as reviews antigas continuam como estão. Uma tabela de menções por review pode existir em
paralelo para disparar os avisos. *(o builder decide o formato final, desde que nenhum código cru apareça para o
usuário e o texto antigo continue válido)*

## Restrições

- Ler `node_modules/next/dist/docs/` antes de codar; seguir `docs/DESIGN.md` (links de menção em Papel sublinhado ou
  em Contraponto, nunca em Agulha, que é "você").
- Textos em pt-BR e en.
- Segurança: o texto exibido vem do usuário; renderizar como texto, nunca como HTML; validar no servidor que os ids
  citados existem; RLS nas tabelas novas.
- Outra sessão trabalha no mesmo checkout: worktree e commits só dos próprios arquivos.

## Fica para o builder

- Componente do campo com menções (camada de destaque sobre `textarea` ou campo editável), acessível por teclado e
  leitor de tela.
- Se citar um disco do Deezer importa o disco na hora ou só guarda o `deezer_id`.
- Testes: parser e renderizador de menções (unitário), regra de aviso em rodada às cegas, e2e de inserir `#` e `@`.

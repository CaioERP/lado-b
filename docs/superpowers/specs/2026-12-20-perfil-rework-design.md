# Rework do Perfil — desenho (direção B, "Banner livre")

Data: 20/12/2026 · Canvas com as telas: https://claude.ai/artifact/PDEcuGGsxPRxygoR7ynLPH
(artboards "B — Banner livre e destaques fixados", "Personalizar o perfil", "B no PC — perfil",
"B no PC — personalizar"). O usuário escolheu a B em 19/12 e pediu para implementar em 20/12.

## Por quê

O perfil hoje (`/u/[username]`) é uma coluna longa e sempre igual: não tem identidade visual, não dá
para destacar nada e é preciso rolar muito para chegar a uma seção. O pedido original foi: navegação
mais fluida, mais personalização e um banner.

## Metas, não-metas e anti-metas

- **Metas:** um banner que a pessoa escolhe; um destaque fixado (review) e um "Ouvindo agora";
  atalhos para cada seção; a pessoa escolhe a ordem das seções e quais aparecem; no PC, uma coluna
  à direita com o índice "Nesta página" e os números.
- **Não-metas:** mudar como top discos e top músicas são calculados ou escolhidos; mudar seguidores,
  match ou a edição de nome, @, bio e avatar (continuam em `/perfil/editar`).
- **Anti-metas:** mostrar review de rodada às cegas para quem não pode ver; deixar alguém fixar a
  review de outra pessoa ou usar a foto de outra pessoa como banner; quebrar o perfil público
  (visitante sem login) ou o SEO dele.

## O perfil (`/u/[username]`)

### Banner (topo)

- Altura ~170px no celular, ~220px com canto 12px no PC.
- Três modos:
  - **Cor** (padrão para todos): uma das 8 cores da paleta do avatar, com padrão **Liso** ou
    **Sulcos** (anéis de vinil, `repeating-radial-gradient` escuro sobre a cor). Quem nunca escolheu
    vê a cor do próprio avatar com Sulcos.
  - **Capa de disco**: a capa de um disco que a pessoa avaliou, ampliada (`object-fit: cover`) e
    escurecida embaixo para o nome continuar legível.
  - **Foto**: uma imagem enviada (JPG, PNG ou WebP, até 2 MB), centralizada com `object-fit: cover`.
    Sem ferramenta de corte nesta versão.
- No celular, os botões redondos sobre o banner: Voltar (quando houver histórico) e Compartilhar
  perfil (Web Share API; sem ela, copia o link e avisa "Link copiado").
- O banner é decorativo (`alt=""`); o nome vem logo abaixo.

### Cabeçalho

- Celular: avatar de 96px sobreposto ao banner (borda da cor do fundo), centralizado; nome
  condensado, @, bio, botões e três números (discos, média, seguidores).
- PC: avatar de 124px à esquerda, nome e @ ao lado, botões à direita; bio e "N seguidores · N
  seguindo" numa linha abaixo.
- Botões: perfil de outra pessoa → **Seguir** (Agulha limão, o único limão da tela) e **Comparar
  gosto** (neutro, leva à comparação de match que já existe). Perfil próprio → **Personalizar**
  (neutro, leva a `/perfil/personalizar`) e **Editar perfil** (neutro, `/perfil/editar`). O botão
  de compartilhar fica no banner no celular e junto dos botões no PC.

### Ouvindo agora

Cartão logo abaixo do cabeçalho: capa pequena, "Ouvindo agora" e "{disco}, de {artista}", que leva ao
disco. Só aparece se a pessoa escolheu um disco **nos últimos 7 dias** (depois some sozinho).

### Atalhos "Ir para"

- Linha de chips logo abaixo, presa ao topo ao rolar (abaixo do cabeçalho do app). Um chip por seção
  visível, na ordem escolhida.
- Tocar rola suavemente até a seção (sem animação com `prefers-reduced-motion`). O chip da seção
  visível fica marcado (`aria-current`, via IntersectionObserver).
- No PC (`xl+`), os chips somem e o índice vai para a coluna da direita ("Nesta página").

### Seções (na ordem que a pessoa escolheu; cada uma com `id` para os atalhos)

| chave | Seção | Conteúdo |
|---|---|---|
| `review` | Review fixada | Ícone de alfinete, capa, disco, artista e ano, nota grande, texto da review (com menções, como hoje) e "Escrita em {data}". Só aparece se houver review fixada **e o visitante puder lê-la** (RLS). |
| `top_discos` | Top discos | O que existe hoje (auto ou manual, mesmo tamanho), em grade de capas com nota. |
| `musicas` | Top músicas | O que existe hoje. |
| `notas` | Notas | As reviews recentes, como hoje ("Ver mais"/rolagem como hoje). |
| `numeros` | Números | Discos, média e a distribuição de notas (`ScoreDistribution`). |
| `generos` | Gêneros | `GenreProfile`, com a regra atual de quem pode ver (hoje só o dono). |

- Ordem padrão: `review`, `top_discos`, `musicas`, `notas`, `numeros`, `generos`.
- Seção desligada não aparece nem ganha chip.
- Seção sem conteúdo (ex.: sem review fixada) não aparece para visitantes. Para o dono, aparece uma
  linha discreta com um link para resolver ("Fixe uma review" → Personalizar).
- O **match com você** continua aparecendo para visitantes logados, como hoje: no celular junto dos
  Números; no PC, na coluna da direita.

### PC (`xl+`): coluna da direita própria

Assim como Notificações, Álbum, Grupo e Rodada, a rota `/u/[username]` ganha a própria coluna da
direita (`@rail/u/[username]` + `RouteRail` + `resolveRightRail`, com rótulo próprio), no lugar do Em
alta. Ela contém:

1. **Nesta página**: o índice das seções visíveis, marcando a seção que está na tela.
2. Ouvindo agora (se houver).
3. Números (discos, média e distribuição).
4. Match com você (visitante logado).
5. Gêneros (com a regra atual de quem pode ver).

Na coluna principal, Números e Gêneros não se repetem quando a coluna da direita aparece.

## Personalizar (`/perfil/personalizar`, só o dono)

- Cabeçalho: Voltar, título "Aparência do perfil" e **Salvar** (limão). Sem salvar, nada muda.
- **Prévia ao vivo**: no celular, no topo (banner, avatar, nome e @); no PC, à direita, mostrando o
  perfil como os outros veem. As seções desligadas somem da prévia na hora.
- **Banner**: um seletor de três opções, Capa de disco / Cor / Foto.
  - Capa de disco: os discos mais bem avaliados da pessoa (até 12) para escolher, mais "Buscar outro
    disco" (busca entre os discos que ela avaliou).
  - Cor: 8 bolinhas (paleta do avatar) e Liso/Sulcos.
  - Foto: "Escolher foto", com o texto "JPG, PNG ou WebP de até 2 MB. A foto fica visível para quem vê
    seu perfil.", e "Remover foto" quando já houver uma.
- **Destaques**:
  - Review fixada: escolher entre as próprias reviews (busca por disco), com opção "Nenhuma".
  - Ouvindo agora: escolher um disco da Fila ou das últimas 20 notas, com opção "Nenhum". Mostrar
    "Some sozinho depois de 7 dias".
- **Seções do perfil**: lista com interruptor (mostrar/esconder) e botões **Subir/Descer** por item
  (acessíveis por teclado; arrastar é opcional e não pode ser o único jeito).
- Também é possível fixar direto na review: no próprio perfil, cada review da pessoa ganha a ação
  "Fixar no perfil" / "Desafixar".
- `/perfil/editar` ganha um link "Aparência do perfil" para esta tela.

## Dados (migração nova)

Colunas novas em `public.profiles`:

- `banner_mode text not null default 'cor'`, com check em `('capa','cor','foto')`.
- `banner_color text null`, com check na mesma paleta de `avatar_color`; null = usar a cor do avatar.
- `banner_pattern text not null default 'sulcos'`, com check em `('liso','sulcos')`.
- `banner_album_id uuid null references public.albums(id) on delete set null`.
- `banner_photo_path text null`: caminho no bucket `avatars`, dentro da pasta do próprio usuário,
  por exemplo `{uid}/banner-{timestamp}.webp`. Check: começa com o `id` do perfil seguido de `/`.
- `pinned_review_id uuid null references public.reviews(id) on delete set null`.
- `now_playing_album_id uuid null references public.albums(id) on delete set null` e
  `now_playing_set_at timestamptz null`.
- `section_order text[] not null default '{}'` e `hidden_sections text[] not null default '{}'`, com
  check `<@ array['review','top_discos','musicas','notas','numeros','generos']`. Ao renderizar, chave
  que faltar entra no fim, na ordem padrão.

Regras no banco:

- Trigger `before insert or update` em profiles: se `pinned_review_id` não for null, a review tem de
  ser do próprio perfil (`reviews.user_id = new.id`); senão, erro. O mesmo para `banner_album_id` no
  modo capa: tem de existir review do próprio perfil para aquele disco. Função `security definer`
  com `set search_path = ''` e nomes qualificados, revogada de `public, anon, authenticated` (só o
  trigger usa).
- O perfil público para visitantes sem login (migration m8a_public_profiles) precisa expor as
  colunas novas do mesmo jeito que expõe as outras. Ver como é feito hoje (policy, view ou grant
  por coluna) e seguir o mesmo padrão. A review fixada só aparece se a RLS de reviews deixar o
  visitante lê-la.
- Upload da foto: usar o bucket `avatars` e as policies que já existem (pasta do próprio usuário).
  Validar tipo e tamanho no cliente e no servidor. Ao trocar ou remover a foto, apagar o arquivo
  antigo do banner.

## Estados e bordas

- Disco do banner (modo capa) sem capa → cair para o modo Cor.
- Foto que não carrega → modo Cor.
- `now_playing_set_at` com mais de 7 dias → não mostrar (sem job; a checagem é feita na leitura).
- Perfil privado (`is_public = false`) para visitante sem login: o comportamento de hoje não muda.
- Metadados e OG do perfil continuam como hoje.
- Textos em `pt-BR` e `en`.
- Acessibilidade: chips e índice são links com `aria-current`; os interruptores usam
  `role="switch"`; os seletores de banner são radiogroups; alvo de toque de pelo menos 44px.

## Fora de escopo

- Cortar ou arrastar a foto do banner.
- Campo "Disco da vida" separado (o modo Capa de disco cobre).
- Mudar quem pode ver Gêneros.
- Direções A e C do canvas.

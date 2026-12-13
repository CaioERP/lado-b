# Descobrir — recomendações de discos fora do óbvio (M8a)

Status: aprovado pelo usuário em 2026-12-13. UI em pt-BR, decimal com ponto (9.5).

## Objetivo

Sugerir **discos** (não faixas) que a pessoa provavelmente vai curtir, puxando de propósito para
artistas menos conhecidos. Cada sugestão explica o porquê. Custo zero (Deezer API pública + dados
do próprio app). Nenhum dado pessoal sai do app: para o Deezer só vão IDs de artista/álbum.

## Fontes de candidatos

1. **Grafo de artistas relacionados do Deezer** (principal).
   - `GET /artist/{id}/related?limit=20` → `{ data: [{ id, name, nb_fan, picture_medium }] }`
   - `GET /artist/{id}/albums?limit=50` → `{ data: [{ id, title, cover_medium, cover_big, genre_id, fans, release_date, record_type }] }`
   - `GET /genre` → `{ data: [{ id, name }] }` (mapear `genre_id` → slug com `slugifyDeezerGenre`)
   - `GET /album/{id}` → tem `artist.id` (usado para resolver o artista de discos já no catálogo)
2. **Amigos com match alto**: RPC existente `match_recommendations` (`getMatchRecommendations` em
   `src/lib/data/retention.ts`). Já respeita a regra cega via RLS.
3. **Gosto por gênero**: RPC existente `genre_profile` (`getUserGenreProfile` em
   `src/lib/data/match.ts`), afinidade por `slug` de gênero.

## Modelo de dados (nova migration `supabase/migrations/20261223000000_m8a_discovery.sql`)

- `albums.deezer_artist_id bigint null` + índice. Preenchido no import
  (`src/lib/catalog/import-album.ts` + mapper: incluir `artistDeezerId` no bundle; o mapper `.mjs`
  e o `.ts` de tipos precisam ficar em sincronia). Discos antigos sem o campo são resolvidos sob
  demanda no cálculo (via `/album/{deezer_id}`, com cache) e gravados de volta pelo admin client do
  catálogo (o mesmo que o import já usa; catálogo continua sendo escrito só no servidor).
- `public.discovery_feedback`
  - `user_id uuid not null references public.profiles(id) on delete cascade`
  - `deezer_album_id bigint not null check (> 0)`
  - `deezer_artist_id bigint null check (> 0)`
  - `kind text not null check (kind in ('known','dislike'))`
  - `created_at timestamptz not null default now()`
  - PK `(user_id, deezer_album_id)`
  - RLS: `authenticated` só lê/insere/atualiza/apaga as próprias linhas (`user_id = (select auth.uid())`);
    `anon` sem acesso (revoke).
- `public.discovery_snapshots`
  - `user_id uuid primary key references public.profiles(id) on delete cascade`
  - `candidates jsonb not null` (pool de candidatos com features; ver abaixo)
  - `review_count int not null` (nº de avaliações do usuário no momento do cálculo)
  - `computed_at timestamptz not null default now()`
  - RLS: só o próprio usuário (select/insert/update/delete); `anon` sem acesso.
- Exportar meus dados (`GET /api/conta/exportar`): incluir `discovery_feedback`.
- Excluir conta: as FKs com cascade em `profiles` já limpam; conferir que `delete_own_account()`
  não precisa de ajuste.
- Depois: `pnpm db:push` e `pnpm db:types`.

## Algoritmo

Dividido em duas etapas: **gerar o pool** (caro, chama o Deezer, persistido no snapshot) e
**ranquear** (barato, puro, roda a cada request conforme o nível escolhido). Toda a matemática
fica em `src/lib/domain/discovery.ts` (puro, sem I/O, com testes unitários em
`discovery.test.ts`). O I/O fica em `src/lib/data/discovery.ts` e `src/lib/catalog/deezer.ts`.

### 1. Sementes

- `mu` = média encolhida do usuário, igual ao match: `(soma_notas + 21) / (n + 3)`.
- Semente = avaliação com `nota - mu >= 0.5`. Se houver menos de 3, usar as 3 maiores notas.
- Peso da semente: `w = max(nota - mu, 0.25) * recência`, com `recência = 0.5 ^ (dias / 365)`
  (piso 0.35, para discos antigos ainda contarem).
- Agrupar por artista (soma dos pesos); pegar os **8 artistas-semente** de maior peso.
- Com menos de 3 avaliações no total: não calcular; a página mostra estado vazio.

### 2. Expansão no grafo (2 saltos)

- Salto 1: `related` de cada artista-semente. Peso da aresta: `w_semente * decay(i)`, com
  `decay(i) = 1 / (1 + 0.15 * i)`, em que `i` é a posição na lista do Deezer.
- Salto 2: os **6** artistas do salto 1 com maior peso acumulado → `related` deles, peso
  `0.5 * peso_pai * decay(i)`.
- Peso do artista candidato = **soma** dos caminhos que chegam nele (vários caminhos = consenso).
  Guardar o caminho de maior peso para a explicação: semente (título do disco + nota) e
  intermediário, se houver.
- Excluir artistas que o usuário já avaliou (por `deezer_artist_id` ou nome normalizado),
  artistas-semente e artistas com feedback `dislike`.
- Limite de chamadas por cálculo: ~8 + 6 `related` + até 30 `albums` + `genre` + resolução de
  artistas faltantes. Usar um limitador de concorrência (no máximo 4 em paralelo, ~120 ms entre
  disparos) para ficar bem abaixo do limite do Deezer (50 req / 5 s). Usar
  `next: { revalidate: 604800 }` (7 dias) em `related`/`albums`/`genre`/`album`. Tratar erro e
  rate limit com degradação: pular o artista, nunca quebrar a página.

### 3. Escolha do disco por artista

- Dos 30 candidatos de maior peso: em `/artist/{id}/albums`, filtrar `record_type === 'album'`
  (cair para `ep` se não houver nenhum) e escolher o de **mais fãs** (a porta de entrada do
  artista). Pular álbuns já avaliados, na fila ou com feedback `known`; nesse caso, tentar o
  próximo da lista.
- Item do pool:
  `{ source: 'graph', deezerAlbumId, title, artistName, deezerArtistId, coverUrl, year, deezerGenreId, genreSlug, albumFans, artistFans, relevance, hop: 1|2, seedArtistId, reason: { seedAlbumTitle, seedScore, viaArtistName|null } }`

### 4. Candidatos de amigos

- `match_recommendations(limit 20)`. Relevância: `(match/100) * clamp((nota_amigo - 6) / 4, 0.1, 1)`.
- Popularidade: `fans` via `/album/{deezer_id}` (com cache). `artistFans` pode ficar `null`;
  nesse caso usar `albumFans * 10` como estimativa.
- Item com `source: 'friend'`,
  `reason: { friendDisplayName, friendUsername, friendId, matchPct, friendScore }`.
  Na fila, entra com `recommended_by` = amigo.
- Podem ser de artistas que o usuário já conhece (amigo indicando é sinal forte).
- Se o mesmo disco vier das duas fontes: somar as relevâncias e manter a razão do amigo.

### 5. Ajuste por gênero

- Normalizar as afinidades do `genre_profile` por `max(|afinidade|)` → `[-1, 1]`.
- `relevance *= 1 + 0.3 * genreFit`, em que `genreFit` = afinidade normalizada do slug
  (0 se desconhecido).

### 6. Ranqueamento (puro, por request)

- `normRel = relevance / max(relevance)`.
- Fama: `m = clamp((log10(1 + artistFans) - 3) / 3.5, 0, 1)` (≈1 mil fãs → 0; ≈3 milhões → 1).
- Nível `?nivel=` com λ: `conhecido` 0.1, `equilibrado` 0.45 (padrão), `ladob` 0.8.
  `score = normRel * (1 - λ * m)`.
  - No nível `ladob`: descartar artistas com mais de 1.000.000 de fãs.
- Penalidade por "não curti": para cada `dislike` cujo artista veio da mesma semente,
  `score *= 0.85`. Guardar `seedArtistId` no feedback (via `deezer_artist_id` + lookup no pool)
  ou recalcular a partir do pool; o importante é ser determinístico e testado.
- Diversidade (MMR, 12 itens): escolha gulosa por `score - 0.35 * maxSim(item, escolhidos)`,
  com `sim` = 1 se mesmo artista, 0.6 se mesmo `deezerGenreId`, 0.4 se mesma semente, senão 0.
  Somar os componentes, com teto de 1.
- **Aposta**: a posição 4 (índice 3) vai para o candidato do salto 2 com **menos fãs** entre os
  que têm `normRel >= 0.25` e ainda não foram escolhidos. Marcar com `wildcard: true`. Se não
  houver nenhum, segue sem aposta.
- Filtrar sempre na hora: álbuns na fila, já avaliados ou com feedback (mudam depois do snapshot).

### 7. Ciclo de vida do snapshot

- Ao abrir `/descobrir`:
  - **Sem snapshot**: calcular dentro de um boundary `<Suspense>`, com fallback
    "Garimpando discos…" + skeleton; persistir e renderizar.
  - **Snapshot com mais de 24 h, ou `review_count` diferente do atual**: renderizar o antigo e
    recalcular em `after()` (stale-while-revalidate).
- Botão **"Novas sugestões"**: server action que força o recálculo. No máximo 1 a cada 10 min
  por usuário, usando `computed_at`; acima disso, mostrar mensagem amigável.
- A home **nunca** calcula: só lê o snapshot se ele existir.

## UI

- Rota **`/descobrir`** (somente logado; não entra em `public-routes`). Incluir `loading.tsx`.
- Cabeçalho "Descobrir" + subtítulo curto ("Discos que combinam com você, longe do óbvio").
- Controle segmentado com 3 links, com `aria-current` no ativo: **Conhecido · Equilibrado · Lado B**.
- Lista de cards. Cada card tem:
  - capa;
  - título, artista e ano;
  - linha de razão:
    - grafo: "Porque você deu 10 pro *Clube Da Esquina*", e quando houver intermediário,
      "… via Lô Borges";
    - amigo: "Nina (88% de match) deu 9.5";
  - dica de fama: "43 mil fãs no Deezer" (formatar mil/milhões em pt-BR, com ponto decimal:
    "1.2 milhão");
  - selo **"Aposta"** quando `wildcard`.
- O card linka para `/album/deezer/{deezerAlbumId}` (a rota já importa sob demanda).
- Ações em cada card (botões ≥ 44px, rótulos acessíveis com o nome do disco):
  - **Pôr na fila**: server action recebe `deezerAlbumId` (validar inteiro positivo seguro),
    chama `importOrGetAlbumByDeezerId` e insere em `listen_queue` pelo client RLS
    (`recommended_by` só para `source: 'friend'`, e só se o amigo constar no pool salvo; nunca
    confiar em id vindo do cliente sem checar). Usar `getUser()`.
  - **Já conheço**: grava feedback `known`; o card some de forma otimista, com aviso via
    `role="status"`.
  - **Não curti**: grava feedback `dislike` (com `deezer_artist_id`); o card some.
- Estados vazios:
  - menos de 3 avaliações → "Avalie pelo menos 3 discos para receber sugestões" + link para
    `/buscar`;
  - Deezer fora do ar e sem snapshot → mensagem + botão de tentar de novo.
- Navegação:
  - sidebar: item **Descobrir** depois de "Buscar" (ícone simples, estilo dos outros);
  - mobile: o bottom nav continua com 5 itens; `/buscar` ganha no topo uma linha de abas
    **Buscar | Descobrir** (links), e a chave `search` do bottom nav fica ativa também em
    `/descobrir`.
- Home: seção **"Para descobrir"** com os 3 primeiros do snapshot (nível equilibrado), só se o
  snapshot existir, e link "Ver mais" para `/descobrir`. Se não houver snapshot, um link discreto
  "Descobrir discos novos". Manter a seção existente "Recomendados pelo seu match".
- Seguir `docs/DESIGN.md` e os tokens existentes; reusar `Cover`, `List`/`ListRow`, `Button`,
  `Skeleton`.

## Testes

- **Unitários** (`src/lib/domain/discovery.test.ts`):
  - sementes (média encolhida, fallback das top 3);
  - soma de caminhos;
  - exclusões;
  - escolha do álbum;
  - λ por nível;
  - corte de 1 milhão de fãs no `ladob`;
  - MMR sem artistas repetidos;
  - aposta na posição 4;
  - penalidade de dislike;
  - formatação de fãs.
- **DB** (`tests/db/m8a.discovery.test.ts`, dentro de BEGIN/ROLLBACK):
  - RLS de `discovery_feedback` e `discovery_snapshots`: só as próprias linhas, `anon` negado,
    outro usuário não lê nem escreve.
- **e2e** (`tests/e2e/m8a-discover.spec.ts`): não depender do Deezer ao vivo.
  - No setup, gravar um snapshot sintético e fresco (`computed_at = now()`, `review_count` igual
    ao atual), via service role, para um usuário seed. Usar álbuns que já estão no catálogo
    (`deezer_id` existentes) e que esse usuário não avaliou.
  - Verificar:
    - os cards e as razões aparecem;
    - a troca de nível reordena a lista e o `ladob` esconde o artista famoso;
    - "Já conheço" remove o card;
    - "Pôr na fila" adiciona à fila.
  - Limpar tudo no final (snapshot, feedback e linha da fila criados).
- Acessibilidade: adicionar `/descobrir` às rotas do `tests/e2e/m8a-a11y.spec.ts`. Para isso, o
  spec precisa de um snapshot sintético ou de um estado vazio estável.

## Ajustes após o teste real (13/12, conta da Nina)

A primeira versão, seguindo a especificação acima à risca, gerou listas cheias de discos ao vivo
e coletâneas, quase tudo vindo de uma única semente (Clube da Esquina), e um "Lado B" com artistas
de quase 1 milhão de fãs. Mudanças, todas cobertas por testes em `discovery.test.ts`:

- **Peso da semente** e **relevância** passam por `sqrt`, para que um único 10 não afogue o resto
  e para que o desconto por fama consiga reordenar a lista. Por isso, o limiar da aposta virou
  `normRel >= 0.5`, o equivalente ao 0.25 antigo.
- **Pais do salto 2**:
  - até 10 no total e 2 por semente, em rodízio;
  - preferência por artistas menos famosos (expandir a partir de um gigante só traz mais gigantes).
- **Candidatos com busca de álbum**: até 36, escolhidos em cotas:
  - um terço pelos mais fortes por peso;
  - um terço pelos mais fortes com no máximo 300 mil fãs;
  - até 3 por semente;
  - o restante completado por peso.
- **Disco de entrada**: descarta títulos ao vivo, coletâneas, trilhas, tributos, remixes e
  "& Friends" (`isLikelyNonStudioTitle`), e só cai neles se o artista não tiver outra opção.
- **Curva de fama**: `m = clamp((log10(1 + fãs) - 3.7) / 2.6, 0, 1)`, que dá ≈5 mil → 0,
  ≈100 mil → 0.5 e ≈2 milhões → 1.
- **λ e cortes por nível**:

  | Nível | λ | Corte de fãs |
  |---|---|---|
  | Conhecido | 0.1 | sem corte |
  | Equilibrado | 0.5 | acima de 1,5 milhão sai |
  | Lado B | 0.85 | acima de 300 mil sai |

- **Diversidade obrigatória**: um disco por artista e no máximo 3 sugestões do grafo por semente
  (o MMR continua cuidando da similaridade de gênero).
- **Amigos**: a fama do artista agora vem de `/artist/{id}` (`nb_fan`), em vez da estimativa
  `albumFans * 10`.

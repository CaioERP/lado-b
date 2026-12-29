# Lado B — Roadmap (v1, aguardando aprovação)

> **Regra do projeto:** nenhum código antes deste roadmap ser aprovado.
> Design visual: https://claude.ai/artifact/VDARcgyx6jNyjytjU4n8et
> Decisões tomadas em 2026-12-13 (4 rodadas de perguntas + revisão independente via Antigravity/Gemini 4 Neon).

---

## 1. Visão

Um hub para amigos avaliarem álbuns juntos. Cada pessoa tem um perfil público e avalia quantos álbuns quiser. Pessoas seguem umas às outras, criam **grupos** privados, convidam amigos, compartilham álbuns, fazem **rodadas semanais às cegas**, comparam notas e descobrem com quem têm mais **match** de gosto.

**Princípios**
- **Social primeiro**: o valor está em comparar com amigos.
- **Ritual**: rodadas semanais e retrospectivas dão motivo para voltar.
- **Custo zero**: desenvolvimento local; produção nos planos gratuitos.
- **Mobile-first**: PWA instalável, funcionando bem no desktop.
- **Lançamento único**: tudo é construído antes dos amigos entrarem. Os marcos (M0–M8) são ordem de construção, não releases.

---

## 2. Escopo completo do lançamento

**Contas e perfil**
- Login com Google · escolha de @username · editar nome, bio, avatar (upload ou iniciais coloridas)
- Perfil público (para usuários logados): reviews, estatísticas, distribuição de notas, Top 4, gosto por gênero, seguidores/seguindo
- Seguir/deixar de seguir (mão única, sem aprovação) · busca de pessoas por @username
- Página de privacidade/termos · exportar meus dados · excluir conta

**Catálogo e reviews**
- Busca de álbuns no Deezer · importação de álbum, faixas e gêneros no primeiro uso
- Aviso na busca: "já avaliado por você / já está no grupo" (evita edições duplicadas)
- Review: nota 0–10 (passo 0.5), texto, faixa favorita, tags rápidas · editar/excluir
- Página do álbum · botões "ouvir no Deezer / Spotify / YouTube Music"
- Onboarding: "avalie 3 álbuns" para destravar matches
- Fila pessoal "quero ouvir"

**Grupos**
- Criar grupo · papéis dono / admin / membro · até 20 membros, até 10 grupos por pessoa
- Convite por link (token com validade, limite de usos, revogável) que sobrevive ao login de quem ainda não tem conta
- Lista de álbuns do grupo com "X de N avaliaram" · feed do grupo
- Sair, remover membro, transferir dono (se o dono sair, o membro mais antigo assume)
- Comparação no álbum: notas do grupo (dot plot), média, desvio-padrão, reviews dos membros
- Ranking de matches do grupo · polêmica do grupo · prêmios da temporada

**Rodadas**
- Rodízio de quem escolhe · duração padrão 7 dias (configurável pelo dono) · quem não escolhe em 48h perde a vez
- **Às cegas**: notas da rodada ocultas em todas as telas até a rodada fechar ou o leitor publicar a dele
- Momento de revelação

**Match e gêneros**
- Match entre quaisquer dois usuários (seção 7) · tela de match com onde concordam, onde brigam, gêneros em comum/divergentes
- Gêneros amplos (Deezer) + gêneros finos (tags Last.fm filtradas por lista curada)
- Recomendações por match ("Nina, 91%, deu 9.6 e você não ouviu")

**Social e notificações**
- Home com abas Tudo / Grupos / Seguindo
- Comentários e reações nos reviews, **escopados por grupo**
- Notificações in-app + Web Push (PWA)

**Retrospectivas**
- Semanal, mensal, anual e "até agora" · versão pessoal e versão do grupo
- Notificação da retrospectiva semanal toda segunda
- Cards compartilháveis (imagem gerada) de review, match e retrospectiva

---

## 3. Decisões consolidadas

| Tema | Decisão |
|---|---|
| Nome | "Lado B" (provisório) |
| Plataforma | PWA (Next.js) |
| Idioma | pt-BR (padrão) + inglês |
| Nota | 0–10, passo 0.5, exibida com ponto (9.5); continua editável depois da revelação |
| Review | Global: um por usuário por álbum |
| Nota por faixa | Opcional, 0–10 passo 0.5, independente da nota do disco; escondida pela regra às cegas como a review |
| Visibilidade | Perfis e reviews públicos, inclusive para visitantes sem conta (indexáveis); reviews de rodadas às cegas abertas nunca aparecem para visitantes; grupos privados |
| Seguir | Mão única, sem aprovação |
| Login | Só Google (magic link quando houver domínio próprio) |
| Catálogo | Deezer; ano original via MusicBrainz; gêneros finos via Last.fm (chave grátis) |
| Gêneros no onboarding | Não; perfil de gênero vem só dos álbuns avaliados |
| Match | Distância centrada + shrinkage (70%) + afinidade de gênero (30%) |
| Comentários/reações | Escopados por grupo |
| Às cegas | Regra única no banco, vale em todas as leituras |
| Limites | 20 membros/grupo, 10 grupos/pessoa |
| Rodadas | Rodízio, 7 dias, 48h para escolher |
| Ambiente | App local contra o Supabase da nuvem; deploy na Vercel só no final |
| Lançamento | Único, com todas as features |

**Premissas que assumi (fácil de mudar):** temporada dos prêmios = trimestre; polêmica exige no mínimo 3 notas; recomendação = nota ≥ 8.5 de alguém com match ≥ 75%.

---

## 4. Stack e ambiente

**Desenvolvimento (local)**
- Next.js (App Router) + TypeScript strict + Tailwind CSS, gerenciado com **pnpm** (Node 24 já instalado)
- ~~Docker Desktop + Supabase CLI local~~ → **revisado em 13/12/2026: o app roda local (`pnpm dev`) contra o projeto Supabase na nuvem** (Free tier). Motivo: Docker/WSL não disponíveis na máquina, e um Postgres local mudaria a arquitetura (sem Supabase Auth/Storage). Assim o dev fica idêntico à produção.
- Migrations versionadas em `supabase/migrations`, aplicadas com `supabase db push` (não precisa de Docker); seed com usuários e álbuns fictícios criados pela API admin. **Antes de convidar os amigos (M8), o seed é removido**, ou a produção vira um segundo projeto Free limpo.
- Google OAuth configurado no Supabase (redirect `localhost:3000` nas URLs permitidas); login de dev com os usuários do seed só quando `NODE_ENV=development`
- Testes: Vitest (lógica), testes SQL de RLS, Playwright (e2e)
- Git local desde o M0 (GitHub/CI quando formos subir)

**Produção (só no M8)**
- Vercel Hobby + Supabase Free · Vercel Cron diário · Google OAuth publicado

---

## 5. Restrições do free tier (produção)

| Serviço | Limite que importa | Mitigação |
|---|---|---|
| Supabase Free | 500 MB DB, 1 GB storage, 5 GB egress, 50k MAU; **pausa após 7 dias sem atividade**; logs de 1 dia | Vercel Cron diário faz ping; avatares comprimidos (256px webp); capas por URL externa |
| Vercel Hobby | Uso não comercial; cron 1x/dia (com jitter); cotas de CPU e de otimização de imagem | Fechamento "preguiçoso" de rodadas na leitura; `<img>` direto com tamanhos do Deezer (sem `next/image`); cache de páginas |
| Google OAuth | Modo Testing = só allowlist | Publicar o app (página de privacidade pronta) |
| Deezer API | ~50 req/5s, sem CORS; edições duplicadas | Chamadas pelo servidor; álbuns cacheados no banco; aviso de duplicata |
| Last.fm API | Chave grátis, uso não comercial, tags ruidosas | Só no import do álbum; lista curada de gêneros |
| E-mail | SMTP do Supabase ~2/h; Resend exige domínio próprio | Sem magic link no lançamento |
| Backups | Free sem restauração point-in-time | `pg_dump` semanal pelo Session Pooler (porta 5432) |
| Web Push no iOS | Só funciona com o PWA instalado na tela inicial | Notificações in-app sempre; push como extra |

---

## 6. Modelo de dados

```
profiles          id (= auth.users.id), username (único), display_name, bio, avatar_url, avatar_color, created_at
follows           follower_id, followee_id, created_at                         PK (follower_id, followee_id)

albums            id, deezer_id (único), title, artist, year, cover_url, track_count, deezer_url, created_at
tracks            id, album_id, disc_number, position, title, duration_s       UNIQUE (album_id, disc_number, position)
genres            id, slug, name, parent_id (amplo → fino), source (deezer|curated)
album_genres      album_id, genre_id, weight                                   PK (album_id, genre_id)

reviews           id, user_id, album_id, score, body, favorite_track_id, created_at, updated_at
                  UNIQUE (user_id, album_id); CHECK score 0–10 em passos de 0.5; faixa favorita do mesmo álbum
review_tags       review_id, tag
profile_top_albums user_id, position (1–4), album_id
listen_queue      user_id, album_id, recommended_by, added_at

groups            id, name, owner_id, round_duration_days, picker_timeout_hours, created_at
group_members     group_id, user_id, role (owner|admin|member), joined_at, rotation_order
group_invites     id, group_id, token, created_by, expires_at, max_uses, uses, revoked_at
group_albums      group_id, album_id, added_by, added_at, note                 PK (group_id, album_id)
rounds            id, group_id, number, album_id, picker_id, picker_deadline, opens_at, closes_at
                  UNIQUE (group_id, number)

comments          id, review_id, group_id, user_id, body, created_at
reactions         review_id, group_id, user_id, kind                           PK (review_id, group_id, user_id, kind)
notifications     id, user_id, kind, payload jsonb, read_at, created_at
push_subscriptions user_id, endpoint, keys jsonb, created_at
```

**Calculados sob demanda (views/funções SQL), sem tabela própria:** estatísticas de perfil, perfil de gênero, match, ranking do grupo, polêmica, prêmios, recomendações, retrospectivas.

**Regras de acesso (RLS)**
- Perfis, reviews, follows, Top 4: legíveis por qualquer usuário logado, **exceto reviews ocultos pela regra às cegas**.
- Grupos, membros, álbuns do grupo, rodadas, comentários e reações: só membros do grupo.
- **Regra às cegas** (função única `review_visible_to(review, leitor)`): um review fica oculto para o leitor se existe uma rodada com `now() < closes_at`, do mesmo álbum, num grupo onde **autor e leitor** são membros, e o leitor ainda não avaliou esse álbum. Ela vale para listas, perfil, médias, match, feed e notificações.
- Funções `SECURITY DEFINER` (`is_group_member`, `accept_invite`, `preview_invite`) evitam recursão de RLS. O aceite de convite é atômico (`uses < max_uses AND expires_at > now() AND revoked_at IS NULL`).
- Escritas: cada um só altera os próprios dados; dono e admin gerenciam membros, convites e configurações do grupo.

---

## 7. Algoritmos

**Match entre u e v**
1. Média suavizada de cada pessoa: `μ̃ = (soma das notas + 3 × 7.0) / (n + 3)`.
2. Para cada álbum em comum: `d = 0.75 × |(r_u − μ̃_u) − (r_v − μ̃_v)| + 0.25 × |r_u − r_v|`.
3. `S_notas = 100 × max(0, 1 − média(d) / 4)`, puxado para 50 com poucos álbuns: `S = n/(n+5) × S_notas + 5/(n+5) × 50`.
4. **Perfil de gênero**: para cada gênero, soma de `(nota − μ̃)` nos álbuns avaliados (gênero fino com peso 1, gênero amplo com peso 0.5). `S_gênero` = similaridade de cosseno entre os dois perfis, convertida para 0–100.
5. **Match final**: com 3 ou mais álbuns em comum, `0.7 × S + 0.3 × S_gênero`. Abaixo disso aparece só "afinidade de gênero" (cada um precisa de 3 ou mais reviews).
6. Selo de confiança: preliminar (3–4 em comum), confiável (5–9), sólido (10+). A UI explica: "diferença média de X pontos".
7. Reviews ocultos pela regra às cegas não entram no cálculo para aquele leitor.

**Outros cálculos**
- **Polêmica**: maior desvio-padrão entre as notas dos membros num álbum do grupo (mínimo 3 notas).
- **Prêmios da temporada** (trimestre): mais generoso (maior média), mais exigente (menor média), do contra (menor match médio com o grupo), mais pontual (avalia mais cedo nas rodadas).
- **Recomendações**: álbuns com nota ≥ 8.5 de pessoas com match ≥ 75%, que você não avaliou nem tem na fila.
- **Retrospectiva** (por período, pessoal e de grupo): álbuns avaliados, média, top álbuns, gênero do período, maior match, maior briga, dupla mais parecida, quem mais avaliou.

---

## 8. Plano de construção

### D — Design das telas restantes *(antes do M0)*
Telas que faltam no canvas:
- Login · criar @username · onboarding "avalie 3 álbuns"
- Busca (álbuns e pessoas) com aviso de duplicata
- Meu perfil · editar perfil · Top 4 · seguidores/seguindo
- Lista de grupos · criar grupo · convidar (link) · aceitar convite · configurações do grupo · membros
- Lista de álbuns do grupo
- Rodada: escolher álbum · rodada aberta · revelação
- Comentários de um review
- Notificações · fila "quero ouvir"
- Prêmios · retrospectiva (semanal, mensal, anual)
- Configurações da conta · privacidade · estados vazios e de erro

**Pronto quando:** todas as telas estão no canvas e foram aprovadas por você.

### M0 — Fundação
- Instalar Docker Desktop e Supabase CLI · `git init`
- Criar o app Next.js + TypeScript + Tailwind com os tokens visuais do canvas (cores, fontes, raios)
- ESLint/Prettier, Vitest, Playwright, estrutura de pastas
- `supabase init`, primeira migration (profiles), seed
- Google OAuth local funcionando
- PWA básico (manifest, ícones)

**Pronto quando:** `supabase start` + `pnpm dev` sobem, login com Google funciona em localhost, testes rodam.

### M1 — Contas, perfil e seguir
Username, editar perfil, avatar (upload comprimido ou iniciais), perfil público, busca de pessoas, seguir/seguidores, privacidade/termos.
**Pronto quando:** dois usuários do seed conseguem se encontrar, seguir e ver os perfis um do outro.

### M2 — Catálogo e reviews
Busca no Deezer (pelo servidor), importação de álbum, faixas e gêneros (Deezer + Last.fm curado), aviso de duplicata, CRUD de review (nota, texto, faixa favorita, tags), página do álbum, links de streaming, estatísticas e distribuição no perfil, Top 4, fila "quero ouvir", onboarding "avalie 3".
**Pronto quando:** um usuário novo busca, avalia 3 álbuns e vê o perfil preenchido.

### M3 — Grupos
Criar grupo, papéis, convite por link (validade, usos, revogar), aceite que sobrevive ao login, lista de álbuns com "X de N", feed do grupo, sair/remover/transferir dono, limites.
**Pronto quando:** um usuário sem conta abre o link, loga com Google e cai dentro do grupo.

### M4 — Comparação, match e gêneros
Comparação no álbum (dot plot, média, desvio), funções SQL de match e perfil de gênero com testes, tela de match, ranking no grupo, gosto por gênero no perfil, Home com abas Tudo/Grupos/Seguindo.
**Pronto quando:** os testes da fórmula passam (incluindo o caso "9/9.5 vs 9.5/9" dar match alto) e as telas batem com o design.

### M5 — Rodadas e às cegas
Configuração por grupo, rodízio, prazo de 48h para escolher, abertura e fechamento (preguiçoso + job agendado), regra às cegas no banco aplicada em todas as leituras, tela de revelação.
**Pronto quando:** testes de RLS provam que nenhuma tela, média, match ou feed vaza nota oculta, inclusive via outro grupo ou perfil.

### M6 — Social
Comentários e reações por grupo, notificações in-app (rodada nova, prazo, revelação, novo seguidor, reação, comentário), polêmica do grupo.
**Pronto quando:** cada evento gera a notificação certa e nada de um grupo aparece em outro.

### M7 — Diversão e retenção
Prêmios da temporada, recomendações por match, cards compartilháveis (imagem gerada), retrospectivas (semanal/mensal/anual/até agora, pessoal e de grupo), notificação semanal de segunda. *(Web Push movido para o M8 por exigir app em produção e chaves VAPID.)*
**Pronto quando:** a retrospectiva do seed mostra dados corretos nos quatro períodos.

### M8a — Pré-lançamento (sem deploy)
Decidido em 13/12: desempenho (sessão local via JWT, consultas paralelas, telas de carregamento), nota com ponto decimal, ano original via MusicBrainz (com backfill), exportar dados e excluir conta, perfis públicos para visitantes, auditoria de acessibilidade (WCAG AA), avaliação opcional por faixa, perfil reorganizado (Top 4 em destaque, gêneros e avaliações antigas recolhidos), **Descobrir** (recomendações de discos fora do mainstream: grafo de artistas relacionados do Deezer + amigos com match alto, com desconto por fama e controle "Conhecido ↔ Lado B"; ver `docs/specs/descobrir.md`), interface em inglês, e2e dos fluxos críticos.

### M8d — Painel de admin *(aprovado em 14/12)*
Tela `/admin` só para o dono, com números agregados de uso (sem listar e-mails nem conteúdo privado).
- **Acesso:** lista de IDs de admin numa variável de ambiente (`ADMIN_USER_IDS`); para qualquer outra pessoa a rota responde 404, como se não existisse. Link discreto só no menu do admin.
- **Dados:** uma função SQL `admin_usage_stats()` que devolve tudo de uma vez, executável só pela chave de serviço (nunca pelo navegador). Precisa de migração em dev e prod.
- **Blocos da tela:** visão geral (usuários, novos e ativos em 7/30 dias), funil de ativação, grupos, rodadas, avaliações, social, gráfico semanal (12 semanas), discos e gêneros mais avaliados, uso do free tier do Supabase.
- **Ativo** = fez qualquer ação (avaliação, nota por faixa, comentário, reação, entrou em grupo, escolheu disco) no período, porque `last_sign_in_at` não muda quando a sessão só é renovada.
- **Lista de usuários** (aprovada): nome, @, cadastro, última atividade e nº de avaliações, sem e-mail; 20 por página, paginada no banco, com o total de usuários sempre visível.
- **Privacidade:** acrescentar na página de privacidade que usamos números agregados para entender o uso do app.

### M8e — Tutorial da primeira vez *(aprovado em 14/12)*
Tour curto em `/como-funciona` para quem acabou de criar a conta, explicando o que dá para fazer no app.
- **Quando aparece:** logo depois de escolher o @username em `/bem-vindo`; ao terminar ou pular, segue para onde a pessoa ia (home ou link de convite). Como só passa por ali quem cria a conta, não precisa de coluna no banco.
- **Telas (4):** avaliar discos · grupos e rodadas · notas às cegas até a revelação · match e Descobrir. Cada uma com uma ilustração simples feita com os elementos do próprio app, "Voltar", "Próximo" e "Pular".
- **Reabrir:** link "Como funciona" no rodapé do app.
- **Depois do tour:** o cartão "Avalie 3 discos para começar" da home continua como próximo passo.

### M8f — Interface em inglês *(pedida em 14/12; idioma decidido em 13/12)*
- **Idiomas:** português (padrão) e inglês. Os endereços não mudam (sem `/en`).
- **Qual idioma aparece:** o escolhido pela pessoa (cookie `NEXT_LOCALE`); sem escolha, o do navegador (inglês só se o navegador preferir inglês a português).
- **Trocar:** seletor "Idioma / Language" em Editar perfil e botão discreto no menu lateral (desktop), no topo do próprio perfil (celular) e no topo das telas de visitante, landing e login. Para quem tem conta, fica salvo em `profiles.locale`, que também define o idioma das notificações no celular (definido no cadastro pelo idioma detectado).
- **Nota:** continua com ponto decimal nos dois idiomas.
- **Etapas:** A = estrutura de tradução + menu, rodapé, login, cadastro, tour, convite, home, landing, privacidade, editar perfil e push. Depois, em paralelo: B = discos, avaliação, busca, fila, Descobrir; C = grupos, rodadas, revelação, notificações; D = perfil, match, retrospectiva, cards, admin.
- **Status:** no ar em 14/12, etapas A a D. Ficam só em português a página interna `/dev/ui` e a descrição do app instalado (manifest do PWA). As tags das avaliações continuam salvas em português e são traduzidas na hora de mostrar.

### M8g — Músicas e tops no perfil *(pedido em 15/12)*
- **Nota só da música:** a busca ganha a aba Músicas. Tocar numa faixa abre a página do disco com ela em destaque e o seletor de nota aberto.
- **Home:** notas por faixa aparecem no feed, uma linha por pessoa, disco e dia ("Nina deu nota a 3 faixas de …").
- **Top 5 músicas no perfil:** automático pelas maiores notas ou escolhido à mão, em lista numerada com barra de nota (estilo Last.fm).
- **Top de álbuns em grade:** capas com nome e nota por cima (estilo Last.fm), com 4, 8 ou 10 discos à escolha do dono.
- **Às cegas:** faixas de discos em rodada aberta não aparecem para quem não pode ver, nem para visitantes.
- **Entrega:** primeiro no ambiente de desenvolvimento, para revisão, antes de ir ao ar.
- **Detalhes:** `docs/superpowers/specs/2026-12-15-musicas-e-tops-design.md`.
- **Status:** no ar em 15/12, depois da revisão no ambiente de desenvolvimento.

### M8 — Robustez e lançamento
Auditoria de acessibilidade (WCAG AA), e2e dos fluxos críticos (login, convite, review, rodada, revelação), performance, exportar dados/excluir conta, criação do Supabase de produção + Vercel, Vercel Cron (ping, rodadas, retrospectiva), Web Push (PWA + chaves VAPID), backup semanal, Google OAuth publicado, convite aos amigos.
**Pronto quando:** app no ar em produção e o primeiro grupo de amigos usando.

---

## 9. Riscos

- **Vazamento às cegas** por canais indiretos → função única de visibilidade + testes de RLS (M5).
- **Edições duplicadas no Deezer** → aviso na busca e álbuns cacheados por `deezer_id`.
- **Escopo grande sem feedback real** (lançamento único) → design completo antes, testes por marco, seed realista.
- **OAuth em PWA no iOS** → testar login no iPhone com PWA instalado assim que o deploy existir (M8), usando um túnel local antes se possível.
- **Desenvolver contra o Supabase da nuvem** (dados de teste no mesmo projeto, dependência de internet) → seed identificável (`@ladob.dev`) e removido no M8; testes de RLS rodam numa transação com rollback; se o Free tier apertar, separar um projeto de dev.
- **Mudança nas APIs** (Deezer, Last.fm) → camada `catalog` isolada.
- **Pausa do Supabase** e **Vercel não comercial** → cron de ping; reavaliar se virar produto.

---

## 10. Melhorias futuras (fora do lançamento)

- Conectar **Spotify / YouTube Music**: "ouvindo agora" e **scrobble** estilo Last.fm
- **Discos mais ouvidos via ListenBrainz** (adiado em 23/12/2026: pouca gente do grupo usa). Colagem de capas pelos discos mais ouvidos, com período e tamanho à escolha.
  - Desenho: https://claude.ai/artifact/7dBNq4qa4pSs4eyWLaNeY1 (opção "Mais ouvidos")
  - Por que ListenBrainz: a leitura é pública e não pede chave (testado em 23/12). O Spotify limita apps em modo de desenvolvimento a 5 pessoas e o Last.fm passou a exigir conta Pro para criar chave.
  - Antes de fazer: ler os termos de uso, respeitar o limite de 1 chamada por segundo e guardar o resultado. A pessoa conecta o Spotify lá, reconecta a cada 6 meses e só conta o que ouvir depois disso.
- Magic link por e-mail (com domínio próprio)
- ~~Perfis públicos~~, ~~inglês~~ e ~~MusicBrainz~~ foram antecipados para o M8a
- App nativo: descartado (o PWA basta)
- Importar notas de outros apps (Rate Your Music etc.): descartado em 14/12 (o RYM não tem API e o export é incerto)

### Dívida técnica e arquitetura (revisão de 28/12/2026)

A revisão de arquitetura de 28/12 virou os planos A a J, e a leva 2 virou os planos K a N, em `docs/superpowers/plans/2026-12-28-arq-*.md`. O que ficou de fora vai aqui, sem data. Nenhum item muda o que a pessoa vê.

**Feito na leva 2 (planos K a N, `docs/superpowers/plans/2026-12-28-arq-{k,l,m,n}-*.md`):**
- **Tipos de notificação:** `NOTIFICATION_KINDS` é a fonte. As opções de push derivam dela, e `tests/db/notification-kinds.test.ts` compara a lista com os dois `CHECK` do banco.
- **JSON das RPCs:** validado por um decodificador só (`src/lib/supabase/json-decode.ts`), sem dependência nova. Em `match.ts`, string vazia agora conta como ausente, como já acontecia nos outros parsers.
- **Chave service role:** as fábricas de cliente ficam todas em `src/lib/supabase/admin.ts`. Um teste garante que a chave só aparece ali e em `auth/proxy-headers.ts`.
- **Deezer, MusicBrainz e Last.fm:** recebem um `fetch` injetável, e `src/lib/catalog/testing/fake-fetch.ts` simula o serviço nos testes.
- **Pôr na fila:** os quatro botões de disco único usam `useListenQueue` (redutor puro em `src/lib/domain/queue-toggle.ts`). As três listas (tarefas das notificações, descobrir, prateleira da fila) mantêm o próprio fluxo, porque controlam vários discos e removem itens da lista.
- **Testes de banco:** env, sessão e fábricas ficam em `tests/db/support/`. `withRollback` ganhou `set local statement_timeout = '20s'` e testes para a falha do rollback.
- **`save_review`:** os parâmetros opcionais têm `default` (migração `20270105000000_save_review_optional_args.sql`), e a action não usa mais `as string`. **Em produção, aplicar a migração antes de publicar o código**, porque o código novo omite essas chaves.
- **Ordem de quem escolhe:** o SQL (`_advance_group_rounds_locked`) continua decidindo. O TypeScript usa o mesmo desempate (`compareRotationOrder`: rotation_order, joined_at, user_id), e `tests/db/picker-rotation.test.ts` compara os dois por uma volta inteira com empate. Não virou fonte única literal porque isso exigiria a interface perguntar ao banco quem é o próximo, ou reescrever a função de avanço.
- **Tabela de rotas da coluna direita:** as entradas `slot` declaram suas pastas `@rail`, e um teste confere as duas direções.
- **Coluna da Rodada:** tem carregador próprio (`getRoundRailView`), que só usa `getRoundPageData`. Uma falha nas cargas extras da página não derruba mais a coluna.

**Ainda em aberto:**
- **Providers de tradução derivados da rota:** adiado. Um provider no layout fica com as traduções da rota anterior na navegação pelo cliente, porque layouts não renderizam de novo. A alternativa de mandar todos os namespaces na primeira carga pesa no desempenho. Dá para retomar com um provider por segmento (`template.tsx`) ou com um mapa rota → namespaces conferido por teste.
- **Assinatura dos headers do proxy:** usa a chave service role como segredo. Precisa de um segredo próprio, para que vazar um não comprometa o outro.
- **Colunas "início" e "pessoas":** rodam no servidor em toda navegação no desktop. Vale avaliar cache, ou carregar só quando a coluna aparece.
- **`RoundView.rail`:** depois do carregador próprio, só os testes ainda leem esse campo. Dá para removê-lo e migrar os testes para `buildRoundRailView`.
- **`is_first` em `save_review`:** existe uma corrida teórica entre duas resenhas simultâneas do mesmo disco. Hoje o impacto é nulo (só muda um selo).
- **Seletor de faixa:** não há teste com respostas de rede chegando fora de ordem. A lógica já trata esse caso, mas só foi conferida à mão.
- **Exportação de convites:** a exportação usa o cliente da pessoa sob RLS, e `group_invites` só libera leitura para admins. Por isso convites criados num grupo onde ela deixou de ser admin ficam de fora. Abrir a política para `created_by` exporia o `token` de convites ainda válidos. A saída é uma função `security definer` (por exemplo `export_my_group_invites()`) que filtra por `created_by = auth.uid()` e não devolve o token, com migração e teste em `tests/db/`.
- **Cobertura das views da Rodada e do disco:** a montagem pura da Rodada não testa `nextRoundNotice`, `allRatedNotice`, `closedEarlyLabel`, `statusChip`, `streamingLinks` nem o resumo da média na revelação. A linha de resenha do disco (`AlbumReviewRow`) só é coberta pelo e2e.
- **e2e da coluna da Rodada:** nenhum spec abre a coluna direita da Rodada no desktop.
- **Empate de `rotation_order` pula alguém:** depois de uma escolha, o SQL passa a vez ao primeiro membro com `rotation_order` maior que o da última pessoa. Se duas pessoas têm o mesmo número, a segunda do par nunca escolhe. `picker-rotation.test.ts` fixa o comportamento atual. Mudar isso altera quem escolhe nos grupos, então é decisão de produto: tornar `rotation_order` único (migração que renumera), ou avançar pela posição na lista ordenada em vez do número.

**Decidido não fazer:**
- **Uma função SQL única para a regra às cegas** (plano H): descartada por desempenho. Extrair o predicado de rodada aberta para uma função chamada linha a linha deixou a leitura de resenhas de 4 a 13 vezes mais lenta no dev, porque o Postgres não consegue fazer inlining dessa função. A migração `20270104` só recria as definições atuais (o nome `single_rule` engana). O ganho real ficou na tabela-verdade em `tests/db/blind-visibility.test.ts`.
- **Push de reações:** continua agregado, como está hoje (decidido em 28/12).

---

## 11. Próximos passos

1. **Você aprova este roadmap** (ou pede ajustes).
2. Fase **D**: desenho das telas restantes no canvas, para aprovação.
3. **M0** em diante, um marco por vez, com resumo ao fim de cada um.

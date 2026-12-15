# Desenvolvimento

Guia para rodar o Lado B localmente, configurar o Supabase e rodar os testes. A apresentação do projeto está no [README](../README.md).

## Pré-requisitos

- **Node.js 24+** e **pnpm** (`corepack enable` ou instalação global do pnpm)
- Um projeto no **Supabase** na nuvem (plano Free) — **não precisa de Docker**

> A Supabase CLI já está instalada como `devDependency` do projeto (`supabase`), então não precisa instalar globalmente — use os scripts `pnpm db:*`.

## Primeiros passos (ambiente de desenvolvimento)

O app roda localmente (`pnpm dev`) conectado diretamente ao projeto Supabase na nuvem, mantendo autenticação, Postgres e RLS idênticos à produção.

1. Instale as dependências:

   ```bash
   pnpm install
   ```

2. Crie `.env.local` a partir do modelo:

   ```bash
   cp .env.example .env.local
   ```

3. Preencha as variáveis do `.env.local` com as credenciais do seu projeto no painel do Supabase:

   | Variável                            | Onde encontrar no painel do Supabase                                                                                                                                                               |
   | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | `NEXT_PUBLIC_SUPABASE_URL`          | **Project Settings → Data API** (ou **API Keys**): campo **Project URL** (`https://<ref>.supabase.co`)                                                                                             |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY`     | **Project Settings → API Keys**: chave pública (**Publishable key**, prefixo `sb_publishable_…`)                                                                                                   |
   | `SUPABASE_SERVICE_ROLE_KEY`         | **Project Settings → API Keys**: chave secreta (**Secret key**, prefixo `sb_secret_…`) — usada apenas no cliente server-only de importação do catálogo e nos scripts de seed/unseed                |
   | `SUPABASE_DB_URL`                   | Botão **Connect** no topo do painel → **Session pooler** (porta `5432`). Use sempre o Session pooler (funciona em redes IPv4; o host direto é IPv6)                                                |
   | `NEXT_PUBLIC_ENABLE_DEV_LOGIN`      | Defina como `true` para habilitar o login rápido de desenvolvimento na tela `/login`                                                                                                               |
   | `DEV_SEED_PASSWORD` _(obrigatória)_ | Senha **aleatória** (mín. 12 caracteres) dos 6 usuários fictícios do seed, usada pelo endpoint `/api/auth/dev-login` (só no servidor). Sem padrão no código: os usuários existem no Supabase real. |
   | `LASTFM_API_KEY` _(opcional)_       | Chave grátis da API do Last.fm para enriquecer álbuns importados com gêneros finos da lista curada (`album.getTopTags`). Se omitida, a etapa é pulada silenciosamente.                             |

   > **Segurança:** nunca commite `.env.local`, nem exponha `SUPABASE_SERVICE_ROLE_KEY` ou `SUPABASE_DB_URL` no cliente.

4. Aplique as migrations no banco da nuvem:

   ```bash
   pnpm db:push
   ```

5. Crie os 6 usuários fictícios de desenvolvimento via Admin API (idempotente):

   ```bash
   pnpm db:seed
   ```

6. (Opcional, sempre que o schema mudar) Regenere os tipos TypeScript a partir do banco:

   ```bash
   pnpm db:types
   ```

7. Inicie o servidor de desenvolvimento:

   ```bash
   pnpm dev
   ```

   Acesse `http://localhost:3000`.

## Login rápido de desenvolvimento (6 usuários de teste)

Para testar fluxos com vários amigos sem precisar de seis contas Google, `pnpm db:seed` cria 6 usuários fictícios via Supabase Admin API (substituindo o antigo `supabase/seed.sql`):

- `voce@ladob.dev` (`@voce` · Você)
- `nina@ladob.dev` (`@nina` · Nina)
- `rafa@ladob.dev` (`@rafa` · Rafa)
- `bia@ladob.dev` (`@bia` · Bia)
- `leo@ladob.dev` (`@leo` · Léo)
- `theo@ladob.dev` (`@theo` · Theo)

Quando `NODE_ENV=development` **e** `NEXT_PUBLIC_ENABLE_DEV_LOGIN=true`, a tela `/login` exibe o bloco **"Entrar como (dev)"** com acesso em um clique. Tanto o painel quanto o endpoint `/api/auth/dev-login` são bloqueados no servidor (respondem `404`) fora do modo de desenvolvimento, e a senha de seed nunca entra no bundle do cliente.

## Configurar o login com Google (no Supabase da nuvem)

Enquanto o provedor Google não estiver ativado no projeto Supabase, clicar em **"Entrar com Google"** exibe uma mensagem amigável na própria tela `/login`.

Para ativar o login real com Google:

1. No [Google Cloud Console](https://console.cloud.google.com/apis/credentials), crie um **ID do cliente OAuth** do tipo **Aplicativo da Web**.
2. Em **URIs de redirecionamento autorizados**, adicione o callback do seu projeto Supabase:
   - `https://<project-ref>.supabase.co/auth/v1/callback`
3. No painel do Supabase, acesse **Authentication → Providers → Google**, habilite o provedor e cole o **Client ID** e o **Client Secret**.
4. Em **Authentication → URL Configuration**, configure:
   - **Site URL**: `http://localhost:3000` (em produção, o domínio final do app)
   - **Redirect URLs**: `http://localhost:3000/auth/callback` e `http://127.0.0.1:3000/auth/callback`

> O arquivo `supabase/config.jsonc` é mantido apenas como referência para configurações de autenticação em produção (não há stack local com Docker).

## Testes

- **Todos os testes Vitest (unitários + RLS no banco da nuvem):**

  ```bash
  pnpm test
  ```

  Os testes em `tests/db/` executam contra `SUPABASE_DB_URL`, cada um dentro de uma transação revertida (`ROLLBACK`), sem deixar dados no banco. Se `SUPABASE_DB_URL` não estiver definida, essa suíte é pulada com um aviso claro.

- **Apenas testes unitários (sem rede/banco):**

  ```bash
  pnpm test:unit
  ```

- **Testes ponta a ponta (Playwright + Chromium):**

  ```bash
  pnpm test:e2e
  ```

  Para preparar o navegador do Playwright pela primeira vez:

  ```bash
  pnpm exec playwright install chromium
  ```

## Limpeza antes do lançamento (M8)

Antes de convidar amigos reais para o projeto, remova todos os usuários fictícios `@ladob.dev` (e seus perfis, avaliações, Top 4, fila e follows em cascata) rodando:

```bash
pnpm db:unseed
```

> Os álbuns, faixas e gêneros importados do Deezer podem permanecer no banco como catálogo compartilhado.

## Scripts úteis

| Comando             | O que faz                                                                    |
| ------------------- | ---------------------------------------------------------------------------- |
| `pnpm dev`          | Inicia o servidor de desenvolvimento Next.js                                 |
| `pnpm build`        | Gera o build de produção                                                     |
| `pnpm lint`         | Executa o ESLint                                                             |
| `pnpm typecheck`    | Executa checagem de tipos (`tsc --noEmit`)                                   |
| `pnpm format`       | Formata os arquivos com Prettier                                             |
| `pnpm format:check` | Verifica a formatação com Prettier                                           |
| `pnpm test`         | Roda testes unitários + testes de RLS no banco da nuvem (Vitest)             |
| `pnpm test:unit`    | Roda apenas testes unitários (Vitest)                                        |
| `pnpm test:e2e`     | Roda testes ponta a ponta no Chromium (Playwright)                           |
| `pnpm db:push`      | Aplica as migrations em `supabase/migrations/` no banco da nuvem             |
| `pnpm db:seed`      | Cria/sincroniza os 6 usuários `@ladob.dev` via Supabase Admin API            |
| `pnpm db:unseed`    | Remove os usuários `@ladob.dev` via Supabase Admin API (antes do lançamento) |
| `pnpm db:types`     | Gera `src/lib/supabase/database.types.ts` a partir do banco da nuvem         |
